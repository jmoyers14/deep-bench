import { describe, expect, test } from "bun:test";
import { readinessCopyFor, threadTagCopyFor } from "./gameDayCopy.ts";

describe("readinessCopyFor", () => {
  test("ready counts the skaters and the goalie", () => {
    expect(readinessCopyFor({ state: "ready", skatersIn: 7 })).toMatchObject({
      chip: "Ready",
      title: "Ready — 7 skaters + goalie",
      tone: "ready",
    });
  });

  test("short says how many more the bench needs", () => {
    expect(
      readinessCopyFor({ state: "short", skatersIn: 5, skatersNeeded: 1 }),
    ).toMatchObject({
      title: "Short — 5 skaters",
      detail: "Need 1 more for a full bench.",
      tone: "short",
    });
  });

  test("can't play names what's missing: the goalie, the skaters, or both", () => {
    const titleFor = (
      skatersIn: number,
      isOutOfGoalies: boolean,
      isOutOfSkaters: boolean,
    ) =>
      readinessCopyFor({
        state: "cant_play",
        skatersIn,
        isOutOfGoalies,
        isOutOfSkaters,
      }).title;

    expect(titleFor(7, true, false)).toBe("Can't play — no goalie");
    expect(titleFor(1, false, true)).toBe("Can't play — 1 skater");
    expect(titleFor(2, true, true)).toBe("Can't play — no goalie, 2 skaters");
  });

  test("waiting is amber, not an alarm, and says the goalie hasn't come in yet", () => {
    expect(
      readinessCopyFor({ state: "waiting", skatersIn: 1, hasGoalie: false }),
    ).toMatchObject({
      chip: "Waiting",
      title: "Waiting — 1 skater, no goalie yet",
      tone: "review",
    });
    expect(
      readinessCopyFor({ state: "waiting", skatersIn: 2, hasGoalie: true })
        .title,
    ).toBe("Waiting — 2 skaters + goalie");
  });
});

describe("threadTagCopyFor", () => {
  test("an applied text names its status and opponent", () => {
    expect(
      threadTagCopyFor({
        outcome: "applied",
        status: "out",
        opponent: "Pylon Kings",
      }),
    ).toEqual({ label: "Out · vs Pylon Kings", tone: "neutral" });
  });

  test("a text in review says why", () => {
    expect(
      threadTagCopyFor({
        outcome: "review",
        reason: "hedged",
        isResolved: false,
      }),
    ).toEqual({ label: "Needs review · Hedged", tone: "review" });
  });

  test("a text a newer one overrode says the newer status was kept", () => {
    expect(threadTagCopyFor({ outcome: "superseded" })).toEqual({
      label: "Kept newer status",
      tone: "plain",
    });
  });
});
