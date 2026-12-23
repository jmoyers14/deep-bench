import { describe, expect, test } from "bun:test";
import type { Game, GameResult, PastGame } from "../../trpc.ts";
import {
  evidenceLabelFor,
  missingResultsNoteFor,
  readingLabelFor,
  recordLabelFor,
  resultLabelFor,
  resultReviewLabelsFor,
  resultTagLabelFor,
  savedByLabelFor,
  startedGames,
} from "./resultCopy.ts";

const won = (ourScore: number, theirScore: number): GameResult => ({
  outcome: "win",
  ourScore,
  theirScore,
});
const wonNoScore: GameResult = {
  outcome: "win",
  ourScore: null,
  theirScore: null,
};
const lostNoScore: GameResult = { ...wonNoScore, outcome: "loss" };

const gameAt = (id: string, startsAt: string) =>
  ({ id, startsAt, opponent: "Sin Bin" }) as Game;

describe("recordLabelFor", () => {
  test("reads wins, losses, ties", () => {
    expect(recordLabelFor({ wins: 5, losses: 2, ties: 1 })).toEqual({
      short: "5-2-1",
      spoken: "Record: 5 wins, 2 losses, 1 tie",
    });
  });

  test("singular counts read as singular", () => {
    expect(recordLabelFor({ wins: 1, losses: 1, ties: 0 })?.spoken).toBe(
      "Record: 1 win, 1 loss, 0 ties",
    );
  });

  test("no results, no record", () => {
    expect(recordLabelFor({ wins: 0, losses: 0, ties: 0 })).toBeNull();
  });
});

describe("resultLabelFor", () => {
  test("puts our score first, with the outcome's letter", () => {
    expect(
      resultLabelFor({ outcome: "loss", ourScore: 2, theirScore: 5 }),
    ).toBe("L 2–5");
  });

  test("a win with no score says so", () => {
    expect(resultLabelFor(wonNoScore)).toBe("Win, no score yet");
  });
});

describe("readingLabelFor", () => {
  test("a score with an outcome reads our score first", () => {
    expect(
      readingLabelFor({ outcome: "loss", score: { first: 5, second: 2 } }),
    ).toBe("L 2–5");
  });

  test("a score with no winner stays as texted", () => {
    expect(
      readingLabelFor({ outcome: null, score: { first: 2, second: 5 } }),
    ).toBe("2–5");
  });

  test("an outcome alone is a word, and nothing is null", () => {
    expect(readingLabelFor({ outcome: "tie", score: null })).toBe("Tie");
    expect(readingLabelFor({ outcome: null, score: null })).toBeNull();
  });

  test("a score that contradicts the outcome stays as texted", () => {
    expect(
      readingLabelFor({ outcome: "win", score: { first: 3, second: 3 } }),
    ).toBe("Win, 3–3");
  });
});

describe("resultReviewLabelsFor", () => {
  test("a conflict names both scores", () => {
    expect(resultReviewLabelsFor(won(4, 3), won(4, 2))).toEqual({
      save: "Change to 4–3",
      dismiss: "Keep 4–2",
    });
  });

  test("a conflict with no scores names the outcomes", () => {
    expect(resultReviewLabelsFor(lostNoScore, wonNoScore)).toEqual({
      save: "Change to loss",
      dismiss: "Keep win",
    });
  });

  test("dropping a saved score says that's what it does", () => {
    expect(resultReviewLabelsFor(wonNoScore, won(4, 2)).save).toBe(
      "Change to win, no score",
    );
  });

  test("nothing saved for the game: save or dismiss", () => {
    expect(resultReviewLabelsFor(won(4, 3), null)).toEqual({
      save: "Save result",
      dismiss: "Dismiss",
    });
  });

  test("an unfinished form, or the same result, doesn't offer a change", () => {
    expect(resultReviewLabelsFor(null, won(4, 2)).save).toBe("Save result");
    expect(resultReviewLabelsFor(won(4, 2), won(4, 2)).save).toBe(
      "Save result",
    );
  });
});

describe("missingResultsNoteFor", () => {
  const past = (result: GameResult | null): PastGame => ({
    game: gameAt("g", "2026-12-14T00:00:00Z"),
    result: result && { ...result, evidence: { source: "manual" } },
  });

  test("counts the games left out of the record", () => {
    expect(missingResultsNoteFor([past(won(4, 2)), past(null)])).toBe(
      "1 game without a result, not counted in the record.",
    );
  });

  test("says when none are missing, and nothing with no games", () => {
    expect(missingResultsNoteFor([past(won(4, 2))])).toBe(
      "Every game has a result.",
    );
    expect(missingResultsNoteFor([])).toBeNull();
  });
});

describe("startedGames", () => {
  const now = new Date("2026-12-15T04:30:00Z");
  const live = gameAt("live", "2026-12-15T04:05:00Z");
  const next = gameAt("next", "2026-12-22T04:05:00Z");
  const past = gameAt("past", "2026-12-08T04:05:00Z");

  test("offers the game under way and the past ones, not one still to start", () => {
    const games = startedGames({
      upcoming: [live, next],
      past: [past],
      suggestedGameIds: [],
      now,
    });

    expect(games.map(({ id }) => id)).toEqual(["live", "past"]);
  });

  test("a game the API suggested counts as started even if this clock is behind", () => {
    const games = startedGames({
      upcoming: [next],
      past: [],
      suggestedGameIds: ["next"],
      now,
    });

    expect(games.map(({ id }) => id)).toEqual(["next"]);
  });
});

describe("resultTagLabelFor", () => {
  test("a saved result names the score and opponent", () => {
    expect(
      resultTagLabelFor({
        outcome: "result_saved",
        result: won(5, 3),
        opponent: "Sin Bin",
      }),
    ).toBe("Saved · W 5–3 vs Sin Bin");
  });

  test("a saved win with no score says the score is still missing", () => {
    expect(
      resultTagLabelFor({
        outcome: "result_saved",
        result: wonNoScore,
        opponent: "Sin Bin",
      }),
    ).toBe("Saved · Win vs Sin Bin, no score yet");
  });

  test("a repeat of the saved result changes nothing", () => {
    expect(
      resultTagLabelFor({ outcome: "result_unchanged", opponent: "Sin Bin" }),
    ).toBe("No change · already saved vs Sin Bin");
  });

  test("a game since removed leaves the opponent out", () => {
    expect(
      resultTagLabelFor({
        outcome: "result_saved",
        result: won(5, 3),
        opponent: null,
      }),
    ).toBe("Saved · W 5–3");
    expect(
      resultTagLabelFor({ outcome: "result_unchanged", opponent: null }),
    ).toBe("No change · already saved");
  });
});

describe("evidenceLabelFor", () => {
  test("quotes the text and names its sender", () => {
    expect(
      evidenceLabelFor({
        source: "sms",
        body: "Beat Sin Bin 5-3 boys",
        senderName: "Lester Averman",
      }),
    ).toBe("“Beat Sin Bin 5-3 boys” · Lester Averman");
  });

  test("a sender who left the roster isn't named", () => {
    expect(
      evidenceLabelFor({ source: "sms", body: "we won!!", senderName: null }),
    ).toBe("“we won!!”");
  });

  test("a text that's gone isn't quoted as empty", () => {
    expect(
      evidenceLabelFor({ source: "sms", body: "", senderName: null }),
    ).toBe("From a text");
  });

  test("the captain's own entry", () => {
    expect(evidenceLabelFor({ source: "manual" })).toBe("Set by you");
  });
});

describe("savedByLabelFor", () => {
  test("names the sender, or the captain, or just a text", () => {
    const sms = { source: "sms", body: "we won!!" } as const;

    expect(savedByLabelFor({ ...sms, senderName: "Guy Germaine" })).toBe(
      "from Guy Germaine",
    );
    expect(savedByLabelFor({ ...sms, senderName: null })).toBe("from a text");
    expect(savedByLabelFor({ source: "manual" })).toBe("set by you");
  });
});
