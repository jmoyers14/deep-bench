import { describe, expect, test } from "bun:test";
import {
  type FlatReading,
  type Reading,
  readingFrom,
} from "../../classification/Classification.ts";
import { buildServices } from "../../testing/buildServices.ts";
import { FakeLlmClient } from "../../testing/FakeLlmClient.ts";
import { webhookSignatureFor } from "../webhookSignature.ts";

const PACIFIC = "America/Los_Angeles";
// Tuesday Dec 15, 2026 at 10:00 AM Pacific: the morning after a game.
const TUESDAY_MORNING = new Date("2026-12-15T18:00:00Z");
const AVERMAN = "+17605550108";
const UNKNOWN_NUMBER = "+17605550199";

const reading = (overrides: Partial<FlatReading>): Reading =>
  readingFrom({
    intent: "game_result",
    gameId: null,
    opponent: null,
    status: null,
    result: null,
    score: null,
    certainty: "clear",
    evidence: "",
    ...overrides,
  });

type Outcome = "win" | "loss" | "tie";

/** What the model reads in a result text: the outcome, and the numbers in the order written. */
const resultReading = (
  result: Outcome | null,
  numbers: [number, number] | null = null,
  overrides: Partial<FlatReading> = {},
) =>
  reading({
    result,
    score: numbers && { first: numbers[0], second: numbers[1] },
    ...overrides,
  });

const scoreline = (
  outcome: Outcome,
  ourScore: number | null = null,
  theirScore: number | null = null,
) => ({ outcome, ourScore, theirScore });

/** Three played Mondays, the last one last night, and four still to play. */
const setUp = async () => {
  let now = TUESDAY_MORNING;
  const llmClient = new FakeLlmClient();
  const built = buildServices(() => now, { llmClient });
  const { teamRepository, playerRepository, gameRepository } =
    built.repositories;
  const team = await teamRepository.create({
    ownerUserId: "captain_a",
    name: "District 5",
    timeZone: PACIFIC,
    webhookSecret: "secret-a",
  });
  const averman = await playerRepository.create(team.id, {
    name: "Lester Averman",
    nicknames: ["Avs"],
    position: "F",
    phone: AVERMAN,
  });
  const gameAt = (startsAt: string, opponent: string) =>
    gameRepository.create(team.id, {
      startsAt: new Date(startsAt),
      opponent,
      rink: "",
    });
  const oldest = await gameAt("2026-12-01T04:05:00Z", "Wet Floor Signs");
  const older = await gameAt("2026-12-08T04:05:00Z", "Pylon Kings");
  const latest = await gameAt("2026-12-15T04:05:00Z", "Sin Bin");
  const upcoming = [
    await gameAt("2026-12-22T04:05:00Z", "Five Hole Society"),
    await gameAt("2026-12-29T04:05:00Z", "Sin Bin"),
    await gameAt("2027-01-05T04:05:00Z", "Biscuit Bandits"),
    await gameAt("2027-01-12T04:05:00Z", "Pylon Kings"),
  ];

  let sid = 0;
  const receive = async (body: string, from = AVERMAN) => {
    const messageSid = `SM${++sid}`;
    const rawBody = JSON.stringify({
      From: from,
      Body: body,
      MessageSid: messageSid,
    });
    await built.messageService.receive({
      teamId: team.id,
      rawBody,
      signature: webhookSignatureFor("secret-a", rawBody),
    });
    const stored = built.repositories.messageRepository.messages.find(
      (message) => message.providerMessageId === messageSid,
    );
    if (!stored) {
      throw new Error("message not stored");
    }
    return stored;
  };

  return {
    ...built,
    llmClient,
    team,
    averman,
    oldest,
    older,
    latest,
    upcoming,
    receive,
    /** Sends a text the model reads as `answer`; returns the stored message. */
    text: (body: string, answer: Reading) => {
      llmClient.reply = () => answer;
      return receive(body);
    },
    resultOf: async (gameId: string) =>
      (await gameRepository.findById(team.id, gameId))?.result ?? null,
    dashboard: () => built.gameService.fetchDashboard(team.id),
    setNow: (instant: Date) => {
      now = instant;
    },
  };
};

type Context = Awaited<ReturnType<typeof setUp>>;

const reviewItemFor = async (context: Context, messageId: string) => {
  const { reviewItems } = await context.dashboard();
  return reviewItems.find((item) => item.messageId === messageId);
};

describe("MessageService.receive: a game result", () => {
  test.each([
    ["won 5-3 boys", "win", [5, 3], scoreline("win", 5, 3)],
    ["lost 5-3", "loss", [5, 3], scoreline("loss", 3, 5)],
    ["lost 3-5", "loss", [3, 5], scoreline("loss", 3, 5)],
    ["won 3-5 lol", "win", [3, 5], scoreline("win", 5, 3)],
    ["tied 4-4", "tie", [4, 4], scoreline("tie", 4, 4)],
    ["4-4 final", null, [4, 4], scoreline("tie", 4, 4)],
    ["we won!!", "win", null, scoreline("win")],
  ] as const)(
    "'%s' is saved on the latest game, the winner getting the higher score",
    async (body, result, numbers, expected) => {
      const context = await setUp();

      const message = await context.text(
        body,
        resultReading(result, numbers && [...numbers]),
      );

      expect(await context.resultOf(context.latest.id)).toEqual({
        ...expected,
        source: "sms",
        messageId: message.id,
      });
      expect(message).toMatchObject({
        outcome: "applied",
        gameId: context.latest.id,
      });
    },
  );

  test("past games quote the text a result came from and who sent it", async () => {
    const context = await setUp();

    await context.text("won 5-3 boys", resultReading("win", [5, 3]));

    const { pastGames, record } = await context.dashboard();
    expect(pastGames[0]).toMatchObject({
      game: { id: context.latest.id },
      result: {
        ...scoreline("win", 5, 3),
        evidence: {
          source: "sms",
          body: "won 5-3 boys",
          senderName: "Lester Averman",
        },
      },
    });
    expect(record).toEqual({ wins: 1, losses: 0, ties: 0 });
  });

  test("naming an earlier game saves it on that one", async () => {
    const context = await setUp();

    await context.text(
      "beat the kings 4-2 the week before",
      resultReading("win", [4, 2], { gameId: context.older.id }),
    );

    expect(await context.resultOf(context.older.id)).toMatchObject(
      scoreline("win", 4, 2),
    );
    expect(await context.resultOf(context.latest.id)).toBeNull();
  });

  test("a result counts from puck drop", async () => {
    const context = await setUp();
    const [next] = context.upcoming;
    context.setNow(next.startsAt);

    await context.text("we won!!", resultReading("win"));

    expect(await context.resultOf(next.id)).toMatchObject(scoreline("win"));
  });
});

describe("MessageService.receive: a result when one is already saved", () => {
  test("a later text with a score and the same outcome fills the score in, and becomes the evidence", async () => {
    const context = await setUp();
    await context.text("we won!!", resultReading("win"));

    const message = await context.text("5-3!", resultReading("win", [5, 3]));

    expect(message.outcome).toBe("applied");
    expect(await context.resultOf(context.latest.id)).toMatchObject({
      ...scoreline("win", 5, 3),
      messageId: message.id,
    });
  });

  test.each([
    ["the same result again", "win", [5, 3]],
    ["a bare 'we won'", "win", null],
    ["'5-3 final' with no winner", null, [5, 3]],
    ["'3-5 final' with no winner", null, [3, 5]],
  ] as const)(
    "%s changes nothing and needs no review",
    async (_case, result, numbers) => {
      const context = await setUp();
      await context.text("won 5-3", resultReading("win", [5, 3]));
      const before = await context.resultOf(context.latest.id);

      const message = await context.text(
        "again",
        resultReading(result, numbers && [...numbers]),
      );

      expect(message.outcome).toBe("ignored");
      expect(await context.resultOf(context.latest.id)).toEqual(before);
      expect((await context.dashboard()).reviewItems).toEqual([]);
    },
  );

  test.each([
    ["a different score", "win", [4, 2]],
    ["a different outcome", "loss", [5, 3]],
    ["a different outcome with no score", "loss", null],
    ["a different score with no winner", null, [4, 2]],
  ] as const)(
    "%s goes to review as a conflict and the saved result stands",
    async (_case, result, numbers) => {
      const context = await setUp();
      await context.text("won 5-3", resultReading("win", [5, 3]));
      const before = await context.resultOf(context.latest.id);

      const message = await context.text(
        "nope",
        resultReading(result, numbers && [...numbers]),
      );

      expect(message.outcome).toBe("review");
      expect(await context.resultOf(context.latest.id)).toEqual(before);
      expect(await reviewItemFor(context, message.id)).toMatchObject({
        reason: "result_conflict",
        suggestedGameId: context.latest.id,
      });
    },
  );

  test("a text never replaces the captain's own different result", async () => {
    const context = await setUp();
    await context.gameService.setResult(context.team.id, {
      gameId: context.latest.id,
      ...scoreline("loss", 1, 2),
      source: "manual",
    });

    const message = await context.text("won 5-3", resultReading("win", [5, 3]));

    expect(message.outcome).toBe("review");
    expect(await context.resultOf(context.latest.id)).toMatchObject({
      ...scoreline("loss", 1, 2),
      source: "manual",
    });
  });

  test("a different result saved after the game was read still isn't overwritten: the write itself refuses", async () => {
    const context = await setUp();
    const { gameRepository } = context.repositories;
    const manual = {
      ...scoreline("loss", 1, 2),
      source: "manual" as const,
      messageId: null,
    };
    // Saves the captain's result in the gap between the text's last read of
    // the game and its write.
    const fillInResult = gameRepository.fillInResult.bind(gameRepository);
    gameRepository.fillInResult = async (teamId, gameId, result) => {
      await gameRepository.setResult(teamId, gameId, manual);
      return fillInResult(teamId, gameId, result);
    };

    const message = await context.text("won 5-3", resultReading("win", [5, 3]));

    expect(await context.resultOf(context.latest.id)).toEqual(manual);
    expect(message.outcome).toBe("review");
  });

  test("two different results arriving at once: one is saved, the other goes to review", async () => {
    const context = await setUp();
    context.llmClient.reply = ({ body }) =>
      body === "won 5-3"
        ? resultReading("win", [5, 3])
        : resultReading("win", [6, 3]);

    const messages = await Promise.all([
      context.receive("won 5-3"),
      context.receive("won 6-3"),
    ]);

    expect(messages.map((message) => message.outcome).sort()).toEqual([
      "applied",
      "review",
    ]);
    const saved = messages.find((message) => message.outcome === "applied");
    expect(await context.resultOf(context.latest.id)).toMatchObject({
      messageId: saved?.id,
    });
  });
});

describe("MessageService.receive: a result the captain has to look at", () => {
  test.each([
    [
      "'5-3 final' with nothing saved",
      resultReading(null, [5, 3]),
      "result_no_winner",
    ],
    ["a win at 4-4", resultReading("win", [4, 4]), "result_unclear"],
    ["a tie at 5-3", resultReading("tie", [5, 3]), "result_unclear"],
    ["an absurd score", resultReading("win", [500, 3]), "result_unclear"],
    [
      "a result and an availability in one text",
      resultReading("win", [5, 3], { certainty: "ambiguous" }),
      "result_unclear",
    ],
    ["neither outcome nor score", resultReading(null), "result_unclear"],
  ] as const)(
    "%s goes to review and saves nothing",
    async (_case, answer, reason) => {
      const context = await setUp();

      const message = await context.text("hmm", answer);

      expect(message.outcome).toBe("review");
      expect(await context.resultOf(context.latest.id)).toBeNull();
      expect(await reviewItemFor(context, message.id)).toMatchObject({
        reason,
        suggestedGameId: context.latest.id,
      });
    },
  );

  test("the review item says what the text said, the numbers in the order written", async () => {
    const context = await setUp();

    const message = await context.text(
      "3-5 final",
      resultReading(null, [3, 5]),
    );

    expect(await reviewItemFor(context, message.id)).toMatchObject({
      resultReading: { outcome: null, score: { first: 3, second: 5 } },
    });
  });

  test("a result text waiting for review isn't a reply to a game", async () => {
    const context = await setUp();
    const [next] = context.upcoming;
    context.setNow(new Date(next.startsAt.getTime() + 60_000));

    await context.text("5-3 final", resultReading(null, [5, 3]));

    const { games } = await context.dashboard();
    expect(games[0]).toMatchObject({
      game: { id: next.id },
      readiness: { state: "no_replies" },
    });
  });

  test("a result from an unknown number goes to review unread", async () => {
    const context = await setUp();

    const message = await context.receive("won 5-3", UNKNOWN_NUMBER);

    expect(context.llmClient.requests).toEqual([]);
    expect(await reviewItemFor(context, message.id)).toMatchObject({
      reason: "unknown_sender",
      resultReading: null,
    });
  });
});

describe("MessageService.receive: played and upcoming games", () => {
  test("the model is offered the last two games played, marked as played, then the next three", async () => {
    const context = await setUp();

    await context.text("hi", reading({ intent: "chatter" }));

    const [request] = context.llmClient.requests;
    expect(request.games.map(({ id, isPlayed }) => [id, isPlayed])).toEqual([
      [context.older.id, true],
      [context.latest.id, true],
      [context.upcoming[0].id, false],
      [context.upcoming[1].id, false],
      [context.upcoming[2].id, false],
    ]);
  });

  test("availability never lands on a played game, nor slides to the next one", async () => {
    const context = await setUp();

    const message = await context.text(
      "I was in last monday",
      reading({
        intent: "availability",
        status: "in",
        gameId: context.latest.id,
      }),
    );

    expect(message).toMatchObject({ outcome: "review", gameId: null });
    expect(context.repositories.availabilityRepository.availabilities).toEqual(
      [],
    );
  });

  test("a result never lands on a game that hasn't started, nor slides to the last one", async () => {
    const context = await setUp();

    const message = await context.text(
      "beat five hole 5-3",
      resultReading("win", [5, 3], { gameId: context.upcoming[0].id }),
    );

    expect(message).toMatchObject({ outcome: "review", gameId: null });
    expect((await context.dashboard()).record.wins).toBe(0);
  });

  test("'in' with no game named still means the next upcoming game", async () => {
    const context = await setUp();

    const message = await context.text(
      "in",
      reading({ intent: "availability", status: "in" }),
    );

    expect(message).toMatchObject({
      outcome: "applied",
      gameId: context.upcoming[0].id,
    });
  });

  test("with no game named and none played in the last 7 days, a result goes to review with no game", async () => {
    const context = await setUp();
    const { games } = context.repositories.gameRepository;
    games.splice(
      games.findIndex((game) => game.id === context.latest.id),
      1,
    );
    context.setNow(new Date("2026-12-15T04:05:01Z")); // 7 days and a second after `older`

    const message = await context.text("won 5-3", resultReading("win", [5, 3]));

    expect(message).toMatchObject({ outcome: "review", gameId: null });
    expect(await reviewItemFor(context, message.id)).toMatchObject({
      reason: "result_no_game",
      suggestedGameId: null,
    });
    await context.messageService.resolve(context.team.id, message.id, {
      decision: "dismiss",
    });
    expect((await context.dashboard()).reviewItems).toEqual([]);
  });

  test("the 7 days are counted on the team's clock, so the week the clocks go back still counts", async () => {
    const context = await setUp();
    const played = await context.repositories.gameRepository.create(
      context.team.id,
      {
        startsAt: new Date("2026-10-27T03:05:00Z"), // Mon Oct 26, 8:05 PM PDT
        opponent: "Sin Bin",
        rink: "",
      },
    );
    context.setNow(new Date("2026-11-03T03:30:00Z")); // Mon Nov 2, 7:30 PM PST

    await context.text("won 5-3", resultReading("win", [5, 3]));

    expect(await context.resultOf(played.id)).toMatchObject(
      scoreline("win", 5, 3),
    );
  });
});

describe("MessageService.resolve: a game result", () => {
  const inReview = async (
    answer = resultReading("win", [5, 3], { certainty: "ambiguous" }),
  ) => {
    const context = await setUp();
    const { id } = await context.text("won 5-3, and I'm out next week", answer);
    const resolve = (
      result: ReturnType<typeof scoreline>,
      gameId = context.latest.id,
    ) =>
      context.messageService.resolve(context.team.id, id, {
        decision: "result",
        gameId,
        result,
      });
    return { ...context, messageId: id, resolve };
  };

  test("saving what the text said keeps the text as the evidence", async () => {
    const context = await inReview();

    const outcome = await context.resolve(scoreline("win", 5, 3));

    expect(outcome).toEqual({ isApplied: true, updatedGameCount: 1 });
    expect(await context.resultOf(context.latest.id)).toEqual({
      ...scoreline("win", 5, 3),
      source: "sms",
      messageId: context.messageId,
    });
    expect((await context.dashboard()).reviewItems).toEqual([]);
  });

  test("saving something else is the captain's own: set by hand, quoting nobody", async () => {
    const context = await inReview();

    await context.resolve(scoreline("win", 5, 2));

    expect(await context.resultOf(context.latest.id)).toEqual({
      ...scoreline("win", 5, 2),
      source: "manual",
      messageId: null,
    });
  });

  test("the winner of a '5-3 final' is the captain's word, not the text's", async () => {
    const context = await inReview(resultReading(null, [5, 3]));

    await context.resolve(scoreline("loss", 3, 5));

    expect(await context.resultOf(context.latest.id)).toMatchObject({
      ...scoreline("loss", 3, 5),
      source: "manual",
    });
  });

  test("the captain can put it on a different played game, replacing a saved result", async () => {
    const context = await inReview();
    await context.gameService.setResult(context.team.id, {
      gameId: context.oldest.id,
      ...scoreline("tie", 1, 1),
      source: "manual",
    });

    await context.resolve(scoreline("win", 5, 3), context.oldest.id);

    expect(await context.resultOf(context.oldest.id)).toMatchObject(
      scoreline("win", 5, 3),
    );
    expect(await context.resultOf(context.latest.id)).toBeNull();
  });

  test("dismissing saves nothing", async () => {
    const context = await inReview();

    await context.messageService.resolve(context.team.id, context.messageId, {
      decision: "dismiss",
    });

    expect(await context.resultOf(context.latest.id)).toBeNull();
    expect((await context.dashboard()).reviewItems).toEqual([]);
  });

  test("a result that doesn't add up, or for a game not started, is refused and stays in review", async () => {
    const context = await inReview();

    await expect(context.resolve(scoreline("win", 3, 5))).rejects.toMatchObject(
      { code: "BAD_REQUEST" },
    );
    await expect(
      context.resolve(scoreline("win", 5, 3), context.upcoming[0].id),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

    expect((await context.dashboard()).reviewItems).toHaveLength(1);
  });

  test.each(["in", "out", "out_for_opponent"] as const)(
    "'%s' is refused on a result text",
    async (decision) => {
      const context = await inReview();

      const resolving = context.messageService.resolve(
        context.team.id,
        context.messageId,
        { decision, gameId: context.upcoming[0].id },
      );

      await expect(resolving).rejects.toMatchObject({ code: "BAD_REQUEST" });
      expect(
        context.repositories.availabilityRepository.availabilities,
      ).toEqual([]);
      expect((await context.dashboard()).reviewItems).toHaveLength(1);
    },
  );

  test("a text that isn't about a result can't be resolved with one", async () => {
    const context = await inReview(
      reading({
        intent: "availability",
        status: "in",
        certainty: "ambiguous",
      }),
    );

    await expect(context.resolve(scoreline("win", 5, 3))).rejects.toMatchObject(
      { code: "BAD_REQUEST" },
    );
    expect(await context.resultOf(context.latest.id)).toBeNull();
  });

  test("another team's result text is not found, and another team's game can't be chosen", async () => {
    const context = await inReview();
    const teamB = await context.repositories.teamRepository.create({
      ownerUserId: "captain_b",
      name: "Other Team",
      timeZone: PACIFIC,
      webhookSecret: "secret-b",
    });
    const theirGame = await context.repositories.gameRepository.create(
      teamB.id,
      { startsAt: context.latest.startsAt, opponent: "Sin Bin", rink: "" },
    );

    const theirCaptain = context.messageService.resolve(
      teamB.id,
      context.messageId,
      {
        decision: "result",
        gameId: theirGame.id,
        result: scoreline("win", 5, 3),
      },
    );
    await expect(theirCaptain).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(
      context.resolve(scoreline("win", 5, 3), theirGame.id),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });

    const { record } = await context.gameService.fetchDashboard(teamB.id);
    expect(record.wins).toBe(0);
    expect((await context.dashboard()).reviewItems).toHaveLength(1);
  });
});
