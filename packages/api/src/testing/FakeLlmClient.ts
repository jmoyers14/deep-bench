import type { LlmClient, ScheduleRow } from "../integrations/llm/LlmClient.ts";

/**
 * Stands in for the model in service tests: returns the rows a test arranges,
 * or fails when told to, and records what it was asked.
 */
export class FakeLlmClient implements LlmClient {
  scheduleRows: ScheduleRow[] = [];
  shouldFail = false;
  readonly pastedTexts: string[] = [];

  async extractSchedule(pastedText: string): Promise<ScheduleRow[]> {
    this.pastedTexts.push(pastedText);
    if (this.shouldFail) {
      throw new Error("model unavailable");
    }
    return this.scheduleRows;
  }
}
