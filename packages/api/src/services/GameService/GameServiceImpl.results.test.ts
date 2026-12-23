import { describe, expect, test } from "bun:test";
import { buildServices } from "../../testing/buildServices.ts";

const PACIFIC = "America/Los_Angeles";
const PUCK_DROP = new Date("2026-12-15T04:05:00Z"); // Mon Dec 14, 8:05 PM PST
const MINUTE = 60_000;
const minutesAfterPuckDrop = (minutes: number) =>
  new Date(PUCK_DROP.getTime() + minutes * MINUTE);

/** A team with one game at PUCK_DROP and one a week later, and a clock the test moves. */
const setUp = async (startingAt = minutesAfterPuckDrop(90)) => {
  let now = startingAt;
  const services = buildServices(() => now);
  const team = await services.teamService.create("captain_a", {
    name: "District 5",
    timeZone: PACIFIC,
  });
  const gameAt = (startsAt: Date, opponent: string) =>
    services.repositories.gameRepository.create(team.id, {
      startsAt,
      opponent,
      rink: "",
    });
  const game = await gameAt(PUCK_DROP, "Sin Bin");
  const nextGame = await gameAt(
    new Date("2026-12-22T04:05:00Z"),
    "Pylon Kings",
  );
  return {
    ...services,
    team,
    game,
    nextGame,
    gameAt,
    setNow: (instant: Date) => {
      now = instant;
    },
  };
};

const win = (ourScore: number | null, theirScore: number | null) => ({
  outcome: "win" as const,
  ourScore,
  theirScore,
  source: "manual" as const,
});

describe("GameService.setResult", () => {
  test("saves the captain's result on a played game, marked as set by hand", async () => {
    const { gameService, team, game } = await setUp();

    await gameService.setResult(team.id, { gameId: game.id, ...win(5, 3) });

    const { pastGames } = await gameService.fetchDashboard(team.id);
    expect(pastGames).toMatchObject([
      {
        game: { id: game.id, opponent: "Sin Bin" },
        result: {
          outcome: "win",
          ourScore: 5,
          theirScore: 3,
          evidence: { source: "manual" },
        },
      },
    ]);
  });

  test("a result needs no score", async () => {
    const { gameService, team, game } = await setUp();

    await gameService.setResult(team.id, {
      gameId: game.id,
      ...win(null, null),
    });

    const { pastGames } = await gameService.fetchDashboard(team.id);
    expect(pastGames[0].result).toMatchObject({
      outcome: "win",
      ourScore: null,
      theirScore: null,
    });
  });

  test("the captain can replace a saved result with a different one", async () => {
    const { gameService, team, game } = await setUp();
    await gameService.setResult(team.id, { gameId: game.id, ...win(5, 3) });

    await gameService.setResult(team.id, {
      gameId: game.id,
      outcome: "loss",
      ourScore: 2,
      theirScore: 6,
      source: "manual",
    });

    const { pastGames, record } = await gameService.fetchDashboard(team.id);
    expect(pastGames[0].result).toMatchObject({
      outcome: "loss",
      ourScore: 2,
      theirScore: 6,
    });
    expect(record).toEqual({ wins: 0, losses: 1, ties: 0 });
  });

  test("a game that hasn't started can't have a result; from puck drop it can", async () => {
    const { gameService, team, game, setNow } = await setUp(
      minutesAfterPuckDrop(-1),
    );
    const save = () =>
      gameService.setResult(team.id, { gameId: game.id, ...win(5, 3) });

    await expect(save()).rejects.toMatchObject({ code: "BAD_REQUEST" });
    setNow(PUCK_DROP);
    await save();

    const { record } = await gameService.fetchDashboard(team.id);
    expect(record.wins).toBe(1);
  });

  test.each([
    ["a win with the lower score", "win", 3, 5],
    ["a win with equal scores", "win", 4, 4],
    ["a loss with the higher score", "loss", 5, 3],
    ["a tie with unequal scores", "tie", 5, 3],
    ["only one score", "win", 5, null],
    ["a negative score", "win", 5, -1],
    ["a fraction", "win", 5.5, 3],
    ["an absurd score", "win", 1_000, 3],
  ] as const)(
    "refuses %s, and saves nothing",
    async (_case, outcome, ourScore, theirScore) => {
      const { gameService, team, game } = await setUp();

      const result = gameService.setResult(team.id, {
        gameId: game.id,
        outcome,
        ourScore,
        theirScore,
        source: "manual",
      });

      await expect(result).rejects.toMatchObject({ code: "BAD_REQUEST" });
      const { pastGames } = await gameService.fetchDashboard(team.id);
      expect(pastGames[0].result).toBeNull();
    },
  );
});

describe("GameService.clearResult", () => {
  test("takes the result off the game and out of the record", async () => {
    const { gameService, team, game } = await setUp();
    await gameService.setResult(team.id, { gameId: game.id, ...win(5, 3) });

    await gameService.clearResult(team.id, game.id);

    const { pastGames, record } = await gameService.fetchDashboard(team.id);
    expect(pastGames).toMatchObject([{ result: null }]);
    expect(record).toEqual({ wins: 0, losses: 0, ties: 0 });
  });
});

describe("GameService.fetchDashboard: results", () => {
  test("the record counts wins, losses and ties, and skips games with no result", async () => {
    const { gameService, team, game, gameAt } = await setUp();
    const played = [
      ["win", 4, 2],
      ["win", null, null],
      ["loss", 1, 7],
      ["tie", 3, 3],
    ] as const;
    for (const [index, [outcome, ourScore, theirScore]] of played.entries()) {
      const { id } = await gameAt(
        new Date(Date.UTC(2026, 10, 3 + index * 7, 4, 5)),
        "Biscuit Bandits",
      );
      await gameService.setResult(team.id, {
        gameId: id,
        outcome,
        ourScore,
        theirScore,
        source: "manual",
      });
    }

    const { record, pastGames } = await gameService.fetchDashboard(team.id);

    expect(record).toEqual({ wins: 2, losses: 1, ties: 1 });
    expect(pastGames).toHaveLength(5);
    expect(pastGames[0]).toMatchObject({ game: { id: game.id }, result: null });
  });

  test("past games come most recent first, without the games still to play", async () => {
    const { gameService, team, game, nextGame, gameAt } = await setUp();
    const older = await gameAt(new Date("2026-12-08T04:05:00Z"), "Pylon Kings");

    const { pastGames } = await gameService.fetchDashboard(team.id);

    const ids = pastGames.map((past) => past.game.id);
    expect(ids).toEqual([game.id, older.id]);
    expect(ids).not.toContain(nextGame.id);
  });
});

describe("GameService: when a game moves from the schedule to past games", () => {
  const placesOf = async ({
    gameService,
    team,
    game,
  }: Awaited<ReturnType<typeof setUp>>) => {
    const { games, pastGames } = await gameService.fetchDashboard(team.id);
    return {
      isUpcoming: games.some((entry) => entry.game.id === game.id),
      isPast: pastGames.some((past) => past.game.id === game.id),
    };
  };

  test("with no result, it moves an hour after puck drop", async () => {
    const context = await setUp(minutesAfterPuckDrop(59));

    expect(await placesOf(context)).toEqual({
      isUpcoming: true,
      isPast: false,
    });
    context.setNow(minutesAfterPuckDrop(60));
    expect(await placesOf(context)).toEqual({
      isUpcoming: false,
      isPast: true,
    });
  });

  test("within the hour, saving its result moves it at once, and clearing moves it back", async () => {
    const context = await setUp(minutesAfterPuckDrop(45));
    const { gameService, team, game } = context;

    await gameService.setResult(team.id, { gameId: game.id, ...win(5, 3) });
    expect(await placesOf(context)).toEqual({
      isUpcoming: false,
      isPast: true,
    });

    await gameService.clearResult(team.id, game.id);
    expect(await placesOf(context)).toEqual({
      isUpcoming: true,
      isPast: false,
    });
  });
});

describe("GameService results: team scoping", () => {
  test("another captain can't see, set or clear a team's result", async () => {
    const { gameService, teamService, team, game } = await setUp();
    const teamB = await teamService.create("captain_b", {
      name: "Other Team",
      timeZone: PACIFIC,
    });
    await gameService.setResult(team.id, { gameId: game.id, ...win(5, 3) });

    const setting = () =>
      gameService.setResult(teamB.id, { gameId: game.id, ...win(9, 0) });
    const clearing = () => gameService.clearResult(teamB.id, game.id);

    await expect(setting()).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(clearing()).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await gameService.fetchDashboard(teamB.id)).toMatchObject({
      record: { wins: 0, losses: 0, ties: 0 },
      pastGames: [],
    });
    const { pastGames } = await gameService.fetchDashboard(team.id);
    expect(pastGames[0].result).toMatchObject({ ourScore: 5, theirScore: 3 });
  });
});
