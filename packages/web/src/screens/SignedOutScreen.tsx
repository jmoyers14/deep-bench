import { SignInButton, SignUpButton } from "@clerk/react";

export const SignedOutScreen = () => (
  <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-6 p-6 text-center">
    <h1 className="font-display text-5xl font-medium tracking-wide text-heading uppercase">
      Deep Bench
    </h1>
    <p className="text-muted">Know who's in before the puck drops.</p>
    <div className="flex gap-3">
      <SignInButton mode="modal">
        <button
          type="button"
          className="rounded-md bg-action px-4 py-2 font-medium text-white hover:bg-action-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          Sign in
        </button>
      </SignInButton>
      <SignUpButton mode="modal">
        <button
          type="button"
          className="rounded-md border border-line bg-card px-4 py-2 font-medium text-heading hover:bg-selected focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          Sign up
        </button>
      </SignUpButton>
    </div>
  </main>
);
