import { useMutation, useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { useState } from "react";
import { SetupPage } from "../components/Layout.tsx";
import {
  DEFAULT_GAME_SLOT,
  formatGameDate,
  formatGameTime,
  GAME_SLOTS,
  MAX_NAME_LENGTH,
} from "../format.ts";
import { type Game, trpc } from "../trpc.ts";
import { Button } from "../ui/Button.tsx";
import { DraftCard, ErrorLine } from "../ui/Card.tsx";
import { FIELD_CLASSES, Field } from "../ui/Field.tsx";
import { RemoveButton, SetupListCard } from "../ui/SetupListCard.tsx";
import { invalidateSetup, useEnsuredTeam } from "../useTeam.ts";

export const AddScheduleScreen = () => {
  const navigate = useNavigate();
  const { team, error } = useEnsuredTeam();
  const schedule = useQuery({
    ...trpc.games.list.queryOptions(),
    enabled: team !== null,
  });

  return (
    <SetupPage
      step={1}
      title="Add your schedule"
      lead="The games teammates will text about."
    >
      <ErrorLine message={error?.message ?? schedule.error?.message} />
      {team && schedule.data && (
        <GamesCard
          games={schedule.data.games}
          isSampleLoaded={schedule.data.isSampleLoaded}
          timeZone={team.timeZone}
        />
      )}
      <div className="flex justify-between">
        <Button onClick={() => navigate({ to: "/team" })}>Back</Button>
        <Button
          variant="primary"
          disabled={!schedule.data?.games.length}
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
  games,
  isSampleLoaded,
  timeZone,
}: {
  games: Game[];
  isSampleLoaded: boolean;
  timeZone: string;
}) => {
  const loadSample = useMutation(
    trpc.games.loadSample.mutationOptions({ onSuccess: invalidateSetup }),
  );
  const remove = useMutation(
    trpc.games.remove.mutationOptions({ onSuccess: invalidateSetup }),
  );
  const [isDrafting, setIsDrafting] = useState(false);

  return (
    <SetupListCard
      title="Games"
      count={games.length}
      sample={{
        isLoaded: isSampleLoaded,
        isLoading: loadSample.isPending,
        load: () => loadSample.mutate(),
        loadLabel: "Load sample schedule",
        loadedLabel: "Sample schedule loaded",
      }}
      addLabel="Add a game"
      isDrafting={isDrafting}
      onAdd={() => setIsDrafting(true)}
      error={loadSample.error?.message ?? remove.error?.message}
      empty={{
        title: "No games yet",
        detail: "Add your first game, or load the sample schedule.",
      }}
      draft={<GameDraft onClose={() => setIsDrafting(false)} />}
    >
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
          <RemoveButton
            label={`Remove the game vs ${game.opponent}`}
            disabled={remove.isPending}
            onClick={() => remove.mutate({ gameId: game.id })}
          />
        </li>
      ))}
    </SetupListCard>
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

  return (
    <DraftCard
      error={create.error?.message}
      saveLabel="Save game"
      canSave={date !== "" && opponent.trim() !== "" && !create.isPending}
      onCancel={onClose}
      onSave={() => create.mutate({ date, time, opponent })}
    >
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
            maxLength={MAX_NAME_LENGTH}
            placeholder="e.g. Pylon Kings"
            onChange={(event) => setOpponent(event.target.value)}
          />
        </Field>
      </div>
    </DraftCard>
  );
};
