import { protectedProcedure, router } from "../trpc.ts";

export const authRouter = router({
  me: protectedProcedure.query(({ ctx }) => ({ userId: ctx.auth.userId })),
});
