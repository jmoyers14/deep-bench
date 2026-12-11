import { Plus, X } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "./Button.tsx";
import { Card, EmptyState, ErrorLine } from "./Card.tsx";

interface SetupListCardProps {
  title: string;
  count: number;
  sample: {
    isLoaded: boolean;
    isLoading: boolean;
    load: () => void;
    loadLabel: string;
    loadedLabel: string;
  };
  addLabel: string;
  isDrafting: boolean;
  onAdd: () => void;
  error: string | undefined;
  empty: { title: string; detail: string };
  /** The rows; rendered only when `count` is above zero. */
  children: ReactNode;
  /** The draft card, shown while `isDrafting`. */
  draft: ReactNode;
}

/**
 * The roster and games cards share one shape: a title with a count, "Load
 * sample" and "Add" in the corner, the rows or an empty state, and one draft.
 */
export const SetupListCard = ({
  title,
  count,
  sample,
  addLabel,
  isDrafting,
  onAdd,
  error,
  empty,
  children,
  draft,
}: SetupListCardProps) => (
  <Card className="flex flex-col gap-3">
    <div className="flex items-center justify-between gap-3">
      <h2 className="display-title text-[22px]">
        {title} <span className="text-muted tabular-nums">{count}</span>
      </h2>
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          size="sm"
          disabled={sample.isLoaded || sample.isLoading}
          onClick={sample.load}
        >
          {sample.isLoaded ? sample.loadedLabel : sample.loadLabel}
        </Button>
        <Button size="sm" disabled={isDrafting} onClick={onAdd}>
          <Plus size={16} aria-hidden />
          {addLabel}
        </Button>
      </div>
    </div>
    <ErrorLine message={error} />
    {count === 0 && !isDrafting && (
      <EmptyState title={empty.title} detail={empty.detail} />
    )}
    {count > 0 && <ul>{children}</ul>}
    {isDrafting && draft}
  </Card>
);

export const RemoveButton = ({
  label,
  disabled,
  onClick,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
}) => (
  <Button
    variant="ghost"
    className="w-11 px-0!"
    aria-label={label}
    disabled={disabled}
    onClick={onClick}
  >
    <X size={18} aria-hidden />
  </Button>
);
