import { describe, expect, test } from "bun:test";
import { appRouter } from "../router.ts";
import { buildServices } from "../testing/buildServices.ts";
import { silentLogger } from "../testing/silentLogger.ts";
import { createCallerFactory } from "../trpc.ts";

const PACIFIC = "America/Los_Angeles";

/** Two signed-in captains with the sample team and schedule, sharing one store. */
const twoCaptains = async () => {
  const services = buildServices();
  const callerFor = (userId: string) =>
    createCallerFactory(appRouter)({
      auth: { userId },
      log: silentLogger,
      services,
    });
  const captainA = callerFor("user_a");
  const captainB = callerFor("user_b");
  for (const captain of [captainA, captainB]) {
    await captain.team.create({ name: "", timeZone: PACIFIC });
    await captain.team.loadSample();
    await captain.games.loadSample();
  }
  return { captainA, captainB };
};

describe("game day routes", () => {
  test("a captain's Reset clears only their own team's thread and statuses", async () => {
    const { captainA, captainB } = await twoCaptains();
    for (const captain of [captainA, captainB]) {
      const {
        games: [{ game, players }],
      } = await captain.games.dashboard();
      await captain.availability.set({
        gameId: game.id,
        playerId: players[0].player.id,
        status: "in",
      });
      await captain.demoPhone.send({ senderId: "unknown", body: "hello?" });
    }

    await captainB.demoPhone.reset();

    expect(await captainB.demoPhone.thread()).toEqual([]);
    expect((await captainB.games.dashboard()).games[0].readiness).toEqual({
      state: "no_replies",
    });
    expect(await captainA.demoPhone.thread()).toHaveLength(1);
    const dashboardA = await captainA.games.dashboard();
    expect(dashboardA.games[0].counts.goaliesIn).toBe(1);
    expect(dashboardA.reviewItems).toHaveLength(1);
  });

  test("a captain's dashboard shows only their own games", async () => {
    const { captainA, captainB } = await twoCaptains();

    const [dashboardA, dashboardB] = await Promise.all([
      captainA.games.dashboard(),
      captainB.games.dashboard(),
    ]);

    const idsA = new Set(dashboardA.games.map(({ game }) => game.id));
    expect(dashboardB.games).toHaveLength(8);
    expect(dashboardB.games.some(({ game }) => idsA.has(game.id))).toBe(false);
  });
});
