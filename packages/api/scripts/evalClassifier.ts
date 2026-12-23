/**
 * The classifier's eval: sends the replay messages from
 * docs/sample-data.md through the real pipeline (real AnthropicClient, fake
 * repositories) for a freshly seeded sample team, and prints expected vs
 * actual per message, then the accuracy. Saves nothing.
 *
 *   bun run eval:classifier
 */
import "reflect-metadata";
import { AnthropicClient } from "../src/integrations/llm/AnthropicClient.ts";
import { loadAnthropicConfig } from "../src/integrations/llm/anthropicConfig.ts";
import { GROUP_CHAT } from "../src/sample/groupChat.ts";
import { webhookSignatureFor } from "../src/services/webhookSignature.ts";
import { buildServices } from "../src/testing/buildServices.ts";
import { silentLogger } from "../src/testing/silentLogger.ts";

const FIELDS = [
  "intent",
  "status",
  "gameId",
  "opponent",
  "certainty",
  "outcome",
] as const;
type Field = (typeof FIELDS)[number];
type FieldValues = Record<Field, string | null>;

// Messages arrive "now", a second apart, as the demo phone sends them.
let now = new Date();
const llmClient = new AnthropicClient(loadAnthropicConfig(), silentLogger);
const { teamService, gameService, messageService, repositories } =
  buildServices(() => now, { llmClient });

const team = await teamService.create("eval_run", {
  name: "District 5",
  timeZone: "America/Los_Angeles",
});
await teamService.loadSample(team.id);
await gameService.loadSample(team.id);
const { games } = await gameService.list(team.id);
// Game 1 is the next one, as in docs/sample-data.md; the games before it are played.
const playedCount = games.filter((game) => game.startsAt <= now).length;
const { webhookSecret } = repositories.teamRepository.teams[0];

const gameLabel = (gameId: string | null) => {
  if (gameId === null) {
    return null;
  }
  const index = games.findIndex((game) => game.id === gameId);
  return index === -1 ? "unknown game" : `game ${index + 1 - playedCount}`;
};

const isMatch = (expected: string | null, actual: string | null) =>
  expected === "any" || expected === actual;

const rows: Record<string, string | number>[] = [];
const matchedByField = Object.fromEntries(
  FIELDS.map((field) => [field, 0]),
) as Record<Field, number>;
let fullyMatched = 0;
const latenciesMs: number[] = [];

for (const [index, scripted] of GROUP_CHAT.entries()) {
  const messageSid = `EVAL${index + 1}-${now.getTime()}`;
  const rawBody = JSON.stringify({
    From: scripted.from,
    To: "+17605550100",
    Body: scripted.body,
    MessageSid: messageSid,
  });
  await messageService.receive({
    teamId: team.id,
    rawBody,
    signature: webhookSignatureFor(webhookSecret, rawBody),
  });
  now = new Date(now.getTime() + 1_000);

  const stored = repositories.messageRepository.messages.find(
    (message) => message.providerMessageId === messageSid,
  );
  const reading = stored?.classification ?? null;
  if (reading) {
    latenciesMs.push(reading.latencyMs);
  }
  const { expected } = scripted;
  const expectedValues: FieldValues = {
    intent: expected.intent,
    status: expected.status,
    gameId:
      typeof expected.gameNumber === "number"
        ? `game ${expected.gameNumber}`
        : expected.gameNumber,
    opponent: expected.opponent,
    certainty: expected.certainty,
    outcome: expected.outcome,
  };
  const actualValues: FieldValues = {
    intent: reading?.intent ?? null,
    status: reading?.intent === "availability" ? reading.status : null,
    gameId: gameLabel(reading?.gameId ?? null),
    opponent: reading?.intent === "opponent_out" ? reading.opponent : null,
    certainty: reading?.certainty ?? null,
    outcome: stored?.outcome ?? null,
  };
  const misses = FIELDS.filter(
    (field) => !isMatch(expectedValues[field], actualValues[field]),
  );
  for (const field of FIELDS) {
    if (!misses.includes(field)) {
      matchedByField[field] += 1;
    }
  }
  if (misses.length === 0) {
    fullyMatched += 1;
  }
  const show = (field: Field) =>
    misses.includes(field)
      ? `${expectedValues[field]} → ${actualValues[field]}`
      : String(actualValues[field]);
  rows.push({
    "#": index + 1,
    from: scripted.sender,
    message: scripted.body.slice(0, 36),
    intent: show("intent"),
    status: show("status"),
    gameId: show("gameId"),
    opponent: show("opponent"),
    certainty: show("certainty"),
    outcome: show("outcome"),
    ok: misses.length === 0 ? "✓" : "✗",
  });
}

const total = GROUP_CHAT.length;
const fieldsMatched = FIELDS.reduce(
  (sum, field) => sum + matchedByField[field],
  0,
);
const fieldTotal = FIELDS.length * total;
const meanLatencyMs =
  latenciesMs.reduce((sum, ms) => sum + ms, 0) /
  Math.max(latenciesMs.length, 1);

console.log("\nClassifier eval (expected → actual where they differ)\n");
console.table(rows);
console.log(`Messages fully matched: ${fullyMatched}/${total}`);
for (const field of FIELDS) {
  console.log(`  ${field.padEnd(9)} ${matchedByField[field]}/${total}`);
}
console.log(
  `Field accuracy: ${fieldsMatched}/${fieldTotal} (${((100 * fieldsMatched) / fieldTotal).toFixed(1)}%)`,
);
console.log(
  `Mean model latency: ${Math.round(meanLatencyMs)} ms over ${latenciesMs.length} calls`,
);
