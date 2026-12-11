import { describe, expect, test } from "bun:test";
import { buildServices } from "../../testing/buildServices.ts";

const NOW = new Date("2026-12-10T18:00:00Z");
const EARLIER = new Date("2026-12-10T17:00:00Z");
const LATER = new Date("2026-12-10T19:00:00Z");

const setUp = async () => {
  const built = buildServices(NOW);
  const { teamRepository, playerRepository, gameRepository } =
    built.repositories;
  const team = await teamRepository.create({
    ownerUserId: "captain_a",
    name: "District 5",
    timeZone: "America/Los_Angeles",
    webhookSecret: "secret-a",
  });
  const player = await playerRepository.create(team.id, {
    name: "Ken Wu",
    nicknames: ["Kenny"],
    position: "F",
    phone: "+17605550112",
  });
  const game = await gameRepository.create(team.id, {
    startsAt: new Date("2026-12-15T04:05:00Z"),
    opponent: "Pylon Kings",
    rink: "",
  });
  const rows = () => built.repositories.availabilityRepository.availabilities;
  return { ...built, team, player, game, rows };
};

describe("AvailabilityService.set", () => {
  test("a manual change counts from now, so it overrides an earlier text", async () => {
    const { availabilityService, team, player, game, rows } = await setUp();
    await availabilityService.set(team.id, {
      gameId: game.id,
      playerId: player.id,
      status: "in",
      source: "sms",
      messageId: "64b000000000000000000001",
      setAt: EARLIER,
    });

    const isApplied = await availabilityService.set(team.id, {
      gameId: game.id,
      playerId: player.id,
      status: "out",
      source: "manual",
    });

    expect(isApplied).toBe(true);
    expect(rows()).toEqual([
      expect.objectContaining({
        status: "out",
        source: "manual",
        messageId: null,
        setAt: NOW,
      }),
    ]);
  });

  test("a text that arrived before the captain's change doesn't override it", async () => {
    const { availabilityService, team, player, game, rows } = await setUp();
    await availabilityService.set(team.id, {
      gameId: game.id,
      playerId: player.id,
      status: "out",
      source: "manual",
    });

    const isApplied = await availabilityService.set(team.id, {
      gameId: game.id,
      playerId: player.id,
      status: "in",
      source: "sms",
      messageId: "64b000000000000000000001",
      setAt: EARLIER,
    });

    expect(isApplied).toBe(false);
    expect(rows()[0]).toMatchObject({ status: "out", source: "manual" });
  });

  test("a null status clears the player back to no response, unless a newer status stands", async () => {
    const { availabilityService, team, player, game, rows } = await setUp();
    const change = { gameId: game.id, playerId: player.id };
    await availabilityService.set(team.id, {
      ...change,
      status: "in",
      source: "sms",
      messageId: "64b000000000000000000001",
      setAt: LATER,
    });

    const isClearedEarly = await availabilityService.set(team.id, {
      ...change,
      status: null,
      source: "sms",
      messageId: "64b000000000000000000002",
      setAt: EARLIER,
    });
    expect(isClearedEarly).toBe(false);
    expect(rows()).toHaveLength(1);

    const isCleared = await availabilityService.set(team.id, {
      ...change,
      status: null,
      source: "manual",
      setAt: new Date(LATER.getTime() + 1),
    });
    expect(isCleared).toBe(true);
    expect(rows()).toEqual([]);
  });

  test("another team's game or player is not found", async () => {
    const { availabilityService, team, player, game, repositories, rows } =
      await setUp();
    const teamB = await repositories.teamRepository.create({
      ownerUserId: "captain_b",
      name: "B",
      timeZone: "America/Los_Angeles",
      webhookSecret: "secret-b",
    });

    const otherTeamsGame = () =>
      availabilityService.set(teamB.id, {
        gameId: game.id,
        playerId: player.id,
        status: "in",
        source: "manual",
      });
    const unknownPlayer = () =>
      availabilityService.set(team.id, {
        gameId: game.id,
        playerId: "64b000000000000000000009",
        status: "in",
        source: "manual",
      });

    await expect(otherTeamsGame()).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(unknownPlayer()).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(rows()).toEqual([]);
  });
});
