import { authRouter } from "./routers/auth.ts";
import { scheduleRouter } from "./routers/schedule.ts";
import { playersRouter } from "./routers/players.ts";
import { teamRouter } from "./routers/team.ts";
import { router } from "./trpc.ts";

export const appRouter = router({
  auth: authRouter,
  team: teamRouter,
  players: playersRouter,
  schedule: scheduleRouter,
});

export type AppRouter = typeof appRouter;
