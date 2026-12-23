import { useId } from "react";
import type { Outcome } from "../../trpc.ts";
import { OUTCOME_LABELS } from "./resultCopy.ts";
import {
  type ResultForm,
  resultFormHintFor,
  withOutcome,
  withScore,
} from "./resultForm.ts";

const OUTCOMES: Outcome[] = ["win", "loss", "tie"];

interface ResultFieldsProps {
  form: ResultForm;
  onChange: (form: ResultForm) => void;
  teamName: string;
  opponent: string;
  /** Put the cursor in our score as the fields appear. */
  hasAutoFocus?: boolean;
}

/** Win / Loss / Tie and the two scores: the one form for a result by hand or from a text. */
export const ResultFields = ({
  form,
  onChange,
  teamName,
  opponent,
  hasAutoFocus = false,
}: ResultFieldsProps) => {
  const groupName = useId();

  return (
    <>
      <fieldset className="inline-flex overflow-hidden rounded-lg border border-gray-300 bg-card">
        <legend className="sr-only">Result vs {opponent}</legend>
        {OUTCOMES.map((outcome) => (
          <label
            key={outcome}
            className="flex h-[34px] cursor-pointer items-center border-gray-300 px-3 text-sm font-medium text-heading not-last:border-r hover:bg-gray-100 has-checked:bg-primary-700 has-checked:text-white has-focus-visible:outline-2 has-focus-visible:-outline-offset-3 has-focus-visible:outline-focus max-sm:h-[42px]"
          >
            <input
              type="radio"
              className="sr-only"
              name={groupName}
              checked={form.outcome === outcome}
              onChange={() => onChange(withOutcome(form, outcome))}
            />
            {OUTCOME_LABELS[outcome]}
          </label>
        ))}
      </fieldset>
      <div className="flex items-center gap-1.5 text-sm text-muted">
        <ScoreInput
          label="Us"
          accessibleLabel={`${teamName || "Your team"} score`}
          value={form.ourScore}
          hasAutoFocus={hasAutoFocus}
          onType={(typed) => onChange(withScore(form, "ourScore", typed))}
        />
        <span aria-hidden>–</span>
        <ScoreInput
          label="Them"
          accessibleLabel={`${opponent} score`}
          value={form.theirScore}
          onType={(typed) => onChange(withScore(form, "theirScore", typed))}
        />
      </div>
    </>
  );
};

const ScoreInput = ({
  label,
  accessibleLabel,
  value,
  hasAutoFocus = false,
  onType,
}: {
  label: string;
  accessibleLabel: string;
  value: string;
  hasAutoFocus?: boolean;
  onType: (typed: string) => void;
}) => (
  <label className="flex items-center gap-1.5">
    {label}
    <input
      className="h-9 w-11 rounded-lg border border-gray-300 bg-card text-center text-base font-medium text-heading tabular-nums focus-ring max-sm:h-11"
      aria-label={accessibleLabel}
      inputMode="numeric"
      autoComplete="off"
      autoFocus={hasAutoFocus}
      value={value}
      onChange={(event) => onType(event.target.value)}
    />
  </label>
);

/** What the form still needs, on its own line under the fields and buttons. */
export const ResultHint = ({
  form,
  note,
}: {
  form: ResultForm;
  note?: string;
}) => {
  const words = [resultFormHintFor(form), note].filter(Boolean).join(" ");
  return words ? (
    <p className="basis-full text-sm text-muted tabular-nums">{words}</p>
  ) : null;
};
