import { z } from "zod";
import type { Game } from "../services/ScheduleService/ScheduleService.ts";
import { router, teamProcedure } from "../trpc.ts";
import { calendarDate, objectId, wallTime } from "./validators.ts";

// No transformer on the link, so the instant crosses the wire as an ISO string.
const toGameView = ({ id, startsAt, opponent, rink }: Game) => ({
  id,
  startsAt: startsAt.toISOString(),
  opponent,
  rink,
});

export const scheduleRouter = router({
  list: teamProcedure.query(async ({ ctx }) => {
    const schedule = await ctx.services.scheduleService.list(ctx.teamId);
    return {
      games: schedule.games.map(toGameView),
      isSampleLoaded: schedule.isSampleLoaded,
    };
  }),

  addGame: teamProcedure
    .input(
      z.object({
        date: calendarDate(),
        time: wallTime(),
        opponent: z.string().max(80),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const game = await ctx.services.scheduleService.addGame(
        ctx.teamId,
        input,
      );
      return toGameView(game);
    }),

  removeGame: teamProcedure
    .input(z.object({ gameId: objectId() }))
    .mutation(({ ctx, input }) =>
      ctx.services.scheduleService.removeGame(ctx.teamId, input.gameId),
    ),

  loadSample: teamProcedure.mutation(({ ctx }) =>
    ctx.services.scheduleService.loadSample(ctx.teamId),
  ),
});
