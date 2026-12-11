---
name: dispatch
description: Use when the captain hands work to another agent: starting a worker on a chunk, starting a reviewer on a PR, passing review findings to a worker, checking on agents, merging an approved PR, or cleaning up worktrees.
---

# Dispatch

The captain runs the build through herdr (`HERDR_ENV=1`): one worker per chunk,
one reviewer per PR, each in its own worktree and pane. The captain plans,
briefs, passes messages between agents and merges once the developer approves.
Workers write all code.

## 1. Pick the base

- **Main lane** (the build order in `docs/architecture.md`): chunks depend on
  each other. Start the next chunk as soon as the previous chunk's PR is
  **opened**, stacked on its branch, so building and reviewing overlap.
- **Side lane** (deploy script, schedule import, polish): independent work
  based on `origin/main`, started once what it needs has merged (the deploy
  script needs the skeleton; the schedule import needs the `Game` model).
- At most two workers at once: one per lane.

## 2. Create the worktree

Worktrees live beside the repo, never inside it, so tooling never scans them:

```bash
git fetch origin
herdr worktree create --cwd <repo> --branch <branch> --base <origin/main | lower-branch> \
  --path ../deep-bench-worktrees/<branch-slug> --label "<short label>" --no-focus
```

- Worker branch: `feat/<chunk>` (`feat/webhook-pipeline`), or `chore/`, `docs/`
  for non-feature work.
- Reviewer worktree: branch `review/<pr-number>` based on `origin/main`; the
  reviewer checks the PR out detached itself.
- Read the pane ID (`.result.root_pane.pane_id`) and workspace ID
  (`.result.workspace.workspace_id`) from the JSON response; never guess them.
  Cleanup needs the workspace ID.

## 3. Start the agent and brief it

A new pane opens a fresh shell without this session's Claude profile, so set
it first or the agent runs under the wrong account:

```bash
herdr pane run <pane-id> "set -gx CLAUDE_CONFIG_DIR $CLAUDE_CONFIG_DIR"
herdr agent start <name> --kind claude --pane <pane-id> --timeout 60000
herdr agent prompt <name> "<brief>" --wait --timeout 60000
```

If `agent start` returns `agent_not_ready`, read the pane
(`herdr agent read <name> --source visible`). Claude's folder-trust prompt for
this repo (or a worktree of it) may be accepted: `send-keys <name> down`, then
`enter`, then `herdr agent wait <name>`. Bring anything else to the developer.

Names: `w-<chunk>` for workers, `r-<pr-number>` for reviewers.

**Worker brief:**

```
You're a worker on Deep Bench, building one chunk. Your brief overrides the
captain role described in CLAUDE.md.
Read CLAUDE.md, docs/architecture.md and docs/coding-style.md first.

Chunk: <title>
Goal: <what to build>
Done when: <acceptance criteria, including the tests that prove the rules>
Branch: <branch>, based on <base>. <If stacked: open your PR against <lower-branch>; if that branch changes, merge it into yours (no rebase, no force-push).>

Rules:
- Commit each working step with Conventional Commits.
- Before opening the PR, run typecheck, lint and tests and make them pass.
- Open a PR with gh pr create. Never merge it.
- If you cut scope, add it to the README's "What I cut and why" in this PR.
- Ask before anything irreversible or outside this worktree (deploying, Secret Manager, cloud resources, deleting data).
- Don't fix out-of-scope problems; list them as "Follow-ups" in your reply.
- When finished, reply with the PR URL and a 2–3 sentence summary.
- I'll send review findings later. Fix each as a new commit, push, and reply with what you changed and what you didn't and why.
```

**Reviewer brief:**

```
You're the reviewer for Deep Bench PR #<n> (<branch>). Your brief overrides the
captain role described in CLAUDE.md. Follow docs/review-prompt.md exactly and
review PR #<n> now. Reply with the report. I'll send "re-review" after fixes.
```

## 4. The review loop

1. When a worker replies with a PR, start its reviewer.
2. When the reviewer reports, send the worker every Blocker and Should fix,
   verbatim, plus any Nit worth the time. Tell the developer which Nits you
   dropped.
3. When the worker has pushed fixes, prompt the reviewer: `re-review`.
4. When the verdict is **Merge**, give the developer the PR number, the verdict,
   and the reviewer's "Worth being able to explain" section, then ask to merge.

If a worker or reviewer is `blocked` on a question, pass it to the developer
rather than answering it yourself, unless the docs already answer it.

## 5. Check on agents

- `herdr agent list`: only the agents you started in this session.
- `herdr agent read <name> --source recent-unwrapped --lines 120`: what an
  agent said.
- `herdr agent wait <name> --timeout <ms>`: wait for a reply instead of polling.

## 6. Merge and clean up

After the developer approves PR #n:

1. Exit each agent (`herdr agent send-keys <name> ctrl+c`, twice), then remove
   its worktree: `herdr worktree remove --workspace <workspace-id> --force`.
2. `gh pr merge <n> --merge --delete-branch`. Always a merge commit, never squash
   or rebase; the history is graded.
3. GitHub retargets a PR stacked on the deleted branch to `main`. Tell that
   PR's worker to merge `origin/main` into its branch.
