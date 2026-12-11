import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import {
  SERVER_CONFIG_TOKEN,
  type ServerConfig,
} from "./config/serverConfig.ts";
import { createContext } from "./createContext.ts";
import { connectDatabase } from "./data-access/connection.ts";
import {
  DATABASE_CONFIG_TOKEN,
  type DatabaseConfig,
} from "./data-access/databaseConfig.ts";
import { rootLogger } from "./logging/pinoLogger.ts";
import { appRouter } from "./router.ts";
import { container } from "./services/index.ts";

const TRPC_ENDPOINT = "/trpc";

const corsHeadersFor = (webUrl: string): Record<string, string> => ({
  "Access-Control-Allow-Origin": webUrl,
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, content-type, trpc-accept",
  Vary: "Origin",
});

const withHeaders = (
  response: Response,
  headers: Record<string, string>,
): Response => {
  for (const [name, value] of Object.entries(headers)) {
    response.headers.set(name, value);
  }
  return response;
};

const main = async (): Promise<void> => {
  const { port, webUrl } = container.resolve<ServerConfig>(SERVER_CONFIG_TOKEN);
  const { uri } = container.resolve<DatabaseConfig>(DATABASE_CONFIG_TOKEN);

  await connectDatabase(uri);
  rootLogger.info("connected to MongoDB");

  const corsHeaders = corsHeadersFor(webUrl);

  Bun.serve({
    port,
    routes: {
      "/health": new Response("ok"),
    },
    fetch: async (req) => {
      if (req.method === "OPTIONS") {
        return new Response(null, { status: 204, headers: corsHeaders });
      }
      const { pathname } = new URL(req.url);
      if (
        pathname !== TRPC_ENDPOINT &&
        !pathname.startsWith(`${TRPC_ENDPOINT}/`)
      ) {
        return new Response("Not found", { status: 404 });
      }
      const response = await fetchRequestHandler({
        endpoint: TRPC_ENDPOINT,
        req,
        router: appRouter,
        createContext,
        onError: ({ error, path, ctx }) => {
          const log = ctx?.log ?? rootLogger;
          if (error.code === "INTERNAL_SERVER_ERROR") {
            log.error(
              { path, err: error.cause ?? error },
              "unhandled request error",
            );
            return;
          }
          log.warn({ path, code: error.code }, "request error");
        },
      });
      return withHeaders(response, corsHeaders);
    },
  });
  rootLogger.info({ port }, "API listening");
};

main().catch((error) => {
  rootLogger.fatal({ err: error }, "failed to start server");
  process.exit(1);
});
