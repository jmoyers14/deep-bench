import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { countOf } from "../../format.ts";
import { type GameResult, type ReviewItem, trpc } from "../../trpc.ts";
import { Button } from "../../ui/Button.tsx";
import { ErrorLine } from "../../ui/Card.tsx";
import { type GameOption, GamePicker } from "./GamePicker.tsx";
import {
  opponentOutActionLabelFor,
  reviewReasonLabelFor,
} from "./gameDayCopy.ts";
import { invalidateGameDay } from "./invalidateGameDay.ts";
import { type ResultGameOption, ResultReview } from "./ResultReview.tsx";

type Resolution =
  | { decision: "in" | "out"; gameId: string }
  | { decision: "result"; gameId: string; result: GameResult }
  | { decision: "out_for_opponent" | "dismiss" };

// The API can't say a text held two things, only that it was unclear.
const UNCLEAR_RESULT_NOTE =
  "This saves the result only. If they also said they're in or out, set that on the game's card.";

/**
 * Every text the app couldn't apply on its own, in one list above the games:
 * the captain decides what each one meant and which game it's for.
 */
export const NeedsReview = ({
  items,
  gameOptions,
  resultGameOptions,
  teamName,
}: {
  items: ReviewItem[];
  gameOptions: GameOption[];
  /** Started games only, for the texts about how one went. */
  resultGameOptions: ResultGameOption[];
  teamName: string;
}) => {
  // Kept here, not on the row: the row leaves the list once it's resolved.
  const [keptNotice, setKeptNotice] = useState<string | null>(null);
  const resolve = useMutation(
    trpc.messages.resolve.mutationOptions({ onSettled: invalidateGameDay }),
  );

  const decide = (item: ReviewItem, resolution: Resolution) => {
    setKeptNotice(null);
    resolve.mutate(
      { messageId: item.messageId, ...resolution },
      {
        onSuccess: ({ isApplied, updatedGameCount }) => {
          if (resolution.decision === "dismiss" || isApplied) {
            return;
          }
          if (resolution.decision === "result") {
            setKeptNotice(
              "That text was already reviewed, so nothing changed.",
            );
            return;
          }
          const sender = item.senderName ?? "That player";
          if (resolution.decision === "out_for_opponent") {
            const keptCount = item.opponentGameCount - updatedGameCount;
            setKeptNotice(
              `${sender} has a newer status for ${countOf(keptCount, "game")} vs ${item.opponent}, so it was kept.`,
            );
            return;
          }
          setKeptNotice(
            `${sender} has a newer status for that game, so it was kept.`,
          );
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
          resultGameOptions={resultGameOptions}
          teamName={teamName}
          isBusy={resolve.isPending}
          onDecide={(resolution) => decide(item, resolution)}
        />
      ))}
    </section>
  );
};

const ReviewRow = ({
  item,
  gameOptions,
  resultGameOptions,
  teamName,
  isBusy,
  onDecide,
}: {
  item: ReviewItem;
  gameOptions: GameOption[];
  resultGameOptions: ResultGameOption[];
  teamName: string;
  isBusy: boolean;
  onDecide: (resolution: Resolution) => void;
}) => {
  const isAboutOpponent =
    item.reason === "opponent_out" || item.reason === "unknown_opponent";
  const dismiss = () => onDecide({ decision: "dismiss" });

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg bg-review-soft px-3 py-2.5">
      <div className="min-w-0 flex-[1_1_240px]">
        <div className="text-sm font-medium text-review-ink">
          {item.senderName ?? "Unknown number"} · {reviewReasonLabelFor(item)}
        </div>
        <div className="text-[15px] text-heading">“{item.body}”</div>
      </div>
      {item.playerId && isAboutOpponent && (
        <OpponentOutAction item={item} isBusy={isBusy} onDecide={onDecide} />
      )}
      {item.playerId && !isAboutOpponent && !item.resultReading && (
        <GameActions
          item={item}
          gameOptions={gameOptions}
          isBusy={isBusy}
          onDecide={onDecide}
        />
      )}
      {item.playerId && item.resultReading && item.suggestedGameId ? (
        <ResultReview
          reading={item.resultReading}
          suggestedGameId={item.suggestedGameId}
          gameOptions={resultGameOptions}
          senderName={item.senderName}
          teamName={teamName}
          note={
            item.reason === "result_unclear" ? UNCLEAR_RESULT_NOTE : undefined
          }
          isBusy={isBusy}
          onSave={(gameId, result) =>
            onDecide({ decision: "result", gameId, result })
          }
          onDismiss={dismiss}
        />
      ) : (
        <Button size="sm" disabled={isBusy} onClick={dismiss}>
          Dismiss
        </Button>
      )}
    </div>
  );
};

/** A text about one game: pick the game, then mark the player in or out. */
const GameActions = ({
  item,
  gameOptions,
  isBusy,
  onDecide,
}: {
  item: ReviewItem;
  gameOptions: GameOption[];
  isBusy: boolean;
  onDecide: (resolution: Resolution) => void;
}) => {
  // Starts on the game code suggested; the captain can move it (Banks: "can't
  // do monday but I'm in for sin bin").
  const [gameId, setGameId] = useState(item.suggestedGameId ?? "");
  const canApply = gameId !== "" && !isBusy;

  return (
    <>
      <GamePicker
        senderName={item.senderName}
        gameOptions={gameOptions}
        gameId={gameId}
        onPick={setGameId}
      />
      <Button
        size="sm"
        disabled={!canApply}
        onClick={() => onDecide({ decision: "in", gameId })}
      >
        Mark in
      </Button>
      <Button
        size="sm"
        disabled={!canApply}
        onClick={() => onDecide({ decision: "out", gameId })}
      >
        Mark out
      </Button>
    </>
  );
};

/**
 * A text swearing off a team: one action for every game against them still to
 * play, or a note when there are none to change.
 */
const OpponentOutAction = ({
  item,
  isBusy,
  onDecide,
}: {
  item: ReviewItem;
  isBusy: boolean;
  onDecide: (resolution: Resolution) => void;
}) => {
  if (!item.opponent) {
    return null; // the reason already says the team isn't on the schedule
  }
  if (item.opponentGameCount === 0) {
    return (
      <span className="text-sm text-muted">
        No games left vs {item.opponent}
      </span>
    );
  }
  return (
    <Button
      size="sm"
      disabled={isBusy}
      onClick={() => onDecide({ decision: "out_for_opponent" })}
    >
      <span className="tabular-nums">
        {opponentOutActionLabelFor(item.opponent, item.opponentGameCount)}
      </span>
    </Button>
  );
};
