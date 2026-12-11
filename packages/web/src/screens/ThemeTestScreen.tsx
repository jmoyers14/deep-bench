import { CircleAlert, CircleCheck, CircleHelp, Plus } from "lucide-react";

// Temporary: proves the theme tokens, fonts and icons load. Removed before merge.
export const ThemeTestScreen = () => (
  <main className="mx-auto flex max-w-2xl flex-col gap-6 p-6">
    <h1 className="font-display text-4xl font-medium tracking-wide text-heading uppercase">
      Monday vs. Ice Dogs
    </h1>
    <p className="text-body">
      Body text in Barlow, with a{" "}
      <span className="text-muted">muted aside</span> and a count of{" "}
      <span className="tabular-nums">12</span>.
    </p>
    <div>
      <button
        type="button"
        className="inline-flex items-center gap-2 rounded-md bg-action px-4 py-2 font-medium text-white hover:bg-action-hover focus-visible:outline-2 focus-visible:outline-focus"
      >
        <Plus size={18} aria-hidden />
        Add game
      </button>
    </div>
    <div className="flex gap-2">
      <span className="inline-flex items-center gap-1 rounded-full bg-ready-soft px-3 py-1 text-sm font-medium text-ready-ink">
        <CircleCheck size={16} aria-hidden /> Ready
      </span>
      <span className="inline-flex items-center gap-1 rounded-full bg-review-soft px-3 py-1 text-sm font-medium text-review-ink">
        <CircleHelp size={16} aria-hidden /> Review
      </span>
      <span className="inline-flex items-center gap-1 rounded-full bg-short-soft px-3 py-1 text-sm font-medium text-short-ink">
        <CircleAlert size={16} aria-hidden /> Short
      </span>
    </div>
  </main>
);
