import { describe, expect, test } from "bun:test";
import { buildServices } from "../../testing/buildServices.ts";

const PACIFIC = "America/Los_Angeles";
const EASTERN = "America/New_York";

const teamAt = async (now: Date, timeZone = PACIFIC) => {
  const services = buildServices(now);
  const team = await services.teamService.create("user_a", {
    name: "",
    timeZone,
  });
  return { ...services, team };
};

const wallClock = (instant: Date, timeZone: string) =>
  instant.toLocaleString("en-US", {
    timeZone,
    weekday: "short",
    hour: "numeric",
    minute: "2-digit",
  });

const firstSampleGameStart = async (now: Date, timeZone = PACIFIC) => {
  const { scheduleService, team } = await teamAt(now, timeZone);
  await scheduleService.loadSample(team.id);
  const { games } = await scheduleService.list(team.id);
  return games[0]?.startsAt;
};

describe("ScheduleService.loadSample: the first game", () => {
  test("is the coming Monday at 8:05 PM in the team's time zone", async () => {
    const thursday = new Date("2026-12-10T18:00:00Z");

    const startsAt = await firstSampleGameStart(thursday);

    expect(startsAt).toEqual(new Date("2026-12-15T04:05:00Z")); // Mon Dec 14, 8:05 PM PST
  });

  test("is tonight when it's Monday before 8:05 PM there, though already Tuesday in UTC", async () => {
    const mondayEvening = new Date("2026-12-15T03:00:00Z"); // Mon 7:00 PM PST

    const startsAt = await firstSampleGameStart(mondayEvening);

    expect(startsAt).toEqual(new Date("2026-12-15T04:05:00Z"));
  });

  test("is next week once Monday's 8:05 PM has passed", async () => {
    const mondayLate = new Date("2026-12-15T05:00:00Z"); // Mon 9:00 PM PST

    const startsAt = await firstSampleGameStart(mondayLate);

    expect(startsAt).toEqual(new Date("2026-12-22T04:05:00Z"));
  });

  test("follows the team's own time zone", async () => {
    const thursday = new Date("2026-12-10T18:00:00Z");

    const startsAt = await firstSampleGameStart(thursday, EASTERN);

    expect(startsAt).toEqual(new Date("2026-12-15T01:05:00Z")); // Mon Dec 14, 8:05 PM EST
  });
});

describe("ScheduleService.loadSample: the season", () => {
  test("is eight upcoming Monday games in the league's slots, across a DST change", async () => {
    const now = new Date("2027-02-25T18:00:00Z"); // DST starts Mar 14, 2027
    const { scheduleService, team } = await teamAt(now);

    await scheduleService.loadSample(team.id);

    const { games } = await scheduleService.list(team.id);
    expect(games).toHaveLength(8);
    expect(games.every((game) => game.startsAt > now)).toBe(true);
    expect(games.map((game) => wallClock(game.startsAt, PACIFIC))).toEqual([
      "Mon 8:05 PM",
      "Mon 6:15 PM",
      "Mon 9:00 PM",
      "Mon 7:10 PM",
      "Mon 8:05 PM",
      "Mon 6:15 PM",
      "Mon 9:00 PM",
      "Mon 7:10 PM",
    ]);
  });

  test("loading twice adds only the missing games and keeps hand-added ones", async () => {
    const { scheduleService, team } = await teamAt(
      new Date("2026-12-10T18:00:00Z"),
    );
    await scheduleService.addGame(team.id, {
      date: "2026-12-12",
      time: "19:10",
      opponent: "Scrimmage",
    });
    await scheduleService.loadSample(team.id);
    const { games } = await scheduleService.list(team.id);
    await scheduleService.removeGame(team.id, games[1].id);

    await scheduleService.loadSample(team.id);
    await scheduleService.loadSample(team.id);

    const schedule = await scheduleService.list(team.id);
    expect(schedule.games).toHaveLength(9);
    expect(schedule.games[0].opponent).toBe("Scrimmage");
    expect(schedule.isSampleLoaded).toBe(true);
  });
});

describe("ScheduleService.addGame", () => {
  test("stores the date and slot as an instant in the team's time zone", async () => {
    const { scheduleService, team } = await teamAt(
      new Date("2026-12-10T18:00:00Z"),
    );

    const game = await scheduleService.addGame(team.id, {
      date: "2026-12-21",
      time: "18:15",
      opponent: "Sin Bin",
    });

    expect(game.startsAt).toEqual(new Date("2026-12-22T02:15:00Z"));
  });

  test("accepts a game that has already been played", async () => {
    const { scheduleService, team } = await teamAt(
      new Date("2026-12-10T18:00:00Z"),
    );

    const game = await scheduleService.addGame(team.id, {
      date: "2026-11-30",
      time: "20:05",
      opponent: "Pylon Kings",
    });

    expect(game.startsAt < new Date("2026-12-10T18:00:00Z")).toBe(true);
  });

  test("a second game at the same date and time is a conflict", async () => {
    const { scheduleService, team } = await teamAt(
      new Date("2026-12-10T18:00:00Z"),
    );
    await scheduleService.addGame(team.id, {
      date: "2026-12-21",
      time: "18:15",
      opponent: "Sin Bin",
    });

    const result = scheduleService.addGame(team.id, {
      date: "2026-12-21",
      time: "18:15",
      opponent: "Pylon Kings",
    });

    await expect(result).rejects.toMatchObject({ code: "CONFLICT" });
  });
});

describe("ScheduleService team scoping", () => {
  const twoTeams = async () => {
    const services = buildServices(new Date("2026-12-10T18:00:00Z"));
    const teamA = await services.teamService.create("user_a", {
      name: "A",
      timeZone: PACIFIC,
    });
    const teamB = await services.teamService.create("user_b", {
      name: "B",
      timeZone: PACIFIC,
    });
    return { ...services, teamA, teamB };
  };

  test("one captain's schedule doesn't include another team's games", async () => {
    const { scheduleService, teamA, teamB } = await twoTeams();
    await scheduleService.loadSample(teamA.id);

    const schedule = await scheduleService.list(teamB.id);

    expect(schedule.games).toEqual([]);
    expect(schedule.isSampleLoaded).toBe(false);
  });

  test("one captain can't remove another team's game", async () => {
    const { scheduleService, teamA, teamB } = await twoTeams();
    const game = await scheduleService.addGame(teamA.id, {
      date: "2026-12-21",
      time: "18:15",
      opponent: "Sin Bin",
    });

    const result = scheduleService.removeGame(teamB.id, game.id);

    await expect(result).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect((await scheduleService.list(teamA.id)).games).toHaveLength(1);
  });
});
