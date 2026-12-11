import { z } from "zod";
import { router, teamProcedure } from "../trpc.ts";
import { objectId } from "./validators.ts";

export const availabilityRouter = router({
  /** The captain's own change; null clears the player back to no response. */
  set: teamProcedure
    .input(
      z.object({
        gameId: objectId(),
        playerId: objectId(),
        status: z.enum(["in", "out", "maybe"]).nullable(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const isApplied = await ctx.services.availabilityService.set(ctx.teamId, {
        ...input,
        source: "manual",
      });
      return { isApplied };
    }),
});
