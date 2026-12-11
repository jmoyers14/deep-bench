import { useMutation, useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { ArrowRight, ClipboardPaste, Plus, X } from "lucide-react";
import { useState } from "react";
import { SetupPage } from "../components/Layout.tsx";
import { ScheduleImportPanel } from "../components/ScheduleImportPanel.tsx";
import {
  DEFAULT_GAME_SLOT,
  formatGameDate,
  formatGameTime,
  GAME_SLOTS,
} from "../format.ts";
import { trpc } from "../trpc.ts";
import { Button } from "../ui/Button.tsx";
import { Card, DraftCard, EmptyState, ErrorLine } from "../ui/Card.tsx";
import { FIELD_CLASSES, Field } from "../ui/Field.tsx";
import { invalidateSetup, useEnsuredTeam } from "../useTeam.ts";

export const AddScheduleScreen = () => {
  const navigate = useNavigate();
  const { team, error } = useEnsuredTeam();
  const schedule = useQuery({
    ...trpc.games.list.queryOptions(),
    enabled: team !== null,
  });
  const hasGames = (schedule.data?.games.length ?? 0) > 0;

  return (
    <SetupPage
      step={1}
      title="Add your schedule"
      lead="The games teammates will text about."
    >
      <ErrorLine message={error?.message ?? schedule.error?.message} />
      {team && <GamesCard teamName={team.name} timeZone={team.timeZone} />}
      <div className="flex justify-between">
        <Button onClick={() => navigate({ to: "/team" })}>Back</Button>
        <Button
          variant="primary"
          disabled={!hasGames}
          onClick={() => navigate({ to: "/" })}
        >
          Go to game day
          <ArrowRight size={18} aria-hidden />
        </Button>
      </div>
    </SetupPage>
  );
};

const GamesCard = ({
  teamName,
  timeZone,
}: {
  teamName: string;
  timeZone: string;
}) => {
  const schedule = useQuery(trpc.games.list.queryOptions());
  const loadSample = useMutation(
    trpc.games.loadSample.mutationOptions({ onSuccess: invalidateSetup }),
  );
  const remove = useMutation(
    trpc.games.remove.mutationOptions({ onSuccess: invalidateSetup }),
  );
  const [isDrafting, setIsDrafting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const games = schedule.data?.games ?? [];
  const isSampleLoaded = schedule.data?.isSampleLoaded ?? false;

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="display-title text-[22px]">
          Games <span className="text-muted tabular-nums">{games.length}</span>
        </h2>
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            size="sm"
            disabled={isSampleLoaded || loadSample.isPending}
            onClick={() => loadSample.mutate()}
          >
            {isSampleLoaded ? "Sample schedule loaded" : "Load sample schedule"}
          </Button>
          <Button
            size="sm"
            disabled={isImporting}
            onClick={() => setIsImporting(true)}
          >
            <ClipboardPaste size={16} aria-hidden />
            Import schedule
          </Button>
          <Button
            size="sm"
            disabled={isDrafting}
            onClick={() => setIsDrafting(true)}
          >
            <Plus size={16} aria-hidden />
            Add a game
          </Button>
        </div>
      </div>
      <ErrorLine message={loadSample.error?.message ?? remove.error?.message} />
      {games.length === 0 &&
        !isDrafting &&
        !isImporting &&
        schedule.isSuccess && (
          <EmptyState
            title="No games yet"
            detail="Add your first game, or load the sample schedule."
          />
        )}
      {games.length > 0 && (
        <ul>
          {games.map((game) => (
            <li
              key={game.id}
              className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)_minmax(0,1.4fr)_minmax(0,2fr)_44px] items-center gap-3 border-b border-divider py-2"
            >
              <div className="font-medium text-heading tabular-nums">
                {formatGameDate(game.startsAt, timeZone)}
              </div>
              <div className="text-sm tabular-nums">
                {formatGameTime(game.startsAt, timeZone)}
              </div>
              <div className="text-sm text-heading">vs {game.opponent}</div>
              <div className="text-sm text-muted">{game.rink}</div>
              <Button
                variant="ghost"
                className="w-11 px-0!"
                aria-label={`Remove the game vs ${game.opponent}`}
                disabled={remove.isPending}
                onClick={() => remove.mutate({ gameId: game.id })}
              >
                <X size={18} aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}
      {isImporting && (
        <ScheduleImportPanel
          teamName={teamName}
          onClose={() => setIsImporting(false)}
        />
      )}
      {isDrafting && <GameDraft onClose={() => setIsDrafting(false)} />}
    </Card>
  );
};

const GameDraft = ({ onClose }: { onClose: () => void }) => {
  const [date, setDate] = useState("");
  const [time, setTime] = useState(DEFAULT_GAME_SLOT);
  const [opponent, setOpponent] = useState("");
  const create = useMutation(
    trpc.games.create.mutationOptions({
      onSuccess: async () => {
        await invalidateSetup();
        onClose();
      },
    }),
  );
  const canSave = date !== "" && opponent.trim() !== "" && !create.isPending;

  return (
    <DraftCard>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,2fr)]">
        <Field label="Date">
          <input
            className={`${FIELD_CLASSES} tabular-nums`}
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
          />
        </Field>
        <Field label="Time">
          <select
            className={`${FIELD_CLASSES} tabular-nums`}
            value={time}
            onChange={(event) => setTime(event.target.value)}
          >
            {GAME_SLOTS.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Opponent">
          <input
            className={FIELD_CLASSES}
            value={opponent}
            placeholder="e.g. Pylon Kings"
            onChange={(event) => setOpponent(event.target.value)}
          />
        </Field>
      </div>
      <ErrorLine message={create.error?.message} />
      <div className="flex justify-end gap-2">
        <Button onClick={onClose}>Cancel</Button>
        <Button
          variant="primary"
          disabled={!canSave}
          onClick={() => create.mutate({ date, time, opponent })}
        >
          Save game
        </Button>
      </div>
    </DraftCard>
  );
};
