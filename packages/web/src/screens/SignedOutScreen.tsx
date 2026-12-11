import { SignInButton, SignUpButton } from "@clerk/react";
import { ArrowRight } from "lucide-react";
import { Button } from "../ui/Button.tsx";
import { GameDayPreview } from "./landing/GameDayPreview.tsx";
import { HowItWorks } from "./landing/HowItWorks.tsx";

export const SignedOutScreen = () => (
  <div className="min-h-screen">
    <header className="mx-auto flex max-w-[1200px] items-center justify-between gap-4 px-6 py-5">
      <div className="font-display text-[26px] font-medium tracking-[0.06em] text-primary-800 uppercase">
        Deep Bench
      </div>
      <SignInButton mode="modal">
        <Button size="sm">Sign in</Button>
      </SignInButton>
    </header>

    <main className="mx-auto flex max-w-[1200px] flex-col gap-16 px-6 pt-8 pb-16 lg:pt-10">
      <section className="grid items-center gap-14 lg:grid-cols-[1.05fr_1fr]">
        <div className="flex flex-col gap-5">
          <h1 className="display-title text-5xl leading-none text-balance sm:text-[68px]">
            Know who's in before the puck drops.
          </h1>
          <p className="max-w-[520px] text-[19px] leading-relaxed">
            Teammates text whether they can play. Deep Bench reads every message
            and shows game day readiness: skaters, goalies, and who still hasn't
            answered.
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <SignUpButton mode="modal">
              <Button variant="primary">
                Sign up
                <ArrowRight size={18} aria-hidden="true" />
              </Button>
            </SignUpButton>
            <SignInButton mode="modal">
              <Button>Sign in</Button>
            </SignInButton>
          </div>
        </div>
        <GameDayPreview />
      </section>

      <HowItWorks />
    </main>
  </div>
);
