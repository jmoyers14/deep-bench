import { describe, expect, test } from "bun:test";
import type { AuthClient } from "../../integrations/auth/AuthClient.ts";
import { AuthServiceImpl } from "./AuthServiceImpl.ts";

const fakeAuthClient = (validToken: string, userId: string): AuthClient => ({
  verifySessionToken: async (token) =>
    token === validToken ? { userId } : null,
});

describe("AuthService.authenticate", () => {
  test("a valid Bearer token resolves to its user", async () => {
    const authService = new AuthServiceImpl(fakeAuthClient("good", "user_1"));

    const identity = await authService.authenticate("Bearer good");

    expect(identity).toEqual({ userId: "user_1" });
  });

  test("a missing header is anonymous", async () => {
    const authService = new AuthServiceImpl(fakeAuthClient("good", "user_1"));

    expect(await authService.authenticate(null)).toBeNull();
  });

  test("a non-Bearer scheme is anonymous", async () => {
    const authService = new AuthServiceImpl(fakeAuthClient("good", "user_1"));

    expect(await authService.authenticate("Basic good")).toBeNull();
  });

  test("a token the provider rejects is anonymous", async () => {
    const authService = new AuthServiceImpl(fakeAuthClient("good", "user_1"));

    expect(await authService.authenticate("Bearer bad")).toBeNull();
  });
});
