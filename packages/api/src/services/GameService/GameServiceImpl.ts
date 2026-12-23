import { inject, injectable } from "tsyringe";
import { DuplicateKeyError } from "../../data-access/errors.ts";
import type {
  Availability,
  AvailabilityRepository,
} from "../../data-access/repositories/AvailabilityRepository/AvailabilityRepository.ts";
import type {
  Game,
  GameOutcome,
  GameRecord,
  GameRepository,
  GameResult,
} from "../../data-access/repositories/GameRepository/GameRepository.ts";
import type {
  Message,
  MessageRepository,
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
  AVAILABILITY_REPOSITORY_TOKEN,
  GAME_REPOSITORY_TOKEN,
  MESSAGE_REPOSITORY_TOKEN,
  PLAYER_REPOSITORY_TOKEN,
  TEAM_REPOSITORY_TOKEN,
} from "../../data-access/tokens.ts";
import { buildSampleSchedule } from "../../sample/sampleSchedule.ts";
import { CLOCK_TOKEN, type Clock } from "../../time/Clock.ts";
import { calendarDateIn, instantAt } from "../../time/zonedTime.ts";
import { ServiceError } from "../errors.ts";
import {
  doesAddUp,
  hasStarted,
  isRepeatOf,
  MAX_SCORE,
  scorelineFrom,
} from "../gameResult.ts";
import { upcomingGamesVs } from "../opponentGames.ts";
import { reviewReasonFor } from "../reviewReason.ts";
import type {
  Dashboard,
  Evidence,
  GameCounts,
  GameDashboard,
  GameDraft,
  GameService,
  PastGame,
  PlayerAvailability,
  PlayerStatus,
  Readiness,
  ResultChange,
  ResultEvidence,
  ReviewItem,
  Schedule,
  TeamRecord,
  TextResult,
  TextResultOutcome,
} from "./GameService.ts";

const READY_SKATERS = 6;
const MIN_SKATERS = 4;
// A game stays on game day until an hour after puck drop, so the captain can
// still fix the bench for a game that has just started.
const GAME_DAY_GRACE_MS = 60 * 60 * 1000;

const STATUS_ORDER: Record<PlayerStatus, number> = {
  in: 0,
  maybe: 1,
  out: 2,
  no_response: 3,
};

/** Who's said what about one game: their statuses and the reviews waiting on it. */
interface GameReplies {
  availability: Map<string, Availability>;
  reviewMessages: Message[];
}

@injectable()
export class GameServiceImpl implements GameService {
  constructor(
    @inject(GAME_REPOSITORY_TOKEN)
    private readonly gameRepository: GameRepository,
    @inject(TEAM_REPOSITORY_TOKEN)
    private readonly teamRepository: TeamRepository,
    @inject(PLAYER_REPOSITORY_TOKEN)
    private readonly playerRepository: PlayerRepository,
    @inject(AVAILABILITY_REPOSITORY_TOKEN)
    private readonly availabilityRepository: AvailabilityRepository,
    @inject(MESSAGE_REPOSITORY_TOKEN)
    private readonly messageRepository: MessageRepository,
    @inject(CLOCK_TOKEN)
    private readonly clock: Clock,
  ) {}

  async list(teamId: string): Promise<Schedule> {
    const { games, missingSample } =
      await this.fetchGamesAndMissingSample(teamId);
    return { games, isSampleLoaded: missingSample.length === 0 };
  }

  async create(teamId: string, draft: GameDraft): Promise<Game> {
    const opponent = draft.opponent.trim();
    if (opponent === "") {
      throw new ServiceError("BAD_REQUEST", "Enter the opponent.");
    }
    const team = await this.fetchTeam(teamId);
    const startsAt = instantAt(draft.date, draft.time, team.timeZone);
    try {
      return await this.gameRepository.create(teamId, {
        startsAt,
        opponent,
        rink: "",
      });
    } catch (error) {
      if (error instanceof DuplicateKeyError) {
        throw new ServiceError(
          "CONFLICT",
          "There's already a game at that date and time.",
        );
      }
      throw error;
    }
  }

  async remove(teamId: string, gameId: string): Promise<void> {
    const isRemoved = await this.gameRepository.remove(teamId, gameId);
    if (!isRemoved) {
      throw new ServiceError("NOT_FOUND", "Game not found.");
    }
  }

  async loadSample(teamId: string): Promise<void> {
    const { missingSample } = await this.fetchGamesAndMissingSample(teamId);
    if (missingSample.length === 0) {
      return;
    }
    await this.gameRepository.createMany(teamId, missingSample);
  }

  async fetchDashboard(teamId: string): Promise<Dashboard> {
    const [schedule, players, availability, reviewMessages] = await Promise.all(
      [
        this.gameRepository.list(teamId),
        this.playerRepository.list(teamId),
        this.availabilityRepository.listForTeam(teamId),
        this.messageRepository.listUnresolvedReview(teamId),
      ],
    );
    const now = this.clock.now();
    const gameDay = schedule.filter((game) => !this.isPast(game, now));
    const repliesByGame = this.groupRepliesByGame(
      gameDay,
      availability,
      reviewMessages,
    );
    const evidenceMessages = await this.fetchEvidenceMessages(teamId, [
      ...availability.map((row) => row.messageId),
      ...schedule.map((game) => game.result?.messageId ?? null),
    ]);

    const games = gameDay.map((game): GameDashboard => {
      const replies = repliesByGame.get(game.id) as GameReplies;
      const rows = this.buildPlayerRows(players, replies, evidenceMessages);
      const counts = this.countReplies(rows);
      return {
        game,
        readiness: this.readinessFor(counts, rows, replies),
        counts,
        players: rows,
      };
    });
    const reviewItems = reviewMessages.map((message) =>
      this.buildReviewItem(message, {
        players,
        schedule,
        suggestedGameId: this.suggestedGameFor(message, { schedule, gameDay }),
        opponentGameCount: message.opponent
          ? upcomingGamesVs(schedule, message.opponent, now).length
          : 0,
      }),
    );
    const pastGames = schedule
      .filter((game) => this.isPast(game, now))
      .reverse()
      .map((game) => this.buildPastGame(game, evidenceMessages, players));
    return { reviewItems, games, record: this.recordOf(schedule), pastGames };
  }

  async setResult(teamId: string, change: ResultChange): Promise<void> {
    const { gameId, outcome, ourScore, theirScore, source } = change;
    await this.checkStarted(teamId, gameId);
    if (!doesAddUp(change)) {
      throw new ServiceError(
        "BAD_REQUEST",
        `The score has to match the outcome, in whole numbers from 0 to ${MAX_SCORE}.`,
      );
    }
    await this.gameRepository.setResult(teamId, gameId, {
      outcome,
      ourScore,
      theirScore,
      source,
      messageId: change.source === "sms" ? change.messageId : null,
    });
  }

  async saveResultFromText(
    teamId: string,
    { gameId, messageId, result, score }: TextResult,
  ): Promise<TextResultOutcome> {
    await this.checkStarted(teamId, gameId);
    const claim = { result, score };
    const scoreline = scorelineFrom(claim);
    // The write decides, not a check before it: whatever else is saved
    // meanwhile, it only ever adds to the same result.
    const isSaved =
      scoreline !== null &&
      (await this.gameRepository.fillInResult(teamId, gameId, {
        ...scoreline,
        source: "sms",
        messageId,
      }));
    if (isSaved) {
      return "saved";
    }
    const game = await this.gameRepository.findById(teamId, gameId);
    return game?.result && isRepeatOf(game.result, claim)
      ? "unchanged"
      : "refused";
  }

  async clearResult(teamId: string, gameId: string): Promise<void> {
    const isCleared = await this.gameRepository.setResult(teamId, gameId, null);
    if (!isCleared) {
      throw new ServiceError("NOT_FOUND", "Game not found.");
    }
  }

  private async checkStarted(teamId: string, gameId: string): Promise<void> {
    const game = await this.gameRepository.findById(teamId, gameId);
    if (!game) {
      throw new ServiceError("NOT_FOUND", "Game not found.");
    }
    if (!hasStarted(game, this.clock.now())) {
      throw new ServiceError("BAD_REQUEST", "That game hasn't started yet.");
    }
  }

  // Off the schedule once its result is in, or an hour after puck drop.
  private isPast(game: Game, now: Date): boolean {
    return (
      game.result !== null ||
      game.startsAt.getTime() <= now.getTime() - GAME_DAY_GRACE_MS
    );
  }

  private recordOf(games: Game[]): TeamRecord {
    const countOf = (outcome: GameOutcome) =>
      games.filter((game) => game.result?.outcome === outcome).length;
    return {
      wins: countOf("win"),
      losses: countOf("loss"),
      ties: countOf("tie"),
    };
  }

  private buildPastGame(
    game: Game,
    evidenceMessages: Map<string, Message>,
    players: Player[],
  ): PastGame {
    const { result } = game;
    if (!result) {
      return { game, result: null };
    }
    const { outcome, ourScore, theirScore } = result;
    return {
      game,
      result: {
        outcome,
        ourScore,
        theirScore,
        evidence: this.resultEvidenceFor(result, evidenceMessages, players),
      },
    };
  }

  private resultEvidenceFor(
    { source, messageId }: GameResult,
    evidenceMessages: Map<string, Message>,
    players: Player[],
  ): ResultEvidence {
    if (source === "manual") {
      return { source };
    }
    const message = messageId ? evidenceMessages.get(messageId) : undefined;
    const sender = players.find((player) => player.id === message?.playerId);
    return {
      source,
      body: message?.body ?? "",
      senderName: sender?.name ?? null,
    };
  }

  private groupRepliesByGame(
    games: Game[],
    availability: Availability[],
    reviewMessages: Message[],
  ): Map<string, GameReplies> {
    const repliesByGame = new Map<string, GameReplies>(
      games.map((game) => [
        game.id,
        { availability: new Map(), reviewMessages: [] },
      ]),
    );
    for (const row of availability) {
      repliesByGame.get(row.gameId)?.availability.set(row.playerId, row);
    }
    for (const message of reviewMessages) {
      if (message.classification?.intent === "game_result") {
        continue; // about how a game ended, not who can play
      }
      const gameId = this.suggestedGameFor(message, {
        schedule: games,
        gameDay: games,
      });
      repliesByGame.get(gameId ?? "")?.reviewMessages.push(message);
    }
    return repliesByGame;
  }

  // A text with no game, or one for a game no longer on game day, is offered
  // for the next game: the one the 7-day default would have picked. One
  // swearing off a team is about no single game, so it's a reply to none. A
  // result is only ever offered the played game it was resolved to.
  private suggestedGameFor(
    message: Message,
    { schedule, gameDay }: { schedule: Game[]; gameDay: Game[] },
  ): string | null {
    const intent = message.classification?.intent;
    if (intent === "opponent_out") {
      return null;
    }
    if (intent === "game_result") {
      const isOnSchedule = schedule.some((game) => game.id === message.gameId);
      return isOnSchedule ? message.gameId : null;
    }
    const isOnGameDay = gameDay.some((game) => game.id === message.gameId);
    return isOnGameDay ? message.gameId : (gameDay[0]?.id ?? null);
  }

  // Skips the read when no status or result came from a text.
  private async fetchEvidenceMessages(
    teamId: string,
    messageIds: (string | null)[],
  ): Promise<Map<string, Message>> {
    if (messageIds.every((messageId) => messageId === null)) {
      return new Map();
    }
    const messages = await this.messageRepository.listForTeam(teamId);
    return new Map(messages.map((message) => [message.id, message]));
  }

  private buildPlayerRows(
    players: Player[],
    replies: GameReplies,
    evidenceMessages: Map<string, Message>,
  ): PlayerAvailability[] {
    const rows = players.map(({ id, name, position }) => {
      const row = replies.availability.get(id);
      return {
        player: { id, name, position },
        status: row?.status ?? ("no_response" as const),
        evidence: row ? this.evidenceFor(row, evidenceMessages) : null,
      };
    });
    const goalieFirst = (row: PlayerAvailability) =>
      row.player.position === "G" ? 0 : 1;
    return rows.sort(
      (a, b) =>
        STATUS_ORDER[a.status] - STATUS_ORDER[b.status] ||
        goalieFirst(a) - goalieFirst(b),
    );
  }

  private evidenceFor(
    row: Availability,
    evidenceMessages: Map<string, Message>,
  ): Evidence {
    if (row.source === "sms") {
      return {
        source: "sms",
        body:
          (row.messageId && evidenceMessages.get(row.messageId)?.body) || "",
      };
    }
    return { source: row.source };
  }

  private countReplies(rows: PlayerAvailability[]): GameCounts {
    const countWhere = (matches: (row: PlayerAvailability) => boolean) =>
      rows.filter(matches).length;
    const isIn = (row: PlayerAvailability) => row.status === "in";
    return {
      skatersIn: countWhere((row) => isIn(row) && row.player.position !== "G"),
      goaliesIn: countWhere((row) => isIn(row) && row.player.position === "G"),
      out: countWhere((row) => row.status === "out"),
      noResponse: countWhere((row) => row.status === "no_response"),
    };
  }

  private readinessFor(
    counts: GameCounts,
    rows: PlayerAvailability[],
    replies: GameReplies,
  ): Readiness {
    // A text waiting for review about this game is still a reply to it.
    const hasReplies =
      replies.reviewMessages.length > 0 ||
      rows.some((row) => row.status !== "no_response");
    if (!hasReplies) {
      return { state: "no_replies" };
    }
    const { skatersIn } = counts;
    const hasGoalie = counts.goaliesIn > 0;
    if (hasGoalie && skatersIn >= READY_SKATERS) {
      return { state: "ready", skatersIn };
    }
    if (hasGoalie && skatersIn >= MIN_SKATERS) {
      return {
        state: "short",
        skatersIn,
        skatersNeeded: READY_SKATERS - skatersIn,
      };
    }
    // Players who haven't settled on in or out could still come in, so only
    // call it can't play once they couldn't fix it: no alarm on the first reply.
    const couldStillCome = (row: PlayerAvailability) =>
      row.status === "no_response" || row.status === "maybe";
    const isGoalie = (row: PlayerAvailability) => row.player.position === "G";
    const isOutOfGoalies =
      !hasGoalie && !rows.some((row) => isGoalie(row) && couldStillCome(row));
    const skatersPossible =
      skatersIn +
      rows.filter((row) => !isGoalie(row) && couldStillCome(row)).length;
    const isOutOfSkaters = skatersPossible < MIN_SKATERS;
    if (isOutOfGoalies || isOutOfSkaters) {
      return { state: "cant_play", skatersIn, isOutOfGoalies, isOutOfSkaters };
    }
    return { state: "waiting", skatersIn, hasGoalie };
  }

  private buildReviewItem(
    message: Message,
    {
      players,
      schedule,
      suggestedGameId,
      opponentGameCount,
    }: {
      players: Player[];
      schedule: Game[];
      suggestedGameId: string | null;
      opponentGameCount: number;
    },
  ): ReviewItem {
    const sender = players.find((player) => player.id === message.playerId);
    const { classification } = message;
    return {
      messageId: message.id,
      suggestedGameId,
      playerId: message.playerId,
      senderName: sender?.name ?? null,
      from: message.from,
      body: message.body,
      reason: reviewReasonFor(message, schedule),
      resultReading:
        classification?.intent === "game_result"
          ? { outcome: classification.result, score: classification.score }
          : null,
      opponent: message.opponent,
      opponentGameCount,
      receivedAt: message.receivedAt,
    };
  }

  // A team plays at most one game a night, so a sample game counts as present
  // when the team already has a game that day. Matching the exact instant
  // instead would double-book every Monday once the sample's start shifts a
  // week (after game 1's 8:05 PM passes) and the slots no longer line up.
  private async fetchGamesAndMissingSample(
    teamId: string,
  ): Promise<{ games: Game[]; missingSample: GameRecord[] }> {
    const [team, games] = await Promise.all([
      this.fetchTeam(teamId),
      this.gameRepository.list(teamId),
    ]);
    const dayOf = (game: Pick<Game, "startsAt">) =>
      calendarDateIn(game.startsAt, team.timeZone);
    const gameDays = new Set(games.map(dayOf));
    const sample = buildSampleSchedule(this.clock.now(), team.timeZone);
    const missingSample = sample.filter((game) => !gameDays.has(dayOf(game)));
    return { games, missingSample };
  }

  private async fetchTeam(teamId: string): Promise<Team> {
    const team = await this.teamRepository.findById(teamId);
    if (!team) {
      throw new ServiceError("NOT_FOUND", "Team not found.");
    }
    return team;
  }
}
