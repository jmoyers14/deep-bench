import { authRouter } from "./routers/auth.ts";
import { availabilityRouter } from "./routers/availability.ts";
import { demoPhoneRouter } from "./routers/demoPhone.ts";
import { gamesRouter } from "./routers/games.ts";
import { messagesRouter } from "./routers/messages.ts";
import { teamRouter } from "./routers/team.ts";
import { router } from "./trpc.ts";

export const appRouter = router({
  auth: authRouter,
  team: teamRouter,
  games: gamesRouter,
  demoPhone: demoPhoneRouter,
  messages: messagesRouter,
  availability: availabilityRouter,
});

export type AppRouter = typeof appRouter;
