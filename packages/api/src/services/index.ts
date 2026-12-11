import "reflect-metadata"; // must load before any decorated class is used
import { container as rootContainer, instanceCachingFactory } from "tsyringe";
import {
  SERVER_CONFIG_TOKEN,
  loadServerConfig,
} from "../config/serverConfig.ts";
import {
  DATABASE_CONFIG_TOKEN,
  loadDatabaseConfig,
} from "../data-access/databaseConfig.ts";
import { ClerkClient } from "../integrations/auth/ClerkClient.ts";
import {
  CLERK_CONFIG_TOKEN,
  loadClerkConfig,
} from "../integrations/auth/clerkConfig.ts";
import { AUTH_CLIENT_TOKEN } from "../integrations/tokens.ts";
import { LOGGER_TOKEN } from "../logging/Logger.ts";
import { rootLogger } from "../logging/pinoLogger.ts";
import { AuthServiceImpl } from "./AuthService/AuthServiceImpl.ts";
import { AUTH_SERVICE_TOKEN } from "./tokens.ts";

// The composition root. A child container keeps these bindings out of
// tsyringe's global one, so tests that build their own instances stay isolated.
const container = rootContainer.createChildContainer();

// Config slices are lazy so each is validated only when first resolved.
container.register(SERVER_CONFIG_TOKEN, {
  useFactory: instanceCachingFactory(() => loadServerConfig()),
});
container.register(DATABASE_CONFIG_TOKEN, {
  useFactory: instanceCachingFactory(() => loadDatabaseConfig()),
});
container.register(CLERK_CONFIG_TOKEN, {
  useFactory: instanceCachingFactory(() => loadClerkConfig()),
});
container.register(LOGGER_TOKEN, { useValue: rootLogger });

container.registerSingleton(AUTH_CLIENT_TOKEN, ClerkClient);

container.registerSingleton(AUTH_SERVICE_TOKEN, AuthServiceImpl);

export { container };
export * from "./tokens.ts";
