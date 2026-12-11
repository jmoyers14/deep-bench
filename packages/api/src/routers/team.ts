import { z } from "zod";
import { POSITIONS } from "../data-access/repositories/PlayerRepository/PlayerRepository.ts";
import { protectedProcedure, router, teamProcedure } from "../trpc.ts";
import { objectId, timeZone } from "./validators.ts";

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

  roster: teamProcedure.query(({ ctx }) =>
    ctx.services.teamService.fetchRoster(ctx.teamId),
  ),

  addPlayer: teamProcedure
    .input(
      z.object({
        name: z.string().max(80),
        position: z.enum(POSITIONS),
        phone: z.string().max(32).nullable(),
      }),
    )
    .mutation(({ ctx, input }) =>
      ctx.services.teamService.addPlayer(ctx.teamId, input),
    ),

  removePlayer: teamProcedure
    .input(z.object({ playerId: objectId() }))
    .mutation(({ ctx, input }) =>
      ctx.services.teamService.removePlayer(ctx.teamId, input.playerId),
    ),

  loadSample: teamProcedure.mutation(({ ctx }) =>
    ctx.services.teamService.loadSample(ctx.teamId),
  ),
});
