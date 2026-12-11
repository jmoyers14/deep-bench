import { QueryClient } from "@tanstack/react-query";
import { createTRPCClient, httpBatchLink } from "@trpc/client";
import type { inferRouterOutputs } from "@trpc/server";
import { createTRPCOptionsProxy } from "@trpc/tanstack-react-query";
import type { AppRouter } from "@deep-bench/api";

// Clerk attaches its instance to window once ClerkProvider mounts. The tRPC
// client lives at module scope (outside React), so it reads the session token
// from the global rather than the useAuth() hook.
declare global {
  interface Window {
    Clerk?: {
      session?: {
        getToken: () => Promise<string | null>;
      } | null;
    };
  }
}

export const queryClient = new QueryClient();

const apiUrl = import.meta.env.VITE_API_URL ?? "http://localhost:3000";

export const trpcClient = createTRPCClient<AppRouter>({
  links: [
    httpBatchLink({
      url: `${apiUrl}/trpc`,
      async headers() {
        const token = await window.Clerk?.session?.getToken();
        return token ? { Authorization: `Bearer ${token}` } : {};
      },
    }),
  ],
});

export const trpc = createTRPCOptionsProxy<AppRouter>({
  client: trpcClient,
  queryClient,
});

// The API's view types, inferred so the screens can't drift from the routers.
type RouterOutputs = inferRouterOutputs<AppRouter>;
export type Team = NonNullable<RouterOutputs["team"]["current"]>;
export type Player = RouterOutputs["players"]["list"]["players"][number];
export type Position = Player["position"];
export type Game = RouterOutputs["schedule"]["list"]["games"][number];
