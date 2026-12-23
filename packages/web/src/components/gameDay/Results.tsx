import { useMutation } from "@tanstack/react-query";
import { Pencil, Plus } from "lucide-react";
import { type FormEvent, type RefObject, useRef, useState } from "react";
import { formatGameDate } from "../../format.ts";
import {
  type GameResult,
  type Outcome,
  type PastGame,
  trpc,
} from "../../trpc.ts";
import { Button } from "../../ui/Button.tsx";
import { EmptyState, ErrorLine } from "../../ui/Card.tsx";
import { DateBlock } from "./DateBlock.tsx";
import { invalidateGameDay } from "./invalidateGameDay.ts";
import { ResultFields, ResultHint } from "./ResultFields.tsx";
import {
  evidenceLabelFor,
  missingResultsNoteFor,
  OUTCOME_LABELS,
  OUTCOME_LETTERS,
  scoreLabelFor,
} from "./resultCopy.ts";
import { formForResult, resultFrom } from "./resultForm.ts";

const RECENT_COUNT = 3;

// Navy, outline and gray: green, amber and red mean something else (CLAUDE.md, Design).
const MARK_CLASSES: Record<Outcome, string> = {
  win: "border-transparent bg-primary-700 text-white",
  loss: "border-gray-300 bg-card text-heading",
  tie: "border-transparent bg-gray-200 text-heading",
};

interface ResultsProps {
  pastGames: PastGame[];
  /** Games with a texted result still waiting in Needs review. */
  gameIdsInReview: string[];
  teamName: string;
  timeZone: string;
}

/** How the played games went, latest first, each one correctable by hand. */
export const Results = ({
  pastGames,
  gameIdsInReview,
  teamName,
  timeZone,
}: ResultsProps) => {
  const [isShowingAll, setIsShowingAll] = useState(false);
  const [editingGameId, setEditingGameId] = useState<string | null>(null);
  const shownGames = isShowingAll
    ? pastGames
    : pastGames.slice(0, RECENT_COUNT);

  const toggleShowingAll = () => {
    setIsShowingAll(!isShowingAll);
    setEditingGameId(null); // its row may be about to fold away
  };

  return (
    <section aria-labelledby="results-title" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 id="results-title" className="display-title text-[22px]">
          Results
        </h2>
        <span className="text-sm text-muted tabular-nums">
          {missingResultsNoteFor(pastGames)}
        </span>
      </div>
      {pastGames.length === 0 ? (
        <EmptyState
          title="No games played yet"
          detail="After a game, anyone on the team can text the score and it shows up here."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-line bg-card">
          <ul className="divide-y divide-divider">
            {shownGames.map((pastGame) => (
              <ResultRow
                key={pastGame.game.id}
                pastGame={pastGame}
                isInReview={gameIdsInReview.includes(pastGame.game.id)}
                isEditing={editingGameId === pastGame.game.id}
                onEdit={() => setEditingGameId(pastGame.game.id)}
                onClose={() => setEditingGameId(null)}
                teamName={teamName}
                timeZone={timeZone}
              />
            ))}
          </ul>
          {pastGames.length > RECENT_COUNT && (
            <button
              type="button"
              aria-expanded={isShowingAll}
              onClick={toggleShowingAll}
              className="h-11 w-full rounded-b-xl border-t border-divider text-sm font-medium text-link tabular-nums hover:bg-app focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-focus"
            >
              {isShowingAll
                ? "Show latest only"
                : `Show all ${pastGames.length} games`}
            </button>
          )}
        </div>
      )}
    </section>
  );
};

const ResultRow = ({
  pastGame: { game, result },
  isInReview,
  isEditing,
  onEdit,
  onClose,
  teamName,
  timeZone,
}: {
  pastGame: PastGame;
  isInReview: boolean;
  isEditing: boolean;
  onEdit: () => void;
  onClose: () => void;
  teamName: string;
  timeZone: string;
}) => {
  const rowRef = useRef<HTMLLIElement>(null);
  const editButtonRef = useRef<HTMLButtonElement>(null);
  const changeCount = useChangeCount(result && JSON.stringify(result));

  // The form is about to go: hand focus back to the button that opened it,
  // unless the captain has moved on to something outside this row.
  const close = () => {
    const focused = document.activeElement;
    if (focused === document.body || rowRef.current?.contains(focused)) {
      editButtonRef.current?.focus();
    }
    onClose();
  };

  return (
    <li ref={rowRef} className="relative">
      {changeCount > 0 && (
        <div
          key={changeCount}
          aria-hidden
          className="pointer-events-none absolute inset-0 motion-safe:animate-flash"
        />
      )}
      <div className="relative flex items-center gap-4 py-2.5 pr-3 pl-5 max-sm:flex-wrap max-sm:gap-x-3 max-sm:gap-y-2 max-sm:p-3">
        <DateBlock startsAt={game.startsAt} timeZone={timeZone} size="md" />
        <div className="min-w-0 flex-1 max-sm:basis-[calc(100%-56px)]">
          <div className="text-[17px] font-medium text-heading">
            vs {game.opponent}
          </div>
          <div className="text-sm wrap-anywhere text-muted">
            {result ? evidenceLabelFor(result.evidence) : "No result yet"}
          </div>
        </div>
        {(isInReview || result) && (
          <div className="flex flex-none items-center gap-4 max-sm:ml-[52px]">
            {isInReview && (
              <span className="rounded-full bg-review-soft px-2.5 py-1 text-[13px] font-medium text-review-ink">
                In review
              </span>
            )}
            {result && <ResultMark result={result} />}
          </div>
        )}
        <div className="flex w-28 flex-none justify-end max-sm:ml-auto max-sm:w-auto">
          <EditButton
            buttonRef={editButtonRef}
            result={result}
            gameLabel={`vs ${game.opponent}, ${formatGameDate(game.startsAt, timeZone)}`}
            isEditing={isEditing}
            onClick={isEditing ? close : onEdit}
          />
        </div>
      </div>
      {isEditing && (
        <ResultEditor
          gameId={game.id}
          opponent={game.opponent}
          result={result}
          teamName={teamName}
          onClose={close}
        />
      )}
    </li>
  );
};

/** How many times a value has changed since the row appeared. */
const useChangeCount = (value: string | null): number => {
  const [seen, setSeen] = useState({ value, changeCount: 0 });
  if (seen.value === value) {
    return seen.changeCount;
  }
  const changeCount = seen.changeCount + 1;
  setSeen({ value, changeCount });
  return changeCount;
};

const ResultMark = ({ result }: { result: GameResult }) => {
  const score = scoreLabelFor(result);
  return (
    <div className="flex items-center gap-2.5">
      <span
        aria-hidden
        className={`grid size-7 place-items-center rounded-md border font-display text-lg leading-none font-medium ${MARK_CLASSES[result.outcome]}`}
      >
        {OUTCOME_LETTERS[result.outcome]}
      </span>
      <span className="sr-only">{OUTCOME_LABELS[result.outcome]}</span>
      {score && (
        <span className="min-w-[46px] text-center font-display text-[26px] leading-none font-medium tracking-wide text-heading tabular-nums">
          {score}
        </span>
      )}
    </div>
  );
};

/** Words while something's missing; a quiet pencil once the score is in. */
const EditButton = ({
  buttonRef,
  result,
  gameLabel,
  isEditing,
  onClick,
}: {
  buttonRef: RefObject<HTMLButtonElement>;
  result: GameResult | null;
  gameLabel: string;
  isEditing: boolean;
  onClick: () => void;
}) => {
  if (result && scoreLabelFor(result)) {
    return (
      <Button
        ref={buttonRef}
        variant="ghost"
        className="w-11 px-0!"
        aria-expanded={isEditing}
        aria-label={`Correct the result ${gameLabel}`}
        onClick={onClick}
      >
        <Pencil size={18} aria-hidden />
      </Button>
    );
  }
  const label = result ? "Add score" : "Add result";
  return (
    <Button
      ref={buttonRef}
      size="sm"
      className="max-sm:h-11"
      aria-expanded={isEditing}
      aria-label={`${label} ${gameLabel}`}
      onClick={onClick}
    >
      <Plus size={16} aria-hidden />
      {label}
    </Button>
  );
};

const ResultEditor = ({
  gameId,
  opponent,
  result,
  teamName,
  onClose,
}: {
  gameId: string;
  opponent: string;
  result: GameResult | null;
  teamName: string;
  onClose: () => void;
}) => {
  const [form, setForm] = useState(() => formForResult(result));
  // onClose goes on each mutate call instead: those callbacks are dropped once
  // this form is gone, so a late save can't close or refocus anything.
  const save = useMutation(
    trpc.games.setResult.mutationOptions({ onSuccess: invalidateGameDay }),
  );
  const clear = useMutation(
    trpc.games.clearResult.mutationOptions({ onSuccess: invalidateGameDay }),
  );
  const entered = resultFrom(form);
  const isBusy = save.isPending || clear.isPending;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (entered && !isBusy) {
      save.mutate({ gameId, ...entered }, { onSuccess: onClose });
    }
  };

  return (
    <form
      onSubmit={submit}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          onClose();
        }
      }}
      className="relative mx-3 mb-3 flex flex-wrap items-center gap-x-3 gap-y-2.5 rounded-lg border border-primary-200 bg-selected p-3.5"
    >
      <ResultFields
        form={form}
        onChange={setForm}
        teamName={teamName}
        opponent={opponent}
        hasAutoFocus
      />
      <div className="ml-auto flex flex-wrap gap-2 max-sm:ml-0">
        {result && (
          <Button
            variant="ghost"
            size="sm"
            className="max-sm:h-11"
            disabled={isBusy}
            onClick={() => clear.mutate({ gameId }, { onSuccess: onClose })}
          >
            Clear result
          </Button>
        )}
        <Button size="sm" className="max-sm:h-11" onClick={onClose}>
          Cancel
        </Button>
        <Button
          type="submit"
          variant="primary"
          size="sm"
          className="max-sm:h-11"
          disabled={!entered || isBusy}
        >
          Save result
        </Button>
      </div>
      <ResultHint form={form} />
      <ErrorLine message={save.error?.message ?? clear.error?.message} />
    </form>
  );
};
