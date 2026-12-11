import { describe, expect, test } from "bun:test";
import { buildServices } from "../../testing/buildServices.ts";

const PACIFIC = "America/Los_Angeles";

const twoTeams = async () => {
  const services = buildServices();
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

describe("PlayerService team scoping", () => {
  test("one captain's roster doesn't include another team's players", async () => {
    const { playerService, teamA, teamB } = await twoTeams();
    await playerService.create(teamA.id, {
      name: "Only On A",
      position: "F",
      phone: null,
    });

    const roster = await playerService.list(teamB.id);

    expect(roster.players).toEqual([]);
  });

  test("one captain can't remove another team's player", async () => {
    const { playerService, teamA, teamB } = await twoTeams();
    const player = await playerService.create(teamA.id, {
      name: "Only On A",
      position: "F",
      phone: null,
    });

    const result = playerService.remove(teamB.id, player.id);

    await expect(result).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect((await playerService.list(teamA.id)).players).toHaveLength(1);
  });

  test("two teams can each have a player texting from the same number", async () => {
    const { playerService, teamA, teamB } = await twoTeams();
    await playerService.create(teamA.id, {
      name: "Sub",
      position: "G",
      phone: "7605550150",
    });

    const player = await playerService.create(teamB.id, {
      name: "Sub",
      position: "G",
      phone: "7605550150",
    });

    expect(player.phone).toBe("+17605550150");
  });
});

describe("PlayerService.create", () => {
  test("stores a typed North American number as E.164", async () => {
    const { playerService, teamA } = await twoTeams();

    const player = await playerService.create(teamA.id, {
      name: "Ken Wu",
      position: "F",
      phone: "(760) 555-0112",
    });

    expect(player.phone).toBe("+17605550112");
  });

  test("a second teammate on the same number is a conflict", async () => {
    const { playerService, teamA } = await twoTeams();
    await playerService.create(teamA.id, {
      name: "Ken Wu",
      position: "F",
      phone: "760 555 0112",
    });

    const result = playerService.create(teamA.id, {
      name: "Kenny",
      position: "F",
      phone: "+1 760-555-0112",
    });

    await expect(result).rejects.toMatchObject({ code: "CONFLICT" });
  });

  test("a number too short to text from is rejected", async () => {
    const { playerService, teamA } = await twoTeams();

    const result = playerService.create(teamA.id, {
      name: "Ken Wu",
      position: "F",
      phone: "555-0112",
    });

    await expect(result).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  test("a blank name is rejected", async () => {
    const { playerService, teamA } = await twoTeams();

    const result = playerService.create(teamA.id, {
      name: "  ",
      position: "F",
      phone: null,
    });

    await expect(result).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});
