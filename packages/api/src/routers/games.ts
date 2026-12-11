import { z } from "zod";
import type { Game } from "../services/GameService/GameService.ts";
import { router, teamProcedure } from "../trpc.ts";
import { calendarDate, objectId, wallTime } from "./validators.ts";

// No transformer on the link, so the instant crosses the wire as an ISO string.
const toGameView = ({ id, startsAt, opponent, rink }: Game) => ({
  id,
  startsAt: startsAt.toISOString(),
  opponent,
  rink,
});

export const gamesRouter = router({
  list: teamProcedure.query(async ({ ctx }) => {
    const schedule = await ctx.services.gameService.list(ctx.teamId);
    return {
      games: schedule.games.map(toGameView),
      isSampleLoaded: schedule.isSampleLoaded,
    };
  }),

  create: teamProcedure
    .input(
      z.object({
        date: calendarDate(),
        time: wallTime(),
        opponent: z.string().max(80),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const game = await ctx.services.gameService.create(ctx.teamId, input);
      return toGameView(game);
    }),

  createMany: teamProcedure
    .input(
      z.object({
        games: z
          .array(
            z.object({
              date: calendarDate(),
              time: wallTime(),
              opponent: z.string().max(80),
              rink: z.string().max(80),
            }),
          )
          .max(200),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const games = await ctx.services.gameService.createMany(
        ctx.teamId,
        input.games,
      );
      return games.map(toGameView);
    }),

  remove: teamProcedure
    .input(z.object({ gameId: objectId() }))
    .mutation(({ ctx, input }) =>
      ctx.services.gameService.remove(ctx.teamId, input.gameId),
    ),

  loadSample: teamProcedure.mutation(({ ctx }) =>
    ctx.services.gameService.loadSample(ctx.teamId),
  ),
});
