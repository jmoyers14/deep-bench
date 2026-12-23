import { inject, injectable } from "tsyringe";
import { z } from "zod";
import type {
  AvailabilityReading,
  GameResultReading,
  Reading,
} from "../../classification/Classification.ts";
import type {
  Game,
  GameRepository,
} from "../../data-access/repositories/GameRepository/GameRepository.ts";
import type {
  Classification,
  Message,
  MessageRepository,
  Outcome,
} from "../../data-access/repositories/MessageRepository/MessageRepository.ts";
import type {
  Player,
  PlayerRepository,
} from "../../data-access/repositories/PlayerRepository/PlayerRepository.ts";
import type {
  Team,
  TeamRepository,
} from "../../data-access/repositories/TeamRepository/TeamRepository.ts";
import {
  GAME_REPOSITORY_TOKEN,
  MESSAGE_REPOSITORY_TOKEN,
  PLAYER_REPOSITORY_TOKEN,
  TEAM_REPOSITORY_TOKEN,
} from "../../data-access/tokens.ts";
import type { LlmClient } from "../../integrations/llm/LlmClient.ts";
import { LLM_CLIENT_TOKEN } from "../../integrations/tokens.ts";
import { LOGGER_TOKEN, type Logger } from "../../logging/Logger.ts";
import { CLOCK_TOKEN, type Clock } from "../../time/Clock.ts";
import { daysLater, readableDateTimeIn } from "../../time/zonedTime.ts";
import type { AvailabilityService } from "../AvailabilityService/AvailabilityService.ts";
import { ServiceError } from "../errors.ts";
import type {
  GameService,
  TextResultOutcome,
} from "../GameService/GameService.ts";
import { hasStarted, isSameScoreline, scorelineFrom } from "../gameResult.ts";
import { opponentKeyOf, upcomingGamesVs } from "../opponentGames.ts";
import { AVAILABILITY_SERVICE_TOKEN, GAME_SERVICE_TOKEN } from "../tokens.ts";
import { isValidWebhookSignature } from "../webhookSignature.ts";
import type {
  MessageService,
  ReviewItem,
  ReviewOutcome,
  ReviewResolution,
  SmsDelivery,
} from "./MessageService.ts";

// The model chooses among a few games, not the season: a text is almost
// always about one of the next few, or how one of the last couple went.
const OFFERED_UPCOMING_COUNT = 3;
const OFFERED_PLAYED_COUNT = 2;
const EARLIER_MESSAGE_COUNT = 5;
// "in" with no game named means the next game, but only if it's close enough
// that the sender plausibly meant it.
const DEFAULT_GAME_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
// Likewise "we won" means the last game, if it was in the past week.
const RESULT_WINDOW_DAYS = 7;
// An SMS is at most 10 concatenated segments in practice.
const MAX_BODY_LENGTH = 1_600;

/** The Twilio-shaped fields the pipeline reads. */
const deliverySchema = z.object({
  From: z.string().trim().min(1).max(32),
  To: z.string().max(32).optional(),
  Body: z.string().max(MAX_BODY_LENGTH).default(""),
  MessageSid: z.string().trim().min(1).max(64),
});

type Delivery = z.infer<typeof deliverySchema>;

/** The games a text may be about, each list soonest first. */
interface OfferedGames {
  played: Game[];
  upcoming: Game[];
}

// Unchanged means the text repeated what's saved: nothing to do or review.
const OUTCOME_FOR_RESULT: Record<TextResultOutcome, Outcome> = {
  saved: "applied",
  unchanged: "ignored",
  refused: "review",
};

const NOTHING_APPLIED: ReviewOutcome = {
  isApplied: false,
  updatedGameCount: 0,
};

@injectable()
export class MessageServiceImpl implements MessageService {
  constructor(
    @inject(TEAM_REPOSITORY_TOKEN)
    private readonly teamRepository: TeamRepository,
    @inject(PLAYER_REPOSITORY_TOKEN)
    private readonly playerRepository: PlayerRepository,
    @inject(GAME_REPOSITORY_TOKEN)
    private readonly gameRepository: GameRepository,
    @inject(MESSAGE_REPOSITORY_TOKEN)
    private readonly messageRepository: MessageRepository,
    @inject(AVAILABILITY_SERVICE_TOKEN)
    private readonly availabilityService: AvailabilityService,
    @inject(GAME_SERVICE_TOKEN)
    private readonly gameService: GameService,
    @inject(LLM_CLIENT_TOKEN)
    private readonly llmClient: LlmClient,
    @inject(CLOCK_TOKEN)
    private readonly clock: Clock,
    @inject(LOGGER_TOKEN)
    private readonly logger: Logger,
  ) {}

  async receive(delivery: SmsDelivery): Promise<void> {
    const team = await this.verifySignature(delivery);
    const message = await this.recordOnce(team, this.parse(delivery.rawBody));
    if (!message) {
      return; // a repeated delivery of a message already handled
    }
    const player = await this.identifySender(team, message);
    if (!player) {
      return; // stored in review, unread: an unknown number never reaches the model
    }
    const schedule = await this.gameRepository.list(team.id);
    const games = this.offeredGames(schedule, message.receivedAt);
    const classification = await this.classify(team, message, player, {
      games,
      opponents: this.opponentsOn(schedule),
    });
    const game = this.resolveGame(team, message, classification, games);
    const outcome = await this.decide(message, player, classification, game);
    await this.messageRepository.update(team.id, message.id, {
      playerId: player.id,
      gameId: game?.id ?? null,
      opponent:
        classification?.intent === "opponent_out"
          ? classification.opponent
          : null,
      classification,
      outcome,
    });
  }

  async listReviewQueue(teamId: string): Promise<ReviewItem[]> {
    const [messages, roster] = await Promise.all([
      this.messageRepository.listUnresolvedReview(teamId),
      this.playerRepository.list(teamId),
    ]);
    const nameOf = new Map(roster.map((player) => [player.id, player.name]));
    return messages.map((message) => this.toReviewItem(message, nameOf));
  }

  async resolve(
    teamId: string,
    messageId: string,
    resolution: ReviewResolution,
  ): Promise<ReviewOutcome> {
    const message = await this.messageRepository.findById(teamId, messageId);
    if (!message) {
      throw new ServiceError("NOT_FOUND", "Message not found.");
    }
    if (message.outcome !== "review") {
      throw new ServiceError(
        "BAD_REQUEST",
        "That message isn't in the review queue.",
      );
    }
    if (message.resolvedAt) {
      return NOTHING_APPLIED; // already handled, e.g. a double click
    }
    const reviewOutcome = await this.applyResolution(message, resolution);
    await this.messageRepository.update(teamId, messageId, {
      resolvedAt: this.clock.now(),
    });
    return reviewOutcome;
  }

  // Runs before any other work: nothing is parsed, stored or read for a
  // delivery the team didn't sign. An unknown team reads the same as a bad
  // signature, so the endpoint doesn't reveal which team ids exist.
  private async verifySignature({
    teamId,
    rawBody,
    signature,
  }: SmsDelivery): Promise<Team> {
    const team = await this.teamRepository.findById(teamId);
    if (
      !team ||
      !signature ||
      !isValidWebhookSignature(team.webhookSecret, rawBody, signature)
    ) {
      throw new ServiceError("UNAUTHORIZED", "Invalid signature.");
    }
    return team;
  }

  private parse(rawBody: string): Delivery {
    let json: unknown;
    try {
      json = JSON.parse(rawBody);
    } catch {
      throw new ServiceError("BAD_REQUEST", "The body isn't JSON.");
    }
    const delivery = deliverySchema.safeParse(json);
    if (!delivery.success) {
      throw new ServiceError("BAD_REQUEST", "The body isn't a text message.");
    }
    return delivery.data;
  }

  // Stored as review until decided, so a failure anywhere after this point
  // leaves the message in front of the captain, never lost. A retried
  // delivery finds it stored and stops.
  private recordOnce(team: Team, delivery: Delivery): Promise<Message | null> {
    return this.messageRepository.createOnce(team.id, {
      playerId: null,
      gameId: null,
      from: delivery.From,
      body: delivery.Body,
      receivedAt: this.clock.now(),
      providerMessageId: delivery.MessageSid,
      opponent: null,
      classification: null,
      outcome: "review",
      resolvedAt: null,
    });
  }

  private async identifySender(
    team: Team,
    message: Message,
  ): Promise<Player | null> {
    const player = await this.playerRepository.findByPhone(
      team.id,
      message.from,
    );
    if (!player) {
      this.logger.info(
        { teamId: team.id, messageId: message.id },
        "text from a number not on the roster",
      );
    }
    return player;
  }

  private offeredGames(schedule: Game[], at: Date): OfferedGames {
    return {
      played: schedule
        .filter((game) => hasStarted(game, at))
        .slice(-OFFERED_PLAYED_COUNT),
      upcoming: schedule
        .filter((game) => !hasStarted(game, at))
        .slice(0, OFFERED_UPCOMING_COUNT),
    };
  }

  // Every team on the schedule, not just the next few games: a player
  // swearing off Sin Bin may not have a Sin Bin game for weeks. Each team once,
  // spelled as in its earliest game.
  private opponentsOn(schedule: Game[]): string[] {
    const opponentByKey = new Map<string, string>();
    for (const { opponent } of schedule) {
      const key = opponentKeyOf(opponent);
      if (!opponentByKey.has(key)) {
        opponentByKey.set(key, opponent);
      }
    }
    return [...opponentByKey.values()];
  }

  // A failed call or an unusable answer returns null: the message goes to
  // review rather than being guessed at.
  private async classify(
    team: Team,
    message: Message,
    player: Player,
    { games, opponents }: { games: OfferedGames; opponents: string[] },
  ): Promise<Classification | null> {
    const offered = [...games.played, ...games.upcoming];
    try {
      const earlier = await this.messageRepository.listRecentFromPlayer(
        team.id,
        player.id,
        { before: message.receivedAt, limit: EARLIER_MESSAGE_COUNT },
      );
      const classification = await this.llmClient.classifyMessage({
        body: message.body,
        sentAt: readableDateTimeIn(message.receivedAt, team.timeZone),
        games: offered.map((game) => ({
          id: game.id,
          isPlayed: games.played.includes(game),
          label: `${readableDateTimeIn(game.startsAt, team.timeZone)} vs ${game.opponent}`,
        })),
        opponents,
        earlierMessages: earlier.reverse().map((earlierMessage) => ({
          sentAt: readableDateTimeIn(earlierMessage.receivedAt, team.timeZone),
          body: earlierMessage.body,
        })),
      });
      const gameId = this.offeredGameId(
        classification.gameId,
        offered,
        message,
      );
      if (classification.intent !== "opponent_out") {
        return { ...classification, gameId };
      }
      const opponent = this.offeredOpponent(
        classification.opponent,
        opponents,
        message,
      );
      return { ...classification, gameId, opponent };
    } catch (error) {
      this.logger.error(
        { err: error, teamId: team.id, messageId: message.id },
        "message classification failed; sending to review",
      );
      return null;
    }
  }

  // The schema already limits the model to the offered ids; this holds the
  // line if an answer gets past it.
  private offeredGameId(
    gameId: string | null,
    games: Game[],
    message: Message,
  ): string | null {
    if (gameId === null || games.some((game) => game.id === gameId)) {
      return gameId;
    }
    this.logger.warn(
      { messageId: message.id, gameId },
      "model named a game it wasn't offered; treating it as none",
    );
    return null;
  }

  private offeredOpponent(
    opponent: string | null,
    opponents: string[],
    message: Message,
  ): string | null {
    if (opponent === null || opponents.includes(opponent)) {
      return opponent;
    }
    this.logger.warn(
      { messageId: message.id, opponent },
      "model named an opponent it wasn't offered; treating it as none",
    );
    return null;
  }

  private async decide(
    message: Message,
    player: Player,
    classification: Classification | null,
    game: Game | null,
  ): Promise<Outcome> {
    if (!classification) {
      return "review";
    }
    switch (classification.intent) {
      case "chatter":
        return "ignored";
      case "opponent_out":
        // Never applied on its own: one text would change several games, and
        // trash talk about a team may only be venting. The captain decides.
        return "review";
      case "sub_offer":
      case "question":
        return "review"; // these need the captain
      case "availability":
        return this.decideAvailability(message, player, classification, game);
      case "game_result":
        return this.decideResult(message, classification, game);
    }
  }

  private async decideResult(
    message: Message,
    { result, score, certainty }: GameResultReading,
    game: Game | null,
  ): Promise<Outcome> {
    if (certainty === "ambiguous" || !game) {
      return "review";
    }
    const outcome = await this.gameService.saveResultFromText(message.teamId, {
      gameId: game.id,
      messageId: message.id,
      result,
      score,
    });
    return OUTCOME_FOR_RESULT[outcome];
  }

  private async decideAvailability(
    message: Message,
    player: Player,
    { status, certainty }: AvailabilityReading,
    game: Game | null,
  ): Promise<Outcome> {
    if (certainty === "ambiguous" || status === null || !game) {
      return "review";
    }
    const isApplied = await this.availabilityService.set(message.teamId, {
      gameId: game.id,
      playerId: player.id,
      status,
      source: "sms",
      messageId: message.id,
      setAt: message.receivedAt,
    });
    // Not applied means the player has since said something newer, which
    // already stands: this one is superseded, not something to review.
    return isApplied ? "applied" : "ignored";
  }

  // The game the model named, else the nearest one within 7 days: the last game
  // for a result, the next for anything else. Resolved even for messages headed
  // to review, so the captain sees which game each one is about.
  private resolveGame(
    team: Team,
    { receivedAt }: Message,
    classification: Classification | null,
    { played, upcoming }: OfferedGames,
  ): Game | null {
    if (classification?.intent === "opponent_out") {
      return null; // about a team, not one game
    }
    const isResult = classification?.intent === "game_result";
    const gameId = classification?.gameId ?? null;
    if (gameId !== null) {
      // A result for a game not started, or availability for one played, is a
      // misreading: no game, so review, not a slide to the default.
      const candidates = isResult ? played : upcoming;
      return candidates.find((game) => game.id === gameId) ?? null;
    }
    if (isResult) {
      return this.lastGameWithinWindow(team, played, receivedAt);
    }
    const nextGame = upcoming[0];
    if (!nextGame) {
      return null;
    }
    const msUntilNextGame = nextGame.startsAt.getTime() - receivedAt.getTime();
    return msUntilNextGame <= DEFAULT_GAME_WINDOW_MS ? nextGame : null;
  }

  // Days on the team's clock, not blocks of 24 hours: last Monday's 8:05 game
  // still counts at 7:30 this Monday in the week the clocks go back.
  private lastGameWithinWindow(
    team: Team,
    played: Game[],
    receivedAt: Date,
  ): Game | null {
    const lastGame = played.at(-1);
    if (!lastGame) {
      return null;
    }
    const windowEnd = daysLater(
      lastGame.startsAt,
      RESULT_WINDOW_DAYS,
      team.timeZone,
    );
    return receivedAt <= windowEnd ? lastGame : null;
  }

  private async applyResolution(
    message: Message,
    resolution: ReviewResolution,
  ): Promise<ReviewOutcome> {
    if (resolution.decision === "dismiss") {
      return NOTHING_APPLIED;
    }
    const { classification } = message;
    if (classification?.intent === "game_result") {
      if (resolution.decision !== "result") {
        throw new ServiceError(
          "BAD_REQUEST",
          "This text is about a result. Save the result or dismiss it.",
        );
      }
      return this.saveReviewedResult(message, classification, resolution);
    }
    if (resolution.decision === "result") {
      throw new ServiceError("BAD_REQUEST", "This text isn't about a result.");
    }
    if (resolution.decision === "out_for_opponent") {
      return this.markOutVsOpponent(message);
    }
    const { decision, gameId } = resolution;
    const isApplied = await this.applyToGame(message, decision, gameId);
    return { isApplied, updatedGameCount: isApplied ? 1 : 0 };
  }

  // The text is the evidence only for what it said; anything the captain
  // changed or filled in is the captain's own.
  private async saveReviewedResult(
    message: Message,
    reading: GameResultReading,
    { gameId, result }: Extract<ReviewResolution, { decision: "result" }>,
  ): Promise<ReviewOutcome> {
    const textScoreline = scorelineFrom(reading);
    const isWhatTextSaid =
      textScoreline !== null && isSameScoreline(textScoreline, result);
    await this.gameService.setResult(message.teamId, {
      ...result,
      gameId,
      ...(isWhatTextSaid
        ? { source: "sms", messageId: message.id }
        : { source: "manual" }),
    });
    return { isApplied: true, updatedGameCount: 1 };
  }

  private async applyToGame(
    message: Message,
    status: "in" | "out",
    chosenGameId: string | undefined,
  ): Promise<boolean> {
    const playerId = this.rosterPlayerOf(message);
    const gameId = chosenGameId ?? message.gameId;
    if (!gameId) {
      throw new ServiceError("BAD_REQUEST", "Choose the game to apply it to.");
    }
    // set() checks the game is this team's, so a chosen id can't reach
    // another team's schedule.
    return this.availabilityService.set(message.teamId, {
      gameId,
      playerId,
      status,
      source: "sms",
      messageId: message.id,
      setAt: message.receivedAt,
    });
  }

  // The games on the schedule now, not ones added later: a standing rule per
  // opponent is out of scope (README).
  private async markOutVsOpponent(message: Message): Promise<ReviewOutcome> {
    const playerId = this.rosterPlayerOf(message);
    const { opponent } = message;
    if (!opponent) {
      throw new ServiceError(
        "BAD_REQUEST",
        "This text doesn't name a team on the schedule.",
      );
    }
    const schedule = await this.gameRepository.list(message.teamId);
    const games = upcomingGamesVs(schedule, opponent, this.clock.now());
    if (games.length === 0) {
      throw new ServiceError(
        "BAD_REQUEST",
        `There are no upcoming games vs ${opponent}.`,
      );
    }
    // As that message, game by game, so a newer text about one game still wins.
    const results = await Promise.all(
      games.map((game) =>
        this.availabilityService.set(message.teamId, {
          gameId: game.id,
          playerId,
          status: "out",
          source: "sms",
          messageId: message.id,
          setAt: message.receivedAt,
        }),
      ),
    );
    const updatedGameCount = results.filter(Boolean).length;
    return {
      isApplied: updatedGameCount === games.length,
      updatedGameCount,
    };
  }

  private rosterPlayerOf(message: Message): string {
    if (!message.playerId) {
      throw new ServiceError(
        "BAD_REQUEST",
        "This number isn't on the roster. Dismiss it and add the teammate first.",
      );
    }
    return message.playerId;
  }

  private toReviewItem(
    message: Message,
    nameOf: Map<string, string>,
  ): ReviewItem {
    const name = message.playerId ? nameOf.get(message.playerId) : undefined;
    return {
      messageId: message.id,
      from: message.from,
      body: message.body,
      receivedAt: message.receivedAt,
      player: message.playerId && name ? { id: message.playerId, name } : null,
      gameId: message.gameId,
      opponent: message.opponent,
      reading: message.classification && this.readingOf(message.classification),
    };
  }

  // What the text means, without what reading it cost.
  private readingOf({
    model,
    inputTokens,
    outputTokens,
    latencyMs,
    ...reading
  }: Classification): Reading {
    return reading;
  }
}
