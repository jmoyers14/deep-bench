import { useMutation } from "@tanstack/react-query";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "@deep-bench/api";
import { LoaderCircle } from "lucide-react";
import { useState } from "react";
import { countOf, formatCalendarDate, formatWallTime } from "../format.ts";
import { trpc } from "../trpc.ts";
import { Button } from "../ui/Button.tsx";
import { DraftCard, ErrorLine } from "../ui/Card.tsx";
import { FIELD_CLASSES, Field } from "../ui/Field.tsx";
import { invalidateSetup } from "../useTeam.ts";

type ImportPreview = inferRouterOutputs<AppRouter>["scheduleImport"]["preview"];
type SkipReason = ImportPreview["skipped"][number]["reason"];

const SKIP_REASONS: Record<SkipReason, string> = {
  bye: "Bye week",
  not_a_game: "Not a game",
  missing_opponent: "No opponent",
  unreadable_date: "Couldn't read the date",
  unreadable_time: "Couldn't read the time",
  already_scheduled: "Already on your schedule",
  listed_twice: "Listed twice",
};

// Rows the captain may want to add by hand get the needs-review color.
const isUnreadable = (reason: SkipReason) =>
  reason === "unreadable_date" ||
  reason === "unreadable_time" ||
  reason === "missing_opponent";

/**
 * Paste a league schedule, preview the team's games, then add them. Nothing
 * is saved until "Add N games".
 */
export const ScheduleImportPanel = ({
  teamName,
  onClose,
}: {
  teamName: string;
  onClose: () => void;
}) => {
  const [pastedText, setPastedText] = useState("");
  const preview = useMutation(trpc.scheduleImport.preview.mutationOptions());
  const createMany = useMutation(
    trpc.games.createMany.mutationOptions({
      onSuccess: async () => {
        await invalidateSetup();
        onClose();
      },
    }),
  );

  if (preview.data) {
    return (
      <ImportPreviewCard
        preview={preview.data}
        teamName={teamName}
        isAdding={createMany.isPending}
        error={createMany.error?.message}
        onBack={() => preview.reset()}
        onCancel={onClose}
        onAdd={() => createMany.mutate({ games: preview.data.games })}
      />
    );
  }

  const canRead = pastedText.trim() !== "" && !preview.isPending;

  return (
    <DraftCard>
      <Field label="League schedule">
        <textarea
          className={`${FIELD_CLASSES} h-56 py-2 font-mono text-[13px]`}
          value={pastedText}
          placeholder={
            "Copy the schedule from your league's site and paste it here.\n\nWeek 1\nMon 9/14  7:10 PM  01749  District 5  Pylon Kings  E Rink"
          }
          onChange={(event) => setPastedText(event.target.value)}
        />
      </Field>
      <p className="text-sm text-muted">
        Games for {teamName || "your team"} are picked out; other teams' games
        are left out. You'll see the list before anything is added.
      </p>
      <ErrorLine message={preview.error?.message} />
      <div className="flex items-center justify-end gap-2">
        {preview.isPending && (
          <span className="mr-auto flex items-center gap-2 text-sm text-muted">
            <LoaderCircle size={16} className="animate-spin" aria-hidden />
            Reading the schedule… this takes about 15 seconds.
          </span>
        )}
        <Button onClick={onClose}>Cancel</Button>
        <Button
          variant="primary"
          disabled={!canRead}
          onClick={() => preview.mutate({ pastedText })}
        >
          Read schedule
        </Button>
      </div>
    </DraftCard>
  );
};

const ImportPreviewCard = ({
  preview,
  teamName,
  isAdding,
  error,
  onBack,
  onCancel,
  onAdd,
}: {
  preview: ImportPreview;
  teamName: string;
  isAdding: boolean;
  error: string | undefined;
  onBack: () => void;
  onCancel: () => void;
  onAdd: () => void;
}) => {
  const { games, skipped, otherTeamsRowCount, otherTeamNames } = preview;

  return (
    <DraftCard>
      <h3 className="display-title text-lg">
        Found {countOf(games.length, "game")} for {teamName}
      </h3>
      {games.length === 0 && (
        <p className="text-sm text-body">
          No rows named {teamName}. Check that your team name matches the
          league's spelling
          {otherTeamNames.length > 0 &&
            `; the paste names ${otherTeamNames.join(", ")}`}
          .
        </p>
      )}
      {games.length > 0 && (
        <ul className="rounded-lg border border-line bg-card px-3">
          {games.map((game) => (
            <li
              key={`${game.date} ${game.time}`}
              className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,0.8fr)_minmax(0,1.6fr)_minmax(0,1fr)] items-center gap-3 border-b border-divider py-2 last:border-b-0"
            >
              <div className="font-medium text-heading tabular-nums">
                {formatCalendarDate(game.date)}
              </div>
              <div className="text-sm tabular-nums">
                {formatWallTime(game.time)}
              </div>
              <div className="text-sm text-heading">vs {game.opponent}</div>
              <div className="text-sm text-muted">{game.rink}</div>
            </li>
          ))}
        </ul>
      )}
      {skipped.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <h4 className="text-[13px] font-medium text-muted">
            Not added ({skipped.length})
          </h4>
          <ul className="flex flex-col gap-1">
            {skipped.map((row, index) => (
              <li
                // Rows can repeat word for word, so the index keeps keys unique.
                key={`${index} ${row.line}`}
                className="flex flex-wrap items-baseline gap-x-3 text-sm"
              >
                <span
                  className={`rounded px-1.5 py-0.5 text-xs font-medium ${isUnreadable(row.reason) ? "bg-review-soft text-review-ink" : "bg-gray-100 text-muted"}`}
                >
                  {SKIP_REASONS[row.reason]}
                </span>
                <span className="min-w-0 font-mono text-[13px] break-words text-body">
                  {row.line}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {otherTeamsRowCount > 0 && (
        <p className="text-sm text-muted tabular-nums">
          {countOf(otherTeamsRowCount, "row")} about other teams left out.
        </p>
      )}
      <ErrorLine message={error} />
      <div className="flex justify-end gap-2">
        <Button className="mr-auto" onClick={onBack}>
          Back to paste
        </Button>
        <Button onClick={onCancel}>Cancel</Button>
        <Button
          variant="primary"
          disabled={games.length === 0 || isAdding}
          onClick={onAdd}
        >
          Add {countOf(games.length, "game")}
        </Button>
      </div>
    </DraftCard>
  );
};
