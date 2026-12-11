import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { DEFAULT_TIME_ZONE } from "./format.ts";
import { queryClient, trpc } from "./trpc.ts";

/**
 * The captain's team, started on first visit so the roster card works right
 * away (the demo adds a teammate before naming the team). The API's create
 * returns an existing team, so a repeat call is harmless.
 */
export const useEnsuredTeam = () => {
  const current = useQuery(trpc.team.current.queryOptions());
  const create = useMutation(
    trpc.team.create.mutationOptions({
      onSuccess: (team) =>
        queryClient.setQueryData(trpc.team.current.queryKey(), team),
    }),
  );
  const hasRequested = useRef(false);

  useEffect(() => {
    if (current.data !== null || hasRequested.current) {
      return;
    }
    hasRequested.current = true;
    create.mutate({ name: "", timeZone: DEFAULT_TIME_ZONE });
  }, [current.data, create]);

  return {
    team: current.data ?? null,
    error: current.error ?? create.error,
  };
};

/** Refetches everything a setup mutation can change. */
export const invalidateSetup = () =>
  Promise.all([
    queryClient.invalidateQueries(trpc.team.pathFilter()),
    queryClient.invalidateQueries(trpc.players.pathFilter()),
    queryClient.invalidateQueries(trpc.schedule.pathFilter()),
  ]);
