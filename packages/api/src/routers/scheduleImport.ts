import { z } from "zod";
import { router, teamProcedure } from "../trpc.ts";

// A full season copied from a league site is a few thousand characters.
const MAX_PASTE_LENGTH = 50_000;

export const scheduleImportRouter = router({
  // A mutation, not a query: each call is a model call, never cached or retried.
  preview: teamProcedure
    .input(z.object({ pastedText: z.string().max(MAX_PASTE_LENGTH) }))
    .mutation(({ ctx, input }) =>
      ctx.services.scheduleImportService.preview(ctx.teamId, input.pastedText),
    ),
});
