import { z } from "zod";
import type { Dashboard, Game } from "../services/GameService/GameService.ts";
import { router, teamProcedure } from "../trpc.ts";
import { calendarDate, objectId, wallTime } from "./validators.ts";

// No transformer on the link, so the instant crosses the wire as an ISO string.
const toGameView = ({ id, startsAt, opponent, rink }: Game) => ({
  id,
  startsAt: startsAt.toISOString(),
  opponent,
  rink,
});

const toDashboardView = ({ reviewItems, games }: Dashboard) => ({
  reviewItems: reviewItems.map((item) => ({
    ...item,
    receivedAt: item.receivedAt.toISOString(),
  })),
  games: games.map(({ game, ...rest }) => ({
    ...rest,
    game: toGameView(game),
  })),
});

export const gamesRouter = router({
  /** Game day: the review list, and every game still to play with availability and readiness. */
  dashboard: teamProcedure.query(async ({ ctx }) => {
    const dashboard = await ctx.services.gameService.fetchDashboard(ctx.teamId);
    return toDashboardView(dashboard);
  }),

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

  remove: teamProcedure
    .input(z.object({ gameId: objectId() }))
    .mutation(({ ctx, input }) =>
      ctx.services.gameService.remove(ctx.teamId, input.gameId),
    ),

  loadSample: teamProcedure.mutation(({ ctx }) =>
    ctx.services.gameService.loadSample(ctx.teamId),
  ),
});
