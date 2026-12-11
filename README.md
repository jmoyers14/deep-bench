# Deep Bench

A roller hockey captain's tool. Teammates text the team number about whether
they can play; an LLM reads each message, code decides whether to apply it to
that player's availability or park it in a review queue, and the game dashboard
shows who's in (and whether there's a goalie) before the puck drops. The captain
can also ask Claude about the team over MCP.

## Run it locally

Requires [Bun](https://bun.sh) 1.3.

```sh
cp .env.example .env   # fill in MONGODB_URI, Clerk keys, ANTHROPIC_API_KEY
bun install
bun run dev            # api on :3000, web on :5173
```

Both packages read the root `.env`. Other root scripts: `bun run typecheck`,
`bun run lint`, `bun test` (or `bun run test`), `bun run format`.

- `GET http://localhost:3000/health` → `ok`
- tRPC is mounted at `http://localhost:3000/trpc`
- Web app: `http://localhost:5173`
- The demo phone posts to the API's own webhook at `API_URL` (default
  `http://localhost:$PORT`); set it to the public origin when deployed.

## Layout

```
packages/
  api/   Bun HTTP server: tRPC, health check, Mongo, Clerk auth
  web/   React + Vite + Tailwind + TanStack Router/Query
```

See `docs/architecture.md` for the design and `docs/coding-style.md` for
conventions.

## What I cut and why

- **Changing the team's time zone doesn't move existing games.** Games are
  stored as UTC instants, so after a change they keep their instant and show a
  shifted wall-clock time. A captain sets the zone once, before the schedule.
- **Phone numbers without a `+` are taken as North American.** The league is
  local; a teammate abroad can be entered in full E.164 (`+44…`).
- **No editing a saved teammate or game**, only remove and re-add (as
  `docs/ux.md` already calls for), so `TeamService` has no `updatePlayer` until something calls it.
- **The LLM schedule import** (paste a league schedule, the model reads it into
  games) was built and tested, then cut for time (PR #6, closed) to focus on
  the three core steps: team, schedule, game day. "Load sample schedule" and
  Add a game cover setup.
- **The MCP server.** Clerk OAuth is configured and the design is in
  `docs/architecture.md` (§ MCP), but the tools aren't built, to finish the
  three core steps first. The services it would call (`fetchDashboard`,
  `listReviewQueue`, `availabilityService.set`) are the ones the app uses.
- **"Two games in one text" reads as Hedged in Needs review.** The
  classification holds one game per message, so code can't tell that case
  from any other ambiguous text; both go to review either way.
- **Play Monday's group chat opens the next game**, not the sample's Monday
  game specifically. They differ only when a hand-added game is sooner, and
  then the replay's "no game named" texts default to that game anyway.

- **The pipeline runs inline in the webhook request**, not from a queue. The
  message is stored (in review) before the model call, so nothing is lost if
  it fails, but a slow model call holds the provider's request open.
- **A text's time is when the webhook received it.** The JSON body carries no
  provider timestamp, so ordering uses receipt time.
- **Clearing a status deletes the row**, so it forgets when it was cleared: a
  text older than the clear, processed after it, can set the status again.
- **Unknown numbers can only be dismissed from review**, not added to the
  roster from there; the captain adds the teammate on the roster screen.
- **"Out vs an opponent" covers the games on the schedule now.** Approving
  "never playing sin bin again" marks the player out for the Sin Bin games
  already scheduled; a Sin Bin game added later starts as no reply.
- **The eval is the 15 replay messages, run by hand** (`bun run
  eval:classifier`), not in CI, since it calls the real model.

## What I'd do next

- **Standing opponent rules.** Store "Portman is out vs Sin Bin" as a rule
  once the captain approves it, so games against them added later start as
  out (with the original text as evidence) instead of no reply, and the
  captain can lift the rule when the feud ends.

## A note on `docs/`

The `docs/` folder (architecture, coding style, sample data, review prompt) was
written before the 2-hour clock started.
