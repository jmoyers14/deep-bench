# Deep Bench

A roller hockey captain's tool: teammates text availability, an LLM classifies
each message, and the game dashboard shows who's in before the puck drops.
Built as a 2-hour take-home; every decision trades polish for a working,
end-to-end slice.

## Read before working

- **`docs/architecture.md`** — before adding a feature, a model, an endpoint,
  an LLM call, or an MCP tool. It records what the LLM decides versus what code
  decides; keep that boundary.
- **`docs/coding-style.md`** — before writing or changing code.

## Design

Tokens live in `packages/web/src/styles/theme.css` (Tailwind v4 `@theme`). It
resets Tailwind's default palette, so classes like `slate-500` don't exist.

- Use the semantic tokens (`bg-app`, `bg-card`, `text-heading`, `text-body`,
  `text-muted`, `bg-action`, `border-line`, etc.) in components, not raw scale
  colors, where one fits.
- Status colors are reserved for meaning: green = ready/in, amber = needs
  review or no reply, red = short-handed, out of goalies, errors, or
  destructive actions. Never use them for decoration.
- `font-display` (Barlow Condensed, weight 500, often uppercase with slight
  letter spacing) for page titles, game headers, and big numbers. Everything
  else uses the default sans (Barlow). Titles use the `display-title` utility
  (`packages/web/src/index.css`) plus a size; focusable controls use
  `focus-ring`.
- Add `tabular-nums` to counts, scores, dates, and times.
- Icons come from `lucide-react` only, sized 16-20px inline. Don't mix in other
  icon sets.
- Light mode only for now.

## Roles

- **Captain:** the session the developer starts directly. We decide on the work
  together; then the captain dispatches a worker for each chunk and a reviewer
  for each PR, using the `dispatch` skill. The captain writes no app code.
- **Worker / reviewer:** a session the captain started with a brief. Follow the
  brief; it overrides the captain role.

## Workflow

- One branch per chunk of work (`feat/webhook-pipeline`), opened as a PR with
  `gh pr create`. A reviewer agent reviews each PR; merge only after the
  developer says so, with a **merge commit** (never squash) so the commit
  history tells the story.
- **Conventional Commits** (`feat:`, `fix:`, `refactor:`, `test:`, `docs:`,
  `chore:`). Commit each working step; small commits beat one big one.
- When a scope cut is made, add it to the README's "What I cut and why" section
  in the same PR.
- Secrets live in `.env` files, which are gitignored; `.env.example` lists the
  keys.
