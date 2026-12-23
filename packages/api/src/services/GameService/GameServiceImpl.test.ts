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
  const { gameService, team } = await teamAt(now, timeZone);
  await gameService.loadSample(team.id);
  const { games } = await gameService.list(team.id);
  return games.find((game) => game.startsAt > now)?.startsAt;
};

describe("GameService.loadSample: the first game", () => {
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

describe("GameService.loadSample: the season", () => {
  test("is eight upcoming Monday games in the league's slots, across a DST change", async () => {
    const now = new Date("2027-02-25T18:00:00Z"); // DST starts Mar 14, 2027
    const { gameService, team } = await teamAt(now);

    await gameService.loadSample(team.id);

    const { games } = await gameService.list(team.id);
    const upcoming = games.filter((game) => game.startsAt > now);
    expect(games).toHaveLength(10);
    expect(upcoming).toHaveLength(8);
    expect(upcoming.map((game) => wallClock(game.startsAt, PACIFIC))).toEqual([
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
    const { gameService, team } = await teamAt(
      new Date("2026-12-10T18:00:00Z"),
    );
    await gameService.create(team.id, {
      date: "2026-12-12",
      time: "19:10",
      opponent: "Scrimmage",
    });
    await gameService.loadSample(team.id);
    const { games } = await gameService.list(team.id);
    await gameService.remove(team.id, games[1].id);

    await gameService.loadSample(team.id);
    await gameService.loadSample(team.id);

    const schedule = await gameService.list(team.id);
    expect(schedule.games).toHaveLength(11);
    expect(schedule.games.some((game) => game.opponent === "Scrimmage")).toBe(
      true,
    );
    expect(schedule.isSampleLoaded).toBe(true);
  });
});

describe("GameService.loadSample: the games already played", () => {
  const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

  const loadedAt = async (now: Date) => {
    const { gameService, team } = await teamAt(now);
    await gameService.loadSample(team.id);
    const [{ games }, dashboard] = await Promise.all([
      gameService.list(team.id),
      gameService.fetchDashboard(team.id),
    ]);
    return { games, dashboard };
  };

  test("are two Mondays: the older with a score, the latest waiting for one", async () => {
    const { dashboard } = await loadedAt(new Date("2026-12-10T18:00:00Z"));

    expect(dashboard.pastGames).toMatchObject([
      {
        game: {
          startsAt: new Date("2026-12-08T04:05:00Z"), // Mon Dec 7, 8:05 PM
          opponent: "Sin Bin",
        },
        result: null,
      },
      {
        game: { startsAt: new Date("2026-12-01T03:10:00Z") }, // Mon Nov 30, 7:10 PM
        result: { outcome: "win", evidence: { source: "manual" } },
      },
    ]);
    expect(dashboard.record).toEqual({ wins: 1, losses: 0, ties: 0 });
    expect(dashboard.games).toHaveLength(8);
  });

  test.each([
    ["Monday just before 8:05 PM", "2026-12-15T04:04:59Z"],
    ["Monday at 8:05 PM exactly", "2026-12-15T04:05:00Z"],
    ["Monday just after 8:05 PM", "2026-12-15T04:05:01Z"],
    ["Monday at 11:59 PM", "2026-12-15T07:59:00Z"],
    ["Tuesday morning", "2026-12-15T17:00:00Z"],
  ])(
    "loaded on %s, the latest has started and is within the last 7 days",
    async (_when, instant) => {
      const now = new Date(instant);

      const { games } = await loadedAt(now);

      const latest = games.filter((game) => game.startsAt <= now).at(-1);
      const next = games.find((game) => game.startsAt > now);
      expect(latest?.result).toBeNull();
      const latestMs = latest?.startsAt.getTime() ?? 0;
      expect(now.getTime() - latestMs).toBeLessThanOrEqual(WEEK_MS);
      expect((next?.startsAt.getTime() ?? 0) - latestMs).toBe(WEEK_MS);
    },
  );

  test("a team that loaded the sample before these games existed is offered it again", async () => {
    const { gameService, team } = await teamAt(
      new Date("2026-12-10T18:00:00Z"),
    );
    await gameService.loadSample(team.id);
    const { games } = await gameService.list(team.id);
    for (const played of games.slice(0, 2)) {
      await gameService.remove(team.id, played.id);
    }

    const before = await gameService.list(team.id);
    await gameService.loadSample(team.id);

    expect(before.isSampleLoaded).toBe(false);
    const after = await gameService.list(team.id);
    expect(after).toMatchObject({ isSampleLoaded: true });
    expect(after.games).toHaveLength(10);
  });
});

describe("GameService.loadSample: reloading later", () => {
  test("after game 1 starts, loading again never puts two games on one night", async () => {
    let now = new Date("2026-12-15T03:00:00Z"); // Mon Dec 14, 7:00 PM PST
    const services = buildServices(() => now);
    const team = await services.teamService.create("user_a", {
      name: "",
      timeZone: PACIFIC,
    });
    await services.gameService.loadSample(team.id);
    now = new Date("2026-12-15T05:00:00Z"); // 9:00 PM, game 1 has started

    await services.gameService.loadSample(team.id);

    const { games } = await services.gameService.list(team.id);
    const nights = games.map((game) =>
      game.startsAt.toLocaleDateString("en-US", { timeZone: PACIFIC }),
    );
    expect(new Set(nights).size).toBe(nights.length);
  });
});

describe("GameService.create", () => {
  test("stores the date and slot as an instant in the team's time zone", async () => {
    const { gameService, team } = await teamAt(
      new Date("2026-12-10T18:00:00Z"),
    );

    const game = await gameService.create(team.id, {
      date: "2026-12-21",
      time: "18:15",
      opponent: "Sin Bin",
    });

    expect(game.startsAt).toEqual(new Date("2026-12-22T02:15:00Z"));
  });

  test("accepts a game that has already been played", async () => {
    const { gameService, team } = await teamAt(
      new Date("2026-12-10T18:00:00Z"),
    );

    const game = await gameService.create(team.id, {
      date: "2026-11-30",
      time: "20:05",
      opponent: "Pylon Kings",
    });

    expect(game.startsAt < new Date("2026-12-10T18:00:00Z")).toBe(true);
  });

  test("a second game at the same date and time is a conflict", async () => {
    const { gameService, team } = await teamAt(
      new Date("2026-12-10T18:00:00Z"),
    );
    await gameService.create(team.id, {
      date: "2026-12-21",
      time: "18:15",
      opponent: "Sin Bin",
    });

    const result = gameService.create(team.id, {
      date: "2026-12-21",
      time: "18:15",
      opponent: "Pylon Kings",
    });

    await expect(result).rejects.toMatchObject({ code: "CONFLICT" });
  });
});

describe("GameService team scoping", () => {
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
    const { gameService, teamA, teamB } = await twoTeams();
    await gameService.loadSample(teamA.id);

    const schedule = await gameService.list(teamB.id);

    expect(schedule.games).toEqual([]);
    expect(schedule.isSampleLoaded).toBe(false);
  });

  test("one captain can't remove another team's game", async () => {
    const { gameService, teamA, teamB } = await twoTeams();
    const game = await gameService.create(teamA.id, {
      date: "2026-12-21",
      time: "18:15",
      opponent: "Sin Bin",
    });

    const result = gameService.remove(teamB.id, game.id);

    await expect(result).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect((await gameService.list(teamA.id)).games).toHaveLength(1);
  });
});
