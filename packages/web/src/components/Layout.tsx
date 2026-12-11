import { UserButton } from "@clerk/react";
import type { ReactNode } from "react";

const STEPS = ["Team", "Schedule", "Game day"];

export const Wordmark = () => (
  <div className="font-display text-[26px] font-medium tracking-[0.06em] text-primary-800 uppercase">
    Deep Bench
  </div>
);

export const HeaderBar = ({ children }: { children: ReactNode }) => (
  <header className="flex min-h-16 flex-wrap items-center gap-x-6 gap-y-4 border-b border-line bg-card px-8 py-2">
    <Wordmark />
    {children}
    <UserButton />
  </header>
);

const stepClasses = (index: number, current: number) => {
  if (index === current) {
    return "bg-action text-white";
  }
  if (index < current) {
    return "bg-primary-100 text-primary-700";
  }
  return "bg-gray-100 text-muted";
};

/** The header during setup, with the three steps and the current one highlighted. */
export const SetupHeader = ({ step }: { step: 0 | 1 }) => (
  <HeaderBar>
    <nav aria-label="Setup steps" className="ml-auto flex flex-wrap gap-2">
      {STEPS.map((label, index) => (
        <div
          key={label}
          aria-current={index === step ? "step" : undefined}
          className={`flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-medium ${stepClasses(index, step)}`}
        >
          <span className="tabular-nums">{index + 1}</span>
          {label}
        </div>
      ))}
    </nav>
  </HeaderBar>
);

export const SetupPage = ({
  step,
  title,
  lead,
  children,
}: {
  step: 0 | 1;
  title: string;
  lead: string;
  children: ReactNode;
}) => (
  <div className="flex min-h-screen flex-col">
    <SetupHeader step={step} />
    <main className="mx-auto flex w-full max-w-[880px] flex-col gap-5 px-6 py-12">
      <div>
        <div className="text-sm text-muted">Step {step + 1} of 2</div>
        <h1 className="display-title mt-1 text-[44px] leading-tight">
          {title}
        </h1>
        <p className="mt-1.5 text-base">{lead}</p>
      </div>
      {children}
    </main>
  </div>
);
