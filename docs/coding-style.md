# Coding style

Conventions for Deep Bench, carried over from the developer's other projects.
Where this file is silent, match the code around you.

## Formatting and lint

- **Prettier formats; Biome only lints** (`formatter.enabled: false`). Biome
  runs one rule, `style/useBlockStatements`: every `if` / `else` / `for` /
  `while` body is braced, even a single statement.
- Imports use explicit `.ts` / `.tsx` extensions.

## Naming

Adapted from the [Swift API Design
Guidelines](https://www.swift.org/documentation/api-design-guidelines/), via
the developer's Zenvend conventions.

**Optimize for clarity at the call site.** Write the call site and read it
aloud before settling on a name. If you can't say what a function does in one
sentence, fix the design before naming it.

- **Every word needed, none repeated.** Include the words that remove
  ambiguity; drop the ones the receiver already says:
  `gameService.create(teamId, draft)`, not `gameService.createGame(...)`;
  but `teamService.addPlayer(...)`, because the team service also owns the
  team itself.
- **Grammar follows side effects.** No side effects → noun phrase
  (`nextGame`, `readinessFor(game)`: a free function links the noun to its
  argument with a preposition, or uses `build*` when none fits). Side effects →
  imperative verb (`applyAvailability`, `sendMessage`). Booleans are assertions
  (`isAmbiguous`, `hasGoalie`), never `flag` or a bare adjective.
- **`build` constructs, `create` persists.** `buildClassifierPrompt(...)` makes
  a value in memory; `gameService.create(teamId, draft)` writes a record.
- **Name by role, and let the name carry what a weak type can't**: `gameId`,
  `receivedAt`, `timeoutMs`. No type suffixes (`playersArray`).
- **Acronyms are words**: `smsWebhook`, `mcpHandler`, `llmClient`.
- **Options objects over positional booleans or same-typed pairs**:
  `listGames({ teamId, upcomingOnly: true })`.
- **Async functions are named by effect** (`fetchGame`, `classifyMessage`), no
  `Async` suffix. `get` is cheap/sync; `fetch`/`load` does I/O.
- **One term per concept, everywhere**: *player* (roster entry), *game*,
  *availability* (`in` / `out` / `maybe` / `no_response`), *message* (an inbound
  text), *review queue*, *captain* (the signed-in user). Don't mix in "member",
  "match", "RSVP" or "attendance".
- **tRPC**: queries are nouns or `list`/`byId`; mutations are verbs
  (`games.create`, `availability.set`).

## Readability

- **Early returns** over nesting; at most three levels deep.
- **Name the awaited value** on its own line before spreading, indexing or
  destructuring it.
- **A service method reads as one path**: load, check, compute, write, return.
  A step too big to inline becomes a private method on the `*ServiceImpl`.
- Comments say **why**, never what. A non-obvious decision (a default, an
  ordering rule, a trade-off made for the timebox) gets a one-line why.

## Types and errors

- No `any`. Use `unknown` and narrow, or a Zod schema at the boundary.
- **Validate at every boundary with Zod**: tRPC inputs, the webhook body, LLM
  output, MCP tool inputs. Inside the boundary, trust the types.
- Services throw `ServiceError` (`NOT_FOUND` / `CONFLICT` / `BAD_REQUEST` /
  `UNAUTHORIZED`); each edge maps it. Services never import tRPC.
- Catch only where you can add context or recover; log with the logger and
  rethrow otherwise. An LLM failure is a recoverable case: the message goes to
  the review queue rather than being lost.

## Tests

- `bun:test`, Arrange / Act / Assert, names that state the scenario
  (`"a later 'out' overrides an earlier 'in' from the same player"`).
- Test the rules, not the plumbing: the apply-or-review decision, game
  selection, readiness, idempotency, and team scoping, all through each
  service's public methods (`docs/architecture.md` § Services). Fake the LLM
  client and repositories; never call the real model in a test.
