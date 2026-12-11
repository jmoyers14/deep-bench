import { z } from "zod";
import { protectedProcedure, router, teamProcedure } from "../trpc.ts";
import { timeZone } from "./validators.ts";

export const teamRouter = router({
  /** The captain's team, or null before they've started one. */
  current: protectedProcedure.query(({ ctx }) =>
    ctx.services.teamService.fetchByOwner(ctx.auth.userId),
  ),

  create: protectedProcedure
    .input(z.object({ name: z.string().max(80), timeZone: timeZone() }))
    .mutation(({ ctx, input }) =>
      ctx.services.teamService.create(ctx.auth.userId, input),
    ),

  update: teamProcedure
    .input(
      z.object({
        name: z.string().max(80).optional(),
        timeZone: timeZone().optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      ctx.services.teamService.update(ctx.teamId, input),
    ),

  loadSample: teamProcedure.mutation(({ ctx }) =>
    ctx.services.teamService.loadSample(ctx.teamId),
  ),
});
