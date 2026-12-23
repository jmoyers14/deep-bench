import { countOf } from "../../format.ts";
import type {
  GameResult,
  PlayerStatus,
  Readiness,
  ReviewReason,
  ThreadTag,
} from "../../trpc.ts";

/** Which status color a readiness or tag wears: each one means something (CLAUDE.md, Design). */
export type Tone =
  "neutral" | "ready" | "review" | "short" | "danger" | "plain";

export interface ReadinessCopy {
  chip: string;
  title: string;
  detail: string;
  tone: Tone;
}

/** The chip and banner wording from docs/ux.md, "Readiness and status". */
export const readinessCopyFor = (readiness: Readiness): ReadinessCopy => {
  switch (readiness.state) {
    case "no_replies":
      return {
        chip: "No replies yet",
        title: "No replies yet",
        detail: "Need a goalie and 6 skaters to be ready.",
        tone: "neutral",
      };
    case "ready":
      return {
        chip: "Ready",
        title: `Ready — ${countOf(readiness.skatersIn, "skater")} + goalie`,
        detail: "Enough for a full bench.",
        tone: "ready",
      };
    case "short":
      return {
        chip: "Short",
        title: `Short — ${countOf(readiness.skatersIn, "skater")}`,
        detail: `Need ${readiness.skatersNeeded} more for a full bench.`,
        tone: "short",
      };
    case "waiting":
      return {
        chip: "Waiting",
        title: `Waiting — ${countOf(readiness.skatersIn, "skater")}${readiness.hasGoalie ? " + goalie" : ", no goalie yet"}`,
        detail: missingDetailFor({
          needsGoalie: !readiness.hasGoalie,
          needsSkaters: readiness.skatersIn < MIN_SKATERS,
        }),
        tone: "review",
      };
    case "cant_play":
      return {
        chip: "Can't play",
        title: `Can't play — ${cantPlayReasonFor(readiness)}`,
        detail: missingDetailFor({
          needsGoalie: readiness.isOutOfGoalies,
          needsSkaters: readiness.isOutOfSkaters,
        }),
        tone: "danger",
      };
  }
};

/** The fewest skaters a game can be played with (the API's readiness rule, docs/sample-data.md). */
const MIN_SKATERS = 4;

const missingDetailFor = ({
  needsGoalie,
  needsSkaters,
}: {
  needsGoalie: boolean;
  needsSkaters: boolean;
}): string => {
  if (needsGoalie && needsSkaters) {
    return `Need a goalie and at least ${MIN_SKATERS} skaters to play.`;
  }
  return needsGoalie
    ? "Need a goalie to play."
    : `Need at least ${MIN_SKATERS} skaters to play.`;
};

const cantPlayReasonFor = ({
  skatersIn,
  isOutOfGoalies,
  isOutOfSkaters,
}: {
  skatersIn: number;
  isOutOfGoalies: boolean;
  isOutOfSkaters: boolean;
}): string => {
  const skaters = countOf(skatersIn, "skater");
  if (isOutOfGoalies && isOutOfSkaters) {
    return `no goalie, ${skaters}`;
  }
  return isOutOfGoalies ? "no goalie" : skaters;
};

export const STATUS_LABELS: Record<PlayerStatus, string> = {
  in: "In",
  maybe: "Maybe",
  out: "Out",
  no_response: "No reply",
};

/** The captain's pill cycles No reply → In → Out → No reply; a model's "maybe" moves on to In. */
export const NEXT_STATUS: Record<PlayerStatus, "in" | "out" | null> = {
  no_response: "in",
  maybe: "in",
  in: "out",
  out: null,
};

const REVIEW_REASON_LABELS: Record<ReviewReason, string> = {
  unknown_sender: "Unknown number",
  unreadable: "Couldn't read it",
  question: "Question",
  sub_offer: "Sub offer",
  opponent_out: "Out vs a team",
  unknown_opponent: "Out vs a team not on the schedule",
  hedged: "Hedged",
  no_game: "No game named",
  result_no_winner: "Result with no winner",
  result_conflict: "Different result saved",
  result_no_game: "Result with no played game to match",
  result_unclear: "Unclear result",
};

/** Why a text waits for review; a text swearing off a team names it ("Out vs Sin Bin"). */
export const reviewReasonLabelFor = ({
  reason,
  opponent,
}: {
  reason: ReviewReason;
  opponent: string | null;
}): string =>
  reason === "opponent_out" && opponent
    ? `Out vs ${opponent}`
    : REVIEW_REASON_LABELS[reason];

/** The one action on an "Out vs <team>" review item. */
export const opponentOutActionLabelFor = (
  opponent: string,
  gameCount: number,
): string =>
  gameCount === 1
    ? `Out for the 1 game vs ${opponent}`
    : `Out for all ${gameCount} games vs ${opponent}`;

/** "Win 5–3", our score first; just "Win" when no score was given. */
const resultLabelFor = ({
  outcome,
  ourScore,
  theirScore,
}: GameResult): string =>
  ourScore === null || theirScore === null
    ? OUTCOME_LABELS[outcome]
    : `${OUTCOME_LABELS[outcome]} ${ourScore}–${theirScore}`;

const OUTCOME_LABELS: Record<GameResult["outcome"], string> = {
  win: "Win",
  loss: "Loss",
  tie: "Tie",
};

const withOpponent = (label: string, opponent: string | null): string =>
  opponent ? `${label} · vs ${opponent}` : label;

/** The tag under a bubble in the demo phone: what the app did with that text. */
export const threadTagCopyFor = (
  tag: ThreadTag,
): { label: string; tone: Tone } => {
  if (tag.outcome === "ignored") {
    return { label: "Ignored · not about a game", tone: "plain" };
  }
  if (tag.outcome === "superseded") {
    return { label: "Kept newer status", tone: "plain" };
  }
  if (tag.outcome === "result_saved") {
    return {
      label: withOpponent(resultLabelFor(tag.result), tag.opponent),
      tone: "neutral",
    };
  }
  if (tag.outcome === "result_unchanged") {
    return {
      label: withOpponent("Result already saved", tag.opponent),
      tone: "plain",
    };
  }
  if (tag.outcome === "review") {
    const reason = reviewReasonLabelFor(tag);
    return tag.isResolved
      ? { label: `Reviewed · ${reason}`, tone: "plain" }
      : { label: `Needs review · ${reason}`, tone: "review" };
  }
  const status = tag.status ? STATUS_LABELS[tag.status] : "Applied";
  const label = withOpponent(status, tag.opponent);
  if (tag.status === "in") {
    return { label, tone: "ready" };
  }
  return { label, tone: tag.status === "maybe" ? "review" : "neutral" };
};
