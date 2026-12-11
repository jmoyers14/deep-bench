import { describe, expect, test } from "bun:test";
import { TRPCError } from "@trpc/server";
import type { Context } from "../context.ts";
import type { Logger } from "../logging/Logger.ts";
import { appRouter } from "../router.ts";
import { createCallerFactory } from "../trpc.ts";

const silentLogger: Logger = {
  debug: () => {},
  info: () => {},
  warn: () => {},
  error: () => {},
  fatal: () => {},
  child: () => silentLogger,
};

const callerFor = (auth: Context["auth"]) =>
  createCallerFactory(appRouter)({ auth, log: silentLogger });

describe("auth.me", () => {
  test("a signed-out caller gets UNAUTHORIZED", async () => {
    const caller = callerFor(null);

    const result = caller.auth.me();

    await expect(result).rejects.toBeInstanceOf(TRPCError);
    await expect(result).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  test("a signed-in caller gets their Clerk user id", async () => {
    const caller = callerFor({ userId: "user_123" });

    expect(await caller.auth.me()).toEqual({ userId: "user_123" });
  });
});
