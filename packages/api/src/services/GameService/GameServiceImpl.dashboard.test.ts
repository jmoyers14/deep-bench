import { describe, expect, test } from "bun:test";
import {
  type Classification,
  type FlatReading,
  readingFrom,
} from "../../classification/Classification.ts";
import type { AvailabilityStatus } from "../../data-access/repositories/AvailabilityRepository/AvailabilityRepository.ts";
import type { MessageRecord } from "../../data-access/repositories/MessageRepository/MessageRepository.ts";
import type { Position } from "../../data-access/repositories/PlayerRepository/PlayerRepository.ts";
import { buildServices } from "../../testing/buildServices.ts";

const NOW = new Date("2026-12-10T18:00:00Z"); // Thursday; game 1 is Mon Dec 14

/**
 * A team with the sample schedule and a roster of `positions`, one player each.
 * `games` are the ones still to play.
 */
const teamWith = async (positions: Position[], ownerUserId = "user_a") => {
  const services = buildServices(NOW);
  const { teamService, gameService } = services;
  const team = await teamService.create(ownerUserId, {
    name: "District 5",
    timeZone: "America/Los_Angeles",
  });
  const players = [];
  for (const [index, position] of positions.entries()) {
    players.push(
      await teamService.addPlayer(team.id, {
        name: `Player ${index + 1}`,
        position,
        phone: `+1760555${String(200 + index).padStart(4, "0")}`,
      }),
    );
  }
  await gameService.loadSample(team.id);
  const schedule = await gameService.list(team.id);
  const games = schedule.games.filter((game) => game.startsAt > NOW);
  return { ...services, team, players, games };
};

type Arranged = Awaited<ReturnType<typeof teamWith>>;

const setStatus = (
  { repositories, team }: Arranged,
  gameId: string,
  playerId: string,
  status: AvailabilityStatus,
  messageId: string | null = null,
) =>
  repositories.availabilityRepository.saveUnlessNewer(team.id, {
    gameId,
    playerId,
    status,
    source: messageId ? "sms" : "manual",
    messageId,
    setAt: NOW,
  });

/** What the model read, a clear "in" unless told otherwise. */
const classified = (overrides: Partial<FlatReading> = {}): Classification => ({
  ...readingFrom({
    intent: "availability",
    gameId: null,
    opponent: null,
    status: "in",
    result: null,
    score: null,
    certainty: "clear",
    evidence: "",
    ...overrides,
  }),
  model: "fake-model",
  inputTokens: 1,
  outputTokens: 1,
  latencyMs: 1,
});

let sid = 0;
const storeMessage = async (
  { repositories, team }: Arranged,
  record: Partial<MessageRecord>,
) => {
  sid += 1;
  const message = await repositories.messageRepository.createOnce(team.id, {
    playerId: null,
    gameId: null,
    opponent: null,
    from: "+17605550199",
    body: "",
    receivedAt: NOW,
    providerMessageId: `SM${sid}`,
    classification: null,
    outcome: "review",
    resolvedAt: null,
    ...record,
  });
  if (!message) {
    throw new Error("duplicate test message");
  }
  return message;
};

const dashboardOf = (arranged: Arranged) =>
  arranged.gameService.fetchDashboard(arranged.team.id);

const firstGameOf = async (arranged: Arranged) => {
  const { games } = await dashboardOf(arranged);
  return games[0];
};

const allIn = async (arranged: Arranged) => {
  const gameId = arranged.games[0].id;
  for (const player of arranged.players) {
    await setStatus(arranged, gameId, player.id, "in");
  }
};

describe("GameService.fetchDashboard: readiness", () => {
  test("a game nobody has answered for reads 'no replies'", async () => {
    const arranged = await teamWith(["G", "F", "F", "F", "F", "F", "F"]);

    const game = await firstGameOf(arranged);

    expect(game.readiness).toEqual({ state: "no_replies" });
  });

  test("a goalie and six skaters in is ready", async () => {
    const arranged = await teamWith(["G", "F", "F", "F", "D", "D", "D"]);
    await allIn(arranged);

    const game = await firstGameOf(arranged);

    expect(game.readiness).toEqual({ state: "ready", skatersIn: 6 });
    expect(game.counts).toMatchObject({ skatersIn: 6, goaliesIn: 1 });
  });

  test("a goalie and five skaters in is short", async () => {
    const arranged = await teamWith(["G", "F", "F", "F", "D", "D"]);
    await allIn(arranged);

    const game = await firstGameOf(arranged);

    expect(game.readiness).toEqual({
      state: "short",
      skatersIn: 5,
      skatersNeeded: 1,
    });
  });

  test("a goalie and four skaters in is still short, not can't play", async () => {
    const arranged = await teamWith(["G", "F", "F", "D", "D"]);
    await allIn(arranged);

    const game = await firstGameOf(arranged);

    expect(game.readiness).toEqual({
      state: "short",
      skatersIn: 4,
      skatersNeeded: 2,
    });
  });

  test("a goalie and three skaters in can't play", async () => {
    const arranged = await teamWith(["G", "F", "F", "D"]);
    await allIn(arranged);

    const game = await firstGameOf(arranged);

    expect(game.readiness).toEqual({
      state: "cant_play",
      skatersIn: 3,
      isOutOfGoalies: false,
      isOutOfSkaters: true,
    });
  });

  test("seven skaters and no goalie can't play", async () => {
    const arranged = await teamWith(["G", "F", "F", "F", "F", "D", "D", "D"]);
    const [goalie, ...skaters] = arranged.players;
    const gameId = arranged.games[0].id;
    await setStatus(arranged, gameId, goalie.id, "out");
    for (const skater of skaters) {
      await setStatus(arranged, gameId, skater.id, "in");
    }

    const game = await firstGameOf(arranged);

    expect(game.readiness).toEqual({
      state: "cant_play",
      skatersIn: 7,
      isOutOfGoalies: true,
      isOutOfSkaters: false,
    });
  });

  test("only 'in' counts toward readiness, but a maybe can still come in, so it's waiting", async () => {
    const arranged = await teamWith(["G", "F", "F", "F", "F", "D", "D"]);
    const [goalie, f1, f2, f3, f4, d1, d2] = arranged.players;
    const gameId = arranged.games[0].id;
    await setStatus(arranged, gameId, goalie.id, "maybe");
    for (const skater of [f1, f2, f3, f4]) {
      await setStatus(arranged, gameId, skater.id, "in");
    }
    await setStatus(arranged, gameId, d1.id, "out");
    await setStatus(arranged, gameId, d2.id, "maybe");

    const game = await firstGameOf(arranged);

    expect(game.readiness).toEqual({
      state: "waiting",
      skatersIn: 4,
      hasGoalie: false,
    });
    expect(game.counts).toEqual({
      skatersIn: 4,
      goaliesIn: 0,
      out: 1,
      noResponse: 0,
    });
  });

  test("one skater in while the goalie hasn't replied is waiting, not can't play", async () => {
    const arranged = await teamWith(["G", "F", "F", "F", "F", "F", "F"]);
    const [, skater] = arranged.players;
    await setStatus(arranged, arranged.games[0].id, skater.id, "in");

    const game = await firstGameOf(arranged);

    expect(game.readiness).toEqual({
      state: "waiting",
      skatersIn: 1,
      hasGoalie: false,
    });
  });

  test("with the goalie in, one skater and enough still to answer is waiting", async () => {
    const arranged = await teamWith(["G", "F", "F", "F", "F"]);
    const [goalie, skater] = arranged.players;
    const gameId = arranged.games[0].id;
    await setStatus(arranged, gameId, goalie.id, "in");
    await setStatus(arranged, gameId, skater.id, "in");

    const game = await firstGameOf(arranged);

    expect(game.readiness).toEqual({
      state: "waiting",
      skatersIn: 1,
      hasGoalie: true,
    });
  });

  test("can't play once every goalie is out, whoever else is left to answer", async () => {
    const arranged = await teamWith(["G", "F", "F", "F", "F", "F", "F"]);
    const [goalie, skater] = arranged.players;
    const gameId = arranged.games[0].id;
    await setStatus(arranged, gameId, goalie.id, "out");
    await setStatus(arranged, gameId, skater.id, "in");

    const game = await firstGameOf(arranged);

    expect(game.readiness).toEqual({
      state: "cant_play",
      skatersIn: 1,
      isOutOfGoalies: true,
      isOutOfSkaters: false,
    });
  });

  test("can't play once too few skaters are left to reach four, even if all of them say in", async () => {
    const arranged = await teamWith(["G", "F", "F", "F", "F"]);
    const [goalie, f1, f2, f3] = arranged.players;
    const gameId = arranged.games[0].id;
    await setStatus(arranged, gameId, goalie.id, "in");
    await setStatus(arranged, gameId, f1.id, "in");
    await setStatus(arranged, gameId, f2.id, "out");
    await setStatus(arranged, gameId, f3.id, "out");

    const game = await firstGameOf(arranged);

    expect(game.readiness).toEqual({
      state: "cant_play",
      skatersIn: 1,
      isOutOfGoalies: false,
      isOutOfSkaters: true,
    });
  });

  test("a message waiting for review counts as a reply, so the game isn't 'no replies'", async () => {
    const arranged = await teamWith(["G", "F"]);
    await storeMessage(arranged, { body: "who is this?" });

    const game = await firstGameOf(arranged);

    expect(game.readiness).toEqual({
      state: "cant_play",
      skatersIn: 0,
      isOutOfGoalies: false,
      isOutOfSkaters: true,
    });
  });

  test("a text swearing off a team isn't a reply to any game, on the schedule or not", async () => {
    const arranged = await teamWith(["G", "D"]);
    const [, portman] = arranged.players;
    for (const opponent of ["Sin Bin", null]) {
      await storeMessage(arranged, {
        playerId: portman.id,
        opponent,
        classification: classified({
          intent: "opponent_out",
          opponent,
          status: null,
        }),
      });
    }

    const { games } = await dashboardOf(arranged);

    expect(games.map((game) => game.readiness.state)).toEqual(
      Array(8).fill("no_replies"),
    );
  });

  test("each game has its own readiness", async () => {
    const arranged = await teamWith(["G", "F", "F", "F", "F", "F", "F"]);
    await allIn(arranged);

    const { games } = await dashboardOf(arranged);

    expect(games.map((game) => game.readiness.state)).toEqual([
      "ready",
      ...Array(7).fill("no_replies"),
    ]);
  });
});

describe("GameService.fetchDashboard: players and evidence", () => {
  test("players sort in, maybe, out, then no response, the goalie first in each group", async () => {
    const arranged = await teamWith(["F", "F", "G", "D", "F"]);
    const [f1, f2, goalie, d1] = arranged.players;
    const gameId = arranged.games[0].id;
    await setStatus(arranged, gameId, f1.id, "out");
    await setStatus(arranged, gameId, f2.id, "in");
    await setStatus(arranged, gameId, goalie.id, "in");
    await setStatus(arranged, gameId, d1.id, "maybe");

    const game = await firstGameOf(arranged);

    expect(
      game.players.map(({ player, status }) => [player.name, status]),
    ).toEqual([
      ["Player 3", "in"],
      ["Player 2", "in"],
      ["Player 4", "maybe"],
      ["Player 1", "out"],
      ["Player 5", "no_response"],
    ]);
  });

  test("a status set by a text quotes that text; one set by hand says so", async () => {
    const arranged = await teamWith(["G", "F", "F"]);
    const [goalie, f1] = arranged.players;
    const gameId = arranged.games[0].id;
    const message = await storeMessage(arranged, {
      playerId: goalie.id,
      from: goalie.phone ?? "",
      body: "back feels good. I'm in",
      gameId,
      classification: classified({ gameId }),
      outcome: "applied",
    });
    await setStatus(arranged, gameId, goalie.id, "in", message.id);
    await setStatus(arranged, gameId, f1.id, "out");

    const game = await firstGameOf(arranged);

    expect(game.players.map((row) => row.evidence)).toEqual([
      { source: "sms", body: "back feels good. I'm in" },
      { source: "manual" },
      null,
    ]);
  });
});

describe("GameService.fetchDashboard: needs review", () => {
  test("every review message is in one list above the games, not on a game", async () => {
    const arranged = await teamWith(["F", "F"]);
    const [banks] = arranged.players;
    await storeMessage(arranged, {
      playerId: banks.id,
      from: banks.phone ?? "",
      body: "prob in",
      classification: classified({ certainty: "ambiguous" }),
    });
    await storeMessage(arranged, { body: "I play goal if you ever need one" });

    const dashboard = await dashboardOf(arranged);

    expect(dashboard.reviewItems).toMatchObject([
      { senderName: "Player 1", reason: "hedged", body: "prob in" },
      { senderName: null, playerId: null, reason: "unknown_sender" },
    ]);
    expect(dashboard.games[0]).not.toHaveProperty("reviewItems");
  });

  test("a review message suggests the game code resolved it to", async () => {
    const arranged = await teamWith(["F", "F"]);
    const [banks] = arranged.players;
    const sinBin = arranged.games[1];
    await storeMessage(arranged, {
      playerId: banks.id,
      from: banks.phone ?? "",
      body: "can't do monday but I'm in for sin bin",
      gameId: sinBin.id,
      classification: classified({ gameId: sinBin.id, certainty: "ambiguous" }),
    });

    const { reviewItems } = await dashboardOf(arranged);

    expect(reviewItems[0].suggestedGameId).toBe(sinBin.id);
  });

  test("a message with no game, like an unknown number's, suggests the next game", async () => {
    const arranged = await teamWith(["G"]);
    await storeMessage(arranged, { body: "I play goal if you ever need one" });

    const { reviewItems } = await dashboardOf(arranged);

    expect(reviewItems[0].suggestedGameId).toBe(arranged.games[0].id);
  });

  test("a question, a sub offer and an unread message each say why they wait", async () => {
    const arranged = await teamWith(["F"]);
    const [guy] = arranged.players;
    const fromGuy = { playerId: guy.id, from: guy.phone ?? "" };
    await storeMessage(arranged, {
      ...fromGuy,
      classification: classified({ intent: "question", status: null }),
    });
    await storeMessage(arranged, {
      ...fromGuy,
      classification: classified({ intent: "sub_offer", status: null }),
    });
    await storeMessage(arranged, { ...fromGuy, classification: null });

    const { reviewItems } = await dashboardOf(arranged);

    expect(reviewItems.map((item) => item.reason)).toEqual([
      "question",
      "sub_offer",
      "unreadable",
    ]);
  });

  test("an out-vs-opponent text says which team and how many games are left against it", async () => {
    const arranged = await teamWith(["D"]);
    const [portman] = arranged.players;
    const opponentOut = (opponent: string | null) =>
      classified({ intent: "opponent_out", opponent });
    await storeMessage(arranged, {
      playerId: portman.id,
      opponent: "Sin Bin",
      classification: opponentOut("Sin Bin"),
    });
    await storeMessage(arranged, {
      playerId: portman.id,
      classification: opponentOut(null),
    });

    const { reviewItems } = await dashboardOf(arranged);

    // The sample schedule plays Sin Bin twice (games 2 and 7).
    expect(reviewItems).toEqual([
      expect.objectContaining({
        reason: "opponent_out",
        opponent: "Sin Bin",
        opponentGameCount: 2,
        suggestedGameId: null,
      }),
      expect.objectContaining({
        reason: "unknown_opponent",
        opponent: null,
        opponentGameCount: 0,
        suggestedGameId: null,
      }),
    ]);
  });

  test("a resolved message leaves the list", async () => {
    const arranged = await teamWith(["G"]);
    await storeMessage(arranged, { resolvedAt: NOW });

    const { reviewItems } = await dashboardOf(arranged);

    expect(reviewItems).toEqual([]);
  });
});

describe("GameService.fetchDashboard: the schedule", () => {
  test("a game more than an hour past its start is off game day", async () => {
    const arranged = await teamWith(["G"]);
    await arranged.gameService.create(arranged.team.id, {
      date: "2026-12-09",
      time: "20:05",
      opponent: "Last week",
    });

    const { games } = await dashboardOf(arranged);

    expect(games.map(({ game }) => game.opponent)).not.toContain("Last week");
    expect(games).toHaveLength(8);
  });
});

describe("GameService.fetchDashboard team scoping", () => {
  test("one captain's dashboard shows none of another team's games, players, statuses or messages", async () => {
    const teamA = await teamWith(["G", "F", "F", "F", "F"], "user_a");
    await allIn(teamA);
    await storeMessage(teamA, { body: "team A's text" });
    // Team B shares team A's repositories, as two captains share one database.
    const teamB = await teamA.teamService.create("user_b", {
      name: "B",
      timeZone: "America/Los_Angeles",
    });
    await teamA.teamService.addPlayer(teamB.id, {
      name: "B goalie",
      position: "G",
      phone: "+17605550300",
    });
    await teamA.gameService.loadSample(teamB.id);

    const { games, reviewItems } = await teamA.gameService.fetchDashboard(
      teamB.id,
    );

    expect(games).toHaveLength(8);
    const teamAGameIds = new Set(teamA.games.map((game) => game.id));
    expect(games.some(({ game }) => teamAGameIds.has(game.id))).toBe(false);
    expect(games[0].players.map(({ player }) => player.name)).toEqual([
      "B goalie",
    ]);
    expect(games[0].readiness).toEqual({ state: "no_replies" });
    expect(reviewItems).toEqual([]);
  });
});
