import { useQuery } from "@tanstack/react-query";
import { Navigate } from "@tanstack/react-router";
import { trpc } from "../trpc.ts";
import { ErrorLine } from "../ui/Card.tsx";
import { GameDayScreen } from "./GameDayScreen.tsx";

/** A captain with a team and games lands on game day; everyone else starts setup. */
export const HomeScreen = () => {
  const team = useQuery(trpc.team.current.queryOptions());
  const schedule = useQuery({
    ...trpc.games.list.queryOptions(),
    enabled: Boolean(team.data),
  });

  const error = team.error ?? schedule.error;
  if (error) {
    return (
      <main className="mx-auto max-w-2xl p-6">
        <ErrorLine message={`Couldn't reach the API: ${error.message}`} />
      </main>
    );
  }
  if (team.isPending) {
    return <p className="p-6 text-muted">Loading…</p>;
  }
  if (!team.data) {
    return <Navigate to="/team" />;
  }
  if (!schedule.data) {
    return <p className="p-6 text-muted">Loading…</p>;
  }
  if (schedule.data.games.length === 0) {
    return <Navigate to="/team" />;
  }
  return (
    <GameDayScreen
      team={team.data}
      games={schedule.data.games}
      isScheduleSampleLoaded={schedule.data.isSampleLoaded}
    />
  );
};
