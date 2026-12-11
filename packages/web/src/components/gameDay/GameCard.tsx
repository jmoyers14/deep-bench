import { useMutation } from "@tanstack/react-query";
import { CircleCheck, Clock, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { formatGameTime } from "../../format.ts";
import {
  type GameDashboard,
  type PlayerRow,
  type ReviewItem,
  trpc,
} from "../../trpc.ts";
import { Button } from "../../ui/Button.tsx";
import { ErrorLine } from "../../ui/Card.tsx";
import {
  NEXT_STATUS,
  REVIEW_REASON_LABELS,
  readinessCopyFor,
  STATUS_LABELS,
  type Tone,
} from "./gameDayCopy.ts";
import { invalidateGameDay } from "./invalidateGameDay.ts";

const TONE_CLASSES: Record<Tone, string> = {
  neutral: "bg-divider text-body",
  ready: "bg-ready-soft text-ready-ink",
  review: "bg-review-soft text-review-ink",
  short: "bg-short-soft text-short-ink",
  danger: "bg-danger-fill text-white",
  plain: "text-muted",
};

const STATUS_PILL_CLASSES: Record<PlayerRow["status"], string> = {
  in: "border-green-200 bg-ready-soft text-ready-ink",
  maybe: "border-amber-300 bg-review-soft text-review-ink",
  out: "border-line bg-divider text-body",
  no_response: "border-amber-300 bg-card text-review-ink",
};

// The warning sign is for a real problem; a game still waiting on replies gets a clock.
const BANNER_ICONS: Record<Tone, typeof Clock> = {
  neutral: Clock,
  ready: CircleCheck,
  review: Clock,
  short: TriangleAlert,
  danger: TriangleAlert,
  plain: Clock,
};

export const toneClassesFor = (tone: Tone) => TONE_CLASSES[tone];

interface GameCardProps {
  dashboard: GameDashboard;
  /** Every game on game day, for moving a review item to another game. */
  gameOptions: GameOption[];
  timeZone: string;
  isOpen: boolean;
  onToggle: () => void;
}

export const GameCard = ({
  dashboard,
  gameOptions,
  timeZone,
  isOpen,
  onToggle,
}: GameCardProps) => {
  const { game, counts } = dashboard;
  const readiness = readinessCopyFor(dashboard.readiness);
  const startsAt = new Date(game.startsAt);
  const dateIn = (options: Intl.DateTimeFormatOptions) =>
    startsAt.toLocaleDateString("en-US", { timeZone, ...options });
  const inCount = counts.skatersIn + counts.goaliesIn;
  const summary = [
    dateIn({ weekday: "long" }),
    formatGameTime(game.startsAt, timeZone),
    `${inCount} in`,
    `${counts.out} out`,
    ...(counts.toReview ? [`${counts.toReview} to review`] : []),
  ].join(" · ");

  return (
    <article className="overflow-hidden rounded-xl border border-line bg-card">
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={onToggle}
        className="flex w-full items-center gap-4 px-5 py-3.5 text-left hover:bg-app focus-ring"
      >
        <div className="w-[52px] flex-none text-center">
          <div className="display-title text-[13px] text-muted">
            {dateIn({ month: "short" })}
          </div>
          <div className="display-title text-[30px] leading-none tabular-nums">
            {dateIn({ day: "numeric" })}
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[17px] font-medium text-heading">
            vs {game.opponent}
          </div>
          <div className="text-sm text-muted tabular-nums">{summary}</div>
        </div>
        <span
          className={`flex-none rounded-full px-2.5 py-1 text-[13px] font-medium ${TONE_CLASSES[readiness.tone]}`}
        >
          {readiness.chip}
        </span>
      </button>
      {isOpen && <OpenGame dashboard={dashboard} gameOptions={gameOptions} />}
    </article>
  );
};

const OpenGame = ({
  dashboard,
  gameOptions,
}: {
  dashboard: GameDashboard;
  gameOptions: GameOption[];
}) => {
  const { counts } = dashboard;
  const readiness = readinessCopyFor(dashboard.readiness);
  const BannerIcon = BANNER_ICONS[readiness.tone];
  const stats = [
    { value: counts.skatersIn, label: "Skaters in" },
    { value: counts.goaliesIn, label: "Goalies in" },
    { value: counts.noResponse, label: "No reply" },
    { value: counts.toReview, label: "To review" },
  ];

  return (
    <div className="flex flex-col gap-4 border-t border-divider px-5 pt-4 pb-5">
      <div
        className={`flex items-center gap-3 rounded-lg px-4 py-3 ${TONE_CLASSES[readiness.tone]}`}
      >
        <BannerIcon size={20} aria-hidden className="flex-none" />
        <div>
          <div className="font-display text-xl font-medium tracking-wide uppercase tabular-nums">
            {readiness.title}
          </div>
          <div className="text-sm tabular-nums">{readiness.detail}</div>
        </div>
      </div>
      <div className="grid grid-cols-4 gap-2">
        {stats.map(({ value, label }) => (
          <div key={label} className="rounded-lg bg-app px-3 py-2.5">
            <div className="display-title text-[28px] leading-none tabular-nums">
              {value}
            </div>
            <div className="text-[13px] text-muted">{label}</div>
          </div>
        ))}
      </div>
      <NeedsReview
        items={dashboard.reviewItems}
        gameId={dashboard.game.id}
        gameOptions={gameOptions}
      />
      <PlayerList gameId={dashboard.game.id} rows={dashboard.players} />
    </div>
  );
};

type Decision = "in" | "out" | "dismiss";

/** A game the captain can apply a review item to, labeled for a picker. */
export interface GameOption {
  id: string;
  label: string;
}

const NeedsReview = ({
  items,
  gameId,
  gameOptions,
}: {
  items: ReviewItem[];
  gameId: string;
  gameOptions: GameOption[];
}) => {
  // Kept here, not on the row: the row leaves the list once it's resolved.
  const [keptNotice, setKeptNotice] = useState<string | null>(null);
  const resolve = useMutation(
    trpc.messages.resolve.mutationOptions({ onSettled: invalidateGameDay }),
  );

  const decide = (item: ReviewItem, decision: Decision, toGameId: string) => {
    setKeptNotice(null);
    resolve.mutate(
      { messageId: item.messageId, decision, gameId: toGameId },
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
    <section className="flex flex-col gap-2">
      <h3 className="display-title text-[17px]">Needs review</h3>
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
          defaultGameId={gameId}
          gameOptions={gameOptions}
          isBusy={resolve.isPending}
          onDecide={(decision, toGameId) => decide(item, decision, toGameId)}
        />
      ))}
    </section>
  );
};

const ReviewRow = ({
  item,
  defaultGameId,
  gameOptions,
  isBusy,
  onDecide,
}: {
  item: ReviewItem;
  defaultGameId: string;
  gameOptions: GameOption[];
  isBusy: boolean;
  onDecide: (decision: Decision, gameId: string) => void;
}) => {
  // Defaults to the game this card shows, which is the one code resolved the
  // text to; the captain can move it (Banks: "can't do monday but I'm in for sin bin").
  const [toGameId, setToGameId] = useState(defaultGameId);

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
            className="h-9 max-w-[200px] rounded-lg border border-gray-300 bg-card px-2 text-sm text-heading tabular-nums focus-ring"
            value={toGameId}
            onChange={(event) => setToGameId(event.target.value)}
          >
            {gameOptions.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
          <Button
            size="sm"
            disabled={isBusy}
            onClick={() => onDecide("in", toGameId)}
          >
            Mark in
          </Button>
          <Button
            size="sm"
            disabled={isBusy}
            onClick={() => onDecide("out", toGameId)}
          >
            Mark out
          </Button>
        </>
      )}
      <Button
        size="sm"
        disabled={isBusy}
        onClick={() => onDecide("dismiss", toGameId)}
      >
        Dismiss
      </Button>
    </div>
  );
};

const evidenceFor = ({ evidence }: PlayerRow): string | null => {
  if (!evidence) {
    return null;
  }
  if (evidence.source === "sms") {
    return `“${evidence.body}”`;
  }
  return evidence.source === "manual" ? "Set by you" : "Set by Claude";
};

const PlayerList = ({
  gameId,
  rows,
}: {
  gameId: string;
  rows: PlayerRow[];
}) => {
  const setStatus = useMutation(
    trpc.availability.set.mutationOptions({ onSuccess: invalidateGameDay }),
  );

  return (
    <section className="flex flex-col">
      <ErrorLine message={setStatus.error?.message} />
      {rows.map((row) => {
        const evidence = evidenceFor(row);
        return (
          <div
            key={row.player.id}
            className="flex items-center gap-3 border-b border-divider py-2"
          >
            <span className="display-title w-7 flex-none text-sm text-muted">
              {row.player.position}
            </span>
            <div className="min-w-0 flex-1">
              <div className="font-medium text-heading">{row.player.name}</div>
              {evidence && <div className="text-sm text-muted">{evidence}</div>}
            </div>
            <button
              type="button"
              aria-label={`Change status for ${row.player.name}`}
              disabled={setStatus.isPending}
              onClick={() =>
                setStatus.mutate({
                  gameId,
                  playerId: row.player.id,
                  status: NEXT_STATUS[row.status],
                })
              }
              className={`h-8 min-w-[84px] flex-none rounded-full border px-3 text-[13px] font-medium focus-ring disabled:cursor-wait ${STATUS_PILL_CLASSES[row.status]}`}
            >
              {STATUS_LABELS[row.status]}
            </button>
          </div>
        );
      })}
    </section>
  );
};
