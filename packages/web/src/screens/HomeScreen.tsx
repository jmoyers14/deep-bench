import { UserButton } from "@clerk/react";
import { useQuery } from "@tanstack/react-query";
import { trpc } from "../trpc.ts";

export const HomeScreen = () => {
  const me = useQuery(trpc.auth.me.queryOptions());

  return (
    <main className="mx-auto max-w-2xl p-6">
      <header className="mb-6 flex items-center justify-between">
        <h1 className="font-display text-3xl font-medium tracking-wide text-heading uppercase">
          Deep Bench
        </h1>
        <UserButton />
      </header>
      {me.isPending && <p className="text-muted">Loading…</p>}
      {me.isError && (
        <p className="text-short-ink">
          Couldn't reach the API: {me.error.message}
        </p>
      )}
      {me.data && (
        <p>
          Signed in as{" "}
          <code className="rounded border border-line bg-card px-1.5 py-0.5 text-heading">
            {me.data.userId}
          </code>
        </p>
      )}
    </main>
  );
};
