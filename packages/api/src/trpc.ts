import { initTRPC, TRPCError } from "@trpc/server";
import type { Context } from "./context.ts";
import { ServiceError } from "./services/errors.ts";

const t = initTRPC.context<Context>().create();

export const router = t.router;
export const createCallerFactory = t.createCallerFactory;

// Maps ServiceErrors to tRPC errors at the bottom of the chain, so services
// throw transport-agnostic errors and never import tRPC. `next()` doesn't
// throw: tRPC wraps a resolver's error as the cause of a failed result.
const baseProcedure = t.procedure.use(async ({ next }) => {
  const result = await next();
  const cause = result.ok ? null : result.error.cause;
  if (cause instanceof ServiceError) {
    throw new TRPCError({ code: cause.code, message: cause.message, cause });
  }
  return result;
});

/** Requires a verified Clerk session; narrows ctx.auth to non-null. */
export const protectedProcedure = baseProcedure.use(({ ctx, next }) => {
  if (!ctx.auth) {
    throw new TRPCError({ code: "UNAUTHORIZED" });
  }
  return next({ ctx: { ...ctx, auth: ctx.auth } });
});

/**
 * Resolves the signed-in captain's team and puts its id on the context. Every
 * team-scoped procedure builds on this, so a captain only ever reaches their
 * own team's data.
 */
export const teamProcedure = protectedProcedure.use(async ({ ctx, next }) => {
  const team = await ctx.services.teamService.fetchByOwner(ctx.auth.userId);
  if (!team) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "Create your team first.",
    });
  }
  return next({ ctx: { ...ctx, teamId: team.id } });
});
