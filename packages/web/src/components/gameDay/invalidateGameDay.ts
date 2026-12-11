import { queryClient, trpc } from "../../trpc.ts";

/** Refetches what a game day change can move: the dashboard and the phone's thread. */
export const invalidateGameDay = () =>
  Promise.all([
    queryClient.invalidateQueries(trpc.games.pathFilter()),
    queryClient.invalidateQueries(trpc.demoPhone.pathFilter()),
  ]);
