import { authRouter } from "./routers/auth.ts";
import { gamesRouter } from "./routers/games.ts";
import { playersRouter } from "./routers/players.ts";
import { teamRouter } from "./routers/team.ts";
import { router } from "./trpc.ts";

export const appRouter = router({
  auth: authRouter,
  team: teamRouter,
  players: playersRouter,
  games: gamesRouter,
});

export type AppRouter = typeof appRouter;
