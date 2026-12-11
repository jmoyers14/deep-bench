import { z } from "zod";
import { UNKNOWN_SENDER } from "../services/DemoPhoneService/DemoPhoneService.ts";
import { router, teamProcedure } from "../trpc.ts";
import { objectId } from "./validators.ts";

export const demoPhoneRouter = router({
  /** The team line's thread, as stored, with what the app did with each text. */
  thread: teamProcedure.query(async ({ ctx }) => {
    const messages = await ctx.services.demoPhoneService.listThread(ctx.teamId);
    return messages.map((message) => ({
      ...message,
      receivedAt: message.receivedAt.toISOString(),
    }));
  }),

  send: teamProcedure
    .input(
      z.object({
        senderId: z.union([objectId(), z.literal(UNKNOWN_SENDER)]),
        body: z.string().max(480),
      }),
    )
    .mutation(({ ctx, input }) =>
      ctx.services.demoPhoneService.send(ctx.teamId, input),
    ),

  playGroupChat: teamProcedure.mutation(({ ctx }) =>
    ctx.services.demoPhoneService.playGroupChat(ctx.teamId),
  ),

  reset: teamProcedure.mutation(({ ctx }) =>
    ctx.services.demoPhoneService.reset(ctx.teamId),
  ),
});
