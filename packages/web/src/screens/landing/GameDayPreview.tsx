type PreviewStatus = "in" | "out" | "review";

interface PreviewMessage {
  position: "G" | "F" | "D";
  name: string;
  text: string;
  status: PreviewStatus;
}

const STATUS_CHIPS: Record<
  PreviewStatus,
  { label: string; className: string }
> = {
  in: { label: "In", className: "bg-ready-soft text-ready-ink" },
  out: { label: "Out", className: "bg-short-soft text-short-ink" },
  review: {
    label: "Needs review",
    className: "bg-review-soft text-review-ink",
  },
};

// Static copy: this is a picture of Game day for signed-out visitors, not live data.
const MESSAGES: PreviewMessage[] = [
  {
    position: "G",
    name: "Greg Goldberg",
    text: "back feels good, I can go",
    status: "in",
  },
  {
    position: "F",
    name: "Lester Averman",
    text: "I'm in monday, bringing pads",
    status: "in",
  },
  {
    position: "D",
    name: "Dean Portman",
    text: "out this one, work trip",
    status: "out",
  },
  {
    position: "F",
    name: "Charlie Conway",
    text: "prob in but might be late?",
    status: "review",
  },
];

const MessageRow = ({ message }: { message: PreviewMessage }) => {
  const chip = STATUS_CHIPS[message.status];
  return (
    <li className="flex items-center gap-3 border-t border-divider py-2">
      <span className="w-5 text-center font-display text-[15px] font-medium text-muted">
        {message.position}
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-[15px] font-medium text-heading">
          {message.name}
        </div>
        <div className="truncate text-sm text-muted">“{message.text}”</div>
      </div>
      <span
        className={`whitespace-nowrap rounded-full px-2.5 py-1 text-[13px] font-medium ${chip.className}`}
      >
        {chip.label}
      </span>
    </li>
  );
};

/** A static picture of the Game day card: texts in, statuses out. */
export const GameDayPreview = () => (
  <div className="relative" aria-hidden="true">
    <div className="overflow-hidden rounded-xl border border-line bg-card shadow-[0_10px_30px_rgba(12,29,69,0.08)]">
      <div className="flex items-center gap-4 border-b border-divider px-5 py-4">
        <div className="w-13 flex-none text-center">
          <div className="display-title text-sm text-muted tabular-nums">
            Dec
          </div>
          <div className="display-title text-[34px] leading-none tabular-nums">
            14
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <div className="display-title text-[22px]">vs Pylon Kings</div>
          <div className="text-sm text-muted tabular-nums">
            Monday · 8:05 PM · 7 in · 1 out · 1 to review
          </div>
        </div>
        <span className="whitespace-nowrap rounded-full bg-ready-soft px-2.5 py-1 text-[13px] font-medium text-ready-ink">
          Ready
        </span>
      </div>
      <div className="flex flex-col gap-2.5 px-5 py-4">
        <div className="flex flex-wrap gap-2 text-[13px] tabular-nums">
          <span className="rounded-md bg-gray-100 px-2.5 py-1">
            6 skaters in
          </span>
          <span className="rounded-md bg-gray-100 px-2.5 py-1">1 goalie</span>
          <span className="rounded-md bg-review-soft px-2.5 py-1 text-review-ink">
            1 to review
          </span>
        </div>
        <ul>
          {MESSAGES.map((message) => (
            <MessageRow key={message.name} message={message} />
          ))}
        </ul>
      </div>
    </div>
    <div className="absolute -bottom-6 left-2 max-w-60 rounded-2xl rounded-bl-sm bg-action px-3.5 py-2.5 text-[15px] text-white shadow-[0_8px_20px_rgba(12,29,69,0.18)] lg:-left-7">
      I'm in monday, bringing pads
    </div>
  </div>
);
