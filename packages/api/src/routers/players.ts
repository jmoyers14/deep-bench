import { z } from "zod";
import { POSITIONS } from "../data-access/repositories/PlayerRepository/PlayerRepository.ts";
import { router, teamProcedure } from "../trpc.ts";
import { objectId } from "./validators.ts";

export const playersRouter = router({
  list: teamProcedure.query(({ ctx }) =>
    ctx.services.playerService.list(ctx.teamId),
  ),

  create: teamProcedure
    .input(
      z.object({
        name: z.string().max(80),
        position: z.enum(POSITIONS),
        phone: z.string().max(32).nullable(),
      }),
    )
    .mutation(({ ctx, input }) =>
      ctx.services.playerService.create(ctx.teamId, input),
    ),

  remove: teamProcedure
    .input(z.object({ playerId: objectId() }))
    .mutation(({ ctx, input }) =>
      ctx.services.playerService.remove(ctx.teamId, input.playerId),
    ),
});
