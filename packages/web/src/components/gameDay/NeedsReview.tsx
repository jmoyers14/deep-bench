import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { type ReviewItem, trpc } from "../../trpc.ts";
import { Button } from "../../ui/Button.tsx";
import { ErrorLine } from "../../ui/Card.tsx";
import { REVIEW_REASON_LABELS } from "./gameDayCopy.ts";
import { invalidateGameDay } from "./invalidateGameDay.ts";

type Decision = "in" | "out" | "dismiss";

/** A game the captain can apply a review item to, labeled for a picker. */
export interface GameOption {
  id: string;
  label: string;
}

/**
 * Every text the app couldn't apply on its own, in one list above the games:
 * the captain decides what each one meant and which game it's for.
 */
export const NeedsReview = ({
  items,
  gameOptions,
}: {
  items: ReviewItem[];
  gameOptions: GameOption[];
}) => {
  // Kept here, not on the row: the row leaves the list once it's resolved.
  const [keptNotice, setKeptNotice] = useState<string | null>(null);
  const resolve = useMutation(
    trpc.messages.resolve.mutationOptions({ onSettled: invalidateGameDay }),
  );

  const decide = (item: ReviewItem, decision: Decision, gameId: string) => {
    setKeptNotice(null);
    resolve.mutate(
      { messageId: item.messageId, decision, gameId: gameId || undefined },
      {
        onSuccess: ({ isApplied }) => {
          if (decision !== "dismiss" && !isApplied) {
            setKeptNotice(
              `${item.senderName ?? "That player"} has a newer status for that game, so it was kept.`,
            );
          }
        },
      },
    );
  };

  if (items.length === 0 && !keptNotice) {
    return null;
  }
  return (
    <section className="flex flex-col gap-2 rounded-xl border border-amber-300 bg-card p-4">
      <div className="flex flex-wrap items-baseline gap-3">
        <h2 className="display-title text-[22px]">
          Needs review{" "}
          <span className="text-review-ink tabular-nums">{items.length}</span>
        </h2>
        <span className="text-sm text-muted">
          Texts the app couldn't apply on its own. Choose what each one meant.
        </span>
      </div>
      <ErrorLine message={resolve.error?.message} />
      {keptNotice && (
        <p role="status" className="text-sm text-muted">
          {keptNotice}
        </p>
      )}
      {items.map((item) => (
        <ReviewRow
          key={item.messageId}
          item={item}
          gameOptions={gameOptions}
          isBusy={resolve.isPending}
          onDecide={(decision, gameId) => decide(item, decision, gameId)}
        />
      ))}
    </section>
  );
};

const ReviewRow = ({
  item,
  gameOptions,
  isBusy,
  onDecide,
}: {
  item: ReviewItem;
  gameOptions: GameOption[];
  isBusy: boolean;
  onDecide: (decision: Decision, gameId: string) => void;
}) => {
  // Starts on the game code suggested; the captain can move it (Banks: "can't
  // do monday but I'm in for sin bin").
  const [gameId, setGameId] = useState(item.suggestedGameId ?? "");
  const canApply = gameId !== "" && !isBusy;

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg bg-review-soft px-3 py-2.5">
      <div className="min-w-0 flex-[1_1_240px]">
        <div className="text-sm font-medium text-review-ink">
          {item.senderName ?? "Unknown number"} ·{" "}
          {REVIEW_REASON_LABELS[item.reason]}
        </div>
        <div className="text-[15px] text-heading">“{item.body}”</div>
      </div>
      {item.playerId && (
        <>
          <select
            aria-label={`Game for ${item.senderName ?? "this text"}`}
            className="h-9 max-w-[220px] rounded-lg border border-gray-300 bg-card px-2 text-sm text-heading tabular-nums focus-ring"
            value={gameId}
            onChange={(event) => setGameId(event.target.value)}
          >
            {gameOptions.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
          <Button
            size="sm"
            disabled={!canApply}
            onClick={() => onDecide("in", gameId)}
          >
            Mark in
          </Button>
          <Button
            size="sm"
            disabled={!canApply}
            onClick={() => onDecide("out", gameId)}
          >
            Mark out
          </Button>
        </>
      )}
      <Button
        size="sm"
        disabled={isBusy}
        onClick={() => onDecide("dismiss", gameId)}
      >
        Dismiss
      </Button>
    </div>
  );
};
