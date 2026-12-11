import { authRouter } from "./routers/auth.ts";
import { gamesRouter } from "./routers/games.ts";
import { teamRouter } from "./routers/team.ts";
import { router } from "./trpc.ts";

export const appRouter = router({
  auth: authRouter,
  team: teamRouter,
  games: gamesRouter,
});

export type AppRouter = typeof appRouter;
