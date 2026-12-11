/**
 * Manual check of schedule import against the real model: reads a pasted
 * schedule (default: the sample league schedule), runs it through the real
 * AnthropicClient and ScheduleImportService for an empty "District 5" team in
 * Pacific time, and prints the preview. Saves nothing.
 *
 *   bun --env-file=../../.env scripts/previewScheduleImport.ts [file] [teamName]
 */
import "reflect-metadata";
import { AnthropicClient } from "../src/integrations/llm/AnthropicClient.ts";
import { loadAnthropicConfig } from "../src/integrations/llm/anthropicConfig.ts";
import { rootLogger } from "../src/logging/pinoLogger.ts";
import { buildServices } from "../src/testing/buildServices.ts";

const [file = "src/sample/leagueSchedule.txt", teamName = "District 5"] =
  process.argv.slice(2);

const pastedText = await Bun.file(file).text();
const llmClient = new AnthropicClient(loadAnthropicConfig(), rootLogger);
const { teamService, scheduleImportService } = buildServices(new Date(), {
  llmClient,
});
const team = await teamService.create("manual_run", {
  name: teamName,
  timeZone: "America/Los_Angeles",
});

const preview = await scheduleImportService.preview(team.id, pastedText);

console.log(`\nGames found for ${teamName}: ${preview.games.length}`);
console.table(preview.games);
console.log(`Skipped: ${preview.skipped.length}`);
console.table(preview.skipped);
console.log(`Other teams' rows: ${preview.otherTeamsRowCount}`);
console.log(`Other teams named: ${preview.otherTeamNames.join(", ")}`);
