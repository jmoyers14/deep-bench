import type { GameResult, Outcome } from "../../trpc.ts";
import type { ResultReading } from "./resultsContract.ts";

/** What's in the result fields: typed text, so a half-entered score can exist. */
export interface ResultForm {
  outcome: Outcome | null;
  ourScore: string;
  theirScore: string;
  /** The last full score, texted or typed, for a later pick to fill in. */
  knownScore: [number, number] | null;
}

type ScoreField = "ourScore" | "theirScore";

const BLANK_SCORE = { ourScore: "", theirScore: "" };

/** The winner gets the higher number, whichever order the text put them in. */
export const orientedScore = (
  outcome: Outcome,
  [first, second]: [number, number],
): { ourScore: number; theirScore: number } | null => {
  if ((first === second) !== (outcome === "tie")) {
    return null; // an even score is a tie, and only a tie is even
  }
  const high = Math.max(first, second);
  const low = Math.min(first, second);
  return outcome === "loss"
    ? { ourScore: low, theirScore: high }
    : { ourScore: high, theirScore: low };
};

export const formForResult = (result: GameResult | null): ResultForm => {
  if (!result) {
    return { outcome: null, ...BLANK_SCORE, knownScore: null };
  }
  const { outcome, ourScore, theirScore } = result;
  if (ourScore === null || theirScore === null) {
    return { outcome, ...BLANK_SCORE, knownScore: null };
  }
  return {
    outcome,
    ourScore: String(ourScore),
    theirScore: String(theirScore),
    knownScore: [ourScore, theirScore],
  };
};

/** With no winner the fields start blank: whose number is whose would be a guess. */
export const formForReading = ({
  outcome,
  score,
}: ResultReading): ResultForm => {
  const form: ResultForm = {
    outcome: null,
    ...BLANK_SCORE,
    knownScore: score && [score.first, score.second],
  };
  return outcome ? withOutcome(form, outcome) : form;
};

export const withOutcome = (form: ResultForm, outcome: Outcome): ResultForm => {
  if (isHalfFilled(form)) {
    return { ...form, outcome };
  }
  const score = form.knownScore && orientedScore(outcome, form.knownScore);
  if (!score) {
    return { ...form, outcome, ...BLANK_SCORE };
  }
  return {
    ...form,
    outcome,
    ourScore: String(score.ourScore),
    theirScore: String(score.theirScore),
  };
};

/** Once both numbers are in, they decide the outcome. */
export const withScore = (
  form: ResultForm,
  field: ScoreField,
  typed: string,
): ResultForm => {
  const digits = typed.replace(/\D/g, "").slice(0, 2);
  const next = { ...form, [field]: digits && String(Number(digits)) };
  if (next.ourScore === "" || next.theirScore === "") {
    return next;
  }
  const ours = Number(next.ourScore);
  const theirs = Number(next.theirScore);
  return {
    ...next,
    outcome: outcomeOf(ours, theirs),
    knownScore: [ours, theirs],
  };
};

/** The result the form holds, or null while it can't be saved. */
export const resultFrom = (form: ResultForm): GameResult | null => {
  if (!form.outcome || isHalfFilled(form)) {
    return null;
  }
  if (form.ourScore === "") {
    return { outcome: form.outcome, ourScore: null, theirScore: null };
  }
  return {
    outcome: form.outcome,
    ourScore: Number(form.ourScore),
    theirScore: Number(form.theirScore),
  };
};

export const resultFormHintFor = (form: ResultForm): string | null => {
  if (isHalfFilled(form)) {
    return "Add both scores, or leave both blank.";
  }
  if (form.ourScore !== "") {
    return null;
  }
  if (form.outcome) {
    return "No score is fine. You can add it later.";
  }
  if (!form.knownScore) {
    return null;
  }
  const [first, second] = form.knownScore;
  const pick = first === second ? "tie" : "win or loss";
  return `Pick ${pick} to fill in ${first}–${second}.`;
};

const isHalfFilled = ({ ourScore, theirScore }: ResultForm): boolean =>
  (ourScore === "") !== (theirScore === "");

const outcomeOf = (ours: number, theirs: number): Outcome => {
  if (ours === theirs) {
    return "tie";
  }
  return ours > theirs ? "win" : "loss";
};
