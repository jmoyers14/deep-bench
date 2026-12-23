import { describe, expect, test } from "bun:test";
import type { ReviewReason } from "../../trpc.ts";
import {
  opponentOutActionLabelFor,
  readinessCopyFor,
  threadTagCopyFor,
} from "./gameDayCopy.ts";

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

  test("waiting's detail names only what's missing: the goalie, the skaters, or both", () => {
    const detailFor = (skatersIn: number, hasGoalie: boolean) =>
      readinessCopyFor({ state: "waiting", skatersIn, hasGoalie }).detail;

    expect(detailFor(2, true)).toBe("Need at least 4 skaters to play.");
    expect(detailFor(5, false)).toBe("Need a goalie to play.");
    expect(detailFor(1, false)).toBe(
      "Need a goalie and at least 4 skaters to play.",
    );
  });

  test("can't play's detail names only what's missing: the goalie, the skaters, or both", () => {
    const detailFor = (isOutOfGoalies: boolean, isOutOfSkaters: boolean) =>
      readinessCopyFor({
        state: "cant_play",
        skatersIn: 2,
        isOutOfGoalies,
        isOutOfSkaters,
      }).detail;

    expect(detailFor(false, true)).toBe("Need at least 4 skaters to play.");
    expect(detailFor(true, false)).toBe("Need a goalie to play.");
    expect(detailFor(true, true)).toBe(
      "Need a goalie and at least 4 skaters to play.",
    );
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
        opponent: null,
        isResolved: false,
      }),
    ).toEqual({ label: "Needs review · Hedged", tone: "review" });
  });

  test("a text swearing off a team names the team", () => {
    expect(
      threadTagCopyFor({
        outcome: "review",
        reason: "opponent_out",
        opponent: "Sin Bin",
        isResolved: false,
      }),
    ).toEqual({ label: "Needs review · Out vs Sin Bin", tone: "review" });
  });

  test("a text a newer one overrode says the newer status was kept", () => {
    expect(threadTagCopyFor({ outcome: "superseded" })).toEqual({
      label: "Kept newer status",
      tone: "plain",
    });
  });
});

describe("threadTagCopyFor a result", () => {
  test("a saved result shows the score", () => {
    expect(
      threadTagCopyFor({
        outcome: "result_saved",
        result: { outcome: "win", ourScore: 5, theirScore: 3 },
        opponent: "Sin Bin",
      }),
    ).toEqual({ label: "Saved · W 5–3 vs Sin Bin", tone: "neutral" });
  });

  test("a repeat of the saved result is plain", () => {
    expect(
      threadTagCopyFor({ outcome: "result_unchanged", opponent: "Sin Bin" }),
    ).toEqual({ label: "No change · already saved vs Sin Bin", tone: "plain" });
  });

  test("a result in review says why", () => {
    const labelFor = (reason: ReviewReason) =>
      threadTagCopyFor({
        outcome: "review",
        reason,
        opponent: null,
        isResolved: false,
      }).label;

    expect(labelFor("result_no_winner")).toBe("Needs review · No winner");
    expect(labelFor("result_conflict")).toBe(
      "Needs review · Different from saved",
    );
    expect(labelFor("result_no_game")).toBe(
      "Needs review · No past game to match",
    );
    expect(labelFor("result_unclear")).toBe("Needs review · Unclear result");
  });

  test("an ignored text had nothing to save, even if it was about a game", () => {
    expect(threadTagCopyFor({ outcome: "ignored" }).label).toBe(
      "Ignored · nothing to save",
    );
  });
});

describe("opponentOutActionLabelFor", () => {
  test("counts the games it covers", () => {
    expect(opponentOutActionLabelFor("Sin Bin", 2)).toBe(
      "Out for all 2 games vs Sin Bin",
    );
    expect(opponentOutActionLabelFor("Sin Bin", 1)).toBe(
      "Out for the 1 game vs Sin Bin",
    );
  });
});
