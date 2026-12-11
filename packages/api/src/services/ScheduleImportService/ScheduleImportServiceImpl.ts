import { inject, injectable } from "tsyringe";
import type {
  Game,
  GameRepository,
} from "../../data-access/repositories/GameRepository/GameRepository.ts";
import type {
  Team,
  TeamRepository,
} from "../../data-access/repositories/TeamRepository/TeamRepository.ts";
import {
  GAME_REPOSITORY_TOKEN,
  TEAM_REPOSITORY_TOKEN,
} from "../../data-access/tokens.ts";
import type {
  LlmClient,
  ScheduleRow,
} from "../../integrations/llm/LlmClient.ts";
import { LLM_CLIENT_TOKEN } from "../../integrations/tokens.ts";
import { LOGGER_TOKEN, type Logger } from "../../logging/Logger.ts";
import { CLOCK_TOKEN, type Clock } from "../../time/Clock.ts";
import {
  calendarDateFromWritten,
  wallTimeFromWritten,
} from "../../time/writtenDateTime.ts";
import {
  type CalendarDate,
  calendarDateIn,
  instantAt,
} from "../../time/zonedTime.ts";
import { ServiceError } from "../errors.ts";
import type {
  ImportedGame,
  ImportPreview,
  ScheduleImportService,
  SkipReason,
} from "./ScheduleImportService.ts";

/** What code decided about one row, before duplicates are checked. */
type RowVerdict =
  | { kind: "other_team" }
  | { kind: "skipped"; reason: SkipReason }
  | { kind: "game"; game: ImportedGame; startsAt: Date };

const OTHER_TEAM: RowVerdict = { kind: "other_team" };
const skip = (reason: SkipReason): RowVerdict => ({ kind: "skipped", reason });

const normalizedName = (name: string) =>
  name.trim().replace(/\s+/g, " ").toLowerCase();

@injectable()
export class ScheduleImportServiceImpl implements ScheduleImportService {
  constructor(
    @inject(LLM_CLIENT_TOKEN)
    private readonly llmClient: LlmClient,
    @inject(TEAM_REPOSITORY_TOKEN)
    private readonly teamRepository: TeamRepository,
    @inject(GAME_REPOSITORY_TOKEN)
    private readonly gameRepository: GameRepository,
    @inject(CLOCK_TOKEN)
    private readonly clock: Clock,
    @inject(LOGGER_TOKEN)
    private readonly logger: Logger,
  ) {}

  async preview(teamId: string, pastedText: string): Promise<ImportPreview> {
    if (pastedText.trim() === "") {
      throw new ServiceError("BAD_REQUEST", "Paste the schedule first.");
    }
    const team = await this.fetchTeam(teamId);
    if (team.name.trim() === "") {
      throw new ServiceError(
        "BAD_REQUEST",
        "Name your team first, so the import can find its games.",
      );
    }
    const rows = await this.extractRows(pastedText);
    const games = await this.gameRepository.list(teamId);
    return this.buildPreview(rows, team, games);
  }

  private async fetchTeam(teamId: string): Promise<Team> {
    const team = await this.teamRepository.findById(teamId);
    if (!team) {
      throw new ServiceError("NOT_FOUND", "Team not found.");
    }
    return team;
  }

  private async extractRows(pastedText: string): Promise<ScheduleRow[]> {
    try {
      return await this.llmClient.extractSchedule(pastedText);
    } catch (error) {
      // Nothing is saved yet, so the captain can simply try again.
      this.logger.error({ err: error }, "schedule extraction failed");
      throw new ServiceError(
        "BAD_REQUEST",
        "Couldn't read that schedule. Try again, or paste a smaller part of it.",
      );
    }
  }

  private buildPreview(
    rows: ScheduleRow[],
    team: Team,
    existing: Game[],
  ): ImportPreview {
    const today = calendarDateIn(this.clock.now(), team.timeZone);
    const scheduled = new Set(existing.map((game) => game.startsAt.getTime()));
    const found = new Set<number>();
    const preview: ImportPreview = {
      games: [],
      skipped: [],
      otherTeamsRowCount: 0,
      otherTeamNames: this.otherTeamNames(rows, team.name),
    };
    for (const row of rows) {
      const verdict = this.judge(row, team, today);
      if (verdict.kind === "other_team") {
        preview.otherTeamsRowCount += 1;
        continue;
      }
      if (verdict.kind === "skipped") {
        preview.skipped.push({ line: row.line, reason: verdict.reason });
        continue;
      }
      const startsAt = verdict.startsAt.getTime();
      if (scheduled.has(startsAt) || found.has(startsAt)) {
        const reason = scheduled.has(startsAt)
          ? "already_scheduled"
          : "listed_twice";
        preview.skipped.push({ line: row.line, reason });
        continue;
      }
      found.add(startsAt);
      preview.games.push(verdict.game);
    }
    return preview;
  }

  private judge(row: ScheduleRow, team: Team, today: CalendarDate): RowVerdict {
    const isOurs = (name: string | null) =>
      name !== null && normalizedName(name) === normalizedName(team.name);
    const isOurRow = isOurs(row.homeTeam) || isOurs(row.awayTeam);
    const namesATeam = row.homeTeam !== null || row.awayTeam !== null;

    if (row.kind === "bye") {
      return isOurRow ? skip("bye") : OTHER_TEAM;
    }
    if (row.kind === "other") {
      return namesATeam && !isOurRow ? OTHER_TEAM : skip("not_a_game");
    }
    if (!isOurRow) {
      return OTHER_TEAM;
    }
    const opponent = isOurs(row.homeTeam) ? row.awayTeam : row.homeTeam;
    if (opponent === null || opponent.trim() === "" || isOurs(opponent)) {
      return skip("missing_opponent");
    }
    const date = row.date && calendarDateFromWritten(row.date, today);
    if (!date) {
      return skip("unreadable_date");
    }
    const time = row.time && wallTimeFromWritten(row.time);
    if (!time) {
      return skip("unreadable_time");
    }
    return {
      kind: "game",
      game: {
        date,
        time,
        opponent: opponent.trim(),
        rink: row.rink?.trim() ?? "",
      },
      startsAt: instantAt(date, time, team.timeZone),
    };
  }

  private otherTeamNames(rows: ScheduleRow[], teamName: string): string[] {
    const ours = normalizedName(teamName);
    const names = rows
      .filter((row) => row.kind === "game")
      .flatMap((row) => [row.homeTeam, row.awayTeam])
      .filter((name): name is string => name !== null)
      .map((name) => name.trim().replace(/\s+/g, " "))
      .filter((name) => name !== "" && normalizedName(name) !== ours);
    return [...new Set(names)].sort();
  }
}
