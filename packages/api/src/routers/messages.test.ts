import { describe, expect, test } from "bun:test";
import { appRouter } from "../router.ts";
import { webhookSignatureFor } from "../services/webhookSignature.ts";
import { buildServices } from "../testing/buildServices.ts";
import { silentLogger } from "../testing/silentLogger.ts";
import { createCallerFactory } from "../trpc.ts";

const PACIFIC = "America/Los_Angeles";

describe("messages and availability over tRPC", () => {
  test("each captain sees and changes only their own team's review queue and availability", async () => {
    const built = buildServices();
    const callerFor = (userId: string) =>
      createCallerFactory(appRouter)({
        auth: { userId },
        log: silentLogger,
        services: built.services,
      });
    const captainA = callerFor("user_a");
    const captainB = callerFor("user_b");
    const teamA = await captainA.team.create({ name: "A", timeZone: PACIFIC });
    await captainB.team.create({ name: "B", timeZone: PACIFIC });
    await captainA.team.loadSample();
    await captainA.games.loadSample();
    const { webhookSecret } = built.repositories.teamRepository.teams[0];
    const rawBody = JSON.stringify({
      From: "+17605550199",
      Body: "hey, need a goalie?",
      MessageSid: "SM1",
    });
    await built.messageService.receive({
      teamId: teamA.id,
      rawBody,
      signature: webhookSignatureFor(webhookSecret, rawBody),
    });
    const [item] = await captainA.messages.reviewQueue();
    const { players } = await captainA.team.roster();
    const { games } = await captainA.games.list();

    expect(await captainB.messages.reviewQueue()).toEqual([]);
    await expect(
      captainB.messages.resolve({
        messageId: item.messageId,
        decision: "dismiss",
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(
      captainB.availability.set({
        gameId: games[0].id,
        playerId: players[0].id,
        status: "in",
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });

    await captainA.messages.resolve({
      messageId: item.messageId,
      decision: "dismiss",
    });
    const result = await captainA.availability.set({
      gameId: games[0].id,
      playerId: players[0].id,
      status: "in",
    });
    expect(result).toEqual({ isApplied: true });
    expect(item.receivedAt).toBe("2026-12-10T18:00:00.000Z");
    expect(await captainA.messages.reviewQueue()).toEqual([]);
  });
});
