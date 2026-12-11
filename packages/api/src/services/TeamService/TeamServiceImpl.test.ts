import { describe, expect, test } from "bun:test";
import { SAMPLE_PLAYERS } from "../../sample/sampleTeam.ts";
import { buildServices } from "../../testing/buildServices.ts";

const PACIFIC = "America/Los_Angeles";

describe("TeamService.loadSample", () => {
  test("loading the sample team twice adds only the missing players", async () => {
    const { teamService } = buildServices();
    const team = await teamService.create("user_a", {
      name: "",
      timeZone: PACIFIC,
    });
    await teamService.addPlayer(team.id, {
      name: "Lester Averman",
      position: "F",
      phone: "(760) 555-0108",
    });
    await teamService.addPlayer(team.id, {
      name: "Hand Added",
      position: "D",
      phone: "760-555-0150",
    });

    await teamService.loadSample(team.id);
    await teamService.loadSample(team.id);

    const { players, isSampleLoaded } = await teamService.fetchRoster(team.id);
    const phones = players.map((player) => player.phone);
    expect(players).toHaveLength(SAMPLE_PLAYERS.length + 1);
    expect(new Set(phones).size).toBe(phones.length);
    expect(isSampleLoaded).toBe(true);
  });

  test("after a sample player is removed, loading again adds back only that player", async () => {
    const { teamService } = buildServices();
    const team = await teamService.create("user_a", {
      name: "",
      timeZone: PACIFIC,
    });
    await teamService.loadSample(team.id);
    const { players } = await teamService.fetchRoster(team.id);
    const goalie = players.find((player) => player.position === "G");
    if (!goalie) {
      throw new Error("the sample roster has a goalie");
    }
    await teamService.removePlayer(team.id, goalie.id);
    expect((await teamService.fetchRoster(team.id)).isSampleLoaded).toBe(false);

    await teamService.loadSample(team.id);

    const roster = await teamService.fetchRoster(team.id);
    expect(roster.players).toHaveLength(SAMPLE_PLAYERS.length);
    expect(
      roster.players.filter((player) => player.position === "G"),
    ).toHaveLength(1);
    expect(roster.isSampleLoaded).toBe(true);
  });

  test("names an unnamed team District 5", async () => {
    const { teamService } = buildServices();
    const team = await teamService.create("user_a", {
      name: "",
      timeZone: PACIFIC,
    });

    await teamService.loadSample(team.id);

    expect((await teamService.fetchByOwner("user_a"))?.name).toBe("District 5");
  });

  test("keeps the name the captain already gave the team", async () => {
    const { teamService } = buildServices();
    const team = await teamService.create("user_a", {
      name: "Ice Holes",
      timeZone: PACIFIC,
    });

    await teamService.loadSample(team.id);

    expect((await teamService.fetchByOwner("user_a"))?.name).toBe("Ice Holes");
  });
});

describe("TeamService.create", () => {
  test("a captain who already has a team gets that team back, not a second one", async () => {
    const { teamService } = buildServices();
    const first = await teamService.create("user_a", {
      name: "First",
      timeZone: PACIFIC,
    });

    const second = await teamService.create("user_a", {
      name: "Second",
      timeZone: PACIFIC,
    });

    expect(second.id).toBe(first.id);
    expect(second.name).toBe("First");
  });
});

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

describe("TeamService roster scoping", () => {
  test("one captain's roster doesn't include another team's players", async () => {
    const { teamService, teamA, teamB } = await twoTeams();
    await teamService.addPlayer(teamA.id, {
      name: "Only On A",
      position: "F",
      phone: null,
    });

    const roster = await teamService.fetchRoster(teamB.id);

    expect(roster.players).toEqual([]);
  });

  test("one captain can't remove another team's player", async () => {
    const { teamService, teamA, teamB } = await twoTeams();
    const player = await teamService.addPlayer(teamA.id, {
      name: "Only On A",
      position: "F",
      phone: null,
    });

    const result = teamService.removePlayer(teamB.id, player.id);

    await expect(result).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect((await teamService.fetchRoster(teamA.id)).players).toHaveLength(1);
  });

  test("two teams can each have a player texting from the same number", async () => {
    const { teamService, teamA, teamB } = await twoTeams();
    await teamService.addPlayer(teamA.id, {
      name: "Sub",
      position: "G",
      phone: "7605550150",
    });

    const player = await teamService.addPlayer(teamB.id, {
      name: "Sub",
      position: "G",
      phone: "7605550150",
    });

    expect(player.phone).toBe("+17605550150");
  });
});

describe("TeamService.addPlayer", () => {
  test("stores a typed North American number as E.164", async () => {
    const { teamService, teamA } = await twoTeams();

    const player = await teamService.addPlayer(teamA.id, {
      name: "Ken Wu",
      position: "F",
      phone: "(760) 555-0112",
    });

    expect(player.phone).toBe("+17605550112");
  });

  test("a second teammate on the same number is a conflict", async () => {
    const { teamService, teamA } = await twoTeams();
    await teamService.addPlayer(teamA.id, {
      name: "Ken Wu",
      position: "F",
      phone: "760 555 0112",
    });

    const result = teamService.addPlayer(teamA.id, {
      name: "Kenny",
      position: "F",
      phone: "+1 760-555-0112",
    });

    await expect(result).rejects.toMatchObject({ code: "CONFLICT" });
  });

  test("a number too short to text from is rejected", async () => {
    const { teamService, teamA } = await twoTeams();

    const result = teamService.addPlayer(teamA.id, {
      name: "Ken Wu",
      position: "F",
      phone: "555-0112",
    });

    await expect(result).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  test("a blank name is rejected", async () => {
    const { teamService, teamA } = await twoTeams();

    const result = teamService.addPlayer(teamA.id, {
      name: "  ",
      position: "F",
      phone: null,
    });

    await expect(result).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});
