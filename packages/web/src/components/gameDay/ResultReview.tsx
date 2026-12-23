import { type FormEvent, useState } from "react";
import type { GameResult, SavedResult } from "../../trpc.ts";
import { Button } from "../../ui/Button.tsx";
import { type GameOption, GamePicker } from "./GamePicker.tsx";
import { ResultFields, ResultHint } from "./ResultFields.tsx";
import {
  readingLabelFor,
  resultLabelFor,
  resultReviewLabelsFor,
  savedByLabelFor,
} from "./resultCopy.ts";
import { formForReading, resultFrom } from "./resultForm.ts";
import type { ResultReading } from "./resultsContract.ts";

/** A started game a result can go to, with the one already saved for it. */
export interface ResultGameOption extends GameOption {
  opponent: string;
  result: SavedResult | null;
}

interface ResultReviewProps {
  reading: ResultReading;
  suggestedGameId: string;
  gameOptions: ResultGameOption[];
  senderName: string;
  teamName: string;
  /** Said under the form when the text may have held more than a result. */
  note?: string;
  isBusy: boolean;
  onSave: (gameId: string, result: GameResult) => void;
  onDismiss: () => void;
}

/** A texted result the captain settles: which game, who won, and the score. */
export const ResultReview = ({
  reading,
  suggestedGameId,
  gameOptions,
  senderName,
  teamName,
  note,
  isBusy,
  onSave,
  onDismiss,
}: ResultReviewProps) => {
  const [gameId, setGameId] = useState(suggestedGameId);
  const [form, setForm] = useState(() => formForReading(reading));
  const game = gameOptions.find(({ id }) => id === gameId);
  const saved = game?.result ?? null;
  const entered = resultFrom(form);
  const labels = resultReviewLabelsFor(entered, saved);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (game && entered && !isBusy) {
      onSave(game.id, entered);
    }
  };

  return (
    <>
      <GamePicker
        senderName={senderName}
        gameOptions={gameOptions}
        gameId={gameId}
        onPick={setGameId}
      />
      {saved && <SavedVersusTexted saved={saved} reading={reading} />}
      <form
        onSubmit={submit}
        className="flex basis-full flex-wrap items-center gap-x-3 gap-y-2.5"
      >
        <ResultFields
          form={form}
          onChange={setForm}
          teamName={teamName}
          opponent={game?.opponent ?? "Opponent"}
        />
        <div className="ml-auto flex flex-wrap gap-2 tabular-nums max-sm:ml-0">
          <Button
            type="submit"
            size="sm"
            className="max-sm:h-11"
            disabled={!game || !entered || isBusy}
          >
            {labels.save}
          </Button>
          <Button
            size="sm"
            className="max-sm:h-11"
            disabled={isBusy}
            onClick={onDismiss}
          >
            {labels.dismiss}
          </Button>
        </div>
        <ResultHint form={form} note={note} />
      </form>
    </>
  );
};

const SavedVersusTexted = ({
  saved,
  reading,
}: {
  saved: SavedResult;
  reading: ResultReading;
}) => {
  const texted = readingLabelFor(reading);
  return (
    <div className="flex basis-full flex-wrap gap-2">
      <ScoreBox
        label={`Saved now · ${savedByLabelFor(saved.evidence)}`}
        score={resultLabelFor(saved)}
      />
      {texted && <ScoreBox label="This text says" score={texted} />}
    </div>
  );
};

const ScoreBox = ({ label, score }: { label: string; score: string }) => (
  <div className="flex-[1_1_200px] rounded-lg bg-card px-3 py-2">
    <div className="text-sm text-muted">{label}</div>
    <div className="font-display text-[22px] leading-tight font-medium tracking-wide text-heading tabular-nums">
      {score}
    </div>
  </div>
);
