import { useMutation, useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { ArrowRight, Plus, X } from "lucide-react";
import { useEffect, useState } from "react";
import { SetupPage } from "../components/Layout.tsx";
import {
  formatPhone,
  POSITION_LABELS,
  type Position,
  TIME_ZONES,
} from "../format.ts";
import { trpc } from "../trpc.ts";
import { Button } from "../ui/Button.tsx";
import { Card, DraftCard, EmptyState, ErrorLine } from "../ui/Card.tsx";
import { FIELD_CLASSES, Field } from "../ui/Field.tsx";
import { invalidateSetup, useEnsuredTeam } from "../useTeam.ts";

interface TeamView {
  id: string;
  name: string;
  timeZone: string;
}

export const AddTeamScreen = () => {
  const navigate = useNavigate();
  const { team, error } = useEnsuredTeam();
  const roster = useQuery({
    ...trpc.players.list.queryOptions(),
    enabled: team !== null,
  });
  const hasPlayers = (roster.data?.players.length ?? 0) > 0;

  return (
    <SetupPage
      step={0}
      title="Add your team"
      lead="Who's on the roster, and the number each teammate texts from."
    >
      <ErrorLine message={error?.message ?? roster.error?.message} />
      {team && <TeamDetailsCard team={team} />}
      {team && <RosterCard />}
      <div className="flex justify-end">
        <Button
          variant="primary"
          disabled={!hasPlayers}
          onClick={() => navigate({ to: "/schedule" })}
        >
          Continue to schedule
          <ArrowRight size={18} aria-hidden />
        </Button>
      </div>
    </SetupPage>
  );
};

const TeamDetailsCard = ({ team }: { team: TeamView }) => {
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

const RosterCard = () => {
  const roster = useQuery(trpc.players.list.queryOptions());
  const loadSample = useMutation(
    trpc.team.loadSample.mutationOptions({ onSuccess: invalidateSetup }),
  );
  const remove = useMutation(
    trpc.players.remove.mutationOptions({ onSuccess: invalidateSetup }),
  );
  const [isDrafting, setIsDrafting] = useState(false);
  const players = roster.data?.players ?? [];
  const isSampleLoaded = roster.data?.isSampleLoaded ?? false;

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="display-title text-[22px]">
          Roster{" "}
          <span className="text-muted tabular-nums">{players.length}</span>
        </h2>
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            size="sm"
            disabled={isSampleLoaded || loadSample.isPending}
            onClick={() => loadSample.mutate()}
          >
            {isSampleLoaded ? "Sample team loaded" : "Load sample team"}
          </Button>
          <Button
            size="sm"
            disabled={isDrafting}
            onClick={() => setIsDrafting(true)}
          >
            <Plus size={16} aria-hidden />
            Add a teammate
          </Button>
        </div>
      </div>
      <ErrorLine message={loadSample.error?.message ?? remove.error?.message} />
      {players.length === 0 && !isDrafting && roster.isSuccess && (
        <EmptyState
          title="No teammates yet"
          detail="Add your first teammate, or load the sample team."
        />
      )}
      {players.length > 0 && (
        <ul>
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
              <Button
                variant="ghost"
                className="w-11 px-0!"
                aria-label={`Remove ${player.name}`}
                disabled={remove.isPending}
                onClick={() => remove.mutate({ playerId: player.id })}
              >
                <X size={18} aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}
      {isDrafting && <TeammateDraft onClose={() => setIsDrafting(false)} />}
    </Card>
  );
};

const TeammateDraft = ({ onClose }: { onClose: () => void }) => {
  const [name, setName] = useState("");
  const [position, setPosition] = useState<Position>("F");
  const [phone, setPhone] = useState("");
  const create = useMutation(
    trpc.players.create.mutationOptions({
      onSuccess: async () => {
        await invalidateSetup();
        onClose();
      },
    }),
  );
  const canSave = name.trim() !== "" && !create.isPending;

  return (
    <DraftCard>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1.4fr)]">
        <Field label="Name">
          <input
            autoFocus
            className={FIELD_CLASSES}
            value={name}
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
            placeholder="(760) 555-0100"
            onChange={(event) => setPhone(event.target.value)}
          />
        </Field>
      </div>
      <ErrorLine message={create.error?.message} />
      <div className="flex justify-end gap-2">
        <Button onClick={onClose}>Cancel</Button>
        <Button
          variant="primary"
          disabled={!canSave}
          onClick={() =>
            create.mutate({ name, position, phone: phone.trim() || null })
          }
        >
          Save teammate
        </Button>
      </div>
    </DraftCard>
  );
};
