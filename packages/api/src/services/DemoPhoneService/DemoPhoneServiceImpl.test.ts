import { describe, expect, test } from "bun:test";
import { readingFrom } from "../../classification/Classification.ts";
import { GROUP_CHAT } from "../../sample/groupChat.ts";
import { buildServices } from "../../testing/buildServices.ts";
import { FakeLlmClient } from "../../testing/FakeLlmClient.ts";
import { webhookSignatureFor } from "../webhookSignature.ts";
import { UNKNOWN_SENDER } from "./DemoPhoneService.ts";

const NOW = new Date("2026-12-10T18:00:00Z"); // Thursday; game 1 is Mon Dec 14

/** Two captains sharing one store; team A has the sample team and schedule. */
const setUp = async ({
  loadSample = true,
  now = (): Date => NOW,
}: { loadSample?: boolean; now?: () => Date } = {}) => {
  const llmClient = new FakeLlmClient();
  const built = buildServices(now, { llmClient });
  const { teamService, gameService } = built;
  const create = (ownerUserId: string) =>
    teamService.create(ownerUserId, {
      name: "",
      timeZone: "America/Los_Angeles",
    });
  const teamA = await create("captain_a");
  const teamB = await create("captain_b");
  for (const team of [teamA, teamB]) {
    if (loadSample || team === teamB) {
      await teamService.loadSample(team.id);
      await gameService.loadSample(team.id);
    }
  }
  const rosterOf = async (teamId: string) =>
    (await teamService.fetchRoster(teamId)).players;
  const playerNamed = async (teamId: string, name: string) => {
    const roster = await rosterOf(teamId);
    const player = roster.find((candidate) => candidate.name === name);
    if (!player) {
      throw new Error(`no ${name}`);
    }
    return player;
  };
  const upcomingGamesOf = async (teamId: string) =>
    (await gameService.list(teamId)).games.filter(
      (game) => game.startsAt > NOW,
    );
  return { ...built, llmClient, teamA, teamB, playerNamed, upcomingGamesOf };
};

describe("DemoPhoneService.send", () => {
  test("a teammate's text reaches the webhook from their phone, signed with the team's secret", async () => {
    const {
      demoPhoneService,
      smsWebhookClient,
      repositories,
      teamA,
      playerNamed,
    } = await setUp();
    const averman = await playerNamed(teamA.id, "Lester Averman");

    await demoPhoneService.send(teamA.id, {
      senderId: averman.id,
      body: "  I'm in monday ",
    });

    const [delivery] = smsWebhookClient.deliveries;
    const stored = await repositories.teamRepository.findById(teamA.id);
    expect(delivery.teamId).toBe(teamA.id);
    expect(JSON.parse(delivery.rawBody)).toMatchObject({
      From: "+17605550108",
      Body: "I'm in monday",
    });
    expect(delivery.signature).toBe(
      webhookSignatureFor(stored?.webhookSecret ?? "", delivery.rawBody),
    );
  });

  test("the thread shows a stored text with what the app did: applied to a game", async () => {
    const { demoPhoneService, llmClient, teamA, playerNamed, upcomingGamesOf } =
      await setUp();
    const averman = await playerNamed(teamA.id, "Lester Averman");
    const [pylonKings] = await upcomingGamesOf(teamA.id);
    llmClient.reply = () => ({
      intent: "availability",
      gameId: pylonKings.id,
      opponent: null,
      status: "in",
      certainty: "clear",
      evidence: "I'm in monday",
    });

    await demoPhoneService.send(teamA.id, {
      senderId: averman.id,
      body: "I'm in monday",
    });

    const thread = await demoPhoneService.listThread(teamA.id);
    expect(thread).toMatchObject([
      {
        senderName: "Lester Averman",
        body: "I'm in monday",
        tag: { outcome: "applied", status: "in", opponent: "Pylon Kings" },
      },
    ]);
  });

  test("an 'in' that lands after a newer 'out' says the newer status was kept, not that it was off topic", async () => {
    let receivedAt = new Date("2026-12-10T18:05:00Z");
    const { demoPhoneService, llmClient, teamA, playerNamed, upcomingGamesOf } =
      await setUp({ now: () => receivedAt });
    const averman = await playerNamed(teamA.id, "Lester Averman");
    const [pylonKings] = await upcomingGamesOf(teamA.id);
    llmClient.reply = (request) => ({
      intent: "availability",
      gameId: pylonKings.id,
      opponent: null,
      status: request.body === "actually out" ? "out" : "in",
      certainty: "clear",
      evidence: request.body,
    });
    await demoPhoneService.send(teamA.id, {
      senderId: averman.id,
      body: "actually out",
    });
    receivedAt = new Date("2026-12-10T18:00:00Z");

    await demoPhoneService.send(teamA.id, {
      senderId: averman.id,
      body: "I'm in monday",
    });

    const thread = await demoPhoneService.listThread(teamA.id);
    const tagOf = (body: string) =>
      thread.find((message) => message.body === body)?.tag;
    expect(tagOf("I'm in monday")).toEqual({ outcome: "superseded" });
    expect(tagOf("actually out")).toMatchObject({
      outcome: "applied",
      status: "out",
    });
  });

  test("chatter is still tagged as not about a game", async () => {
    const { demoPhoneService, llmClient, teamA, playerNamed } = await setUp();
    const averman = await playerNamed(teamA.id, "Lester Averman");
    llmClient.reply = () => ({
      intent: "chatter",
      gameId: null,
      opponent: null,
      status: null,
      certainty: "clear",
      evidence: "nice goal last week",
    });

    await demoPhoneService.send(teamA.id, {
      senderId: averman.id,
      body: "nice goal last week",
    });

    const [message] = await demoPhoneService.listThread(teamA.id);
    expect(message.tag).toEqual({ outcome: "ignored" });
  });

  test("a text from the unknown number lands in review as an unknown sender", async () => {
    const { demoPhoneService, smsWebhookClient, teamA } = await setUp();

    await demoPhoneService.send(teamA.id, {
      senderId: UNKNOWN_SENDER,
      body: "I play goal if you ever need one",
    });

    expect(JSON.parse(smsWebhookClient.deliveries[0].rawBody).From).toBe(
      "+17605550199",
    );
    const thread = await demoPhoneService.listThread(teamA.id);
    expect(thread).toMatchObject([
      {
        senderName: null,
        tag: { outcome: "review", reason: "unknown_sender", isResolved: false },
      },
    ]);
  });

  test("texting as another team's player is not found, and nothing is sent", async () => {
    const { demoPhoneService, smsWebhookClient, teamA, teamB, playerNamed } =
      await setUp();
    const theirGoalie = await playerNamed(teamB.id, "Greg Goldberg");

    const result = demoPhoneService.send(teamA.id, {
      senderId: theirGoalie.id,
      body: "in",
    });

    await expect(result).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(smsWebhookClient.deliveries).toEqual([]);
  });

  test("an empty text is refused", async () => {
    const { demoPhoneService, teamA } = await setUp();

    const result = demoPhoneService.send(teamA.id, {
      senderId: UNKNOWN_SENDER,
      body: "   ",
    });

    await expect(result).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});

describe("DemoPhoneService.playGroupChat", () => {
  test("sends every scripted text in order through the webhook", async () => {
    const { demoPhoneService, smsWebhookClient, teamA } = await setUp();

    await demoPhoneService.playGroupChat(teamA.id);

    const sent = smsWebhookClient.deliveries.map(({ rawBody }) => {
      const { From, Body } = JSON.parse(rawBody);
      return { from: From, body: Body };
    });
    expect(sent).toEqual(GROUP_CHAT.map(({ from, body }) => ({ from, body })));
    const thread = await demoPhoneService.listThread(teamA.id);
    expect(thread.map((message) => message.body)).toEqual(
      GROUP_CHAT.map((text) => text.body),
    );
  });

  test("read as scripted, the chat leaves game 1 ready, with Portman still in after swearing off Sin Bin", async () => {
    const {
      demoPhoneService,
      gameService,
      llmClient,
      teamA,
      playerNamed,
      upcomingGamesOf,
    } = await setUp();
    const games = await upcomingGamesOf(teamA.id);
    const portman = await playerNamed(teamA.id, "Dean Portman");
    llmClient.reply = ({ body }) => {
      const expected = GROUP_CHAT.find((text) => text.body === body)?.expected;
      if (!expected?.intent || !expected.certainty) {
        throw new Error(`no scripted reading for "${body}"`);
      }
      const { intent, status, gameNumber, certainty, opponent } = expected;
      return readingFrom({
        intent,
        status: status === "any" ? "out" : status,
        gameId:
          typeof gameNumber === "number" ? games[gameNumber - 1].id : null,
        opponent,
        result: null,
        score: null,
        certainty,
        evidence: body,
      });
    };

    await demoPhoneService.playGroupChat(teamA.id);

    const { games: dashboards, reviewItems } = await gameService.fetchDashboard(
      teamA.id,
    );
    const [game1] = dashboards;
    expect(game1.readiness).toEqual({ state: "ready", skatersIn: 8 });
    expect(
      game1.players.find((row) => row.player.id === portman.id)?.status,
    ).toBe("in");
    expect(reviewItems.map((item) => item.reason)).toEqual([
      "hedged",
      "unknown_sender",
      "opponent_out",
    ]);
  });

  test("needs the sample team and schedule, and sends nothing without them", async () => {
    const { demoPhoneService, smsWebhookClient, teamA } = await setUp({
      loadSample: false,
    });

    const result = demoPhoneService.playGroupChat(teamA.id);

    await expect(result).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(smsWebhookClient.deliveries).toEqual([]);
  });
});

describe("DemoPhoneService.reset", () => {
  test("clears the captain's thread, statuses and review queue, and leaves another team's alone", async () => {
    const {
      demoPhoneService,
      availabilityService,
      messageService,
      gameService,
      teamA,
      teamB,
      playerNamed,
      upcomingGamesOf,
    } = await setUp();
    for (const team of [teamA, teamB]) {
      const goalie = await playerNamed(team.id, "Greg Goldberg");
      const [game] = await upcomingGamesOf(team.id);
      await availabilityService.set(team.id, {
        gameId: game.id,
        playerId: goalie.id,
        status: "in",
        source: "manual",
      });
      await demoPhoneService.send(team.id, {
        senderId: UNKNOWN_SENDER,
        body: "need a goalie?",
      });
    }

    await demoPhoneService.reset(teamA.id);

    expect(await demoPhoneService.listThread(teamA.id)).toEqual([]);
    expect(await messageService.listReviewQueue(teamA.id)).toEqual([]);
    const {
      games: [gameA],
    } = await gameService.fetchDashboard(teamA.id);
    expect(gameA.readiness).toEqual({ state: "no_replies" });

    expect(await demoPhoneService.listThread(teamB.id)).toHaveLength(1);
    expect(await messageService.listReviewQueue(teamB.id)).toHaveLength(1);
    const {
      games: [gameB],
    } = await gameService.fetchDashboard(teamB.id);
    expect(gameB.counts.goaliesIn).toBe(1);
  });
});

describe("DemoPhoneService: game results", () => {
  /** Texts Averman sends, each read as a result; the latest sample game is vs Sin Bin. */
  const resultSetUp = async () => {
    const context = await setUp();
    const { teamA, demoPhoneService, llmClient } = context;
    const averman = await context.playerNamed(teamA.id, "Lester Averman");
    const text = async (
      result: "win" | "loss" | null,
      numbers: [number, number] | null,
    ) => {
      llmClient.reply = () => ({
        intent: "game_result",
        gameId: null,
        result,
        score: numbers && { first: numbers[0], second: numbers[1] },
        certainty: "clear",
        evidence: "",
      });
      await demoPhoneService.send(teamA.id, {
        senderId: averman.id,
        body: "result",
      });
      const thread = await demoPhoneService.listThread(teamA.id);
      return thread.at(-1)?.tag;
    };
    return { ...context, text };
  };

  test("the thread says what each result text did: saved, no change, or why it waits", async () => {
    const { text } = await resultSetUp();

    expect(await text(null, [5, 3])).toMatchObject({
      outcome: "review",
      reason: "result_no_winner",
    });
    expect(await text("loss", [5, 3])).toEqual({
      outcome: "result_saved",
      result: { outcome: "loss", ourScore: 3, theirScore: 5 },
      opponent: "Sin Bin",
    });
    expect(await text("loss", null)).toEqual({
      outcome: "result_unchanged",
      opponent: "Sin Bin",
    });
    expect(await text("win", [5, 3])).toMatchObject({
      outcome: "review",
      reason: "result_conflict",
    });
  });

  test("Reset clears results that came from texts, not the captain's own or another team's", async () => {
    const { text, demoPhoneService, gameService, teamA, teamB, repositories } =
      await resultSetUp();
    await text("win", [5, 3]);
    const [, latestB] = await repositories.gameRepository.list(teamB.id);
    const theirs = {
      outcome: "win",
      ourScore: 2,
      theirScore: 1,
      source: "sms",
      messageId: "64b000000000000000000001",
    } as const;
    await repositories.gameRepository.setResult(teamB.id, latestB.id, theirs);

    await demoPhoneService.reset(teamA.id);

    const { pastGames } = await gameService.fetchDashboard(teamA.id);
    expect(pastGames).toMatchObject([
      { game: { opponent: "Sin Bin" }, result: null },
      { result: { outcome: "win", evidence: { source: "manual" } } },
    ]);
    const stored = await repositories.gameRepository.findById(
      teamB.id,
      latestB.id,
    );
    expect(stored?.result).toEqual(theirs);
  });
});

describe("DemoPhoneService.listThread team scoping", () => {
  test("one captain's thread never shows another team's texts", async () => {
    const { demoPhoneService, teamA, teamB } = await setUp();
    await demoPhoneService.send(teamA.id, {
      senderId: UNKNOWN_SENDER,
      body: "team A only",
    });

    const thread = await demoPhoneService.listThread(teamB.id);

    expect(thread).toEqual([]);
  });
});
