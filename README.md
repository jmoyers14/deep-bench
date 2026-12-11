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
  `docs/ux.md` already calls for), so `PlayerService.update` waits for a caller.

- **Schedule import reads one paste, not a league URL.** Fetching league sites
  means scraping each one's HTML; copying the printable view as text works for
  any site and keeps the model's job to reading.
- **Import doesn't check the written weekday against the inferred date**, and
  doesn't match team names that are spelled differently (a team named
  "District Five" won't find "District 5" rows). The preview lists the teams
  the paste names so the captain can fix their team name and retry.
- **Rained-out rows are skipped; their makeup games come from the rows the
  league site lists for them.** The rescheduling note itself isn't turned into a
  game, so a site that only announces a makeup in a note needs that game added
  by hand.
- **Imports keep played games.** The schedule screen allows past games, so an
  import brings in the whole season as pasted.

## A note on `docs/`

The `docs/` folder (architecture, coding style, sample data, review prompt) was
written before the 2-hour clock started.
