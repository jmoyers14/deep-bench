import { describe, expect, test } from "bun:test";
import { TRPCError } from "@trpc/server";
import { appRouter } from "../router.ts";
import { buildServices } from "../testing/buildServices.ts";
import { silentLogger } from "../testing/silentLogger.ts";
import { createCallerFactory } from "../trpc.ts";

const PACIFIC = "America/Los_Angeles";

const callerFor = (userId: string, services = buildServices()) =>
  createCallerFactory(appRouter)({
    auth: { userId },
    log: silentLogger,
    services,
  });

describe("teamProcedure", () => {
  test("a captain without a team gets NOT_FOUND from team-scoped procedures", async () => {
    const caller = callerFor("user_new");

    await expect(caller.players.list()).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  test("each captain reaches only their own team's roster and schedule", async () => {
    const services = buildServices();
    const captainA = callerFor("user_a", services);
    const captainB = callerFor("user_b", services);
    await captainA.team.create({ name: "A", timeZone: PACIFIC });
    await captainB.team.create({ name: "B", timeZone: PACIFIC });
    await captainA.team.loadSample();
    await captainA.schedule.loadSample();
    const { players } = await captainA.players.list();

    const rosterB = await captainB.players.list();
    const scheduleB = await captainB.schedule.list();
    const removal = await captainB.players
      .remove({ playerId: players[0].id })
      .catch((error: unknown) => error);

    expect(rosterB.players).toEqual([]);
    expect(scheduleB.games).toEqual([]);
    expect(removal).toBeInstanceOf(TRPCError);
    expect((removal as TRPCError).code).toBe("NOT_FOUND");
    expect((await captainA.players.list()).players).toHaveLength(12);
  });

  test("the team the captain sees never carries its webhook secret", async () => {
    const caller = callerFor("user_a");
    await caller.team.create({ name: "A", timeZone: PACIFIC });

    const team = await caller.team.current();

    expect(team).not.toHaveProperty("webhookSecret");
  });
});
