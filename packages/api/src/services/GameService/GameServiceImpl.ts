import { inject, injectable } from "tsyringe";
import { DuplicateKeyError } from "../../data-access/errors.ts";
import type {
  Availability,
  AvailabilityRepository,
} from "../../data-access/repositories/AvailabilityRepository/AvailabilityRepository.ts";
import type {
  Game,
  GameRecord,
  GameRepository,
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
import { upcomingGamesVs } from "../opponentGames.ts";
import { reviewReasonFor } from "../reviewReason.ts";
import type {
  Dashboard,
  Evidence,
  GameCounts,
  GameDashboard,
  GameDraft,
  GameService,
  PlayerAvailability,
  PlayerStatus,
  Readiness,
  ReviewItem,
  Schedule,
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
    const cutoff = now.getTime() - GAME_DAY_GRACE_MS;
    const gameDay = schedule.filter((game) => game.startsAt.getTime() > cutoff);
    const repliesByGame = this.groupRepliesByGame(
      gameDay,
      availability,
      reviewMessages,
    );
    const evidenceBodies = await this.fetchEvidenceBodies(teamId, availability);

    const games = gameDay.map((game): GameDashboard => {
      const replies = repliesByGame.get(game.id) as GameReplies;
      const rows = this.buildPlayerRows(players, replies, evidenceBodies);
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
        suggestedGameId: this.suggestedGameFor(message, gameDay),
        opponentGameCount: message.opponent
          ? upcomingGamesVs(schedule, message.opponent, now).length
          : 0,
      }),
    );
    return { reviewItems, games };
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
      const gameId = this.suggestedGameFor(message, games);
      repliesByGame.get(gameId ?? "")?.reviewMessages.push(message);
    }
    return repliesByGame;
  }

  // A text with no game, or one for a game no longer on game day, is offered
  // for the next game: the one the 7-day default would have picked. One
  // swearing off a team is about no single game, so it's a reply to none.
  private suggestedGameFor(message: Message, gameDay: Game[]): string | null {
    if (message.classification?.intent === "opponent_out") {
      return null;
    }
    const isOnGameDay = gameDay.some((game) => game.id === message.gameId);
    return isOnGameDay ? message.gameId : (gameDay[0]?.id ?? null);
  }

  private async fetchEvidenceBodies(
    teamId: string,
    availability: Availability[],
  ): Promise<Map<string, string>> {
    const messageIds = new Set(
      availability.flatMap((row) => (row.messageId ? [row.messageId] : [])),
    );
    if (messageIds.size === 0) {
      return new Map();
    }
    const messages = await this.messageRepository.listForTeam(teamId);
    return new Map(
      messages
        .filter((message) => messageIds.has(message.id))
        .map((message) => [message.id, message.body]),
    );
  }

  private buildPlayerRows(
    players: Player[],
    replies: GameReplies,
    evidenceBodies: Map<string, string>,
  ): PlayerAvailability[] {
    const rows = players.map(({ id, name, position }) => {
      const row = replies.availability.get(id);
      return {
        player: { id, name, position },
        status: row?.status ?? ("no_response" as const),
        evidence: row ? this.evidenceFor(row, evidenceBodies) : null,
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
    evidenceBodies: Map<string, string>,
  ): Evidence {
    if (row.source === "sms") {
      return {
        source: "sms",
        body: (row.messageId && evidenceBodies.get(row.messageId)) || "",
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
      suggestedGameId,
      opponentGameCount,
    }: {
      players: Player[];
      suggestedGameId: string | null;
      opponentGameCount: number;
    },
  ): ReviewItem {
    const sender = players.find((player) => player.id === message.playerId);
    return {
      messageId: message.id,
      suggestedGameId,
      playerId: message.playerId,
      senderName: sender?.name ?? null,
      from: message.from,
      body: message.body,
      reason: reviewReasonFor(message),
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
    const dayOf = (game: GameRecord) =>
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
