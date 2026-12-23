# Architecture

## The product in one paragraph

A **captain** signs up and gets a team: a roster of **players** (roster entries,
not accounts) and a season of **games**. Teammates text the team number about
whether they can play. Each inbound **message** hits a webhook, is matched to a
player by phone number, classified by an LLM, and either applied to that
player's **availability** for a game or parked in the **review queue**. The game
dashboard shows availability, the evidence message behind each status, and a
readiness summary ("9 skaters, 0 goalies — need a goalie"). The captain can
also ask Claude about the team over MCP.

## The LLM boundary (the core design rule)

**The model reads language; code makes decisions.**

| The LLM decides | Code decides |
|---|---|
| What a message means: intent, status, which offered game (or, for `opponent_out`, which offered opponent) it refers to, whether the text is clear or ambiguous, the quoted evidence | Who sent it (phone → player, no LLM) |
| | Which game a message applies to when the model says none (next game within 7 days, else review) |
| | Which games "out vs an opponent" covers (that team's games still to start) |
| | Whether to apply or queue (intent, certainty, a resolved game) |
| | Ordering: a message only overrides a status set by an older message |
| | All date and time math, in the team's time zone |
| | Readiness, counts, and every number shown to the captain |

The model sees only the games code offers it (the next 3, by id and a readable
label) and must return one of those ids or `null`; any other id is treated as
`null`. The same holds for `opponent`: one of the team's distinct opponents
across its schedule, or `null`. LLM output is validated with Zod; output that fails validation, or a
failed call, sends the message to the review queue — a message is never lost
and never guessed at.

## Packages

Bun workspace, two packages. Add a `common` package only when the web needs a
rule the API also runs.

```
packages/
  api/   tRPC + webhook + MCP on one Bun HTTP server
  web/   React + Vite + Tailwind + TanStack Router/Query; imports the AppRouter type only
```

`api` follows the layering from the developer's other projects (Zenvend is the
reference implementation to copy patterns from):

- **data-access**: Mongoose models + repositories. Repositories return plain
  DTOs; no Mongoose types escape. Every method takes `teamId` first.
- **integrations**: one port per capability, one adapter per vendor —
  `AuthClient`/`ClerkClient`, `LlmClient`/`AnthropicClient`. The adapter is the
  only file that imports the SDK.
- **services**: business rules. Interface + `Impl`, tsyringe string tokens,
  `tokens.ts` separate from registration in `index.ts`. See **Services** below.
- **edges**: tRPC routers, the SMS webhook, and the MCP handler. All three are
  thin and call the same services, so a rule lives in exactly one place.

## Services

Each service owns one area of rules. Its interface is the contract the edges
depend on; the `Impl` is free to change behind it.

Services are **feature-based and opinionated**, not one per model: the roster
belongs to the team, so `TeamService` owns players (`addPlayer`), and there is
no `PlayerService` that would only pass calls through to its repository. A new
service earns its place with rules of its own.

| Service | Public methods | Called by |
|---|---|---|
| `TeamService` | `fetchByOwner`, `create`, `update`; the roster: `fetchRoster` (with whether the sample team is loaded), `addPlayer`, `removePlayer`; `loadSample` (adds missing sample players; names an unnamed team) | tRPC; `teamProcedure` and MCP auth resolve the team with `fetchByOwner`; MCP `get_roster` |
| `GameService` | `list` (with whether the sample schedule is loaded), `create`, `remove`, `loadSample`, `fetchDashboard` (each game still to play: availability, evidence, review items, counts, readiness); later `listUpcoming` | tRPC; MCP `list_upcoming_games`, `get_game` |
| `AvailabilityService` | `set` (sets or, with `null`, clears a status; owns the newer-message-wins rule, so every source obeys it) | tRPC, MCP `set_availability`, `MessageService` |
| `MessageService` | `receive` (verify signature → dedupe → identify → classify → decide), `listReviewQueue`, `resolve` (`in` / `out` / `out_for_opponent` / `dismiss`) | webhook; tRPC; MCP `list_review_queue` |
| `DemoPhoneService` | `listThread` (the team line's stored texts and what code did with each), `send`, `playGroupChat` (sign and POST to the webhook through the `SmsWebhookClient` port), `reset` (clears the team's messages and availability) | tRPC |

The webhook edge passes the raw body and signature header to
`messageService.receive`, so the webhook secret never leaves the services
layer and a bad signature is a `ServiceError` (`UNAUTHORIZED`) the edge maps to
401.

### Rules

1. **The interface is the minimum the callers need.** A method goes on the
   interface only when an edge or another service calls it. Everything else is
   `private` on the `Impl`. A service file exports its interface and its `Impl`
   and nothing else. Adding a public method means naming its caller.
2. **Tests go through the public interface.** Never widen an interface or
   export a helper so a test can reach it. Test a rule by calling the public
   method with fake repositories and a fake `LlmClient` arranged to hit that
   rule: the apply-or-review decision is tested through
   `messageService.receive`, readiness through `gameService.fetchDashboard`. If
   a rule is painful to reach that way, treat it as a design signal: it may be a
   concept with callers of its own (readiness moving to a `common` package once
   the web needs it). Extract it for that reason, never for the test.
3. **Classes read top-down.** Constructor, then public methods, then private
   methods at the bottom. A public method reads as a summary of its steps; the
   detail lives in the private methods below, so a reader stops at the depth
   they need:

   ```ts
   class MessageServiceImpl implements MessageService {
     async receive(delivery: SmsDelivery): Promise<void> {
       const team = await this.verifySignature(delivery);
       const message = await this.recordOnce(team, delivery);
       if (!message) {
         return; // duplicate delivery
       }
       const player = await this.identifySender(message);
       const classification = await this.classify(message, player);
       await this.decide(message, classification);
     }

     private async verifySignature(delivery: SmsDelivery) { … }
     private async recordOnce(team: Team, delivery: SmsDelivery) { … }
     private async identifySender(message: Message) { … }
     private async classify(message: Message, player: Player | null) { … }
     private async decide(message: Message, classification: Classification) { … }
     private resolveGame(…) { … }
   }
   ```

## Auth and tenancy

- **Clerk** for sign-up and sign-in. No Clerk organizations: one captain owns
  one team (`Team.ownerUserId`).
- A `teamProcedure` tRPC tier resolves the captain's team from
  `ctx.auth.userId` and puts `teamId` on the context. Every team-scoped query is
  filtered by that `teamId` at the repository layer, so one captain can never
  read another's data.
- **MCP uses Clerk OAuth**, the same pattern as Zenvend's `packages/api/src/mcp/`:
  the API is the OAuth resource server, serves the RFC 9728 discovery
  documents, and verifies the bearer token on each request. The token's user
  resolves to the team exactly as in tRPC.
- **The webhook is public**, guarded by its signature (below).

## Data model

| Model | Key fields | Notes |
|---|---|---|
| `Team` | `ownerUserId`, `name`, `timeZone`, `webhookSecret` | Secret generated at creation |
| `Player` | `teamId`, `name`, `nicknames[]`, `phone` (E.164), `position` (`F`/`D`/`G`) | Unique `(teamId, phone)` |
| `Game` | `teamId`, `startsAt` (UTC), `rink`, `opponent` | Unique `(teamId, startsAt)` |
| `Availability` | `teamId`, `gameId`, `playerId`, `status`, `source` (`manual`/`sms`/`mcp`), `messageId?`, `setAt` | Unique `(gameId, playerId)`; no row = `no_response`. `setAt` is when the status was said (a text's `receivedAt`, else now); every write is conditional on it |
| `Message` | `teamId`, `playerId?`, `gameId?` (the game code resolved it to), `opponent?` (the team an `opponent_out` text named), `from`, `body`, `receivedAt`, `providerMessageId`, `classification?`, `outcome` (`applied`/`review`/`ignored`), `resolvedAt?` | Unique `(teamId, providerMessageId)` |

`classification` holds the model's output plus `model`, `inputTokens`,
`outputTokens` and `latencyMs`, so cost and latency are visible per message.

## The SMS pipeline

1. **Receive.** `POST /webhooks/sms/:teamId` with a Twilio-shaped JSON body
   (`From`, `To`, `Body`, `MessageSid`). Verify `X-DeepBench-Signature`:
   HMAC-SHA256 of the raw body with the team's `webhookSecret`, compared in
   constant time. Bad signature → 401.
2. **Dedupe.** Insert the `Message` keyed on `(teamId, providerMessageId)`; a duplicate
   delivery returns 200 and does nothing else. The message is stored with
   outcome `review` and only moved once decided, so a failure partway leaves
   it in front of the captain.
3. **Identify.** Match `From` to a player by phone. Unknown number → stored,
   outcome `review`.
4. **Classify.** One `messages.parse` call to `claude-haiku-5-5` (fast and
   cheap for a per-message call) at effort `low`, with structured output
   against a Zod schema:
   `{ intent: availability | opponent_out | sub_offer | question | chatter,
   gameId | null, opponent | null, status: in | out | maybe | null,
   certainty: clear | ambiguous, evidence }`.
   `opponent_out` is declining to play a named team in general ("never
   playing sin bin again"); a text about one game against them is
   `availability`. The schema is built per call so `gameId` can only be one of
   the offered ids and `opponent` one of the team's opponents, or `null`. The
   system prompt holds the fixed instructions, intent definitions, rules and
   examples; the user message holds this call's data in tags: the message, its
   timestamp in the team's time zone, the next 3 games, every opponent on the
   schedule (the team named may not be among the next 3 games), and that
   player's last few messages. Check `stop_reason` before reading the
   output.
5. **Decide** (code):
   - The game: the one the model named (an id it wasn't offered counts as
     none), else the next game if it starts within 7 days. Stored on the
     message as `gameId` whatever the outcome.
   - `availability`, `clear`, game resolved → apply, unless the player's
     current status came from a newer message; a message that loses to a
     newer one is `ignored` (superseded, nothing to review).
   - `availability` that is `ambiguous`, or with no resolvable game → `review`.
   - `sub_offer` or `question` → `review`. `chatter` → `ignored`.
   - `opponent_out` → always `review`, with the opponent stored on the
     message and no game: one text would change several games, and trash talk
     may only be venting, so it is the captain's call.
   - A failed call or unusable output → `review`.
6. **Respond 200.** Processing is inline for v1. Production version: enqueue
   after step 2 and process from a queue with retries (Cloud Tasks, as in
   Landscape), which the dedupe key already makes safe.
7. **Review.** The captain resolves a review item as `in` or `out` (applied
   to the message's player and game as that message, so a newer text still
   wins) or `dismiss`es it. An `opponent_out` item resolves as
   `out_for_opponent`: `out` for every game vs that opponent still to start,
   each as that message, so a newer text about any one of them still wins.
   It covers the games on the schedule now, not games added later. Manual changes go through `availability.set`.

**Why certainty and not a confidence score:** a 0..1 number the model reports
about itself is generated text, not a measured probability, so a threshold on
it can't be defended. Whether a message hedges, sets a condition, or could mean
more than one game is a judgment about the text the model makes reliably, and
it can be checked.

**The replay script is the eval.** Each scripted message carries its expected
`intent`, `status`, `gameId`, `certainty` and outcome
(`packages/api/src/sample/groupChat.ts`); `bun run eval:classifier` sends them
through the real pipeline for a seeded sample team and reports how many
match.

### The demo phone

The web app's phone simulator calls a tRPC mutation; the **API** signs the
payload with the team's secret and POSTs it to its own public webhook URL over
real HTTP. The secret never reaches the browser, and the simulator exercises the
same path a real SMS provider would. "Play Monday's group chat" sends the
scripted burst in `docs/sample-data.md` through the same mutation, about a
second apart.

## MCP

Stateless Streamable HTTP at `/mcp` (one server per request, as in Zenvend).
Tools, all scoped to the token's team:

| Tool | Kind |
|---|---|
| `get_roster` | read |
| `list_upcoming_games` | read |
| `get_game` — availability with evidence messages, plus readiness | read |
| `list_review_queue` | read |
| `set_availability` — writes with `source: mcp` | write |

In the app, the server's LLM parses messages. Over MCP, the user's own Claude
does the reading and the server only validates and saves.

## Web

Screens (see `docs/ux.md`): sign-in, Add team (team details and roster, with
"Load sample team"), Add schedule (with "Load sample schedule"), game dashboard (polls every 2s), phone simulator beside the
dashboard, review queue. Polling rather than websockets: simple, reliable, and
enough for one captain.

## Sample team

"Load sample team" and "Load sample schedule" add the roster and Monday-night
schedule in `docs/sample-data.md`, only what's missing, with game dates
**relative to the click**, so a reviewer
opening the app weeks later still has upcoming games. The same file holds the
replay script with its expected labels and the readiness rule.

## Deploy

Two Cloud Run services (`deep-bench-api`, `deep-bench-web` on nginx), built by a
`deploy.sh` modeled on Landscape's: its own gcloud configuration with the
account/project guard, amd64 images in Artifact Registry, secrets
(`CLERK_SECRET_KEY`, `MONGODB_URI`, `ANTHROPIC_API_KEY`) from `.env` into
Secret Manager. MongoDB Atlas.

## Out of scope

Teammate accounts, outbound texts and notifications, a real SMS provider, line
building, stats, multiple teams per captain, a worker or queue. Each is listed
with its reason in the README.
