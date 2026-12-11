import { SignInButton, SignUpButton } from "@clerk/react";

export const SignedOutScreen = () => (
  <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-6 p-6 text-center">
    <h1 className="text-4xl font-bold">Deep Bench</h1>
    <p className="text-slate-600">Know who's in before the puck drops.</p>
    <div className="flex gap-3">
      <SignInButton mode="modal">
        <button
          type="button"
          className="rounded-md bg-slate-900 px-4 py-2 font-semibold text-white"
        >
          Sign in
        </button>
      </SignInButton>
      <SignUpButton mode="modal">
        <button
          type="button"
          className="rounded-md border border-slate-300 px-4 py-2 font-semibold"
        >
          Sign up
        </button>
      </SignUpButton>
    </div>
  </main>
);
