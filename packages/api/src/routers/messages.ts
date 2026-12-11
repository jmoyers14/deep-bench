import { z } from "zod";
import type { ReviewItem } from "../services/MessageService/MessageService.ts";
import { router, teamProcedure } from "../trpc.ts";
import { objectId } from "./validators.ts";

// No transformer on the link, so the instant crosses the wire as an ISO string.
const toReviewItemView = (item: ReviewItem) => ({
  ...item,
  receivedAt: item.receivedAt.toISOString(),
});

export const messagesRouter = router({
  reviewQueue: teamProcedure.query(async ({ ctx }) => {
    const items = await ctx.services.messageService.listReviewQueue(ctx.teamId);
    return items.map(toReviewItemView);
  }),

  resolve: teamProcedure
    .input(
      z.object({
        messageId: objectId(),
        decision: z.enum(["in", "out", "out_for_opponent", "dismiss"]),
        /** Defaults to the game the message was resolved to. */
        gameId: objectId().optional(),
      }),
    )
    .mutation(({ ctx, input: { messageId, ...resolution } }) =>
      ctx.services.messageService.resolve(ctx.teamId, messageId, resolution),
    ),
});
