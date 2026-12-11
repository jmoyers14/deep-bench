import { initTRPC, TRPCError } from "@trpc/server";
import type { Context } from "./context.ts";
import { ServiceError } from "./services/errors.ts";

const t = initTRPC.context<Context>().create();

export const router = t.router;
export const createCallerFactory = t.createCallerFactory;

// Maps ServiceErrors to tRPC errors at the bottom of the chain, so services
// throw transport-agnostic errors and never import tRPC.
const baseProcedure = t.procedure.use(async ({ next }) => {
  try {
    return await next();
  } catch (error) {
    if (error instanceof ServiceError) {
      throw new TRPCError({ code: error.code, message: error.message });
    }
    throw error;
  }
});

export const publicProcedure = baseProcedure;

/** Requires a verified Clerk session; narrows ctx.auth to non-null. */
export const protectedProcedure = baseProcedure.use(({ ctx, next }) => {
  if (!ctx.auth) {
    throw new TRPCError({ code: "UNAUTHORIZED" });
  }
  return next({ ctx: { ...ctx, auth: ctx.auth } });
});
