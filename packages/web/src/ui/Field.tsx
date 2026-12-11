import type { ReactNode } from "react";

/** Shared look for text inputs and selects. */
export const FIELD_CLASSES =
  "h-11 w-full min-w-0 rounded-lg border border-gray-300 bg-card px-3 text-[15px] text-heading focus-ring";

export const Field = ({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) => (
  <label className="flex flex-col gap-1.5 text-[13px] font-medium text-muted">
    {label}
    {children}
  </label>
);
