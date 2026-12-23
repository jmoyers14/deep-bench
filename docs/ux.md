# UX

How Deep Bench looks and behaves from the captain's side. The clickable
prototype is the reference for layout, copy and color:

- **Prototype:** https://claude.ai/artifact/KF55hESYJJ3nHkJcwTdRvr
- **Source:** [`ux-prototype.dc.html`](ux-prototype.dc.html). It runs only inside
  the design canvas, so read it for copy, colors and the readiness wording, not
  as code to copy. Its keyword "classifier" is a stand-in for the LLM pipeline.

The app has one main idea: **teammates text, the schedule fills in.** Everything
else is setup to get there quickly, so the flow is three full-screen steps.

## Flow

```
Landing ──sign in (Clerk)──► 1. Add team ──► 2. Add schedule ──► 3. Game day
                                  ▲                 ▲                  │
                                  └── Edit team ────┴── Edit schedule ─┘
```

A captain who already has a team and games lands straight on **Game day**.
The setup steps double as the roster and schedule screens from
`architecture.md`: Game day's header links back to them.

## Landing

A plain page with the product line and one **Sign in / Sign up** button that
opens Clerk. Not in the prototype.

## 1. Add team

```
┌ DEEP BENCH ─────────────────────────── (1 Team)(2 Schedule)(3 Game day) ┐
│ Step 1 of 2                                                             │
│ ADD YOUR TEAM                                                           │
│ Who's on the roster, and the number each teammate texts from.           │
│ ┌──────────────────────────────────────────────────────────────────┐   │
│ │ Team name [District 5        ]   Time zone [Pacific (LA)     ▾]  │   │
│ └──────────────────────────────────────────────────────────────────┘   │
│ ┌──────────────────────────────────────────────────────────────────┐   │
│ │ ROSTER 1          [Load sample team] [+ Add a teammate]          │   │
│ │ Lester Averman      Forward     (760) 555-0108            [x]    │   │
│ │ ┌ Name [        ]  Position [Forward ▾]  Phone [          ] ┐    │   │
│ │ └                                   [Cancel] [Save teammate] ┘    │   │
│ └──────────────────────────────────────────────────────────────────┘   │
│                                              [Continue to schedule →]   │
└─────────────────────────────────────────────────────────────────────────┘
```

- **Team name** and **time zone** (default Pacific).
- **Roster card**, with two buttons in its corner, both always visible:
  - **Add a teammate** opens one draft card (Name, Position, Phone) in place of
    the empty state. **Save teammate** adds the row and closes the card;
    **Cancel** discards it. Save is disabled until there is a name. Only one
    draft at a time: the button is disabled while a draft is open.
  - **Load sample team** *adds* the sample roster from `sample-data.md` to
    whatever is already there; it does not replace. The expected demo is: add
    one teammate by hand to show it works, then load the rest. Once loaded the
    button reads "Sample team loaded" and is disabled; removing a sample player
    re-enables it, and loading again adds back only the missing players. It sets
    the team name to "District 5" only if the name is empty.
- Each row: name (nickname in quotes), position, phone, and a remove button.
- **Continue to schedule** is disabled until the roster has at least one player.

## 2. Add schedule

The same pattern as the roster.

- **Games card** with **Load sample schedule** and **Add a game** in the corner.
- **Add a game** opens a draft card: Date, Time (the league's four slots:
  6:15, 7:10, 8:05, 9:00 PM), Opponent; **Save game** / **Cancel**.
- Save is disabled until there is a date and an opponent. Past dates are
  allowed: a captain may enter games already played.
- **Load sample schedule** adds the eight upcoming sample games (dates relative
  to now, per `sample-data.md`), merges with any hand-added games, and keeps the
  list in date order. Same loaded/disabled behavior as the sample team.
- Rows: date, time, "vs Opponent", rink, remove. **Back** and **Go to game day**
  (disabled until there is a game).

## 3. Game day

Two halves: the schedule on the left, the demo phone on the right. On a narrow
screen the phone stacks below.

```
┌ DEEP BENCH  District 5  5-2-1 W-L-T  12 players · 8 games  [Edit team][…] ┐
│ (Needs review, when there are items)       │                                │
│ RESULTS  1 game without a result…          │                                │
│ ┌ DEC 7   vs Sin Bin          [+ Add result] ┐                              │
│ │ NOV 30  vs Pylon Kings     [W] 4–2     [✎] │                              │
│ │ NOV 23  vs Wet Floor Signs [L] 2–6     [✎] │                              │
│ └            Show all 8 games                ┘                              │
│ SCHEDULE  Updates as texts come in.        │      Texting as [Averman ▾]    │
│ ┌ DEC 14  vs Pylon Kings          [Can't play] ┐   ╭──────────────────╮    │
│ │ Monday · 8:05 PM · 2 in · 2 out              │   │   D5  District 5  │    │
│ │ ┌ ⚠ CAN'T PLAY — 1 SKATER ────────────────┐ │   │ Averman           │    │
│ │ │ Need a goalie and at least 4 skaters.    │ │   │ (I'm in monday)   │    │
│ │ └──────────────────────────────────────────┘ │   │ [In · vs Pylon K] │    │
│ │ [1 skaters in][1 goalies][4 no reply][6 rev.]│   │ Portman           │    │
│ │ NEEDS REVIEW                                  │   │ (out this one…)   │    │
│ │ Charlie · Hedged  "prob in but…" [In][Out][x] │   │ [Out · vs Pylon K]│    │
│ │ G  Greg Goldberg   "back feels good…"  [In ] │   │ [Text message] (➤)│    │
│ │ F  Ken Wu          "running late…"     [In ] │   ╰──────────────────╯    │
│ │ D  Dean Portman    "out this one…"     [Out] │ [▶ Play Monday's group chat]│
│ │ F  Fulton Reed                    [No reply] │            [↺ Reset]       │
│ └──────────────────────────────────────────────┘                           │
│ ┌ DEC 21  vs Sin Bin              [No replies yet] ┐                       │
└────────────────────────────────────────────────────────────────────────────┘
```

### Header: the team record

Wins, losses and ties beside the team name ("5-2-1 W-L-T"), counted from the
games with a result. Nothing there until one game has a result.

### Left: results

Above the schedule, latest first, three games with **Show all N games** below
them. A game moves here from the schedule when its result is saved, or an hour
after puck drop if nobody has said how it went.

- Each row: date, "vs Opponent", where the result came from (the text in quotes
  with its sender, or "Set by you"), a W / L / T mark, and the score, ours
  first. A row briefly tints when its result changes.
- **No result yet:** says so, with **Add result**. **An outcome with no score**
  ("we won!!"): the mark alone, with **Add score**. Otherwise a pencil corrects
  it. A game with a texted result waiting in Needs review says **In review**.
- **The form** opens under the row: Win / Loss / Tie, Us and Them, **Save
  result**, **Cancel** (or Escape), and **Clear result** when there is one. Two
  typed scores set the outcome; changing the outcome turns the scores around. A
  result can be saved with no score, but not with half of one.
- The line beside the title counts games without a result, which the record
  leaves out.
- **Colors:** a win is a navy tile, a loss is outlined, a tie is gray. Green,
  amber and red keep their status meanings.

### Left: the schedule

- **Needs review**, above the game cards, shown only when there are items:
  every text the app couldn't apply on its own, for any game, oldest first.
  Each row shows who sent it, why it's in review (Hedged, Question, Sub offer,
  No game named, Unknown number, Couldn't read it), and the quoted text. A game
  picker starts on the game code suggested (the one the text was resolved to,
  or the next game when it named none); **Mark in** / **Mark out** apply that
  status to the picked game with the text as evidence, and **Dismiss** clears
  it. An unknown number gets only Dismiss. When a newer status was kept, the
  list says so.
- A text swearing off a team ("never playing sin bin again") shows the reason
  **Out vs Sin Bin** and, instead of the picker, one button **Out for all N
  games vs Sin Bin** (the games against them on the schedule now) plus
  **Dismiss**. When the team isn't on the schedule, or has no games left, it
  says so and offers only Dismiss.
- **A texted result** gets the game picker (started games only) and the same
  Win / Loss / Tie and score fields as Results, in place of Mark in / Mark out.
  Why it's in review:
  - **No winner** ("3-2 final"): the scores start blank, and picking Win or Loss
    fills them in the right way round.
  - **Different from saved:** shows "Saved now" beside "This text says", with
    **Change to 4–3** and **Keep 4–2**. Repeating the saved score isn't a
    conflict; it never gets here.
  - **No past game to match:** only Dismiss.
  - **Unclear result:** anything else, including a text that says two things
    ("won 5-3, and I'm out next week"). Saving takes the result only; the
    captain sets the availability on the game's card, and the row says so.
- A column of game cards, soonest first. The next game is **open by default**;
  clicking a header opens that game and closes the others.
- **Collapsed card:** date block (month, big day number), "vs Opponent",
  weekday · time · counts, and a readiness chip.
- **Open card**, top to bottom:
  1. **Readiness banner**: title plus one line of detail (wording below).
  2. **Four counts:** skaters in, goalies in, out, no reply. Big numbers in
     the display font, tabular figures.
  3. **Players**, sorted in, then maybe, then out, then no reply, goalie first
     in each group: position, name, the **evidence** (the text that set the
     status, in quotes, or "Set by you"), and a status pill.
- **Setting availability by hand:** the pill is a button. Clicking it goes
  No reply → In → Out → No reply; the evidence line changes to "Set by you"
  (`source: manual`).

The review list sits above the games rather than inside a card: a hedged text
may not be about the game it was filed under, so the captain decides what it
meant and which game it's for. A text waiting for review still counts as a
reply to its suggested game, so that game isn't "No replies yet". The exception
is a text swearing off a team: it's about no single game, so it has no suggested
game and counts as a reply to none.

### Right: the demo phone

- **Texting as** dropdown above the phone: every player (goalie marked "(G)"),
  plus "Unknown number (760) 555-0199".
- The phone is the team line's thread: team avatar and name at the top, then
  each text with the sender's name above the bubble and a **tag** below it
  showing what the app did:
  - **In · vs Pylon Kings** (green), **Out · vs Pylon Kings** (gray),
    **Needs review · Hedged** (amber), **Ignored · nothing to save** (plain),
    **Kept newer status** (plain: a clear text a newer one from the same
    player already overrode), **Saved · W 5–3 vs Sin Bin** (gray),
    **No change · already saved vs Sin Bin** (plain: that result was in).
- A text box and send button; Enter sends. The thread scrolls to the newest.
- **Play Monday's group chat** sends the 18 scripted texts about a second
  apart, opens the Monday game, and shows "Playing…" until done. It is enabled
  only when both the sample team and the sample schedule are loaded, with a
  one-line note saying so otherwise. It always targets the sample's Monday game,
  even if a hand-added game is sooner.
- **Reset** clears the thread, availability, review items and the results that
  came from texts so the demo can run again. Results entered by hand stay.

In the real build, sending calls the tRPC mutation, the API signs and posts to
its own webhook, and the left side picks the change up through the 2-second
poll. The tag under each bubble comes from the stored `Message.outcome`.

## Readiness and status

Rule from `sample-data.md`: ready with a goalie and 6+ skaters in; short with
a goalie and 4–5. Below that the game is *waiting* while the players who
haven't answered (or said maybe) could still fix it, and *can't play* only once
they can't: every goalie is out, or fewer than 4 skaters even if all of them
came in. The first reply of the week never sounds an alarm.

| State | Chip | Banner title | Detail | Color |
|---|---|---|---|---|
| Nobody has replied | No replies yet | No replies yet | Need a goalie and 6 skaters to be ready. | gray |
| Ready | Ready | Ready — 7 skaters + goalie | Enough for a full bench. | green |
| Short | Short | Short — 5 skaters | Need 1 more for a full bench. | red soft |
| Waiting | Waiting | Waiting — 1 skater, no goalie yet / Waiting — 2 skaters + goalie | What's missing: Need a goalie to play. / Need at least 4 skaters to play. / Need a goalie and at least 4 skaters to play. | amber |
| Can't play | Can't play | Can't play — no goalie / 1 skater / no goalie, 2 skaters | What's missing, worded as for Waiting | red fill |

| Player status | Pill |
|---|---|
| In | green |
| Out | gray (red is reserved for short-handed and no goalie) |
| No reply | white with amber outline |
| In review | amber, in the Needs review list |

## Empty and error states

| Where | State | What the captain sees |
|---|---|---|
| Roster | no players | Dashed box: "No teammates yet. Add your first teammate, or load the sample team." Continue disabled. |
| Schedule | no games | Dashed box: "No games yet. Add your first game, or load the sample schedule." Go to game day disabled. |
| Results | no games played | Dashed box: "No games played yet. After a game, anyone on the team can text the score and it shows up here." |
| Phone | no texts | "No texts yet. Pick a teammate above and send one, or play Monday's group chat." |
| Game card | no replies | Gray "No replies yet" chip and banner. |
| Replay | sample not loaded | Play disabled, with "The group chat replay needs the sample team and schedule." |
| Any save or send | API error | Not in the prototype. Builder's call: keep the draft open and show the error in one red line under it. |
| LLM failure | | Not an error to the captain: the message lands in Needs review (`architecture.md`). |

## Look

Deep Bench design tokens (Tailwind v4 `theme.css`): Home Navy primary,
navy-tinted grays, light mode only. Barlow Condensed 500, uppercase with slight
letter spacing, for page titles, game headers and big numbers; Barlow for
everything else. Tabular figures on counts, dates and times. Lucide icons at
16–20px. Green, amber and red only where they mean ready, needs attention, or
short-handed.

## Builder's calls

Decided while prototyping; change freely if the build suggests better:

- Manual status cycles through In and Out only; `maybe` from the model shows as
  an amber pill but isn't offered by hand.
- No editing a saved teammate or game, only remove and re-add.
- The add-teammate card has no nickname field; nicknames come from the sample
  team only.

## Later

- Edit a teammate or game in place (click a row to reopen it in the draft card).
- Nicknames in the add-teammate card.
- An MCP connection screen showing the `/mcp` URL and how to add it to Claude.
