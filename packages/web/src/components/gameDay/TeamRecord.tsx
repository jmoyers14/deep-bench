import type { TeamRecord as Record } from "../../trpc.ts";
import { recordLabelFor } from "./resultCopy.ts";

/** The season so far beside the team name; nothing until a game has a result. */
export const TeamRecord = ({ record }: { record: Record }) => {
  const label = recordLabelFor(record);
  if (!label) {
    return null;
  }
  return (
    <span className="inline-flex items-baseline gap-1.5">
      <span
        aria-hidden
        className="display-title text-[26px] leading-none tabular-nums"
      >
        {label.short}
      </span>
      <span aria-hidden className="text-sm text-muted">
        W-L-T
      </span>
      <span className="sr-only">{label.spoken}</span>
    </span>
  );
};
