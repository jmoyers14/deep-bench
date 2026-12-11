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

- **Games card** with **Load sample schedule**, **Import schedule** and **Add a
  game** in the corner.
- **Add a game** opens a draft card: Date, Time (the league's four slots:
  6:15, 7:10, 8:05, 9:00 PM), Opponent; **Save game** / **Cancel**.
- Save is disabled until there is a date and an opponent. Past dates are
  allowed: a captain may enter games already played.
- **Load sample schedule** adds the eight upcoming sample games (dates relative
  to now, per `sample-data.md`), merges with any hand-added games, and keeps the
  list in date order. Same loaded/disabled behavior as the sample team.
- Rows: date, time, "vs Opponent", rink, remove. **Back** and **Go to game day**
  (disabled until there is a game).

### Import schedule

For a captain whose league posts its schedule online (e.g. TeamSideline's
printable view): copy the page, paste it, check the list, add.

```
┌ (draft card) ───────────────────────────────────────────────────────┐
│ League schedule                                                     │
│ ┌─────────────────────────────────────────────────────────────────┐ │
│ │ Week 1                                                          │ │
│ │ Mon 11/2  7:10 PM  01762  District 5  4  Five Hole Society  2 … │ │
│ └─────────────────────────────────────────────────────────────────┘ │
│ Games for District 5 are picked out; other teams' games are left out.│
│ ◌ Reading the schedule… this takes about 15 seconds.                │
│                                      [Cancel] [Read schedule]       │
└─────────────────────────────────────────────────────────────────────┘
┌ FOUND 7 GAMES FOR DISTRICT 5 ───────────────────────────────────────┐
│ Mon, Nov 2, 2026    7:10 PM   vs Five Hole Society     E Rink       │
│ …                                                                   │
│ Mon, Jan 4, 2027    9:00 PM   vs Five Hole Society     E Rink       │
│ Not added (7)                                                       │
│ [Not a game] Mon 11/16  6:15 PM  01766  District 5  Sin Bin  E Rink │
│ [Bye week] Bye District 5                                           │
│ [Couldn't read the time] Mon 1/11  TBD  01783  District 5  …        │
│ 22 rows about other teams left out.                                 │
│ [Back to paste]                       [Cancel] [Add 7 games]        │
└─────────────────────────────────────────────────────────────────────┘
```

- **Import schedule** opens a draft card with a textarea. **Read schedule** is
  disabled until something is pasted; while the model reads (about 15
  seconds), a spinner line says so.
- The **preview** lists the team's games found (date with year, time, "vs
  Opponent", rink) and, under **Not added**, each of the team's rows that won't
  be added with why: Bye week, Not a game (notes, rainouts), Already on your
  schedule, Listed twice, or, in amber because the captain may want to add it
  by hand, Couldn't read the date / time, No opponent. Other teams' rows are
  only counted.
- No games found: the card says to check the team name against the league's
  spelling and lists the teams the paste does name.
- **Add N games** saves them (skipping any start time already taken) and
  closes the card; **Back to paste** keeps the text for another try;
  **Cancel** discards. Nothing is saved before Add.
- Errors (model failure, team not named yet) show in one red line, and the
  paste is kept.

## 3. Game day

Two halves: the schedule on the left, the demo phone on the right. On a narrow
screen the phone stacks below.

```
┌ DEEP BENCH  District 5  12 players · 8 games    [Edit team][Edit schedule] ┐
│ SCHEDULE  Updates as texts come in.        │      Texting as [Averman ▾]    │
│ ┌ DEC 14  vs Pylon Kings          [Can't play] ┐   ╭──────────────────╮    │
│ │ Monday · 8:05 PM · 2 in · 2 out · 6 to review│   │   D5  District 5  │    │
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

### Left: the schedule

- A column of game cards, soonest first. The next game is **open by default**;
  clicking a header opens that game and closes the others.
- **Collapsed card:** date block (month, big day number), "vs Opponent",
  weekday · time · counts, and a readiness chip.
- **Open card**, top to bottom:
  1. **Readiness banner**: title plus one line of detail (wording below).
  2. **Four counts:** skaters in, goalies in, no reply, to review. Big numbers
     in the display font, tabular figures.
  3. **Needs review**, shown only when there are items: who sent it, why it's
     in review (Hedged, Question, Sub offer, Two games in one text, Unknown
     number), and the quoted text. **Mark in** / **Mark out** apply the status
     with that text as evidence; **Dismiss** clears it. An unknown number gets
     only Dismiss.
  4. **Players**, sorted in, then out, then no reply, goalie first in each
     group: position, name, the **evidence** (the text that set the status, in
     quotes, or "Set by you"), and a status pill.
- **Setting availability by hand:** the pill is a button. Clicking it goes
  No reply → In → Out → No reply; the evidence line changes to "Set by you"
  (`source: manual`).

The review queue lives inside each game's card, not on a screen of its own:
the captain works it where they see its effect on readiness. Messages with no
game (an unknown sender) attach to the next game.

### Right: the demo phone

- **Texting as** dropdown above the phone: every player (goalie marked "(G)"),
  plus "Unknown number (760) 555-0199".
- The phone is the team line's thread: team avatar and name at the top, then
  each text with the sender's name above the bubble and a **tag** below it
  showing what the app did:
  - **In · vs Pylon Kings** (green), **Out · vs Pylon Kings** (gray),
    **Needs review · Hedged** (amber), **Ignored · not about a game** (plain).
- A text box and send button; Enter sends. The thread scrolls to the newest.
- **Play Monday's group chat** sends the 14 scripted texts about a second
  apart, opens the Monday game, and shows "Playing…" until done. It is enabled
  only when both the sample team and the sample schedule are loaded, with a
  one-line note saying so otherwise. It always targets the sample's Monday game,
  even if a hand-added game is sooner.
- **Reset** clears the thread, availability and review items so the demo can
  run again.

In the real build, sending calls the tRPC mutation, the API signs and posts to
its own webhook, and the left side picks the change up through the 2-second
poll. The tag under each bubble comes from the stored `Message.outcome`.

## Readiness and status

Rule from `sample-data.md`: ready with a goalie and 6+ skaters in; short with
a goalie and 4–5; can't play without a goalie or with fewer than 4 skaters.

| State | Chip | Banner title | Detail | Color |
|---|---|---|---|---|
| Nobody has replied | No replies yet | No replies yet | Need a goalie and 6 skaters to be ready. | gray |
| Ready | Ready | Ready — 7 skaters + goalie | Enough for a full bench. | green |
| Short | Short | Short — 5 skaters | Need 1 more for a full bench. | red soft |
| Can't play | Can't play | Can't play — no goalie / 1 skater / no goalie, 2 skaters | Need a goalie and at least 4 skaters to play. | red fill |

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
- A team-wide review queue across all games.
- An MCP connection screen showing the `/mcp` URL and how to add it to Claude.
