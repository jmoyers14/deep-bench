import { describe, expect, test } from "bun:test";
import { appRouter } from "../router.ts";
import { buildServices } from "../testing/buildServices.ts";
import { silentLogger } from "../testing/silentLogger.ts";
import { createCallerFactory } from "../trpc.ts";

describe("game results over tRPC", () => {
  test("a captain sets and clears a result, and another captain can do neither", async () => {
    const { services, repositories } = buildServices(
      new Date("2026-12-10T18:00:00Z"),
    );
    const callerFor = (userId: string) =>
      createCallerFactory(appRouter)({
        auth: { userId },
        log: silentLogger,
        services,
      });
    const captainA = callerFor("user_a");
    const captainB = callerFor("user_b");
    const newTeam = { name: "", timeZone: "America/Los_Angeles" };
    const teamA = await captainA.team.create(newTeam);
    await captainB.team.create(newTeam);
    const { id: gameId } = await repositories.gameRepository.create(teamA.id, {
      startsAt: new Date("2026-12-08T04:05:00Z"),
      opponent: "Sin Bin",
      rink: "",
    });
    const result = { outcome: "win", ourScore: 5, theirScore: 3 } as const;

    await expect(
      captainB.games.setResult({ gameId, ...result }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    await captainA.games.setResult({ gameId, ...result });
    await expect(captainB.games.clearResult({ gameId })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });

    const saved = await captainA.games.dashboard();
    expect(saved.record).toEqual({ wins: 1, losses: 0, ties: 0 });
    expect(saved.pastGames).toEqual([
      {
        game: {
          id: gameId,
          startsAt: "2026-12-08T04:05:00.000Z",
          opponent: "Sin Bin",
          rink: "",
        },
        result: { ...result, evidence: { source: "manual" } },
      },
    ]);

    await captainA.games.clearResult({ gameId });
    const cleared = await captainA.games.dashboard();
    expect(cleared.pastGames[0].result).toBeNull();
  });
});
