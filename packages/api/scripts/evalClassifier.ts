/**
 * The classifier's eval: sends the replay messages and the result texts from
 * docs/sample-data.md through the real pipeline (real AnthropicClient, fake
 * repositories) for freshly seeded sample teams, and prints expected vs
 * actual per message, then the accuracy of each set. Saves nothing.
 *
 *   bun run eval:classifier
 */
import "reflect-metadata";
import type { Classification } from "../src/classification/Classification.ts";
import type { GameScoreline } from "../src/data-access/repositories/GameRepository/GameRepository.ts";
import type { Message } from "../src/data-access/repositories/MessageRepository/MessageRepository.ts";
import { AnthropicClient } from "../src/integrations/llm/AnthropicClient.ts";
import { loadAnthropicConfig } from "../src/integrations/llm/anthropicConfig.ts";
import { GROUP_CHAT } from "../src/sample/groupChat.ts";
import { RESULT_TEXTS } from "../src/sample/resultTexts.ts";
import { webhookSignatureFor } from "../src/services/webhookSignature.ts";
import { buildServices } from "../src/testing/buildServices.ts";
import { silentLogger } from "../src/testing/silentLogger.ts";

const CHAT_FIELDS = [
  "intent",
  "status",
  "gameId",
  "opponent",
  "certainty",
  "outcome",
] as const;
const RESULT_FIELDS = [
  "intent",
  "result",
  "score",
  "status",
  "gameId",
  "certainty",
  "outcome",
] as const;
type Field = (typeof CHAT_FIELDS)[number] | (typeof RESULT_FIELDS)[number];
type FieldValues = Partial<Record<Field, string | null>>;

/** One text's expected and actual values, and how long the model took. */
interface Scored {
  from: string;
  body: string;
  expected: FieldValues;
  actual: FieldValues;
  latencyMs: number | null;
}

const RESULT_SENDER = "+17605550108"; // Averman
// Enough to finish quickly without tripping the API's rate limit.
const PARALLEL_CALLS = 5;

const llmClient = new AnthropicClient(loadAnthropicConfig(), silentLogger);

/** A sample team of its own, with a way to text it and read back what was stored. */
const seedTeam = async () => {
  // Messages arrive "now", a second apart, as the demo phone sends them.
  let now = new Date();
  const { teamService, gameService, messageService, repositories } =
    buildServices(() => now, { llmClient });
  const team = await teamService.create("eval_run", {
    name: "District 5",
    timeZone: "America/Los_Angeles",
  });
  await teamService.loadSample(team.id);
  await gameService.loadSample(team.id);
  const { games } = await gameService.list(team.id);
  // Game 1 is the next one, as in docs/sample-data.md; 0 and -1 are played.
  const playedCount = games.filter((game) => game.startsAt <= now).length;
  const { webhookSecret } = repositories.teamRepository.teams[0];

  return {
    gameLabel: (gameId: string | null): string | null => {
      if (gameId === null) {
        return null;
      }
      const index = games.findIndex((game) => game.id === gameId);
      return index === -1 ? "unknown game" : `game ${index + 1 - playedCount}`;
    },
    saveLastResult: (result: GameScoreline) =>
      gameService.setResult(team.id, {
        ...result,
        gameId: games[playedCount - 1].id,
        source: "manual",
      }),
    text: async (from: string, body: string): Promise<Message> => {
      const messageSid = `EVAL-${now.getTime()}`;
      const rawBody = JSON.stringify({
        From: from,
        To: "+17605550100",
        Body: body,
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
      if (!stored) {
        throw new Error(`"${body}" wasn't stored`);
      }
      return stored;
    },
  };
};

type SeededTeam = Awaited<ReturnType<typeof seedTeam>>;

const actualValuesOf = (
  { classification, outcome }: Message,
  { gameLabel }: SeededTeam,
): Record<Field, string | null> => ({
  intent: classification?.intent ?? null,
  status:
    classification?.intent === "availability" ? classification.status : null,
  gameId: gameLabel(classification?.gameId ?? null),
  opponent:
    classification?.intent === "opponent_out" ? classification.opponent : null,
  result:
    classification?.intent === "game_result" ? classification.result : null,
  score: scoreOf(classification),
  certainty: classification?.certainty ?? null,
  outcome,
});

const scoreOf = (classification: Classification | null): string | null => {
  if (classification?.intent !== "game_result" || !classification.score) {
    return null;
  }
  const { first, second } = classification.score;
  return `${first}-${second}`;
};

const expectedGameLabel = (gameNumber: number | string | null) =>
  typeof gameNumber === "number" ? `game ${gameNumber}` : gameNumber;

/** In order on one team, since later texts build on earlier ones. */
const runGroupChat = async (): Promise<Scored[]> => {
  const team = await seedTeam();
  const scored: Scored[] = [];
  for (const { from, sender, body, expected } of GROUP_CHAT) {
    const message = await team.text(from, body);
    const { gameNumber, ...expectedFields } = expected;
    scored.push({
      from: sender,
      body,
      expected: { ...expectedFields, gameId: expectedGameLabel(gameNumber) },
      actual: actualValuesOf(message, team),
      latencyMs: message.classification?.latencyMs ?? null,
    });
  }
  return scored;
};

/** Each on a fresh team, a few at a time. */
const runResultTexts = async (): Promise<Scored[]> => {
  const scored: Scored[] = [];
  for (let start = 0; start < RESULT_TEXTS.length; start += PARALLEL_CALLS) {
    const batch = RESULT_TEXTS.slice(start, start + PARALLEL_CALLS);
    scored.push(...(await Promise.all(batch.map(runResultText))));
  }
  return scored;
};

const runResultText = async ({
  body,
  saved,
  expected,
}: (typeof RESULT_TEXTS)[number]): Promise<Scored> => {
  const team = await seedTeam();
  if (saved) {
    await team.saveLastResult(saved);
  }
  const message = await team.text(RESULT_SENDER, body);
  const { gameNumber, ...expectedFields } = expected;
  return {
    from: saved ? "Averman (one saved)" : "Averman",
    body,
    expected: { ...expectedFields, gameId: expectedGameLabel(gameNumber) },
    actual: actualValuesOf(message, team),
    latencyMs: message.classification?.latencyMs ?? null,
  };
};

const report = (
  title: string,
  fields: readonly Field[],
  scored: Scored[],
): void => {
  const missesOf = ({ expected, actual }: Scored) =>
    fields.filter(
      (field) => expected[field] !== "any" && expected[field] !== actual[field],
    );
  const total = scored.length;
  const fullyMatched = scored.filter((row) => missesOf(row).length === 0);
  const matchedCountOf = (field: Field) =>
    scored.filter((row) => !missesOf(row).includes(field)).length;
  const fieldsMatched = fields.reduce(
    (sum, field) => sum + matchedCountOf(field),
    0,
  );
  const fieldTotal = fields.length * total;
  const latenciesMs = scored.flatMap(({ latencyMs }) =>
    latencyMs === null ? [] : [latencyMs],
  );
  const meanLatencyMs =
    latenciesMs.reduce((sum, ms) => sum + ms, 0) /
    Math.max(latenciesMs.length, 1);

  console.log(`\n${title} (expected → actual where they differ)\n`);
  console.table(
    scored.map((row, index) => {
      const misses = missesOf(row);
      const shown = fields.map((field) => [
        field,
        misses.includes(field)
          ? `${row.expected[field]} → ${row.actual[field]}`
          : String(row.actual[field]),
      ]);
      return {
        "#": index + 1,
        from: row.from,
        message: row.body.slice(0, 36),
        ...Object.fromEntries(shown),
        ok: misses.length === 0 ? "✓" : "✗",
      };
    }),
  );
  console.log(`Messages fully matched: ${fullyMatched.length}/${total}`);
  for (const field of fields) {
    console.log(`  ${field.padEnd(9)} ${matchedCountOf(field)}/${total}`);
  }
  console.log(
    `Field accuracy: ${fieldsMatched}/${fieldTotal} (${((100 * fieldsMatched) / fieldTotal).toFixed(1)}%)`,
  );
  console.log(
    `Mean model latency: ${Math.round(meanLatencyMs)} ms over ${latenciesMs.length} calls`,
  );
};

const [groupChat, resultTexts] = await Promise.all([
  runGroupChat(),
  runResultTexts(),
]);
report("Group chat", CHAT_FIELDS, groupChat);
report("Result texts", RESULT_FIELDS, resultTexts);
