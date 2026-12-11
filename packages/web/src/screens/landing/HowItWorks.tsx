import {
  CalendarDays,
  type LucideIcon,
  MessageSquareText,
  Users,
} from "lucide-react";
import { Card } from "../../ui/Card.tsx";

interface Step {
  title: string;
  body: string;
  Icon: LucideIcon;
}

// Mirrors the app's three setup steps, so the names match what the captain sees next.
const STEPS: Step[] = [
  {
    title: "Add team",
    body: "Your roster, and the number each teammate texts from.",
    Icon: Users,
  },
  {
    title: "Add schedule",
    body: "Your season's games: date, time and opponent.",
    Icon: CalendarDays,
  },
  {
    title: "Game day",
    body: "Texts come in, statuses update. Anything unclear waits for you in review.",
    Icon: MessageSquareText,
  },
];

export const HowItWorks = () => (
  <section aria-labelledby="how-it-works" className="flex flex-col gap-5">
    <div className="flex flex-wrap items-baseline justify-between gap-4">
      <h2 id="how-it-works" className="display-title text-4xl">
        How it works
      </h2>
      <p className="text-[15px] text-muted">
        Three steps, the same three you'll see in the app.
      </p>
    </div>
    <ol className="grid gap-5 md:grid-cols-3">
      {STEPS.map(({ title, body, Icon }, index) => (
        <li key={title}>
          <Card className="flex h-full flex-col gap-3 p-6">
            <div className="flex items-center justify-between">
              <span className="flex size-10 items-center justify-center rounded-full bg-action font-display text-[22px] font-medium text-white tabular-nums">
                {index + 1}
              </span>
              <Icon size={20} className="text-muted" aria-hidden="true" />
            </div>
            <h3 className="display-title text-[26px]">{title}</h3>
            <p className="leading-normal">{body}</p>
          </Card>
        </li>
      ))}
    </ol>
  </section>
);
