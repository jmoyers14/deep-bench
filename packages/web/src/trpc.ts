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
export type Roster = RouterOutputs["team"]["roster"];
export type Player = Roster["players"][number];
export type Position = Player["position"];
export type Game = RouterOutputs["games"]["list"]["games"][number];
export type Dashboard = RouterOutputs["games"]["dashboard"];
export type GameDashboard = Dashboard["games"][number];
export type Readiness = GameDashboard["readiness"];
export type PlayerRow = GameDashboard["players"][number];
export type PlayerStatus = PlayerRow["status"];
export type TeamRecord = Dashboard["record"];
export type PastGame = Dashboard["pastGames"][number];
export type SavedResult = NonNullable<PastGame["result"]>;
export type ResultEvidence = SavedResult["evidence"];
/** A result as it's entered and saved, without where it came from. */
export type GameResult = Omit<SavedResult, "evidence">;
export type Outcome = GameResult["outcome"];
export type ReviewItem = Dashboard["reviewItems"][number];
export type ReviewReason = ReviewItem["reason"];
/** What a result text said; its score is in the order written, not ours first. */
export type ResultReading = NonNullable<ReviewItem["resultReading"]>;
export type ThreadMessage = RouterOutputs["demoPhone"]["thread"][number];
export type ThreadTag = ThreadMessage["tag"];
export type ResultThreadTag = Extract<
  ThreadTag,
  { outcome: "result_saved" | "result_unchanged" }
>;
