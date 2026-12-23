import { describe, expect, test } from "bun:test";
import {
  formForReading,
  formForResult,
  resultFormHintFor,
  resultFrom,
  withOutcome,
  withScore,
} from "./resultForm.ts";

const blank = formForResult(null);
const threeTwoFinal = formForReading({
  outcome: null,
  score: { first: 3, second: 2 },
});

describe("formForReading", () => {
  test("a loss texted high score first puts the lower number on our side", () => {
    const form = formForReading({
      outcome: "loss",
      score: { first: 5, second: 2 },
    });

    expect(resultFrom(form)).toEqual({
      outcome: "loss",
      ourScore: 2,
      theirScore: 5,
    });
  });

  test("a win texted low score first puts the higher number on our side", () => {
    const form = formForReading({
      outcome: "win",
      score: { first: 3, second: 5 },
    });

    expect(form).toMatchObject({ ourScore: "5", theirScore: "3" });
  });

  test("a score with no winner leaves the fields blank instead of guessing", () => {
    expect(threeTwoFinal).toMatchObject({
      outcome: null,
      ourScore: "",
      theirScore: "",
    });
    expect(resultFrom(threeTwoFinal)).toBeNull();
  });

  test("a win with an even score leaves the numbers for the captain", () => {
    const form = formForReading({
      outcome: "win",
      score: { first: 3, second: 3 },
    });

    expect(form).toMatchObject({
      outcome: "win",
      ourScore: "",
      theirScore: "",
    });
  });
});

describe("withOutcome", () => {
  test("picking win or loss fills in the texted score the right way round", () => {
    expect(withOutcome(threeTwoFinal, "win")).toMatchObject({
      ourScore: "3",
      theirScore: "2",
    });
    expect(withOutcome(threeTwoFinal, "loss")).toMatchObject({
      ourScore: "2",
      theirScore: "3",
    });
  });

  test("changing the pick turns the numbers around", () => {
    const won = withOutcome(threeTwoFinal, "win");

    expect(withOutcome(won, "loss")).toMatchObject({
      ourScore: "2",
      theirScore: "3",
    });
  });

  test("picking tie clears uneven numbers, and picking win brings them back", () => {
    const saved = formForResult({ outcome: "win", ourScore: 5, theirScore: 3 });
    const tied = withOutcome(saved, "tie");

    expect(tied).toMatchObject({
      outcome: "tie",
      ourScore: "",
      theirScore: "",
    });
    expect(withOutcome(tied, "win")).toMatchObject({
      ourScore: "5",
      theirScore: "3",
    });
  });

  test("a half-typed score is kept", () => {
    const form = withOutcome(withScore(blank, "ourScore", "4"), "win");

    expect(form).toMatchObject({ ourScore: "4", theirScore: "" });
  });
});

describe("withScore", () => {
  test("the outcome follows the numbers once both are typed", () => {
    const outcomeFor = (ours: string, theirs: string) =>
      withScore(withScore(blank, "ourScore", ours), "theirScore", theirs)
        .outcome;

    expect(outcomeFor("5", "3")).toBe("win");
    expect(outcomeFor("2", "10")).toBe("loss");
    expect(outcomeFor("0", "0")).toBe("tie");
  });

  test("only digits get in, two at most, with no leading zero", () => {
    expect(withScore(blank, "ourScore", "a1b23").ourScore).toBe("12");
    expect(withScore(blank, "ourScore", "05").ourScore).toBe("5");
    expect(withScore(blank, "ourScore", "x").ourScore).toBe("");
  });
});

describe("resultFrom", () => {
  test("a win with no score saves with both scores null", () => {
    expect(resultFrom(withOutcome(blank, "win"))).toEqual({
      outcome: "win",
      ourScore: null,
      theirScore: null,
    });
  });

  test("one score without the other can't be saved", () => {
    const form = withScore(withOutcome(blank, "win"), "ourScore", "4");

    expect(resultFrom(form)).toBeNull();
  });
});

describe("resultFormHintFor", () => {
  test("a texted score with no winner asks for the pick that fills it in", () => {
    expect(resultFormHintFor(threeTwoFinal)).toBe(
      "Pick win or loss to fill in 3–2.",
    );
  });

  test("an even score with no outcome asks for a tie", () => {
    const form = formForReading({
      outcome: null,
      score: { first: 3, second: 3 },
    });

    expect(resultFormHintFor(form)).toBe("Pick tie to fill in 3–3.");
  });

  test("half a score asks for the other half", () => {
    expect(resultFormHintFor(withScore(blank, "ourScore", "4"))).toBe(
      "Add both scores, or leave both blank.",
    );
  });

  test("an outcome alone is fine", () => {
    expect(resultFormHintFor(withOutcome(blank, "win"))).toBe(
      "No score is fine. You can add it later.",
    );
  });

  test("nothing to say about a blank or complete form", () => {
    expect(resultFormHintFor(blank)).toBeNull();
    expect(resultFormHintFor(withOutcome(threeTwoFinal, "win"))).toBeNull();
  });
});
