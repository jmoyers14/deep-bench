import { z } from "zod";
import type {
  Game,
  GameDashboard,
} from "../services/GameService/GameService.ts";
import { router, teamProcedure } from "../trpc.ts";
import { calendarDate, objectId, wallTime } from "./validators.ts";

// No transformer on the link, so the instant crosses the wire as an ISO string.
const toGameView = ({ id, startsAt, opponent, rink }: Game) => ({
  id,
  startsAt: startsAt.toISOString(),
  opponent,
  rink,
});

const toGameDashboardView = ({
  game,
  reviewItems,
  ...rest
}: GameDashboard) => ({
  ...rest,
  game: toGameView(game),
  reviewItems: reviewItems.map((item) => ({
    ...item,
    receivedAt: item.receivedAt.toISOString(),
  })),
});

export const gamesRouter = router({
  /** Game day: every game still to play, with availability and readiness. */
  dashboard: teamProcedure.query(async ({ ctx }) => {
    const games = await ctx.services.gameService.fetchDashboard(ctx.teamId);
    return games.map(toGameDashboardView);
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
