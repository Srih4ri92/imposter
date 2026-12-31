# Imposter — Party Game App Plan

A local **pass-and-play** social deduction party game for a group sharing **one device** (phone, tablet, or laptop). Ships with **three playable game modes**, each presented on a Mode Selection screen **with its own description and "How to Play" rules guide**.

---

## Table of Contents
1. [Confirmed Decisions](#1-confirmed-decisions)
2. [Game Modes & In-App Descriptions](#2-game-modes--in-app-descriptions)
3. [Core MVP Features](#3-core-mvp-features)
4. [Screen Map & Player Flows](#4-screen-map--player-flows)
5. [Pass-and-Play UX Safeguards](#5-pass-and-play-ux-safeguards)
6. [Visual Design System ("Playful Party Neon")](#6-visual-design-system-playful-party-neon)
7. [Technical Architecture](#7-technical-architecture)
8. [Data Models & State Machines](#8-data-models--state-machines)
9. [Built-in Content Plan](#9-built-in-content-plan)
10. [Edge Cases & Fairness](#10-edge-cases--fairness)
11. [Implementation Phases & Milestones](#11-implementation-phases--milestones)
12. [Testing & Acceptance Criteria](#12-testing--acceptance-criteria)
13. [Post-MVP Roadmap](#13-post-mvp-roadmap)
14. [Default Settings Reference](#14-default-settings-reference)

---

## 1. Confirmed Decisions

| Decision Area | Choice |
|---|---|
| **Game Modes** | All 3 modes, playable, each shown **along with a description**:<br>1. **Secret Word Imposter** (classic)<br>2. **Undercover** (similar-word variant)<br>3. **Space Sabotage** (Among Us-style, adapted to turn-based pass-and-play) |
| **Platform & Multiplayer** | **Local Pass & Play** — one shared device in the same room; 100% offline-capable after first load |
| **Tech Stack** | **React + TypeScript + Node** — Vite + React + TypeScript + Tailwind CSS frontend; Node.js for build/validation tooling and a lightweight production static server (structured so Socket.io online rooms can be added later without rewriting game logic) |
| **Storage** | **Browser Storage + PWA** — `localStorage` for settings, custom packs, roster, scores, and active-round autosave; installable Progressive Web App (offline service worker) |
| **MVP Features** | Built-in + Custom Word Packs; Timer & Voting Flow; Multi-Round Scoring; Multiple Imposters & Hints |
| **Visual Style** | **Playful Party Neon** — bold neon accents on dark surfaces, rounded cards, confetti & role-reveal animations, big touch-friendly buttons, distinct accent color per mode |

> **Naming note:** Use the original name **"Space Sabotage"** in the UI for the Among Us-style mode (with a tagline like *"The Imposter classic — tasks, sabotage & emergency meetings"*). This avoids trademark issues while making the inspiration clear in its description.

---

## 2. Game Modes & In-App Descriptions

### 2.1 Mode Selection Screen Layout
The home screen presents **3 large Mode Cards**. Each card contains:
- Mode icon / illustration + mode-specific neon accent color
- Mode name + short tagline
- Player count badge (e.g., `3–16 players`), round length estimate (`~5 min`), and difficulty/vibe tag (`Party Classic`, `Mind Games`, `Strategy`)
- 2–3 sentence **description** (exact copy below)
- Primary button: **Play**
- Secondary button: **How to Play** (opens a rich modal with numbered rules, an example round, win conditions, scoring table, and "Don't show again" per-mode tip option)

A persistent top bar holds: **Word Packs**, **Scoreboard** (if a session is active), **Settings**, and **Resume Game** (if a round is in progress).

---

### 2.2 Mode 1: Secret Word Imposter

**Card Metadata**
- **Accent color:** Electric Violet (`#A855F7`)
- **Tagline:** *"One of you doesn't know the word. Blend in or get caught."*
- **Badge:** `3–16 players` · `~5 min/round` · `Party Classic`
- **Short Description (on card):**
  > Everyone gets the same secret word — except the Imposter(s). Take turns giving a one-word clue, spot who's faking it, and vote them out. If the Imposter survives the vote, they can steal the win by guessing the secret word!

**Full Rules ("How to Play" Modal)**
1. **Setup:** Add 3–16 players, choose 1–3 Imposters, pick word packs, and optionally enable an Imposter Hint.
2. **Secret Reveal:** Pass the device around. Each player holds the button to privately reveal either the **Secret Word** or **"You are the IMPOSTER"**.
3. **Clue Round:** Players take turns in a fixed order giving **one clue word** about the secret word (no rhyming with the word, no saying the word itself). The app highlights whose turn it is and shows the clue order.
4. **Discussion:** Start the discussion timer. Debate whose clue sounded suspicious.
5. **Vote:** Vote to eliminate a suspect (Secret Ballot pass-and-play or group Show of Hands).
   - **Imposter caught:** The Imposter gets **one final guess** at the secret word. Guess right → Imposter steals the win! Guess wrong → **Civilians win!**
   - **Civilian voted out:** Reveal (optional toggle, default ON in this mode) that they were innocent. Civilians get one more clue/discussion/vote round if multiple Imposters are still hidden; with 1 Imposter, voting out a civilian gives the Imposter **one final guess** or an immediate win (configurable: *"Final Guess Chance"* default ON; *"Win on Wrong Vote"* optional hardcore toggle).
6. **Multiple Imposters:** If playing with 2–3 Imposters, civilians must catch **all** Imposters. Option *"Imposters know each other"* (default OFF for harder mode, ON for beginner-friendly).
7. **Imposter Hints (optional):** Imposters can optionally see a subtle hint such as the **category name** (e.g., *"Category: Food"*) or a **related clue** so they can bluff more easily.

**Scoring (defaults, configurable)**
- Civilians win: **+2 pts** to every civilian; **+1 bonus pt** to each player who voted for an Imposter (in Secret Ballot mode).
- Imposters survive vote: **+3 pts** per Imposter.
- Imposter steals win via correct final guess: **+4 pts** to that Imposter (replaces survival points).

---

### 2.3 Mode 2: Undercover

**Card Metadata**
- **Accent color:** Cyber Cyan (`#22D3EE`)
- **Tagline:** *"Similar words. Different meanings. Trust no one's clue."*
- **Badge:** `4–16 players` · `~8 min/round` · `Mind Games`
- **Short Description (on card):**
  > Civilians all get Word A (like *Coffee*), while the Undercover gets a sneaky look-alike word (like *Tea*). Describe your word without saying it, read the room, and vote to eliminate players one by one. If the Undercover survives, they can still guess your word to steal the game!

**Full Rules ("How to Play" Modal)**
1. **Setup:** 4–16 players, 1–2 Undercover agents, choose word-pair packs (or let all packs be used). Each pair has a closely related **Civilian Word** and **Undercover Word** (e.g., *Pizza / Burger*, *Beach / Pool*, *Dog / Wolf*).
2. **Secret Reveal:** Pass the device; each player privately sees **their word only** (never labeled "civilian" or "undercover" — players must deduce which word they hold! This is the authentic Undercover twist).
3. **Describe:** In turn order, each living player gives a short spoken description (1 sentence, cannot say the word or a direct translation). The app tracks whose turn it is and whose turn comes next.
4. **Vote & Eliminate:** Vote to eliminate one player. Eliminated player's word is revealed on a dramatic card (*"Eliminated: Maya — word was 'Tea'"*).
5. **Undercover's Last Chance (configurable, default ON):** When the Undercover is eliminated, they get **one guess at the Civilian Word**. Correct → Undercover steals the win! Wrong → **Civilians win!**
6. **Continue:** If no win condition is met, start a new description round with remaining players and a new starting player.
7. **Imposter (Undercover) Win by Parity:** If Undercover(s) survive until only **2 players remain** (for 1 Undercover; configurable threshold) and are not eliminated, the Undercover wins by outlasting the group.

**Scoring (defaults, configurable)**
- Civilians win: **+2 pts** per surviving civilian (+**1 bonus pt** to those who voted for the Undercover in the decisive vote, Secret Ballot only).
- Undercover wins by parity/survival: **+4 pts** per Undercover.
- Undercover steals win via correct last guess: **+5 pts**.

---

### 2.4 Mode 3: Space Sabotage (Among Us-Style, Turn-Based Pass & Play)

Adapted specifically for **one shared device**: simultaneous map movement isn't possible on one screen, so gameplay runs in **secret turn-based Action Phases** on the device, followed by social **Meetings, Discussion, and Voting**.

**Card Metadata**
- **Accent color:** Solar Orange / Crimson (`#FB923C` → `#F43F5E`)
- **Tagline:** *"Finish tasks or cause chaos. Just don't get caught."*
- **Badge:** `4–12 players` · `~10 min/round` · `Strategy`
- **Short Description (on card):**
  > Inspired by Among Us, built for one shared screen. Crewmates secretly complete fun mini-game tasks on the device to fill the Task Bar, while Imposters fake tasks, sabotage the ship, and secretly eliminate Crewmates. Discuss, vote, and eject the Imposters before it's too late!

**Full Rules ("How to Play" Modal)**
1. **Setup & Roles:** Add 4–12 players (recommended 5+). Choose 1–2 Imposters. Roles are **Crewmate** or **Imposter** (everyone sees their role during private reveal, plus their personal task list).
2. **Private Action Phase (Pass & Play Loop):** Each living player takes a secret turn on the device:
   - Neutral screen: *"Pass to [Player Name]"* → **Hold to enter your turn** (prevents peeking).
   - **Crewmate's turn:** Complete **2 quick task mini-games** (10–20 seconds each — see mini-game list below) to add progress to the shared **Crew Task Bar**. They can also spend their turn **fixing an active Sabotage Crisis** if one is active.
   - **Imposter's turn:** Choose ONE secret action:
     - **Fake Task:** Play a task mini-game (identical look/feel, gives no Crew progress — useful if someone watches you, or just for cover).
     - **Eliminate:** Secretly eliminate **1 chosen Crewmate** (limited to **1 elimination per Action Phase across all Imposters** for balance, plus a 1-round cooldown after a kill if configured).
     - **Sabotage:** Trigger a ship crisis instead of killing:
       - *Reactor Meltdown:* A 60-second countdown starts; if Crewmates don't spend turns fixing it in the next Action Phase, Imposters win.
       - *Lights Out:* Next voting round hides vote tallies until results, or discussion timer is halved.
       - *Comms Scramble:* Crew Task Bar progress is hidden during the next round.
   - Turn ends on a neutral *"All clear! Pass the device to the next player"* screen.
3. **Report / Emergency Meeting:** Once all living players have taken their turn (or a player chooses *"Call Emergency Meeting"* — once per player per game), the game checks for eliminations:
   - If any players were eliminated this phase → **"Body Reported!"** screen listing who was eliminated (they become **Ghosts**: can still watch and talk, cannot vote or take turns).
   - If nobody was eliminated → *"No bodies found. Emergency Discussion!"*
4. **Discussion:** Timed debate (default 90 seconds, adjustable +30s button).
5. **Voting & Ejection:**
   - Vote in Secret Ballot or open group vote. **Skip Vote** is always an option.
   - **Vote rule (configurable):** Default is **Plurality** (highest vote count wins, Skip competes as an option; ties trigger a 1-time revote then No Elimination). Optional **Strict Majority** rule (must beat 50% of living players, otherwise No Ejection).
   - **Confirm Ejects toggle** (default OFF for suspense, ON available): if ON, app reveals *"X was an Imposter"* or *"X was not an Imposter"*; if OFF, just says *"X was ejected."*
6. **Win Conditions (checked after every action, ejection, and timer):**
   - **Crewmates win** if all Imposters are ejected OR the **Crew Task Bar reaches 100%** (reactor crises resolved and no active win override).
   - **Imposters win** if Imposters **equal or outnumber** living Crewmates (**parity**) OR an unfixable **Reactor Meltdown** countdown hits zero.

**5 Offline Task Mini-Games (Crew & Fake Tasks share these)**
Each is touch-friendly, 10–25 seconds long, and awards task progress on completion:

| Mini-Game | How to Play | Difficulty / Duration |
|---|---|---|
| **Wire Connect** | Drag/tap to match colored wires on the left to matching colors on the right (4 wires) | ~10s |
| **Pattern Sequence** | Watch 4–6 tiles flash in order, then repeat the sequence (Simon-style) | ~15s |
| **Hold & Release** | Press and hold a button to fill a gauge into a green target zone, then release (refill on overshoot) | ~8s |
| **Quick Sort** | Tap numbers or shapes in ascending order (1 → 8) before a soft bonus timer runs out (no elimination on fail, just retry) | ~12s |
| **Symbol Match** | Find and tap all matching symbols on a 4×4 grid that match a target symbol | ~12s |

> Mini-games can never soft-lock a player: a **"Skip Mini-Game (Half Credit)"** fallback or auto-complete after 45s prevents younger/casual players from getting stuck, and nobody else can see their screen without holding their own private reveal if they step away.

**Scoring (defaults, configurable)**
- Crewmates win: **+2 pts** to every Crewmate (including Ghosts); **+1 bonus pt** to Crewmates who personally completed **2+ tasks**.
- Imposters win: **+3 pts** per Imposter; **+1 bonus pt** per Imposter if Crew Task Bar was below 50%.

---

## 3. Core MVP Features

### 3.1 Built-in + Custom Word Packs
- **Built-in Word Packs (Secret Word):** At least **8 categories × 60 words = 480+ words** (see §9). Organized with category name, icon, accent color, and tags (`family-friendly`, `party`, `kids`, `18+` optional filter default OFF).
- **Built-in Word Pairs (Undercover):** At least **200 curated pairs** tagged by category and similarity difficulty (`Easy`, `Medium`, `Tricky`).
- **Custom Pack Manager:**
  - Create, rename, edit, and delete custom word packs (add words one-by-one or bulk-paste comma/newline separated).
  - Create custom **Undercover pairs** (`Civilian Word` + `Undercover Word` + optional category).
  - Toggle which built-in and custom packs are **active** per game.
  - Prevent empty active pool (disable "Start" if selected packs have fewer than 1 unused word / pair, with helpful message).
  - **Import / Export JSON** for custom packs (shareable file/text between friends; schema-validated on import with clear error messages).
  - Persist in `localStorage` under a versioned key (`imposter.customPacks.v1`) with safe JSON parse fallbacks.
  - **No-repeat word tracking:** Track `usedWordIds` / `usedPairIds` within a session so multi-round games don't repeat words until the pool is exhausted (with a "Reset used words" button and automatic reshuffle notice).

### 3.2 Timer & Voting Flow
- **Configurable Timers:**
  - Discussion timer (presets: 45s, 60s, 90s, 120s, Off; custom minutes/seconds).
  - Per-player clue/description soft timer (optional toggle, default OFF so turns aren't rushed).
  - Undercover per-round discussion timer.
  - Space Sabotage discussion timer + Reactor countdown timer.
- **Timer UX:**
  - Circular neon progress ring + big numeric readout.
  - Controls: **Start / Pause**, **+15s / +30s**, **Reset**, **Skip to Vote**.
  - Audio ticks in final 10 seconds and a chime at zero (Web Audio API, respects Sound toggle).
  - Haptic pulse on mobile (`navigator.vibrate`) at time-up if supported.
  - **Wall-clock based:** Timer computes remaining time from `endTimestamp - Date.now()` so background-tab throttling never drifts the countdown.
- **Voting Modes (per game setting):**
  1. **Secret Ballot (Pass & Play — default):** Device passes to each eligible voter: *"Pass to Alex"* → Alex privately picks a player (or **Skip**) → confirmation tap → neutral pass screen for next voter. Votes hidden until final tally reveal with an animated bar chart.
  2. **Open Vote (Show of Hands):** Game master taps each player's vote count (+/- steppers) or taps voter names one by one for a chosen nominee. Faster for large groups.
- **Vote Resolution:**
  - Vote tally table (in Secret Ballot, toggle *"Show who voted for whom"* default OFF so voting stays semi-anonymous).
  - Tie handling (configurable): **Revote among tied players** (default, max 1 revote then *No Elimination*) or **No Elimination on Tie**.
  - Skip-vote handling: Skip must beat or tie highest player vote depending on mode rule (default: *Strict Majority of living players* OR *Plurality with Skip competing* — setting in Mode Setup, default: *Plurality, ties go to No Elimination* for party flow; clearly explained in UI).
- **Imposter Final Guess Flow:**
  - Dramatic screen with text input (autocapitalization off, autocomplete off).
  - **Fuzzy match helper:** Normalize case, accents, punctuation, and singular/plural basics; exact normalized match auto-awards win; close match (Levenshtein distance ≤ 1 or small edit ratio for short words) prompts game master confirmation: *"Secret word is 'Pizza'. Imposter guessed 'Piza'. Count it?"* — avoids punishing innocent typos.

### 3.3 Multi-Round Scoring
- **Session Roster:** Add/remove/rename players and assign each a unique neon avatar emoji/color. Roster persists across rounds and browser refreshes.
- **Starting Player Rotation:** Automatically rotate first clue-giver / first describer each round; optionally randomize.
- **Live Session Scoreboard:** Accessible anytime via top bar and always shown on Results screens; shows total points, rounds played, and delta earned this round (+2, +3, etc.).
- **Multi-Round Flow:** On Results screen:
  - **Next Round (Same Players)** — immediately reshuffles roles & picks an unused word/pair, keeping scores.
  - **End Session & Crown Winner** — Podium screen with top 3 confetti celebration, full leaderboard, total rounds played, and *"Play Again (Reset Scores)"* vs *"New Players"*.
- **Game History Log (session-scoped):** Record each round's mode, secret word(s)/pair, imposters, winner, and points awarded so players can audit scoring.

### 3.4 Multiple Imposters & Hints
- **Imposter Count Selector:** 1–3 for Secret Word, 1–2 for Undercover and Space Sabotage (clamped dynamically to safe maximum based on player count, e.g., `maxImposters = max(1, floor((playerCount - 1) / 2))` for Secret Word and `min(2, floor(playerCount / 4) || 1)` style balance guardrails for 4–5 player games: at 4 players max 1 imposter by default with an override warning).
- **Imposter Hints (Secret Word mode):**
  - Options: **None** (hardest), **Category Name** (default: ON), **Category + First Letter** (easier), or **Related Hint Word** (optional curated hint string per word — nice-to-have, implement Category / First Letter first).
- **Know Fellow Imposters toggle:**
  - Secret Word (2–3 imposters): toggle to show *"Your fellow imposters: Sam, Priya"* on the imposter reveal card.
  - Space Sabotage (2 imposters): toggle (default ON in that mode) to show partner imposter's name to imposters so private turns don't accidentally eliminate teammates (UI also **blocks targeting fellow imposters** in Eliminate picker when *Know Fellow Imposters* is ON, or blocks targeting imposters altogether to avoid self-sabotage accidents).

---

## 4. Screen Map & Player Flows

```text
Splash / Home (Mode Selection + Mode Descriptions + How to Play)
  ├── [How to Play Modal] ── (per-mode illustrated rules, examples, scoring)
  ├── [Word Packs Manager] ── Built-in tabs / Custom packs CRUD / Undercover pairs / Import-Export
  ├── [Settings] ── Sound, Haptics, Keep Screen Awake, Theme, Default Timers, Scoring Weights
  └── [Select Mode → Play]
        └── Mode Setup Screen
              ├── Shared: Player Roster (add/remove/edit/emoji), 1–3 Imposters, Voting Mode, Tie Rule
              ├── Secret Word: Active Word Packs, Hint Level, Know Fellow Imposters, Wrong-Vote Rule, Timers
              ├── Undercover: Active Pair Packs, Difficulty, Last-Guess Toggle, Parity Count, Timers
              └── Space Sabotage: Imposter Count (1–2), Tasks per Turn (1–3), Confirm Ejects, Eject Rule, Discussion Timer
                    └── Role Reveal Loop (Pass → Hold to Reveal → Hide & Pass)
                          ├── Secret Word → Clue Round Tracker + Discussion Timer
                          │      └── Voting → (Tie Revote / Civilian Out loop) → Final Guess (if applicable) → Results & Scores
                          ├── Undercover → Description Order Tracker + Timer
                          │      └── Voting → Elimination Reveal → (Last Guess / Parity check / Next Round loop) → Results & Scores
                          └── Space Sabotage → Private Action Turns (Mini-games / Eliminate / Sabotage)
                                 └── Report / Meeting → Discussion Timer → Voting → Eject → Win Check (loop or Results & Scores)
                                                                        └── Results: [Next Round] [Podium / End Session] [Home]
```

### Key Reusable Screens & Components
- **`ModeCard`** — icon, accent border/glow, name, tagline, badges, description, `Play` & `How to Play` CTAs.
- **`RulesModal`** — renders structured mode rules JSON (steps, example, scoring table, tips) so all 3 descriptions & rules live in one content file (`src/data/modesContent.ts`).
- **`PlayerRosterEditor`** — add player input with `Enter` shortcut, emoji avatar picker, inline rename, remove button (min player guard per mode).
- **`HoldToRevealCard`** — full-screen privacy shield (*"Pass to Sam"*), press-and-hold 0.7s circular progress button to reveal role/word, release-to-hide option, big *"Got it — Hide & Pass"* button.
- **`TurnOrderTracker`** — chips showing all living players in speaking order with the active speaker highlighted, `Done` to advance, `Skip Speaker` (for eliminated/AFK).
- **`TimerRing`** — SVG circular progress, wall-clock accurate, sound/haptic callbacks.
- **`BallotScreen`** — Secret Ballot wrapper (pass shield per voter) or Open Vote tally grid; reusable across all 3 modes.
- **`ResultsScreen`** — winner banner (Civilians vs Imposters vs Crewmates), reveal of all roles and words, round points breakdown, running leaderboard, Next Round / Podium / Home actions.

---

## 5. Pass-and-Play UX Safeguards

Pass-and-play lives or dies on **screen privacy**. These are first-class requirements, not polish:

1. **Neutral Pass Screens:** Between every private screen, show a full-screen opaque screen with the next player's name and zero game state visible.
2. **Hold-to-Reveal (0.7s):** Role/word only renders while holding (or after hold completes and until *Hide* is tapped — configurable *"Hold to peek"* vs *"Hold to unlock, tap to hide"*; default: hold to unlock, auto-hide on screen blur/visibilitychange).
3. **App-Switch / Screen-Lock Protection:** Listen for `document.visibilitychange` and `window.blur` during any reveal or private turn → immediately snap back to the neutral pass screen so nobody who picks up the phone sees someone else's role.
4. **No Spoiler Notifications:** Never put words/roles in `document.title` or PWA notifications.
5. **Dead/Ghost Handling:** Eliminated players are clearly marked with a ghost badge and skipped automatically in clue/vote/action order.
6. **Back-Button Safety:** During an active round, pressing browser Back or top-bar Home opens a confirmation sheet (*"Leave round? Scores for completed rounds are kept."*) so one mis-tap doesn't kill a 15-minute game.
7. **Refresh Recovery:** Persist active game state (including current phase and private assignments) to `localStorage` on every state transition. On reload, land on a neutral **"Round in Progress — Tap to Resume"** screen (never directly on a revealed role) so the group picks up where it left off.

---

## 6. Visual Design System ("Playful Party Neon")

- **Palette (Dark-first, optional Light toggle):**
  - Background: deep space navy/charcoal (`#0B0E1A` base, `#151A2E` card surface, `#1F2640` elevated surface).
  - Text: crisp white (`#F8FAFC`) primary, muted slate (`#94A3B8`) secondary.
  - Mode accents:
    - Secret Word: Electric Violet `#A855F7`
    - Undercover: Cyber Cyan `#22D3EE`
    - Space Sabotage: Solar Orange/Crimson `#FB923C` / `#F43F5E`
  - Semantic: Success mint `#34D399`, Danger coral `#FB7185`, Warning amber `#FBBF24`.
- **Typography:** `Fredoka` or `Space Grotesk` for playful display headings, `Inter` for body/UI; bundle fonts locally (self-hosted via `@fontsource`) so PWA works **fully offline** with zero external requests.
- **Shape & Depth:** Rounded-3xl cards, 2px neon borders with soft outer glow (`box-shadow` using accent at 25% opacity), bold pill buttons with tactile press scale (`active:scale-95`).
- **Motion (`framer-motion` / `motion`):**
  - Card flip animation on role reveal (respect `prefers-reduced-motion` and Settings → Reduce Motion).
  - Smooth pass-shield slide transitions so private content never flashes during route changes (always render neutral shield *above* transition layer).
  - Animated vote tally bars, task bar fill, and score count-ups.
  - `canvas-confetti` bursts on win screens and podium.
- **Mobile Ergonomics:**
  - Designed mobile-first down to **320px width**, scaling cleanly to tablet/desktop (`max-w-3xl` container on large screens so it's comfortable at a table).
  - Primary tap targets minimum **48×48px**; sticky bottom action bar so main CTA is always thumb-reachable without scrolling.
  - Use `100dvh` (dynamic viewport height) to handle mobile browser toolbars cleanly.
- **Icons:** `lucide-react` (tree-shaken, offline-friendly).

---

## 7. Technical Architecture

### 7.1 Stack & Libraries
| Layer | Technology | Purpose |
|---|---|---|
| Build / Dev | **Vite 6 + TypeScript 5 (strict)** | Fast dev server, HMR, static production bundle |
| UI | **React 19** (or 18.3 stable), **Tailwind CSS v4**, **lucide-react** | Component UI & styling |
| Animation | **motion** (Framer Motion), **canvas-confetti** | Role flips, transitions, celebrations |
| State | **Zustand** (+ `persist` middleware) | Global game session, settings, custom packs; versioned localStorage persistence |
| Routing / Screens | Explicit phase-driven screen renderer inside active round + lightweight router (`react-router-dom` or state-based navigation) | Game flow is driven by state machine `phase`, never URL navigation that could bypass pass screens |
| Sound | Web Audio API synthesizer (custom `sound.ts`, zero audio file downloads needed; optional short `.mp3`/`.ogg` effects) | Reveal sting, tick, time-up, win fanfare — 100% offline |
| PWA | **vite-plugin-pwa** (Workbox) | Service worker, offline caching of app shell & fonts, installable manifest, icons |
| Persistence | `localStorage` via Zustand `persist` | Custom packs, settings, roster, scores, active session autosave (~5MB is plenty: 1,000 words ≈ 30KB) |
| Node.js | Node 20+ LTS scripts (`scripts/validate-packs.mjs`) + minimal production static server (`server/index.mjs`, zero-dep Node `http` or Express) | Validates all word/pair JSON before build; serves `dist/` with SPA fallback & caching headers for LAN play (`npm start` → friends on same Wi-Fi can also open it in a browser) |
| Testing | **Vitest**, **@testing-library/react**, **Playwright** | Engine unit tests, component tests, E2E pass-and-play flows |

### 7.2 Project Structure
```text
imposter/
├── plan.md
├── package.json
├── tsconfig.json
├── vite.config.ts
├── index.html
├── public/
│   └── icons/                     # PWA icons (192, 512, maskable, apple-touch)
├── server/
│   └── index.mjs                  # Node static server for dist/ (SPA fallback, proper MIME/cache headers)
├── scripts/
│   └── validate-packs.mjs         # Validates JSON schema, unique IDs, non-empty pairs, counts
├── src/
│   ├── main.tsx
│   ├── App.tsx                    # Top-level shell, Resume banner, view routing
│   ├── index.css                  # Tailwind + neon theme tokens & utilities
│   ├── data/
│   │   ├── modesContent.ts        # Mode names, taglines, descriptions, rules steps, examples, scoring tables
│   │   ├── packs/                 # Built-in Secret Word packs (food.json, places.json, etc.)
│   │   ├── pairs/                 # Undercover word pairs (paired by category & difficulty)
│   │   └── sabotageTasks.ts        # Task & sabotage configuration metadata
│   ├── engine/                    # PURE TypeScript, zero React dependencies (unit-testable & future server-ready)
│   │   ├── types.ts               # GameMode, Phase, Player, RoleAssignment, Vote, SessionState...
│   │   ├── rng.ts                 # Fisher-Yates shuffle using crypto.getRandomValues
│   │   ├── roster.ts              # Validation of player count / imposter count bounds
│   │   ├── voting.ts              # Ballot tally, majority/plurality rules, tie detection, revote filtering
│   │   ├── scoring.ts             # Score calculation per mode & outcome reason
│   │   ├── wordMatch.ts           # Normalization + Levenshtein fuzzy match helper
│   │   ├── secretWord/
│   │   │   ├── reducer.ts         # Transitions: setup → reveal → clues → discuss → vote → finalGuess → results
│   │   │   └── engine.test.ts
│   │   ├── undercover/
│   │   │   ├── reducer.ts         # reveal → describe → vote → eliminate → lastGuess / nextDescribe → results
│   │   │   └── engine.test.ts
│   │   └── sabotage/
│   │       ├── reducer.ts         # reveal → actionTurns → report → discussion → vote → eject → winCheck loop
│   │       ├── tasks.ts           # Task assignment, task bar math, kill cooldown, sabotage timers, parity
│   │       └── engine.test.ts
│   ├── store/
│   │   ├── useSessionStore.ts     # Active round state + scoreboard + round history + dispatch(action)
│   │   ├── usePacksStore.ts       # Active pack selection, custom packs CRUD, used-word tracking, import/export
│   │   └── useSettingsStore.ts    # Sound, haptics, wake lock, motion, default timers, theme
│   ├── components/
│   │   ├── ui/                    # Button, Card, Modal, Sheet, Badge, Input, Toggle, SegmentedControl, Stepper
│   │   ├── ModeCard.tsx
│   │   ├── RulesModal.tsx
│   │   ├── PlayerRosterEditor.tsx
│   │   ├── HoldToRevealCard.tsx
│   │   ├── PassShield.tsx
│   │   ├── TurnOrderTracker.tsx
│   │   ├── TimerRing.tsx
│   │   ├── BallotScreen.tsx
│   │   └── ScoreboardPanel.tsx
│   ├── minigames/
│   │   ├── MiniGameHost.tsx        # Runs mini-game in private turn, reports completion & elapsed time
│   │   ├── WireConnect.tsx
│   │   ├── PatternSequence.tsx
│   │   ├── HoldAndRelease.tsx
│   │   ├── QuickSort.tsx
│   │   └── SymbolMatch.tsx
│   ├── views/
│   │   ├── HomeView.tsx           # Mode cards + descriptions + How to Play
│   │   ├── SetupView.tsx          # Per-mode configuration
│   │   ├── RevealView.tsx
│   │   ├── SecretWordPlayView.tsx
│   │   ├── UndercoverPlayView.tsx
│   │   ├── SabotagePlayView.tsx   # Includes Meeting/Report/Action phases
│   │   ├── VoteView.tsx
│   │   ├── FinalGuessView.tsx
│   │   ├── ResultsView.tsx
│   │   ├── PodiumView.tsx
│   │   ├── PacksManagerView.tsx
│   │   └── SettingsView.tsx
│   ├── hooks/
│   │   ├── useWallClockTimer.ts
│   │   ├── useWakeLock.ts
│   │   ├── usePrivacyGuard.ts      # visibilitychange/blur → force pass shield
│   │   └── useConfirmLeave.ts
│   └── utils/
│       ├── sound.ts
│       ├── haptics.ts
│       ├── storage.ts
│       └── id.ts
└── e2e/                           # Playwright end-to-end tests
    ├── secret-word.spec.ts
    ├── undercover.spec.ts
    └── space-sabotage.spec.ts
```

### 7.3 Architectural Principles
1. **Pure Reducer Engines:** Every game mode's logic lives in pure functions `(state, action) => newState` in `src/engine/`. React views only render current `phase` and dispatch actions.
   - Benefits: trivial to unit test every win condition, impossible for UI race conditions to corrupt a vote, and ready to move onto a Node + Socket.io authoritative server later if online rooms are added.
2. **No URL Routing During Private Phases:** Navigation is derived from `session.phase` so pressing Back cannot skip the Pass Shield.
3. **Offline-First Everything:** All fonts, icons, sounds, words, and mini-games are bundled locally — no CDN calls.

---

## 8. Data Models & State Machines

### 8.1 Core Types (`src/engine/types.ts`)
```ts
export type GameMode = 'secret-word' | 'undercover' | 'space-sabotage';

export interface Player {
  id: string;            // crypto.randomUUID()
  name: string;
  avatar: string;        // emoji
  color: string;         // hex accent
  isActive: boolean;     // present in this session
}

export interface PlayerState extends Player {
  role: 'civilian' | 'imposter' | 'undercover' | 'crewmate';
  isAlive: boolean;      // false after elimination/ejection (ghost in Space Sabotage)
  assignedWord?: string; // civilian word, undercover word, or undefined for imposter
  partnerIds: string[];  // fellow imposters (only revealed if setting allows)
  tasksCompleted: number;
  emergencyUsed?: boolean;
  eliminatedRound?: number;
}

export interface ScoreEntry {
  playerId: string;
  totalPoints: number;
  lastRoundPoints: number;
}

export interface WordPack {
  id: string;
  name: string;
  icon: string;
  accent: string;
  isCustom: boolean;
  words: string[];       // for custom packs, plain strings; IDs derived as `${packId}:${index}:${slug}`
  hintsEnabled?: boolean;
}

export interface WordPair {
  id: string;
  category: string;
  difficulty: 'easy' | 'medium' | 'tricky';
  civilianWord: string;
  undercoverWord: string;
}

export interface Vote {
  voterId: string;
  targetId: string | 'skip';
}

export type SecretWordPhase =
  | 'reveal'
  | 'clues'
  | 'discussion'
  | 'voting'
  | 'revote'
  | 'eliminationReveal'
  | 'finalGuess'
  | 'roundOver';

export interface SecretWordRound {
  mode: 'secret-word';
  phase: SecretWordPhase;
  secretWord: string;
  packName: string;
  categoryHint: string;
  hintLevel: 'none' | 'category' | 'category-first-letter';
  impostersKnowEachOther: boolean;
  imposterIds: string[];
  players: PlayerState[];
  revealIndex: number;
  startingPlayerIndex: number;
  turnOrder: string[];       // playerIds in clue order
  currentSpeakerIndex: number;
  clueRoundNumber: number;
  votes: Vote[];
  lastEliminatedId?: string;
  finalGuesserId?: string;
  finalGuessText?: string;
  outcome?: RoundOutcome;
}
```

### 8.2 Space Sabotage State Machine
```ts
export type SabotagePhase =
  | 'reveal'            // each player privately sees Crewmate/Imposter + partner imposters
  | 'action-shield'     // neutral "Pass to X — Hold to start turn"
  | 'action-turn'       // private turn: choose action (Crew: Do Task / Fix Crisis; Imposter: Fake Task / Eliminate / Sabotage)
  | 'minigame'          // active task mini-game for current player
  | 'report'            // Body Reported! or No bodies found (or Reactor crisis triggered)
  | 'discussion'        // timed debate + Call Meeting handled here/next phase
  | 'voting'            // secret ballot / open vote
  | 'eject-result'      // ejection reveal (respecting Confirm Ejects)
  | 'round-over';       // victory screen + scoring

export interface SabotageState {
  mode: 'space-sabotage';
  phase: SabotagePhase;
  players: PlayerState[];
  imposterIds: string[];
  revealIndex: number;
  actionQueue: string[];          // living playerIds yet to take a turn this phase
  currentActorId?: string;
  actionSubStep: 'choose' | 'pick-target' | 'pick-sabotage' | 'task-in-progress';
  tasksPerCrewmate: number;       // 1–3, default 2 per turn, target tasks scaled by player count
  totalTaskGoal: number;          // fixed at round start: startingCrewCount × 6 units (e.g., 4 crew = 24 units)
  taskProgressUnits: number;      // completed units toward totalTaskGoal
  killUsedThisPhase: boolean;     // shared 1-kill-per-phase cap
  lastKillRound: number;
  roundNumber: number;
  activeSabotage: null | {
    type: 'reactor' | 'lights-out' | 'comms-scramble';
    // reactor: countdown ms + how many fixes needed
    endsAt?: number;              // wall-clock ms for Reactor Meltdown countdown
    fixesRequired: number;
    fixesDone: number;
  };
  votes: Vote[];
  lastEjectedId?: string;
  outcome?: RoundOutcome;
}
```

### 8.3 Persistence Keys & Schema Versioning
- `imposter.settings.v1`
- `imposter.customPacks.v1` (custom word packs + custom Undercover pairs)
- `imposter.roster.v1` (saved player names/avatars for quick setup)
- `imposter.session.v1` (active game session: mode, players, scores, history, active round object, `usedWordIds`)
- All persisted stores use Zustand `version` + `migrate` so future schema changes never crash users with stale localStorage data.
- **Quota safety:** Wrap `localStorage.setItem` in `try/catch`; if `QuotaExceededError` occurs, show a toast prompting JSON export of custom packs.

---

## 9. Built-in Content Plan

### 9.1 Secret Word Built-in Packs (8 packs, 60 words each = 480 words)
1. **Food & Drinks** 🍕 (Pizza, Sushi, Pancakes, Chocolate, Coffee…)
2. **Places & Travel** ✈️ (Beach, Airport, Library, Mars, Disneyland…)
3. **Movies & TV** 🎬 (Titanic, Friends, Harry Potter, Squid Game…)
4. **Animals** 🐙 (Penguin, Kangaroo, Octopus, Giraffe…)
5. **Everyday Objects** 💡 (Umbrella, Toothbrush, Microwave, Mirror…)
6. **Sports & Games** ⚽ (Basketball, Chess, Skateboarding, Monopoly…)
7. **Music & Celebrities** 🎸 (Concert, Guitar, Beyoncé, Karaoke…)
8. **Professions & Actions** 🚀 (Astronaut, Firefighter, Surgeon, Detective…)

### 9.2 Undercover Word Pairs (~200 pairs)
Curated for *"similar enough to overlap in clues, different enough to catch"*:
- **Easy:** Coffee / Tea, Beach / Pool, Dog / Cat (too different — avoid), instead **Dog / Wolf**, Pizza / Burger, Pen / Pencil, Summer / Spring.
- **Medium:** Popcorn / Chips, Guitar / Piano, Taxi / Bus, Horror Movie / Thriller Movie, Rain / Snow, Hotel / Hostel.
- **Tricky:** Instagram / TikTok, Espresso / Americano, Hockey / Ice Skating, Luggage / Backpack, Novel / Comic Book.
- Categories mirror Secret Word packs so pair-pack selection UI feels consistent.

### 9.3 Validation Script (`scripts/validate-packs.mjs`)
Runs in `npm run build` prebuild step:
- Fails build if any pack is empty, has duplicate words (case-insensitive), or an Undercover pair has `civilianWord === undercoverWord` (normalized).
- Warns if pair word overlap > 80% or contains exact substring that trivially leaks one word? (Only warn, don't fail.)
- Asserts minimum counts for built-in packs (60 words per pack, 200 pairs total).

---

## 10. Edge Cases & Fairness

| Edge Case | Handling |
|---|---|
| **Too many imposters for player count** | Clamp selector max dynamically; show warning badge if imposters ≥ 1/3 of players; block start if imposters ≥ players − 2 (except explicit custom override confirmation). |
| **Duplicate player names** | Players tracked by `id`, never by name. Allow duplicate names with a gentle warning or append avatar to labels (*"Alex 🦊"* vs *"Alex 🐼"*). |
| **Duplicate or empty custom words** | Trim whitespace, collapse internal spaces, filter case-insensitive duplicates with inline feedback ("Skipped 3 duplicates"). Block saving packs with 0 valid words. |
| **All words in selected packs already used** | Automatically reshuffle used pool with an info toast *"Word pool recycled — no more unused words!"* or prompt user to select more packs. |
| **Page refresh mid-reveal or mid-vote** | Restore into neutral `PassShield` at current phase boundary (e.g., restore votes cast so far, resume from next voter; during reveal resume at `revealIndex` with shield covering word). |
| **Timer backgrounded on phone (screen lock)** | Wall-clock target timestamp keeps timer accurate on unlock; optional Screen Wake Lock prevents screen from turning off during discussions/timers (user-toggleable, gracefully no-ops if unsupported). |
| **Fuzzy word guess disputes** | Exact normalized match = automatic win; near miss (Levenshtein distance 1, or missing plural 's') shows *"Accept as correct?"* buttons to the group with the real word revealed beside it. |
| **Secret Ballot with tie** | Run a **revote restricted to tied candidates** (and Skip). If still tied after 1 revote → default *No Elimination* (configurable). |
| **All remaining players skip vote in Space Sabotage while Reactor active** | Meeting ends, Reactor countdown continues running — voting to Skip does not pause a Meltdown! Win check runs immediately. |
| **Space Sabotage: Imposter tries to eliminate last crewmate or partner** | Target picker only lists living non-self valid targets; fellow imposters excluded. Win condition checked immediately after action resolves (so parity victory triggers right away, ending private turns cleanly). |
| **Space Sabotage: Task bar reaches 100% mid-action-phase** | Task bar victory triggers immediately when the mini-game completes (Crewmates win on the spot — exciting clutch moment!). |
| **Guest player joins/leaves mid-session** | Allow adding/removing players **between rounds** only (on Setup / Results → Edit Players). Removed players keep historical score record in Round History but are excluded from Next Round. |
| **Reduced motion / Photosensitivity** | Respect `prefers-reduced-motion` media query + explicit Settings toggle to disable flashing/glow pulsing and confetti. |
| **Sound restrictions on iOS Safari** | Initialize/resume `AudioContext` inside first user tap gesture (Play / Hold button press). |

---

## 11. Implementation Phases & Milestones

Each phase ends in a runnable, testable app state. Estimated scope is sequential solo/small-team order; phases 3 and 4 can be parallelized once Phase 2 lands.

### Phase 1 — Scaffold, Theme, Mode Catalog & Descriptions
**Tasks**
- Initialize Vite + React + TypeScript project in `/Users/srihari_s/projects/imposter`.
- Install & configure Tailwind CSS, `lucide-react`, `motion`, `canvas-confetti`, `zustand`, `vite-plugin-pwa`, Vitest, Playwright.
- Create `src/index.css` neon design tokens (dark/light support), fonts via `@fontsource` (Fredoka / Space Grotesk / Inter).
- Build `src/data/modesContent.ts` with exact taglines, card descriptions, full rules steps, example rounds, and scoring tables from §2.
- Build `HomeView` with 3 `ModeCard`s, `RulesModal` ("How to Play"), and placeholder Setup navigation.
- Build base UI primitives: `Button`, `Card`, `Modal`, `Badge`, `Toggle`, `SegmentedControl`, `Stepper`, `Sheet`.

**Deliverable / Done when:** App runs on `npm run dev`, shows all 3 mode cards with descriptions, opens complete How to Play modals, and looks great at 375px and 1280px widths.

---

### Phase 2 — Shared Foundation (Storage, Packs, Roster, Timer, Privacy)
**Tasks**
- Zustand stores: `useSettingsStore`, `usePacksStore`, `useSessionStore` with versioned `localStorage` persistence.
- Built-in word packs (`src/data/packs/*.json`, 480+ words) and Undercover pairs (`src/data/pairs/undercover-pairs.json`, 200+ pairs) + `scripts/validate-packs.mjs` wired to `prebuild` and `npm run validate`.
- `PacksManagerView`: browse built-in packs, create/edit/delete custom word packs & custom pairs, toggle active packs, Import/Export JSON with validation.
- `PlayerRosterEditor` with emoji avatars, persistent saved names, min/max player validation.
- Core hooks & components:
  - `useWallClockTimer` + `TimerRing` (start/pause/+time/reset, final-10s tick, sound + vibrate).
  - `HoldToRevealCard` + `PassShield` + `usePrivacyGuard` (`visibilitychange`/`blur` auto-hide).
  - `TurnOrderTracker`, `BallotScreen` (Secret Ballot & Open Vote, ties/revote support), pure `voting.ts`.
  - `sound.ts` (Web Audio API synth effects), `haptics.ts`, `useWakeLock`, `wordMatch.ts` (Levenshtein + normalization).
- Node static server `server/index.mjs` and `npm start` script serving `dist/` on LAN.

**Deliverable / Done when:** Custom packs survive reload and export/import cleanly; timer is accurate even if tab is backgrounded; pass shields and hold-to-reveal work without flashing content.

---

### Phase 3 — Mode 1: Secret Word Imposter (Full Loop)
**Tasks**
- `src/engine/secretWord/reducer.ts`: role assignment with `crypto`-based shuffle, imposter count & hint settings, clue order & rotation, discussion phase, vote/revote, civilian-elimination loop for multi-imposter games, wrong-vote rule handling, final guess phase, outcome & scoring calculation.
- Views: `SetupView` (secret-word config), `RevealView`, `SecretWordPlayView` (clue tracker + timer), `VoteView`, `FinalGuessView` (with fuzzy-match confirmation), `ResultsView` (winner reveal, roles & word reveal, round score breakdown, Next Round / Podium / Home).
- Multi-round integration: Next Round keeps scores, rotates starting player, excludes previously used words, supports 1–3 imposters and *Imposters know each other* toggle.
- Unit tests for all transitions, scoring branches, multi-imposter loops, and final guess logic.

**Deliverable / Done when:** A 3-player and an 8-player (3 imposters) game can be played end-to-end across multiple rounds with accurate scores.

---

### Phase 4 — Mode 2: Undercover (Full Loop)
**Tasks**
- `src/engine/undercover/reducer.ts`: pair selection from active packs/difficulty (respecting used-pair history), private word-only reveal (no civilian/undercover label shown), description order tracker, elimination rounds with word reveal, last-guess chance on Undercover elimination, multi-undercover continuation, parity/survival win check, scoring.
- Undercover configuration in `SetupView` (pair packs, difficulty filter, last-guess toggle, parity count).
- `UndercoverPlayView` (description tracker + timer + eliminate flow) reusing `BallotScreen` and `ResultsView`.
- Unit tests covering: Undercover caught & guesses wrong, caught & guesses right, survives to parity, 2 Undercovers where one is eliminated and game continues.

**Deliverable / Done when:** Full Undercover matches play cleanly with 4–16 players and score across rounds.

---

### Phase 5 — Mode 3: Space Sabotage (Among Us-Style Turn-Based)
**Tasks**
- Build the 5 task mini-games + `MiniGameHost` wrapper (consistent completion callback, 45s anti-stuck safety net, elapsed time tracking).
- `src/engine/sabotage/reducer.ts` & `tasks.ts`:
  - Role reveal (Crewmate task list + Imposter partner info).
  - `actionQueue` private turns with `PassShield` before every player turn (`action-shield` phase).
  - Crewmate actions: Do Task(s) (plays 2 mini-games, adds task units), Fix Sabotage (spend turn resolving Reactor Meltdown / Lights Out / Comms Scramble).
  - Imposter actions: Fake Task (mini-game with no crew progress), Eliminate (1 per phase shared cap, valid target filtering), Sabotage (choose from 3 crisis types with cooldown of 1 phase between sabotages).
  - Report phase (Body Reported vs Emergency Meeting; converts eliminated players to Ghosts; skips ghosts in action & vote queues).
  - Discussion timer, Voting, Ejection (Confirm Ejects toggle, Skip vote, tie rule).
  - Win checks after every relevant action: all imposters ejected → Crew win; task bar 100% → Crew win; imposter parity → Imposter win; Reactor Meltdown timer expiry → Imposter win.
  - Scoring including task-completion bonuses.
- `SabotagePlayView` rendering each phase, Crew Task Bar header (hidden/scrambled appropriately under Comms Scramble or non-imposter view rules — note: in pass-and-play shared display, keep a public "Ship Status" screen during meeting/discussion showing Task Bar % and living player icons, and keep task bar hidden during private imposter turns only if desired).
- Unit tests for every win condition, kill cap, reactor countdown resolution/expiry, ghost voting exclusion, parity checks, and task bar math.

**Deliverable / Done when:** 5-player and 8-player (2 Imposters) matches can be played end-to-end with all win conditions reachable and tested.

---

### Phase 6 — Multi-Round Scoring Polish, PWA & Offline
**Tasks**
- Session `ScoreboardPanel` (live totals + last-round deltas), Round History log view, `PodiumView` with top-3 confetti & *Play Again (Reset Scores)* / *New Players*.
- `vite-plugin-pwa` config: manifest (name *Imposter Party*, standalone display, dark theme color `#0B0E1A`), generated SVG-based app icons (192px, 512px, maskable, Apple touch icon), Workbox precache of all static assets and fonts, clean auto-update prompt.
- `SettingsView`: Sound FX toggle & volume, Haptics toggle, Keep Screen Awake toggle, Reduce Motion toggle, Theme (Dark default / Light), Default timer durations, Default scoring weights, Clear saved data (with confirmation), Export/Import all custom data backup.
- Resume-in-progress banner & neutral resume shield flow.
- `README.md` with run/build/PWA/install instructions.

**Deliverable / Done when:** App installs to home screen on iOS/Android/desktop, reloads offline in airplane mode with all 3 modes playable, and keeps scores/settings across sessions.

---

### Phase 7 — Full Testing, QA & Release Hardening
**Tasks**
- Achieve strong unit coverage on `src/engine/**` (`vitest run --coverage` target ≥ 90% lines on engine).
- React Testing Library tests for `HoldToRevealCard` (privacy hide on blur/visibilitychange), `BallotScreen` (secret ballot hiding prior votes), `PacksManagerView` (import validation errors).
- Playwright E2E tests:
  - Complete Secret Word round through final guess (correct & incorrect).
  - Complete Undercover match through elimination last-guess.
  - Complete Space Sabotage match (scripted deterministic seed or test hook for role assignment so E2E is deterministic — e.g., `?seed=e2e` test-only query param handled in `rng.ts`).
  - Refresh mid-game → Resume flow preserves votes & scores.
- Manual QA pass on real phones (iOS Safari & Android Chrome): touch targets, `100dvh` layout, screen wake lock, audio unlock, safe-area insets (`env(safe-area-inset-bottom)`), PWA installation.
- Run `npm run build`, `npm run validate`, and verify `npm start` serves production build on local network.

**Deliverable / Done when:** All unit, component, and E2E suites pass; zero TypeScript errors (`tsc --noEmit`); production build verified offline.

---

## 12. Testing & Acceptance Criteria

### 12.1 Global Acceptance Criteria
- [ ] All 3 modes are selectable from Home and each displays its **short description** on its card and a **full "How to Play" description** in a modal.
- [ ] App runs 100% offline after initial load (airplane mode test passes).
- [ ] Custom word packs and custom Undercover pairs can be created, edited, deleted, imported/exported, and used in real games.
- [ ] Multi-round scores persist across rounds and accumulate correctly; session podium shows correct ranking and handles score ties.
- [ ] Imposter count (1–3 where allowed) and Imposter hints (None / Category / Category + First Letter) work as configured.
- [ ] Timers are wall-clock accurate, pausable, extendable, and trigger sound/haptic alerts.
- [ ] Both Secret Ballot (pass-and-play) and Open Vote work, handle Skip and ties, and never expose a voter's choice on the next voter's screen.
- [ ] Switching apps, locking the phone, or refreshing during a reveal never exposes another player's secret role/word.

### 12.2 Mode-Specific Acceptance Criteria
- **Secret Word:** Wrong civilian vote behavior matches configured rule; caught imposter gets exactly one final guess with fuzzy typo protection; 2–3 imposters require catching all imposters (or imposter survival rules) per configured rules and display clear win banners.
- **Undercover:** Players see only their word (not role label); eliminated player's word is revealed; Undercover last-guess toggle controls whether a caught Undercover can steal the win; parity win triggers at configured remaining-player threshold.
- **Space Sabotage:** Every living non-ghost player gets exactly one private action turn per Action Phase behind a pass shield; max 1 kill per Action Phase enforced; Crew Task Bar only increases from real Crew tasks; Reactor Meltdown countdown continues through Skip votes and can end the game; Ghosts cannot vote or take action turns; parity, task-bar, and ejection win conditions all verified by unit tests.

---

## 13. Post-MVP Roadmap

Deliberately **excluded from v1 scope** to keep pass-and-play polished, but architecture is prepared for them:

1. **Online Rooms (Cross-Device Play)**
   - Because engines in `src/engine/` are pure, serializable reducers, add Socket.io to the Node `server/` (`server/rooms.mjs`) with room codes, server-authoritative role assignment (never send other players' secret words to a client!), and reconnect tokens (`localStorage` player token).
2. **AI Bot Players (LLM or heuristic)**
   - Fill seats when fewer humans are around (playable in pass-and-play by having bots auto-submit clues/votes after a delay).
3. **Map View for Space Sabotage**
   - Visual ship map showing room positions if players tap where they "move" each turn (adds spatial deduction without real-time physics).
4. **Achievements, Lifetime Stats & Player Profiles**
   - Track "Best Imposter Win Rate", "Sherlock" badge for most correct votes, etc.
5. **More Mini-Games & Word Packs**
   - Seasonal packs (Halloween, Holidays), user-shared pack codes (encoded base64 URL for one-tap pack import via link).

---

## 14. Default Settings Reference

Sensible defaults so the game is fun immediately ("Quick Play" preset) while every knob remains adjustable in Setup:

| Setting | Default Value |
|---|---|
| Players suggested minimum | Secret Word: **3**, Undercover: **4**, Space Sabotage: **4** (UI recommends 5+ with a tip) |
| Imposter count default | Secret Word: **1** (supports 1–3), Undercover: **1** (supports 1–2), Space Sabotage: **1** (2 enabled at ≥7 players, overridable) |
| Imposter Hint (Secret Word) | **Category Name** (options: None, Category, Category + First Letter) |
| Imposters Know Each Other | Secret Word: **OFF** (default) · Space Sabotage: **ON** |
| Discussion Timer | Secret Word: **90s** · Undercover: **90s** · Space Sabotage: **120s** (presets 45/60/90/120/off + custom) |
| Clue Turn Timer | **OFF** (optional per-player timer, default 20s when enabled) |
| Voting Mode | **Secret Ballot** (Switch to Open Vote available in Setup and in-game overflow menu) |
| Vote Rule | **Plurality among living players; ties → Revote tied (max 1 revote) → No Elimination**; Skip competes like a candidate |
| Confirm Ejects (reveal role on elimination) | Secret Word: **ON** (after vote resolves, before final guess) · Undercover: **Shows eliminated word only** (never reveals who was Undercover until win) · Space Sabotage: **OFF** (toggle ON for family/friendly mode) |
| Secret Word Wrong Vote Rule (1 imposter) | **Imposter gets Final Guess** (hardcore alternative: *Imposter Wins Immediately* toggle) |
| Undercover Last Guess | **ON** (1 guess at Civilian Word when eliminated) |
| Undercover Parity Threshold | Undercover survives when **≤ 2 players remain** for 1 Undercover (configurable 2–4) |
| Space Sabotage Tasks per Crewmate Turn | **2 mini-games** per action turn (Task Bar goal fixed at round start = `startingCrewCount × 6` units, e.g., 4 crew = 24 units. Crew reaches it in ~3 phases if unopposed, but kills & imposter fake tasks slow it down — creating real pressure to find the Imposters before parity) |
| Space Sabotage Kill Limit | **Max 1 elimination per Action Phase** (shared across imposters) |
| Space Sabotage Sabotage Cooldown | **1 Action Phase** cooldown after triggering a sabotage |
| Sound FX / Haptics / Keep Screen Awake | **ON** (Wake Lock requests silently and only while game is in foreground) |
| Theme | **Dark Playful Party Neon** (Light mode available in Settings) |
