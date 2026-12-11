import { Button } from "./Button.tsx";
import type { ReactNode } from "react";

export const Card = ({
  className = "",
  children,
}: {
  className?: string;
  children: ReactNode;
}) => (
  <section className={`rounded-xl border border-line bg-card p-5 ${className}`}>
    {children}
  </section>
);

/**
 * The blue-tinted card a draft (new teammate, new game) is edited in, with the
 * error line and Cancel / Save footer every draft shares.
 */
export const DraftCard = ({
  children,
  error,
  saveLabel,
  canSave,
  onSave,
  onCancel,
}: {
  children: ReactNode;
  error: string | undefined;
  saveLabel: string;
  canSave: boolean;
  onSave: () => void;
  onCancel: () => void;
}) => (
  <div className="flex flex-col gap-3 rounded-lg border border-primary-200 bg-selected p-4">
    {children}
    <ErrorLine message={error} />
    <div className="flex justify-end gap-2">
      <Button onClick={onCancel}>Cancel</Button>
      <Button variant="primary" disabled={!canSave} onClick={onSave}>
        {saveLabel}
      </Button>
    </div>
  </div>
);

export const EmptyState = ({
  title,
  detail,
}: {
  title: string;
  detail: string;
}) => (
  <div className="flex flex-col items-center gap-1 rounded-lg border border-dashed border-gray-300 px-6 py-8 text-center text-muted">
    <div className="text-base font-medium text-heading">{title}</div>
    <div className="text-sm">{detail}</div>
  </div>
);

export const ErrorLine = ({
  message,
}: {
  message: string | null | undefined;
}) =>
  message ? (
    <p role="alert" className="text-sm text-short-ink">
      {message}
    </p>
  ) : null;
