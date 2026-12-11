import { describe, expect, test } from "bun:test";
import { loadDatabaseConfig } from "../data-access/databaseConfig.ts";
import { loadClerkConfig } from "../integrations/auth/clerkConfig.ts";
import { ConfigError } from "./parseConfig.ts";
import { loadServerConfig } from "./serverConfig.ts";

describe("config validation", () => {
  test("a missing MONGODB_URI is rejected", () => {
    expect(() => loadDatabaseConfig({})).toThrow(ConfigError);
  });

  test("an empty CLERK_SECRET_KEY is rejected", () => {
    expect(() => loadClerkConfig({ CLERK_SECRET_KEY: "" })).toThrow(/Clerk/);
  });

  test("the server port and web origin fall back to local defaults", () => {
    const config = loadServerConfig({});

    expect(config).toEqual({
      port: 3000,
      webUrl: "http://localhost:5173",
      apiUrl: "http://localhost:3000",
    });
  });

  test("the API's own origin follows the port unless API_URL is set", () => {
    expect(loadServerConfig({ PORT: "4000" }).apiUrl).toBe(
      "http://localhost:4000",
    );
    expect(
      loadServerConfig({ API_URL: "https://api.example.com" }).apiUrl,
    ).toBe("https://api.example.com");
  });

  test("a web origin that isn't a URL is rejected", () => {
    expect(() => loadServerConfig({ WEB_URL: "not a url" })).toThrow(
      ConfigError,
    );
  });
});
