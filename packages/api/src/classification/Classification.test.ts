import { describe, expect, test } from "bun:test";
import { type FlatReading, readingFrom } from "./Classification.ts";

const base = { gameId: null, certainty: "clear", evidence: "x" } as const;
/** Every optional field filled in, as a model that ignored the instructions might. */
const overfilled = {
  ...base,
  status: "out",
  opponent: "Sin Bin",
  result: "win",
  score: { first: 5, second: 3 },
} as const;

describe("readingFrom", () => {
  test("keeps only the fields that belong to the intent", () => {
    const read = (intent: FlatReading["intent"]) =>
      readingFrom({ ...overfilled, intent });

    expect(read("availability")).toEqual({
      ...base,
      intent: "availability",
      status: "out",
    });
    expect(read("opponent_out")).toEqual({
      ...base,
      intent: "opponent_out",
      opponent: "Sin Bin",
    });
    expect(read("game_result")).toEqual({
      ...base,
      intent: "game_result",
      result: "win",
      score: { first: 5, second: 3 },
    });
    expect(read("chatter")).toEqual({ ...base, intent: "chatter" });
    expect(read("question")).toEqual({ ...base, intent: "question" });
    expect(read("sub_offer")).toEqual({ ...base, intent: "sub_offer" });
  });
});
