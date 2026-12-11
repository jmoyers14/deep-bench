/** The current time, injected so date rules can be tested at a fixed instant. */
export interface Clock {
  now(): Date;
}

export const CLOCK_TOKEN = "Clock";

export const systemClock: Clock = { now: () => new Date() };
