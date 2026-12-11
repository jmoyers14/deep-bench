import { describe, expect, test } from "bun:test";
import { SAMPLE_PLAYERS } from "../../sample/sampleTeam.ts";
import { buildServices } from "../../testing/buildServices.ts";

const PACIFIC = "America/Los_Angeles";

describe("TeamService.loadSample", () => {
  test("loading the sample team twice adds only the missing players", async () => {
    const { teamService, playerService } = buildServices();
    const team = await teamService.create("user_a", {
      name: "",
      timeZone: PACIFIC,
    });
    await playerService.create(team.id, {
      name: "Lester Averman",
      position: "F",
      phone: "(760) 555-0108",
    });
    await playerService.create(team.id, {
      name: "Hand Added",
      position: "D",
      phone: "760-555-0150",
    });

    await teamService.loadSample(team.id);
    await teamService.loadSample(team.id);

    const { players, isSampleLoaded } = await playerService.list(team.id);
    const phones = players.map((player) => player.phone);
    expect(players).toHaveLength(SAMPLE_PLAYERS.length + 1);
    expect(new Set(phones).size).toBe(phones.length);
    expect(isSampleLoaded).toBe(true);
  });

  test("after a sample player is removed, loading again adds back only that player", async () => {
    const { teamService, playerService } = buildServices();
    const team = await teamService.create("user_a", {
      name: "",
      timeZone: PACIFIC,
    });
    await teamService.loadSample(team.id);
    const { players } = await playerService.list(team.id);
    const goalie = players.find((player) => player.position === "G");
    if (!goalie) {
      throw new Error("the sample roster has a goalie");
    }
    await playerService.remove(team.id, goalie.id);
    expect((await playerService.list(team.id)).isSampleLoaded).toBe(false);

    await teamService.loadSample(team.id);

    const roster = await playerService.list(team.id);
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

  test("each team gets its own webhook secret", async () => {
    const { teamService } = buildServices();

    const a = await teamService.create("user_a", {
      name: "",
      timeZone: PACIFIC,
    });
    const b = await teamService.create("user_b", {
      name: "",
      timeZone: PACIFIC,
    });

    expect(a.webhookSecret).toHaveLength(64);
    expect(a.webhookSecret).not.toBe(b.webhookSecret);
  });
});
