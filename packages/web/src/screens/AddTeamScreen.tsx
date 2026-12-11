import { useMutation, useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { useEffect, useState } from "react";
import { SetupPage } from "../components/Layout.tsx";
import {
  formatPhone,
  MAX_NAME_LENGTH,
  MAX_PHONE_LENGTH,
  POSITION_LABELS,
  TIME_ZONES,
} from "../format.ts";
import { type Player, type Position, type Team, trpc } from "../trpc.ts";
import { Button } from "../ui/Button.tsx";
import { Card, DraftCard, ErrorLine } from "../ui/Card.tsx";
import { FIELD_CLASSES, Field } from "../ui/Field.tsx";
import { RemoveButton, SetupListCard } from "../ui/SetupListCard.tsx";
import { invalidateSetup, useEnsuredTeam } from "../useTeam.ts";

export const AddTeamScreen = () => {
  const navigate = useNavigate();
  const { team, error } = useEnsuredTeam();
  const roster = useQuery({
    ...trpc.team.roster.queryOptions(),
    enabled: team !== null,
  });

  return (
    <SetupPage
      step={0}
      title="Add your team"
      lead="Who's on the roster, and the number each teammate texts from."
    >
      <ErrorLine message={error?.message ?? roster.error?.message} />
      {team && <TeamDetailsCard team={team} />}
      {roster.data && (
        <RosterCard
          players={roster.data.players}
          isSampleLoaded={roster.data.isSampleLoaded}
        />
      )}
      <div className="flex justify-end">
        <Button
          variant="primary"
          disabled={!roster.data?.players.length}
          onClick={() => navigate({ to: "/schedule" })}
        >
          Continue to schedule
          <ArrowRight size={18} aria-hidden />
        </Button>
      </div>
    </SetupPage>
  );
};

const TeamDetailsCard = ({ team }: { team: Team }) => {
  const [name, setName] = useState(team.name);
  const update = useMutation(
    trpc.team.update.mutationOptions({ onSuccess: invalidateSetup }),
  );

  // Loading the sample can name the team, so follow the server's value.
  useEffect(() => setName(team.name), [team.name]);

  const saveName = () => {
    if (name.trim() !== team.name) {
      update.mutate({ name });
    }
  };

  return (
    <Card className="flex flex-col gap-3">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Team name">
          <input
            className={FIELD_CLASSES}
            value={name}
            maxLength={MAX_NAME_LENGTH}
            placeholder="e.g. District 5"
            onChange={(event) => setName(event.target.value)}
            onBlur={saveName}
          />
        </Field>
        <Field label="Time zone">
          <select
            className={FIELD_CLASSES}
            value={team.timeZone}
            onChange={(event) =>
              update.mutate({ timeZone: event.target.value })
            }
          >
            {TIME_ZONES.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <ErrorLine message={update.error?.message} />
    </Card>
  );
};

const RosterCard = ({
  players,
  isSampleLoaded,
}: {
  players: Player[];
  isSampleLoaded: boolean;
}) => {
  const loadSample = useMutation(
    trpc.team.loadSample.mutationOptions({ onSuccess: invalidateSetup }),
  );
  const remove = useMutation(
    trpc.team.removePlayer.mutationOptions({ onSuccess: invalidateSetup }),
  );
  const [isDrafting, setIsDrafting] = useState(false);

  return (
    <SetupListCard
      title="Roster"
      count={players.length}
      sample={{
        isLoaded: isSampleLoaded,
        isLoading: loadSample.isPending,
        load: () => loadSample.mutate(),
        loadLabel: "Load sample team",
        loadedLabel: "Sample team loaded",
      }}
      addLabel="Add a teammate"
      isDrafting={isDrafting}
      onAdd={() => setIsDrafting(true)}
      error={loadSample.error?.message ?? remove.error?.message}
      empty={{
        title: "No teammates yet",
        detail: "Add your first teammate, or load the sample team.",
      }}
      draft={<TeammateDraft onClose={() => setIsDrafting(false)} />}
    >
      {players.map((player) => (
        <li
          key={player.id}
          className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1.4fr)_44px] items-center gap-3 border-b border-divider py-2"
        >
          <div className="font-medium text-heading">
            {player.name}{" "}
            {player.nicknames[0] && (
              <span className="font-normal text-muted">
                “{player.nicknames[0]}”
              </span>
            )}
          </div>
          <div className="text-sm">{POSITION_LABELS[player.position]}</div>
          <div className="text-sm tabular-nums">
            {formatPhone(player.phone)}
          </div>
          <RemoveButton
            label={`Remove ${player.name}`}
            disabled={remove.isPending}
            onClick={() => remove.mutate({ playerId: player.id })}
          />
        </li>
      ))}
    </SetupListCard>
  );
};

const TeammateDraft = ({ onClose }: { onClose: () => void }) => {
  const [name, setName] = useState("");
  const [position, setPosition] = useState<Position>("F");
  const [phone, setPhone] = useState("");
  const create = useMutation(
    trpc.team.addPlayer.mutationOptions({
      onSuccess: async () => {
        await invalidateSetup();
        onClose();
      },
    }),
  );

  return (
    <DraftCard
      error={create.error?.message}
      saveLabel="Save teammate"
      canSave={name.trim() !== "" && !create.isPending}
      onCancel={onClose}
      onSave={() =>
        create.mutate({ name, position, phone: phone.trim() || null })
      }
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1.4fr)]">
        <Field label="Name">
          <input
            autoFocus
            className={FIELD_CLASSES}
            value={name}
            maxLength={MAX_NAME_LENGTH}
            placeholder="Full name"
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <Field label="Position">
          <select
            className={FIELD_CLASSES}
            value={position}
            onChange={(event) => setPosition(event.target.value as Position)}
          >
            {Object.entries(POSITION_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Phone">
          <input
            className={`${FIELD_CLASSES} tabular-nums`}
            type="tel"
            value={phone}
            maxLength={MAX_PHONE_LENGTH}
            placeholder="(760) 555-0100"
            onChange={(event) => setPhone(event.target.value)}
          />
        </Field>
      </div>
    </DraftCard>
  );
};
