import { useMutation, useQuery } from "@tanstack/react-query";
import { Play, RotateCcw, SendHorizontal } from "lucide-react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { formatPhone } from "../../format.ts";
import { type Player, trpc } from "../../trpc.ts";
import { Button } from "../../ui/Button.tsx";
import { ErrorLine } from "../../ui/Card.tsx";
import { FIELD_CLASSES, Field } from "../../ui/Field.tsx";
import { threadTagCopyFor } from "./gameDayCopy.ts";
import { toneClassesFor } from "./GameCard.tsx";
import { invalidateGameDay } from "./invalidateGameDay.ts";

/** The API's id for "Texting as" a number on no roster. */
const UNKNOWN_SENDER = "unknown";
const UNKNOWN_NUMBER = "+17605550199";
const TEAM_LINE = "+17605550100";
const POLL_MS = 2_000;

interface DemoPhoneProps {
  teamName: string;
  players: Player[];
  /** Both the sample team and the sample schedule are loaded. */
  canReplay: boolean;
  /** Called as the replay starts, so the schedule can show the game it fills. */
  onReplayStart: () => void;
}

export const DemoPhone = ({
  teamName,
  players,
  canReplay,
  onReplayStart,
}: DemoPhoneProps) => {
  const [senderId, setSenderId] = useState(players[0]?.id ?? UNKNOWN_SENDER);
  const play = useMutation(
    trpc.demoPhone.playGroupChat.mutationOptions({
      onSettled: invalidateGameDay,
    }),
  );

  return (
    <aside className="flex min-w-0 flex-[1_1_380px] flex-col items-center gap-4">
      <div className="w-full max-w-[360px]">
        <Field label="Texting as">
          <select
            className={FIELD_CLASSES}
            value={senderId}
            onChange={(event) => setSenderId(event.target.value)}
          >
            {players.map((player) => (
              <option key={player.id} value={player.id}>
                {player.name} ({player.position})
              </option>
            ))}
            <option value={UNKNOWN_SENDER}>
              Unknown number {formatPhone(UNKNOWN_NUMBER)}
            </option>
          </select>
        </Field>
      </div>
      <div className="h-[660px] w-[360px] max-w-full rounded-[52px] bg-gray-900 p-3 shadow-[0_24px_48px_rgba(12,29,69,0.18)]">
        <div className="flex h-full flex-col overflow-hidden rounded-[40px] bg-card">
          <PhoneHeader teamName={teamName} />
          <Thread />
          <Composer senderId={senderId} />
        </div>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <Button
          variant="primary"
          disabled={!canReplay || play.isPending}
          onClick={() => {
            onReplayStart();
            play.mutate();
          }}
        >
          <Play size={16} aria-hidden />
          {play.isPending ? "Playing…" : "Play Monday's group chat"}
        </Button>
        <ResetButton disabled={play.isPending} />
      </div>
      {!canReplay && (
        <p className="max-w-[320px] text-center text-[13px] text-muted">
          The group chat replay needs the sample team and schedule.
        </p>
      )}
      <ErrorLine message={play.error?.message} />
    </aside>
  );
};

const PhoneHeader = ({ teamName }: { teamName: string }) => (
  <div className="flex flex-col items-center gap-1 border-b border-divider px-4 pt-6 pb-3">
    <div className="flex size-11 items-center justify-center rounded-full bg-primary-700 font-display text-lg font-medium text-white uppercase">
      {initialsOf(teamName)}
    </div>
    <div className="text-[15px] font-medium text-heading">
      {teamName || "Your team"}
    </div>
    <div className="text-xs text-muted tabular-nums">
      Team line · {formatPhone(TEAM_LINE)}
    </div>
  </div>
);

/** "District 5" → "D5": first letters of words, digits kept whole. */
const initialsOf = (name: string): string => {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => (/^\d+$/.test(word) ? word : word[0]))
    .join("")
    .slice(0, 3);
  return initials || "DB";
};

// Polls like the dashboard, so the replay's texts appear as the API stores them.
const Thread = () => {
  const thread = useQuery({
    ...trpc.demoPhone.thread.queryOptions(),
    refetchInterval: POLL_MS,
  });
  const endRef = useRef<HTMLDivElement>(null);
  const messageCount = thread.data?.length ?? 0;

  useEffect(() => {
    if (messageCount > 0) {
      endRef.current?.scrollIntoView({ block: "end" });
    }
  }, [messageCount]);

  return (
    <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-4">
      <ErrorLine message={thread.error?.message} />
      {messageCount === 0 && !thread.isPending && (
        <p className="m-auto px-2 text-center text-sm text-muted">
          No texts yet. Pick a teammate above and send one, or play Monday's
          group chat.
        </p>
      )}
      {thread.data?.map((message) => {
        const tag = threadTagCopyFor(message.tag);
        return (
          <div
            key={message.id}
            className="flex max-w-[88%] flex-col items-start gap-1"
          >
            <div className="pl-3 text-xs text-muted">
              {message.senderName ?? formatPhone(message.from)}
            </div>
            <div className="rounded-[18px] bg-divider px-3 py-2 text-[15px] leading-snug text-heading">
              {message.body}
            </div>
            <div
              className={`ml-2 rounded-full px-2 py-0.5 text-xs font-medium ${toneClassesFor(tag.tone)}`}
            >
              {tag.label}
            </div>
          </div>
        );
      })}
      <div ref={endRef} />
    </div>
  );
};

const Composer = ({ senderId }: { senderId: string }) => {
  const [draft, setDraft] = useState("");
  const send = useMutation(
    trpc.demoPhone.send.mutationOptions({
      onSuccess: async () => {
        setDraft("");
        await invalidateGameDay();
      },
    }),
  );
  const canSend = draft.trim() !== "" && !send.isPending;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (canSend) {
      send.mutate({ senderId, body: draft });
    }
  };

  return (
    <form
      onSubmit={submit}
      className="flex flex-col gap-1 border-t border-divider px-3 pt-2.5 pb-5"
    >
      <ErrorLine message={send.error?.message} />
      <div className="flex gap-2">
        <input
          className={`${FIELD_CLASSES} rounded-[22px]`}
          aria-label="Message"
          placeholder="Text message"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
        />
        <button
          type="submit"
          aria-label="Send"
          disabled={!canSend}
          className="flex size-11 flex-none items-center justify-center rounded-full bg-action text-white hover:bg-action-hover focus-ring disabled:cursor-not-allowed disabled:bg-gray-300"
        >
          <SendHorizontal size={18} aria-hidden />
        </button>
      </div>
    </form>
  );
};

/** Reset clears the team's texts, statuses, review items and texted results, so it asks first, in place. */
const ResetButton = ({ disabled }: { disabled: boolean }) => {
  const [isConfirming, setIsConfirming] = useState(false);
  const reset = useMutation(
    trpc.demoPhone.reset.mutationOptions({
      onSuccess: async () => {
        setIsConfirming(false);
        await invalidateGameDay();
      },
    }),
  );

  if (!isConfirming) {
    return (
      <Button disabled={disabled} onClick={() => setIsConfirming(true)}>
        <RotateCcw size={16} aria-hidden />
        Reset
      </Button>
    );
  }
  return (
    <div className="flex basis-full flex-col items-center gap-2 rounded-lg border border-line bg-card p-3 text-sm">
      <p className="text-center text-body">
        Clear every text, status and review item for your team, and the results
        that came from texts? Results you entered stay.
      </p>
      <ErrorLine message={reset.error?.message} />
      <div className="flex gap-2">
        <Button size="sm" onClick={() => setIsConfirming(false)}>
          Cancel
        </Button>
        <Button
          size="sm"
          variant="danger"
          disabled={reset.isPending}
          onClick={() => reset.mutate()}
        >
          Clear everything
        </Button>
      </div>
    </div>
  );
};
