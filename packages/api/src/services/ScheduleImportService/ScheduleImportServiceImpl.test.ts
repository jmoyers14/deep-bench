import { describe, expect, test } from "bun:test";
import type { ScheduleRow } from "../../integrations/llm/LlmClient.ts";
import { buildServices } from "../../testing/buildServices.ts";
import { FakeLlmClient } from "../../testing/FakeLlmClient.ts";

const PACIFIC = "America/Los_Angeles";
const EASTERN = "America/New_York";
const THURSDAY_DEC_10 = new Date("2026-12-10T18:00:00Z");
const PASTE = "(the pasted schedule)";

const game = (
  date: string,
  time: string,
  homeTeam: string,
  awayTeam: string,
): ScheduleRow => ({
  line: `${date}  ${time}  ${homeTeam}  ${awayTeam}  E Rink`,
  kind: "game",
  date,
  time,
  homeTeam,
  awayTeam,
  rink: "E Rink",
});

const bye = (team: string): ScheduleRow => ({
  line: `Bye ${team}`,
  kind: "bye",
  date: null,
  time: null,
  homeTeam: team,
  awayTeam: null,
  rink: null,
});

const note = (line: string): ScheduleRow => ({
  line,
  kind: "other",
  date: null,
  time: null,
  homeTeam: null,
  awayTeam: null,
  rink: null,
});

const importerFor = async ({
  rows,
  now = THURSDAY_DEC_10,
  teamName = "District 5",
  timeZone = PACIFIC,
}: {
  rows: ScheduleRow[];
  now?: Date;
  teamName?: string;
  timeZone?: string;
}) => {
  const llmClient = new FakeLlmClient();
  llmClient.scheduleRows = rows;
  const services = buildServices(now, { llmClient });
  const team = await services.teamService.create("user_a", {
    name: teamName,
    timeZone,
  });
  return { ...services, llmClient, team };
};

describe("ScheduleImportService.preview: dates", () => {
  test("a date without a year lands in the year that puts it closest to today", async () => {
    const { scheduleImportService, team } = await importerFor({
      rows: [
        game("Mon 11/2", "7:10 PM", "District 5", "Five Hole Society"),
        game("Mon 1/4", "9:00 PM", "Five Hole Society", "District 5"),
      ],
    });

    const preview = await scheduleImportService.preview(team.id, PASTE);

    expect(preview.games.map((g) => g.date)).toEqual([
      "2026-11-02",
      "2027-01-04",
    ]);
  });

  test("in January, a December date is last year's", async () => {
    const { scheduleImportService, team } = await importerFor({
      now: new Date("2027-01-06T18:00:00Z"),
      rows: [game("Mon 12/28", "6:15 PM", "District 5", "Sin Bin")],
    });

    const preview = await scheduleImportService.preview(team.id, PASTE);

    expect(preview.games[0].date).toBe("2026-12-28");
  });

  test("a written year is used as is", async () => {
    const { scheduleImportService, team } = await importerFor({
      rows: [
        game("Monday, December 7, 2026", "6:15 PM", "District 5", "Sin Bin"),
        game("1/11/2027", "19:10", "District 5", "Biscuit Bandits"),
      ],
    });

    const preview = await scheduleImportService.preview(team.id, PASTE);

    expect(preview.games.map((g) => [g.date, g.time])).toEqual([
      ["2026-12-07", "18:15"],
      ["2027-01-11", "19:10"],
    ]);
  });

  test("the time is read on the team's clock and stored as that instant", async () => {
    const { scheduleImportService, gameService, team } = await importerFor({
      timeZone: EASTERN,
      rows: [game("Mon 12/14", "8:05 PM", "District 5", "Pylon Kings")],
    });

    const preview = await scheduleImportService.preview(team.id, PASTE);
    await gameService.createMany(team.id, preview.games);

    const { games } = await gameService.list(team.id);
    expect(games[0].startsAt).toEqual(new Date("2026-12-15T01:05:00Z"));
  });

  test("rows whose date or time can't be read are reported, not guessed", async () => {
    const { scheduleImportService, team } = await importerFor({
      rows: [
        game("Mon 1/11", "TBD", "District 5", "Biscuit Bandits"),
        game("next Monday", "7:10 PM", "District 5", "Sin Bin"),
        game("2/30", "7:10 PM", "District 5", "Pylon Kings"),
        { ...game("", "", "District 5", "Wet Floor Signs"), date: null },
      ],
    });

    const preview = await scheduleImportService.preview(team.id, PASTE);

    expect(preview.games).toEqual([]);
    expect(preview.skipped.map((row) => row.reason)).toEqual([
      "unreadable_time",
      "unreadable_date",
      "unreadable_date",
      "unreadable_date",
    ]);
  });
});

describe("ScheduleImportService.preview: which rows are ours", () => {
  test("keeps only the team's games, matched case-insensitively, with the other team as opponent", async () => {
    const { scheduleImportService, team } = await importerFor({
      rows: [
        game("Mon 11/2", "6:15 PM", "Sin Bin", "Pylon Kings"),
        game("Mon 11/2", "7:10 PM", "district  5", "Five Hole Society"),
        game("Mon 11/9", "6:15 PM", "Wet Floor Signs", "DISTRICT 5"),
      ],
    });

    const preview = await scheduleImportService.preview(team.id, PASTE);

    expect(preview.games).toEqual([
      {
        date: "2026-11-02",
        time: "19:10",
        opponent: "Five Hole Society",
        rink: "E Rink",
      },
      {
        date: "2026-11-09",
        time: "18:15",
        opponent: "Wet Floor Signs",
        rink: "E Rink",
      },
    ]);
    expect(preview.otherTeamsRowCount).toBe(1);
    expect(preview.skipped).toEqual([]);
  });

  test("lists the other teams named, so a name that didn't match can be spotted", async () => {
    const { scheduleImportService, team } = await importerFor({
      teamName: "District Five",
      rows: [
        game("Mon 11/2", "6:15 PM", "Sin Bin", "Pylon Kings"),
        game("Mon 11/2", "7:10 PM", "District 5", "Sin Bin"),
      ],
    });

    const preview = await scheduleImportService.preview(team.id, PASTE);

    expect(preview.games).toEqual([]);
    expect(preview.otherTeamNames).toEqual([
      "District 5",
      "Pylon Kings",
      "Sin Bin",
    ]);
  });

  test("the team's bye is reported; other teams' byes are only counted", async () => {
    const { scheduleImportService, team } = await importerFor({
      rows: [bye("District 5"), bye("Sin Bin"), bye("Five Hole Society")],
    });

    const preview = await scheduleImportService.preview(team.id, PASTE);

    expect(preview.games).toEqual([]);
    expect(preview.skipped).toEqual([
      { line: "Bye District 5", reason: "bye" },
    ]);
    expect(preview.otherTeamsRowCount).toBe(2);
  });

  test("notes and the team's rained-out rows are reported as not a game", async () => {
    const rainedOut: ScheduleRow = {
      ...game("Mon 11/16", "6:15 PM", "District 5", "Sin Bin"),
      kind: "other",
    };
    const othersRainedOut: ScheduleRow = {
      ...game("Mon 11/16", "7:10 PM", "Pylon Kings", "Sin Bin"),
      kind: "other",
    };
    const rainoutNote = note(
      "Rained Out: Game rescheduled to Monday, December 7, 2026, 6:15 PM",
    );
    const { scheduleImportService, team } = await importerFor({
      rows: [rainedOut, rainoutNote, othersRainedOut],
    });

    const preview = await scheduleImportService.preview(team.id, PASTE);

    expect(preview.games).toEqual([]);
    expect(preview.skipped).toEqual([
      { line: rainedOut.line, reason: "not_a_game" },
      { line: rainoutNote.line, reason: "not_a_game" },
    ]);
    expect(preview.otherTeamsRowCount).toBe(1);
  });
});

describe("ScheduleImportService.preview: duplicates", () => {
  test("a game already on the schedule at that start time is skipped", async () => {
    const { scheduleImportService, gameService, team } = await importerFor({
      rows: [
        game("Mon 12/14", "8:05 PM", "District 5", "Pylon Kings"),
        game("Mon 12/21", "6:15 PM", "Sin Bin", "District 5"),
      ],
    });
    await gameService.create(team.id, {
      date: "2026-12-14",
      time: "20:05",
      opponent: "Pylon Kings",
    });

    const preview = await scheduleImportService.preview(team.id, PASTE);

    expect(preview.games.map((g) => g.date)).toEqual(["2026-12-21"]);
    expect(preview.skipped).toEqual([
      {
        line: "Mon 12/14  8:05 PM  District 5  Pylon Kings  E Rink",
        reason: "already_scheduled",
      },
    ]);
  });

  test("the same game listed twice in the paste is added once", async () => {
    const { scheduleImportService, team } = await importerFor({
      rows: [
        game("Mon 12/14", "8:05 PM", "District 5", "Pylon Kings"),
        game(
          "Monday, December 14, 2026",
          "8:05 PM",
          "Pylon Kings",
          "District 5",
        ),
      ],
    });

    const preview = await scheduleImportService.preview(team.id, PASTE);

    expect(preview.games).toHaveLength(1);
    expect(preview.skipped.map((row) => row.reason)).toEqual(["listed_twice"]);
  });
});

describe("ScheduleImportService.preview: saves nothing and fails safely", () => {
  test("previewing doesn't add games", async () => {
    const { scheduleImportService, gameService, team } = await importerFor({
      rows: [game("Mon 12/14", "8:05 PM", "District 5", "Pylon Kings")],
    });

    await scheduleImportService.preview(team.id, PASTE);

    expect((await gameService.list(team.id)).games).toEqual([]);
  });

  test("the pasted text goes to the model as is", async () => {
    const { scheduleImportService, llmClient, team } = await importerFor({
      rows: [],
    });

    await scheduleImportService.preview(team.id, "Week 1\nMon 9/14 ...");

    expect(llmClient.pastedTexts).toEqual(["Week 1\nMon 9/14 ..."]);
  });

  test("a failed model call is a bad request the captain can retry", async () => {
    const { scheduleImportService, llmClient, team } = await importerFor({
      rows: [],
    });
    llmClient.shouldFail = true;

    const result = scheduleImportService.preview(team.id, PASTE);

    await expect(result).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  test("an empty paste never reaches the model", async () => {
    const { scheduleImportService, llmClient, team } = await importerFor({
      rows: [],
    });

    const result = scheduleImportService.preview(team.id, "   \n ");

    await expect(result).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(llmClient.pastedTexts).toEqual([]);
  });

  test("a team without a name can't import, since no row could match it", async () => {
    const { scheduleImportService, llmClient, team } = await importerFor({
      teamName: "",
      rows: [],
    });

    const result = scheduleImportService.preview(team.id, PASTE);

    await expect(result).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(llmClient.pastedTexts).toEqual([]);
  });
});
