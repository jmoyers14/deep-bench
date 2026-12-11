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
import { container, MESSAGE_SERVICE_TOKEN } from "./services/index.ts";
import type { MessageService } from "./services/MessageService/MessageService.ts";
import { handleSmsWebhook } from "./webhooks/smsWebhook.ts";

const TRPC_ENDPOINT = "/trpc";

const corsHeadersFor = (webUrl: string): Record<string, string> => ({
  "Access-Control-Allow-Origin": webUrl,
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, content-type, trpc-accept",
  Vary: "Origin",
});

const main = async (): Promise<void> => {
  const { port, webUrl } = container.resolve<ServerConfig>(SERVER_CONFIG_TOKEN);
  const { uri } = container.resolve<DatabaseConfig>(DATABASE_CONFIG_TOKEN);

  await connectDatabase(uri);
  rootLogger.info("connected to MongoDB");

  const corsHeaders = corsHeadersFor(webUrl);
  const messageService = container.resolve<MessageService>(
    MESSAGE_SERVICE_TOKEN,
  );

  const handleTrpc = (req: Request): Promise<Response> | Response => {
    // tRPC answers OPTIONS with 405, so the CORS preflight is handled here.
    if (req.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }
    return fetchRequestHandler({
      endpoint: TRPC_ENDPOINT,
      req,
      router: appRouter,
      createContext,
      responseMeta: () => ({ headers: corsHeaders }),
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
  };

  Bun.serve({
    port,
    routes: {
      "/health": new Response("ok"),
      [`${TRPC_ENDPOINT}/*`]: handleTrpc,
      "/webhooks/sms/:teamId": {
        POST: (req) =>
          handleSmsWebhook(req, req.params.teamId, messageService, rootLogger),
      },
    },
    fetch: () => new Response("Not found", { status: 404 }),
  });
  rootLogger.info({ port }, "API listening");
};

main().catch((error) => {
  rootLogger.fatal({ err: error }, "failed to start server");
  process.exit(1);
});
