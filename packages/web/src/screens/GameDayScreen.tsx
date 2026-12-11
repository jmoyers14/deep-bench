import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { HeaderBar } from "../components/Layout.tsx";
import { countOf, formatGameDate, formatGameTime } from "../format.ts";
import { trpc } from "../trpc.ts";
import { Button } from "../ui/Button.tsx";
import { Card } from "../ui/Card.tsx";

interface GameDayProps {
  team: { name: string; timeZone: string };
  games: { id: string; startsAt: string; opponent: string }[];
}

/** Placeholder until the game dashboard lands: the header and the next game. */
export const GameDayScreen = ({ team, games }: GameDayProps) => {
  const navigate = useNavigate();
  const roster = useQuery(trpc.players.list.queryOptions());
  const playerCount = roster.data?.players.length ?? 0;
  const now = new Date().toISOString();
  const nextGame = games.find((game) => game.startsAt > now);

  return (
    <div className="flex min-h-screen flex-col">
      <HeaderBar>
        <div className="flex items-baseline gap-3">
          <span className="text-[17px] font-medium text-heading">
            {team.name || "Your team"}
          </span>
          <span className="text-sm text-muted tabular-nums">
            {countOf(playerCount, "player")} · {countOf(games.length, "game")}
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
      <main className="mx-auto flex w-full max-w-[880px] flex-col gap-5 px-6 py-12">
        <h1 className="display-title text-[34px]">Schedule</h1>
        <Card className="flex flex-col gap-1">
          {nextGame ? (
            <>
              <div className="text-sm text-muted">Next game</div>
              <div className="display-title text-2xl tabular-nums">
                {formatGameDate(nextGame.startsAt, team.timeZone)} ·{" "}
                {formatGameTime(nextGame.startsAt, team.timeZone)} vs{" "}
                {nextGame.opponent}
              </div>
            </>
          ) : (
            <div className="text-muted">
              No upcoming games. Add one from Edit schedule.
            </div>
          )}
          <p className="mt-2 text-sm text-muted">
            Availability and the demo phone arrive with the game day dashboard.
          </p>
        </Card>
      </main>
    </div>
  );
};
