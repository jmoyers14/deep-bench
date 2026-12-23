import { countOf } from "../../format.ts";
import type {
  Game,
  GameResult,
  Outcome,
  PastGame,
  ResultEvidence,
  TeamRecord,
} from "../../trpc.ts";
import { orientedScore } from "./resultForm.ts";
import type { ResultReading, ResultThreadTag } from "./resultsContract.ts";

export const OUTCOME_LABELS: Record<Outcome, string> = {
  win: "Win",
  loss: "Loss",
  tie: "Tie",
};

export const OUTCOME_LETTERS: Record<Outcome, string> = {
  win: "W",
  loss: "L",
  tie: "T",
};

/** "5-2-1" for the header and its spoken form, or null before any result. */
export const recordLabelFor = ({
  wins,
  losses,
  ties,
}: TeamRecord): { short: string; spoken: string } | null => {
  if (wins + losses + ties === 0) {
    return null;
  }
  const lossCount = losses === 1 ? "1 loss" : `${losses} losses`;
  return {
    short: `${wins}-${losses}-${ties}`,
    spoken: `Record: ${countOf(wins, "win")}, ${lossCount}, ${countOf(ties, "tie")}`,
  };
};

/** "5–3", our score first, or null when only the outcome is known. */
export const scoreLabelFor = ({
  ourScore,
  theirScore,
}: GameResult): string | null =>
  ourScore === null || theirScore === null ? null : `${ourScore}–${theirScore}`;

export const resultLabelFor = (result: GameResult): string => {
  const score = scoreLabelFor(result);
  return score
    ? `${OUTCOME_LETTERS[result.outcome]} ${score}`
    : `${OUTCOME_LABELS[result.outcome]}, no score yet`;
};

/** What a text said, for comparing with the saved result; null when neither part was read. */
export const readingLabelFor = ({
  outcome,
  score,
}: ResultReading): string | null => {
  const texted = score && `${score.first}–${score.second}`;
  if (!outcome) {
    return texted;
  }
  if (!score) {
    return OUTCOME_LABELS[outcome];
  }
  const oriented = orientedScore(outcome, [score.first, score.second]);
  return oriented
    ? resultLabelFor({ outcome, ...oriented })
    : `${OUTCOME_LABELS[outcome]}, ${texted}`;
};

/** The two buttons on a result in review; with a result already saved, each says which one wins. */
export const resultReviewLabelsFor = (
  entered: GameResult | null,
  saved: GameResult | null,
): { save: string; dismiss: string } => {
  if (!saved) {
    return { save: "Save result", dismiss: "Dismiss" };
  }
  const dismiss = `Keep ${shortLabelFor(saved)}`;
  if (!entered || resultLabelFor(entered) === resultLabelFor(saved)) {
    return { save: "Save result", dismiss };
  }
  const isDroppingScore =
    entered.outcome === saved.outcome && !scoreLabelFor(entered);
  const suffix = isDroppingScore ? ", no score" : "";
  return { save: `Change to ${shortLabelFor(entered)}${suffix}`, dismiss };
};

const shortLabelFor = (result: GameResult): string =>
  scoreLabelFor(result) ?? OUTCOME_LABELS[result.outcome].toLowerCase();

/** Where a saved result came from: the quoted text and its sender, or the captain. */
export const evidenceLabelFor = (evidence: ResultEvidence): string => {
  if (evidence.source === "manual") {
    return "Set by you";
  }
  if (!evidence.body) {
    return "From a text"; // the text itself has since been cleared
  }
  const sender = evidence.senderName ? ` · ${evidence.senderName}` : "";
  return `“${evidence.body}”${sender}`;
};

/** The same source, short, for beside a score in review. */
export const savedByLabelFor = (evidence: ResultEvidence): string =>
  evidence.source === "manual"
    ? "set by you"
    : `from ${evidence.senderName ?? "a text"}`;

export const missingResultsNoteFor = (pastGames: PastGame[]): string | null => {
  if (pastGames.length === 0) {
    return null;
  }
  const missingCount = pastGames.filter(({ result }) => !result).length;
  return missingCount === 0
    ? "Every game has a result."
    : `${countOf(missingCount, "game")} without a result, not counted in the record.`;
};

/** The games a result can be for: under way (still on the schedule for an hour) or past. */
export const startedGames = ({
  upcoming,
  past,
  suggestedGameIds,
  now,
}: {
  upcoming: Game[];
  past: Game[];
  suggestedGameIds: string[];
  now: Date;
}): Game[] => {
  // The API only suggests started games, so its word beats a slow browser clock.
  const underWay = upcoming.filter(
    ({ id, startsAt }) =>
      new Date(startsAt) <= now || suggestedGameIds.includes(id),
  );
  return [...underWay, ...past];
};

/** The tag under a text that gave a result. */
export const resultTagLabelFor = (tag: ResultThreadTag): string => {
  const versus = tag.opponent ? ` vs ${tag.opponent}` : "";
  if (tag.outcome === "result_unchanged") {
    return `No change · already saved${versus}`;
  }
  const score = scoreLabelFor(tag.result);
  return score
    ? `Saved · ${OUTCOME_LETTERS[tag.result.outcome]} ${score}${versus}`
    : `Saved · ${OUTCOME_LABELS[tag.result.outcome]}${versus}, no score yet`;
};
