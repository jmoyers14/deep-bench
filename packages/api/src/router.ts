import { authRouter } from "./routers/auth.ts";
import { gamesRouter } from "./routers/games.ts";
import { playersRouter } from "./routers/players.ts";
import { scheduleImportRouter } from "./routers/scheduleImport.ts";
import { teamRouter } from "./routers/team.ts";
import { router } from "./trpc.ts";

export const appRouter = router({
  auth: authRouter,
  team: teamRouter,
  players: playersRouter,
  games: gamesRouter,
  scheduleImport: scheduleImportRouter,
});

export type AppRouter = typeof appRouter;
