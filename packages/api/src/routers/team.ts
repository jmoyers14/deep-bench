import { z } from "zod";
import type { Team } from "../services/TeamService/TeamService.ts";
import { protectedProcedure, router, teamProcedure } from "../trpc.ts";
import { timeZone } from "./validators.ts";

// The webhook secret never leaves the API.
const toTeamView = ({ id, name, timeZone }: Team) => ({ id, name, timeZone });

export const teamRouter = router({
  /** The captain's team, or null before they've started one. */
  current: protectedProcedure.query(async ({ ctx }) => {
    const team = await ctx.services.teamService.fetchByOwner(ctx.auth.userId);
    return team ? toTeamView(team) : null;
  }),

  create: protectedProcedure
    .input(z.object({ name: z.string().max(80), timeZone: timeZone() }))
    .mutation(async ({ ctx, input }) => {
      const team = await ctx.services.teamService.create(
        ctx.auth.userId,
        input,
      );
      return toTeamView(team);
    }),

  update: teamProcedure
    .input(
      z.object({
        name: z.string().max(80).optional(),
        timeZone: timeZone().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const team = await ctx.services.teamService.update(ctx.teamId, input);
      return toTeamView(team);
    }),

  loadSample: teamProcedure.mutation(({ ctx }) =>
    ctx.services.teamService.loadSample(ctx.teamId),
  ),
});
