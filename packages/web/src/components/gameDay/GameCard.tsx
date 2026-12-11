import { useMutation } from "@tanstack/react-query";
import { CircleCheck, TriangleAlert } from "lucide-react";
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

export const toneClassesFor = (tone: Tone) => TONE_CLASSES[tone];

interface GameCardProps {
  dashboard: GameDashboard;
  timeZone: string;
  isOpen: boolean;
  onToggle: () => void;
}

export const GameCard = ({
  dashboard,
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
      {isOpen && <OpenGame dashboard={dashboard} />}
    </article>
  );
};

const OpenGame = ({ dashboard }: { dashboard: GameDashboard }) => {
  const { counts } = dashboard;
  const readiness = readinessCopyFor(dashboard.readiness);
  const BannerIcon = readiness.tone === "ready" ? CircleCheck : TriangleAlert;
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
      {dashboard.reviewItems.length > 0 && (
        <NeedsReview items={dashboard.reviewItems} />
      )}
      <PlayerList gameId={dashboard.game.id} rows={dashboard.players} />
    </div>
  );
};

const NeedsReview = ({ items }: { items: ReviewItem[] }) => {
  const resolve = useMutation(
    trpc.messages.resolve.mutationOptions({ onSuccess: invalidateGameDay }),
  );
  const decide = (messageId: string, decision: "in" | "out" | "dismiss") =>
    resolve.mutate({ messageId, decision });

  return (
    <section className="flex flex-col gap-2">
      <h3 className="display-title text-[17px]">Needs review</h3>
      <ErrorLine message={resolve.error?.message} />
      {items.map((item) => (
        <div
          key={item.messageId}
          className="flex flex-wrap items-center gap-3 rounded-lg bg-review-soft px-3 py-2.5"
        >
          <div className="min-w-0 flex-[1_1_240px]">
            <div className="text-sm font-medium text-review-ink">
              {item.senderName ?? "Unknown number"} ·{" "}
              {REVIEW_REASON_LABELS[item.reason]}
            </div>
            <div className="text-[15px] text-heading">“{item.body}”</div>
          </div>
          {item.playerId && (
            <>
              <Button
                size="sm"
                disabled={resolve.isPending}
                onClick={() => decide(item.messageId, "in")}
              >
                Mark in
              </Button>
              <Button
                size="sm"
                disabled={resolve.isPending}
                onClick={() => decide(item.messageId, "out")}
              >
                Mark out
              </Button>
            </>
          )}
          <Button
            size="sm"
            disabled={resolve.isPending}
            onClick={() => decide(item.messageId, "dismiss")}
          >
            Dismiss
          </Button>
        </div>
      ))}
    </section>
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
