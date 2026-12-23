import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { DemoPhone } from "../components/gameDay/DemoPhone.tsx";
import { GameCard } from "../components/gameDay/GameCard.tsx";
import { NeedsReview } from "../components/gameDay/NeedsReview.tsx";
import { startedGames } from "../components/gameDay/resultCopy.ts";
import { Results } from "../components/gameDay/Results.tsx";
import { TeamRecord } from "../components/gameDay/TeamRecord.tsx";
import { HeaderBar } from "../components/Layout.tsx";
import { countOf, formatGameDate } from "../format.ts";
import { type Game, type Roster, type Team, trpc } from "../trpc.ts";
import { Button } from "../ui/Button.tsx";
import { EmptyState, ErrorLine } from "../ui/Card.tsx";

// Polling, not websockets: simple, and enough for one captain (architecture.md).
const POLL_MS = 2_000;
/** Every card closed, as opposed to null: the next game, open by default. */
const ALL_CLOSED = "none";

interface GameDayProps {
  team: Team;
  games: Game[];
  isScheduleSampleLoaded: boolean;
}

export const GameDayScreen = ({
  team,
  games,
  isScheduleSampleLoaded,
}: GameDayProps) => {
  const navigate = useNavigate();
  const roster = useQuery(trpc.team.roster.queryOptions());
  const players = roster.data?.players ?? [];
  // The same query GameDay polls below, so the header adds no request.
  const record = useQuery(
    trpc.games.dashboard.queryOptions(undefined, {
      select: (dashboard) => dashboard.record,
    }),
  );

  return (
    <div className="flex min-h-screen flex-col">
      <HeaderBar>
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
          <span className="text-[17px] font-medium text-heading">
            {team.name || "Your team"}
          </span>
          {record.data && <TeamRecord record={record.data} />}
          <span className="text-sm text-muted tabular-nums">
            {countOf(players.length, "player")} ·{" "}
            {countOf(games.length, "game")}
          </span>
        </div>
        <div className="ml-auto flex gap-2">
          <Button size="sm" onClick={() => navigate({ to: "/team" })}>
            Edit team
          </Button>
          <Button size="sm" onClick={() => navigate({ to: "/schedule" })}>
            Edit schedule
          </Button>
        </div>
      </HeaderBar>
      <GameDay
        team={team}
        roster={roster.data}
        isScheduleSampleLoaded={isScheduleSampleLoaded}
      />
    </div>
  );
};

const GameDay = ({
  team,
  roster,
  isScheduleSampleLoaded,
}: {
  team: Team;
  roster: Roster | undefined;
  isScheduleSampleLoaded: boolean;
}) => {
  // null means "the next game", so a new game day opens the soonest one.
  const [openGameId, setOpenGameId] = useState<string | null>(null);
  const dashboard = useQuery({
    ...trpc.games.dashboard.queryOptions(),
    refetchInterval: POLL_MS,
  });
  const games = dashboard.data?.games ?? [];
  const shownGameId = openGameId ?? games[0]?.game.id;
  const pastGames = dashboard.data?.pastGames ?? [];
  const reviewItems = dashboard.data?.reviewItems ?? [];
  const gameIdsInReview = reviewItems.flatMap((item) =>
    item.resultReading && item.suggestedGameId ? [item.suggestedGameId] : [],
  );
  const optionFor = (game: Game) => ({
    id: game.id,
    label: `${formatGameDate(game.startsAt, team.timeZone)} vs ${game.opponent}`,
  });
  const resultGameOptions = startedGames({
    upcoming: games.map(({ game }) => game),
    past: pastGames.map(({ game }) => game),
    suggestedGameIds: gameIdsInReview,
    now: new Date(),
  }).map((game) => ({
    ...optionFor(game),
    opponent: game.opponent,
    result: pastGames.find((past) => past.game.id === game.id)?.result ?? null,
  }));

  return (
    <main className="mx-auto flex w-full max-w-[1360px] flex-wrap items-start gap-8 px-8 pt-6 pb-12 max-sm:px-4">
      <section className="flex min-w-0 flex-[999_1_560px] flex-col gap-3">
        <ErrorLine message={dashboard.error?.message} />
        {dashboard.isPending && <p className="text-muted">Loading…</p>}
        <NeedsReview
          items={reviewItems}
          gameOptions={games.map(({ game }) => optionFor(game))}
          resultGameOptions={resultGameOptions}
          teamName={team.name}
        />
        {dashboard.data && (
          <Results
            pastGames={pastGames}
            gameIdsInReview={gameIdsInReview}
            teamName={team.name}
            timeZone={team.timeZone}
          />
        )}
        <div className="flex flex-wrap items-baseline gap-3">
          <h1 className="display-title text-[34px]">Schedule</h1>
          <span className="text-sm text-muted">
            Updates as texts come in. Tap a player's status to set it yourself.
          </span>
        </div>
        {dashboard.isSuccess && games.length === 0 && (
          <EmptyState
            title="No upcoming games"
            detail="Add one from Edit schedule."
          />
        )}
        {games.map((game) => (
          <GameCard
            key={game.game.id}
            dashboard={game}
            timeZone={team.timeZone}
            isOpen={game.game.id === shownGameId}
            onToggle={() =>
              setOpenGameId(
                game.game.id === shownGameId ? ALL_CLOSED : game.game.id,
              )
            }
          />
        ))}
      </section>
      {roster && (
        <DemoPhone
          teamName={team.name}
          players={roster.players}
          canReplay={roster.isSampleLoaded && isScheduleSampleLoaded}
          onReplayStart={() => setOpenGameId(null)}
        />
      )}
    </main>
  );
};
