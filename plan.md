# Imposter — Party Game App Plan

A local **pass-and-play** social deduction party game for a group sharing **one device** (phone, tablet, or laptop). Ships with **three playable game modes**, each presented on a Mode Selection screen **with its own description and "How to Play" rules guide**.

> **Implementation Status (updated):** Phases 1–6 are **implemented and building cleanly** (`npm run validate`, `npm run typecheck` (`tsc --noEmit`), and `npm run build` including PWA service-worker/manifest generation all pass). Phase 7 automated test expansion is **in progress** (Vitest + Testing Library setup and initial unit tests are in place; full reducer/store/RTL suites and README remain). Sections below describe both the original design and the **as-built behavior**; where implementation details differ from the initial sketch, the **As-Built** notes and [§15 Implementation Status & As-Built Changelog](#15-implementation-status--as-built-changelog) are authoritative.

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
15. [Implementation Status & As-Built Changelog](#15-implementation-status--as-built-changelog)

---

## 1. Confirmed Decisions

| Decision Area | Choice |
|---|---|
| **Game Modes** | All 3 modes, playable, each shown **along with a description**:<br>1. **Secret Word Imposter** (classic)<br>2. **Undercover** (similar-word variant)<br>3. **Space Sabotage** (Among Us-style, adapted to turn-based pass-and-play) |
| **Platform & Multiplayer** | **Local Pass & Play** — one shared device in the same room; 100% offline-capable after first load |
| **Tech Stack** | **React 18.3 + TypeScript 5.7 + Node** — Vite 6 + React 18.3 + TypeScript (strict) + Tailwind CSS v4 + Zustand v5 frontend; Node.js for pack/icon scripts and a zero-dependency production static server (`server/index.mjs`) (pure reducers keep game logic portable to a future Socket.io server without rewriting) |
| **Storage** | **Browser Storage + PWA** — `localStorage` for settings, custom packs, roster, scores, and active-round autosave; installable Progressive Web App (offline service worker) |
| **MVP Features** | Built-in + Custom Word Packs; Timer & Voting Flow; Multi-Round Scoring; Multiple Imposters & Hints |
| **Visual Style** | **Playful Party Neon** — bold neon accents on dark surfaces, rounded cards, confetti & role-reveal animations, big touch-friendly buttons, distinct accent color per mode |

> **Naming note:** Use the original name **"Space Sabotage"** in the UI for the Among Us-style mode (with a tagline like *"The Imposter classic — tasks, sabotage & emergency meetings"*). This avoids trademark issues while making the inspiration clear in its description.

> **Environment note (as-built):** Node **v22.24.0** is installed locally under `~/.local/node` with `node`, `npm`, and `npx` symlinked into `~/.local/bin` (added to `PATH` via `~/.zshrc`). Non-interactive shells should prefix commands with `export PATH="$HOME/.local/bin:$PATH"`. Navigation is **state-based inside `src/App.tsx`** (no `react-router-dom`, no URL routes during private phases).

---

## 2. Game Modes & In-App Descriptions

### 2.1 Mode Selection Screen Layout
The home screen presents **3 large Mode Cards**. Each card contains:
- Mode icon / illustration + mode-specific neon accent color
- Mode name + short tagline
- Player count badge (e.g., `3–16 players`), round length estimate (`~5 min`), and difficulty/vibe tag (`Party Classic`, `Mind Games`, `Strategy`)
- 2–3 sentence **description** (exact copy below)
- Primary button: **Play**
- Secondary button: **How to Play** (opens `RulesModal` with numbered rules, an example round (`exampleRound`), win conditions, scoring table (`scoringTable`), and tips — no "Don't show again" preference toggle in v1)

**As-built Home & Header layout:**
- **Home (`HomeView`):** Hero header with offline badges → **Resume Game / Round Results Ready** card when a saved session exists (buttons: **Resume Game** / **View Results**, **Scoreboard** when `completedRounds > 0`, and **Discard** guarded by `window.confirm`) → 3 `ModeCard`s in a responsive 1/3-column grid → bottom action buttons **Word Packs**, **Settings**, **Rules & Scoring**. On reload the app always lands on Home with this neutral resume card (never directly on a revealed role).
- **In-game sticky header (`App.tsx`):** Mode icon + name (tap to return to Home; session autosaves) on the left; **Rules** (opens `RulesModal`), **Scores** (opens `ScoreboardPanel` modal when `completedRounds > 0`, with **End Session & Show Podium** and **End & Discard Session** actions), and a **Home** icon button on the right.

---

### 2.2 Mode 1: Secret Word Imposter

**Card Metadata**
- **Accent color:** Electric Violet (`#A855F7`)
- **Tagline:** *"One of you doesn't know the word. Blend in or get caught."*
- **Badge:** `3–16 players` · `~5 min/round` · `Party Classic`
- **Short Description (on card):**
  > Everyone gets the same secret word — except the Imposter(s). Take turns giving a one-word clue, spot who's faking it, and vote them out. If the Imposter survives the vote, they can steal the win by guessing the secret word!

**Full Rules ("How to Play" Modal)**
1. **Setup:** Add 3–16 players, choose 1–3 Imposters (clamped by `getMaxImposters`), pick word packs, and optionally enable an Imposter Hint.
2. **Secret Reveal:** Pass the device around. Each player holds the button to privately reveal either the **Secret Word** (plus hint, depending on `hintLevel`) or **"You are the IMPOSTER"** (plus fellow imposters' names when `impostersKnowEachOther` is ON).
3. **Clue Round:** Players take turns in a fixed order giving **one clue word** about the secret word (no rhyming with the word, no saying the word itself). The app highlights whose turn it is (`TurnOrderTracker`) and rotates the starting speaker each clue round.
4. **Discussion:** Start the discussion timer (`discussionSeconds` default **90s**, Setup presets 45/60/90/120s). Debate whose clue sounded suspicious. (Per-player clue soft timer is **not implemented** in v1.)
5. **Vote:** Vote to eliminate a suspect (**Secret Ballot** pass-and-play default, or **Open Vote**; switchable in Setup and during discussion).
   - **All Imposters caught (`impCount === 0`):** The last caught Imposter gets **one final guess** at the secret word (`finalGuesserId` = last caught imposter). Correct → Imposters win (`final-guess-correct`); wrong/no guess → **Civilians win** (`imposter-caught`).
   - **Parity (`impCount >= civCount` while `impCount > 0`):** Imposters immediately win (`imposters-majority` — *"Imposters outnumber the remaining civilians!"*), checked before wrong-vote/final-guess handling on `CONTINUE_AFTER_ELIMINATION`.
   - **Civilian voted out with 1 Imposter still alive and not at parity:** `wrongVoteRule` applies — `'final-guess'` (default, *Final Guess Chance*) gives the hidden Imposter a blind final guess (`goToFinalGuess(state, null)` → `finalGuesserId = null` so identity is never revealed on screen); `'imposter-wins'` (*Win on Wrong Vote*) immediately ends the game for the Imposters (`wrong-vote-imposter-wins`).
   - **Civilian voted out with 2–3 Imposters still hidden and not at parity:** Proceeds to the next clue round with surviving players and rotated order (`startNextClueRound`).
   - **Skip / No Elimination (`vote-result` resolution is `skip` or `none`):** `RESOLVE_VOTE_RESULT` skips elimination entirely and goes straight to `startNextClueRound` (`clues` phase, rotated order, `currentSpeakerIndex: 0`) — no `elimination-reveal` screen. On `'revote'`, `RESOLVE_VOTE_RESULT` calls `startVotingRound(state, true, res.candidateIds)` (back to `'voting'` with `isRevote: true` and `revoteCandidateIds` set). Only `res.type === 'eliminate'` transitions to `'elimination-reveal'`.
   - **`confirmEjects`** (default **ON** in Secret Word, Setup label *"Reveal role when voted out"*) controls two UI behaviors in `SecretWordPlayView`: (a) whether `elimination-reveal` announces *"They WERE the Imposter! 🎉"* / *"They were a CIVILIAN 😱"* or instead says *"Their role stays secret."*, and (b) whether `FinalGuessPanel` receives `guesserName` (player's name when ON, `null` — generic unnamed guessing prompt — when OFF). Internally `finalGuesserId` is still recorded on state for scoring in both cases.
6. **Multiple Imposters:** If playing with 2–3 Imposters, civilians must catch **all** Imposters (subject to parity and wrong-vote rules above). Option *"Imposters know each other"* (`impostersKnowEachOther`, default **OFF**) shows partner names on reveal.
7. **Imposter Hints (`hintLevel`):** `'none'`, `'category'` (default — category/pack hint), or `'category-first-letter'` (category + first letter of the secret word). Related-hint-word strings per word were **not** added (nice-to-have deferred).

**Scoring (as implemented in `src/engine/scoring.ts`)**
- Civilians win: **+2 pts** to **every civilian** (including previously eliminated civilians); **+1 bonus pt** to each civilian whose ID appears in `lastVotes` voting for an Imposter on the decisive ballot (currently applied from `lastVotes` regardless of Secret vs Open voting mode).
- Imposters win (parity, wrong-vote rule, or survived vote): **+3 pts** per Imposter.
- Correct final guess (`reasonCode === 'final-guess-correct'` **and** `finalGuesserId` is non-null): **+4 pts** to `finalGuesserId` and **+3 pts** to any other Imposters. *(As-built edge case: when `finalGuesserId` is `null` on a hidden-identity wrong-vote guess, a correct guess awards +3 to each Imposter rather than the +4 guesser bonus.)*

---

### 2.3 Mode 2: Undercover

**Card Metadata**
- **Accent color:** Cyber Cyan (`#22D3EE`)
- **Tagline:** *"Similar words. Different meanings. Trust no one's clue."*
- **Badge:** `4–16 players` · `~8 min/round` · `Mind Games`
- **Short Description (on card):**
  > Civilians all get Word A (like *Coffee*), while the Undercover gets a sneaky look-alike word (like *Tea*). Describe your word without saying it, read the room, and vote to eliminate players one by one. If the Undercover survives, they can still guess your word to steal the game!

**Full Rules ("How to Play" Modal)**
1. **Setup:** 4–16 players, 1–2 Undercover agents (`getMaxImposters`: max 1 at 4 players, max 2 at ≥5 players). Pair selection combines active pair categories (`disabledPairCategories` toggles, including `'Custom'`) and a Setup **Difficulty filter** (`all` / `easy` / `medium` / `tricky`, default `all`; `filterPairs` falls back to the full active pool if a difficulty bucket is empty, while Setup's Start button is disabled/validated against the filtered eligible count). Each pair has a closely related **Civilian Word** and **Undercover Word**.
2. **Secret Reveal:** Pass the device; each player privately sees **their `assignedWord` only** — never labeled "civilian" or "undercover" (`partnerIds` is set on state but never rendered on Undercover reveal).
3. **Describe:** Phase `'describe'` in turn order, each living player gives a short spoken description (cannot say the word or a direct translation), then phase `'discussion'` with `TimerRing` (default **90s**). Turn order rotates each round via `describeRoundNumber`.
4. **Vote & Eliminate:** Phases `'voting'` → `'vote-result'` → `'elimination-reveal'`. Eliminated player's **word only** is revealed (*"word was 'Tea'"*) — who held which word is not labeled as Civilian vs Undercover.
5. **Undercover's Last Chance (`lastGuessEnabled`, default ON):** When an Undercover is eliminated (`ucCount === 0` after elimination) and `lastGuessEnabled` is ON, the game enters `'last-guess'` at `civilianWord` with `finalGuesserId` set to `lastEliminatedId`. Correct (`undercover-last-guess-correct`) → Undercover steals the win; wrong → **Civilians win** (`undercover-caught`). If `lastGuessEnabled` is OFF, Civilians win immediately (`undercover-caught`).
6. **Continue:** If no win condition is met on `CONTINUE_AFTER_ELIMINATION`, a new `'describe'` round starts with remaining living players and rotated `turnOrder`.
7. **Undercover Win by Parity (as implemented):** Parity triggers when **alive Undercovers ≥ alive Civilians (`ucCount >= civCount`)** (i.e., 1 Undercover needs ≤1 civilian alive = 2 players remaining; 2 Undercovers reach parity at ≤2 civilians alive = ≤4 players remaining). `UndercoverConfig` has **no separate numeric parity-threshold slider** in v1.

**Scoring (as implemented in `src/engine/scoring.ts`)**
- Civilians win: **+2 pts** per **living** civilian (`p.role === 'civilian' && p.isAlive`; eliminated civilians get 0) + **1 bonus pt** if they voted for an Undercover in `lastVotes` (applied from `lastVotes` in both Secret and Open voting modes).
- Undercover steals win via correct last guess (`reasonCode === 'undercover-last-guess-correct'` and `finalGuesserId` non-null): **+5 pts** to `finalGuesserId`, **+4 pts** to every other ID in `undercoverIds` (including previously eliminated partner UCs).
- Undercover wins without a correct last guess (i.e., `undercover-parity`): for every ID in `undercoverIds`, **+4 pts** if that player `isAlive` or `reasonCode === 'undercover-parity'` (eliminated partner UCs also receive +4 on parity wins). Wrong last guess produces `outcome.winner === 'civilians'` (`undercover-caught`), so living civilians score +2 (+1 vote bonus) and Undercovers score 0.

---

### 2.4 Mode 3: Space Sabotage (Among Us-Style, Turn-Based Pass & Play)

Adapted specifically for **one shared device**: simultaneous map movement isn't possible on one screen, so gameplay runs in **secret turn-based Action Phases** on the device, followed by social **Meetings, Discussion, and Voting**.

**Card Metadata**
- **Accent color:** Solar Orange / Crimson (`#FB923C` → `#F43F5E`)
- **Tagline:** *"Finish tasks or cause chaos. Just don't get caught."*
- **Badge:** `4–12 players` · `~10 min/round` · `Strategy`
- **Short Description (on card):**
  > Inspired by Among Us, built for one shared screen. Crewmates secretly complete fun mini-game tasks on the device to fill the Task Bar, while Imposters fake tasks, sabotage the ship, and secretly eliminate Crewmates. Discuss, vote, and eject the Imposters before it's too late!

**Full Rules ("How to Play" Modal)** *(reflects as-built `src/engine/sabotage/reducer.ts` + `SabotagePlayView.tsx`)*
1. **Setup & Roles:** Add 4–12 players. Choose 1–2 Imposters (`getMaxImposters`: max 1 below 7 players, max 2 at ≥7 players). Roles are **Crewmate** or **Imposter** (everyone sees their role during private reveal; Imposters see fellow imposters' names when `impostersKnowEachOther` is ON, default ON). `tasksPerTurn` is configurable 1–3 (default **2**); `totalTaskGoal = startingCrewCount × tasksPerTurn × 3` (e.g., 4 crew × 2 × 3 = **24 units**).
2. **Private Action Phase (Pass & Play Loop):** `actionQueue` is built from living players (`buildTurnOrder(state.players, 0)` — ghosts never enter). Each living player takes a turn through `'action-shield'` → `'action-turn'`:
   - Neutral shield screen: *"Pass to [Player Name]"* → **Hold to enter turn** (`HoldButton` 500ms) protected by `usePrivacyGuard` (auto relocks on app switch / window blur).
   - **Crewmate's turn (`CHOOSE_TASKS`, `FIX_SABOTAGE`, `CALL_EMERGENCY_MEETING`):**
     - **Do Tasks:** Plays `tasksPerTurn` mini-games (`'minigame'` phase). Each real task completion (`TASK_COMPLETED`) adds **1 unit** to `taskProgressUnits` (capped at `totalTaskGoal`) and increments `player.tasksCompleted`. Turn ends after `tasksPerTurn` tasks. If `taskProgressUnits >= totalTaskGoal` → immediate **Crewmates win** (`task-bar-complete`).
     - **Fix Sabotage (`FIX_SABOTAGE`):** Available when `activeSabotage !== null`. Clears the crisis immediately (`activeSabotage: null`) and **consumes the crewmate's entire turn** (`endActorTurn`).
     - **Call Emergency Meeting (`CALL_EMERGENCY_MEETING`):** Living **Crewmates only**, once per player per game (`emergencyUsed`). Ends action turns immediately and goes to `'report'`.
   - **Imposter's turn (`CHOOSE_FAKE_TASK`, `ELIMINATE_TARGET`, `TRIGGER_SABOTAGE`):**
     - **Fake Task:** Plays mini-games (`isFakeTask: true`), gives **0** crew units, consumes the turn normally.
     - **Eliminate (`ELIMINATE_TARGET`):** Secretly eliminates **1 living non-imposter player** (`role === 'imposter'` targets — including fellow imposters and self — are **always blocked**, independent of `impostersKnowEachOther`). Limited by shared `killUsedThisPhase` (**max 1 kill per Action Phase across all imposters**) and `killCooldownPhases` (default **0** = no extra cooldown between phases; enforced via `roundNumber - lastKillRound > killCooldownPhases`). Parity is checked immediately after a kill.
     - **Sabotage (`TRIGGER_SABOTAGE`):** Blocked while `activeSabotage !== null` and during `sabotageCooldownPhases` (**default 1** phase between sabotages, tracked by `lastSabotageRound`). Ends the imposter's turn. Three crisis types (`SabotageCrisis = { type, endsAt? }` — single active crisis, no multi-fix counter):
       - *Reactor Meltdown (`reactor`):* Sets `endsAt = nowMs + reactorSeconds * 1000` (default **60s**). Checked by `CHECK_TIMERS { nowMs }` in **every phase except `reveal` and `round-over`** (`SabotagePlayView` runs a timer interval dispatching `CHECK_TIMERS`). It **keeps ticking through report, discussion, voting, Skip votes, and other players' turns**, and is **not** cleared by voting. Only a crewmate spending a turn on `FIX_SABOTAGE` stops it. Reaching zero → **Imposters win** (`reactor-meltdown`).
       - *Lights Out (`lights-out`):* Halves the discussion timer for that meeting; wears off after vote resolution (`RESOLVE_VOTE_RESULT`).
       - *Comms Scramble (`comms-scramble`):* Hides/scrambles Crew Task Bar progress (`TaskBar` scrambled display); wears off after vote resolution (`RESOLVE_VOTE_RESULT`).
   - Turn ends via `endActorTurn` on a neutral pass screen before the next player's `'action-shield'`. `END_TURN_EARLY` is also supported by the reducer.
3. **Report (`report`):** After all living players finish their turns (or a crewmate calls an emergency meeting), shows **"Body Reported!"** (players with `!isAlive && eliminatedRound === round.roundNumber` listed as eliminated this phase — Ghosts can watch/talk but never vote or act) or *No bodies found*. `START_DISCUSSION` → `'discussion'`.
4. **Discussion (`discussion`):** Timed debate (`discussionSeconds` default **120s**, halved while Lights Out is active; `+30s`, Pause, Reset via `TimerRing`). `START_VOTING` → `'voting'`.
5. **Voting & Ejection:**
   - Secret Ballot or Open Vote (`votingMode` switchable in-game via `setVotingMode`); **Skip Vote** competes as target `'skip'`. Living players only vote (`votingVoterIds` excludes ghosts). Self-vote disallowed.
   - **Vote rule:** `voteRule: 'plurality'` (default) or `'majority'` (strict `> votingVoterIds.length / 2`); `tieRule: 'revote'` (default — 1 revote among tied players, Skip still votable, then No Elimination) or `'none'`.
   - Phases: `'voting'` → `'vote-result'` (`VoteResultPanel` tally bars) → `RESOLVE_VOTE_RESULT` → revote / next action phase (skip/none) / `'eject-result'` → `CONTINUE_AFTER_EJECTION` → win check or `startNewActionPhase` (increments `roundNumber`, resets `killUsedThisPhase`).
   - **Confirm Ejects toggle** (`confirmEjects`, default **OFF** in Space Sabotage): when ON, `eject-result` reveals whether the ejected player was an Imposter; when OFF, only says they were ejected.
6. **Win Conditions (as implemented):**
   - **Crewmates win** when all Imposters are ejected (`all-imposters-ejected`, checked on `CONTINUE_AFTER_EJECTION`) OR **Crew Task Bar reaches 100%** (`task-bar-complete`, checked immediately on `TASK_COMPLETED` — instant clutch win even if a Reactor is currently ticking).
   - **Imposters win** when living Imposters **equal or outnumber** living Crewmates (`imposter-parity`, checked immediately after a kill in `ELIMINATE_TARGET` and on `CONTINUE_AFTER_EJECTION`) OR **Reactor Meltdown hits zero** (`reactor-meltdown`, via `CHECK_TIMERS`).

**Scoring (as implemented in `computeSabotageScores`)**
- Crewmates win: **+2 pts** to **every Crewmate** (`role === 'crewmate'`, **including eliminated Ghosts**), **+1 bonus pt** if that player's personal `tasksCompleted >= 2` (so +3 for crew who completed ≥2 real tasks themselves; imposters and their fake tasks give 0).
- Imposters win: **+3 pts** to every ID in `imposterIds` (all originally assigned Imposters, even if previously ejected), **+1 bonus pt** if the final task ratio `taskProgressUnits / totalTaskGoal < 0.5` (so **+4** when Crew tasks stayed under 50%).

**5 Offline Task Mini-Games (Crew & Fake Tasks share these)**
Each is touch-friendly, 10–25 seconds long, and awards task progress on completion:

| Mini-Game | How to Play | Difficulty / Duration |
|---|---|---|
| **Wire Connect** | Drag/tap to match colored wires on the left to matching colors on the right (4 wires) | ~10s |
| **Pattern Sequence** | Watch 4–6 tiles flash in order, then repeat the sequence (Simon-style) | ~15s |
| **Hold & Release** | Press and hold a button to fill a gauge into a green target zone, then release (refill on overshoot) | ~8s |
| **Quick Sort** | Tap numbers or shapes in ascending order (1 → 8) before a soft bonus timer runs out (no elimination on fail, just retry) | ~12s |
| **Symbol Match** | Find and tap all matching symbols on a 4×4 grid that match a target symbol | ~12s |

> **Anti-stuck safety (as-built):** `MiniGameHost` runs a **45-second auto-complete timer** (`setTimeout(..., 45_000)`) that calls the normal `onComplete` callback (full completion for that mini-game — there is **no separate "Half Credit" penalty button** in the UI), so nobody can get stuck. Game selection in `MiniGameHost` is deterministic per task (`(taskNumber - 1 + actorName.length) % GAMES.length`), so re-renders never swap the active mini-game. `END_TURN_EARLY` also exists in the reducer.

**Scoring (defaults, configurable)**
- Crewmates win: **+2 pts** to every Crewmate (including Ghosts); **+1 bonus pt** to Crewmates who personally completed **2+ tasks**.
- Imposters win: **+3 pts** per Imposter; **+1 bonus pt** per Imposter if Crew Task Bar was below 50%.

---

## 3. Core MVP Features

### 3.1 Built-in + Custom Word Packs
- **Built-in Word Packs (Secret Word):** **8 packs × 60 words = 480 unique words** (`food`, `places`, `movies`, `animals`, `objects`, `sports`, `music`, `professions` — see §9). Fields: `id`, `name`, `icon`, `accent`, `description`, `isCustom: false`, `words` (no `18+` tag filter in v1).
- **Built-in Word Pairs (Undercover):** **252 curated pairs** (`undercover-pairs.json`) with `id`, `category`, `difficulty` (`easy` / `medium` / `tricky`), `civilianWord`, `undercoverWord`.
- **Custom Pack Manager (`PacksManagerView` + `usePacksStore`):**
  - **Word packs tab:** Toggle built-in packs (`disabledPackIds`, with All/None buttons); create, edit, and delete custom packs in a modal (`addCustomPack`, `updateCustomPack`, `deleteCustomPack`). Words can be pasted newline-, comma-, or semicolon-separated; `sanitizeWords` trims, collapses internal whitespace, and dedupes case/accent-insensitively via `normalizeWord`, and rejects packs with <1 valid word or empty names. Custom packs also have a toggle row to enable/disable them.
  - **Undercover pairs tab:** Toggle pair categories (`disabledPairCategories`, All/None buttons). Add custom pairs with `civilianWord`, `undercoverWord`, and `difficulty` (`easy`/`medium`/`tricky`) — custom pair `category` is fixed to `'Custom'` (no custom category text field). Rejects empty words, identical normalized words, and duplicate custom pairs; custom pairs can be deleted individually.
  - **Pool validation:** SetupView disables/blocks Start with a clear error when active word count is 0 (Secret Word) or active pairs matching the difficulty filter is 0 (Undercover), and `startSession` catches pool errors and returns `{ ok: false, error }`.
  - **Import / Export JSON:**
    - Export format: `{ "version": 1, "packs": [{ "name", "words" }], "pairs": [{ "civilianWord", "undercoverWord", "difficulty" }] }` (pretty-printed JSON). Import also accepts a bare array of packs.
    - `importCustomData(jsonText)` validates **everything up front** (parse errors, array shape, string fields, non-empty sanitized words, distinct pair words) and applies atomically only if the whole payload is valid, returning `{ ok, error?, packsAdded, pairsAdded }`.
    - UI provides **Export / Download JSON** (downloads `imposter-custom-packs.json` via Blob/anchor), **Preview Export JSON** (fills a readonly textarea), **Copy JSON** (`navigator.clipboard` when available), and a **paste-JSON textarea + Import button** with status/alert feedback. *(There is no `<input type="file">` picker — paste text or open the downloaded file's contents.)*
  - **Persistence:** `usePacksStore` persists to **`imposter.packs.v1`** (Zustand `persist`, `version: 1`) storing `customPacks`, `customPairs`, `disabledPackIds`, `disabledPairCategories`.
  - **No-repeat word tracking:** Tracked per session on `SessionData` as `usedWordKeys` (keys formatted `` `${packId}::${normalizeWord(word)}` `` via `wordKey`) and `usedPairIds`. `pickNextWord(packs, usedKeys, seed)` and `pickNextPair(pairs, usedPairIds, difficulty, seed)` pick only unused entries until the pool is exhausted, then automatically recycle and return `recycled: true` (starting a fresh session resets used lists; there is no separate "Reset used words" button in the Packs UI).

### 3.2 Timer & Voting Flow
- **Configurable Timers:**
  - Discussion timer presets in `SetupView`: **45s, 60s, 90s, 120s** (defaults: Secret Word 90s, Undercover 90s, Space Sabotage 120s). *(An "Off" preset is not exposed in Setup — `discussionSeconds === 0` falls back to 90 on Start — and custom minute/second inputs are not in the UI; per-round duration is stored on the mode's `config.discussionSeconds`.)*
  - Per-player clue/description soft timer: **not implemented** in v1.
  - Space Sabotage discussion timer (halved during Lights Out) + Reactor Meltdown wall-clock countdown (`reactorSeconds` default 60, `CHECK_TIMERS` win check).
- **Timer UX (`useWallClockTimer` + `TimerRing` + `DiscussionPanel`):**
  - SVG circular progress ring + `M:SS` numeric readout (`formatTimer`) and status (`Running` / `Paused` / `Time up!`).
  - Controls in `TimerRing`: **Start / Pause / Restart**, **+30s** (`addSeconds(30)` — there is no separate +15s button), **Reset**. `DiscussionPanel` adds **Start Voting** (`onStartVoting`); the voting-mode switch lives on `BallotScreen` before votes are cast. Space Sabotage lights-out adjusts the timer duration via props.
  - Audio ticks in final 10 seconds (`playSound('tick')`) and time-up sound (`playSound('timeup')`) via Web Audio API (`src/utils/sound.ts`, respects Sound toggle).
  - Haptic pulse on time-up (`navigator.vibrate([120, 60, 120])` via `vibrate` in `src/utils/haptics.ts`, respects Haptics toggle).
  - **Wall-clock based:** `endAtRef = Date.now() + remainingMs` with `setInterval` (default 200ms) computing `Math.max(0, endAtRef - Date.now())`, so background-tab throttling never drifts remaining time; `remainingMsRef` preserves partial seconds on pause.
- **Voting Modes (`VotingMode = 'secret' | 'open'`):**
  1. **Secret Ballot (Pass & Play — default, `'secret'`):** `BallotScreen` shows a neutral pass card per voter in `votingVoterIds` order; voter privately picks a living non-self target (or **Skip**) and confirms via `HoldButton` (`holdMs = 400`); dispatches `CAST_VOTE` (`applyCastVote` in `src/engine/ballot.ts`) and advances `currentVoterIndex`. Prior votes are never shown to subsequent voters. Final tally appears only after the last vote moves phase to `'vote-result'`.
  2. **Open Vote (Show of Hands — `'open'`):** `BallotScreen` collects each voter's choice and submits all remaining votes together via `SUBMIT_VOTES` (`applySubmitVotes`), which requires exactly one valid vote per remaining voter (no missing, duplicate, self, or non-candidate votes). Faster for large groups.
  - Voting mode can be switched in Setup and **during the `'voting'` phase before casting** via `BallotScreen` (`Switch to Open Group Vote instead` on the secret pass shield, `Use Secret Ballot` in the open ballot header → `useSessionStore.setVotingMode`). The store method itself guards only against `phase === 'round-over'` and patches `config.votingMode` for any mode.
- **Vote Resolution (`src/engine/voting.ts` + `src/engine/ballot.ts`):**
  - `Vote = { voterId: string; targetId: string }` (exported from `voting.ts`; `'skip'` is a target string). `tallyVotes(votes)` returns `{ [targetId]: count }` and `VoteResultPanel` renders horizontal bars + winner/skip/revote/none headline.
  - **Who Voted for Whom (`voteReveal: VoteRevealMode` = `'hidden' | 'tap' | 'auto'`, default `'tap'`):**
    - Configurable in `SetupView` → **Timers & Voting → Who Voted for Whom** (`SegmentedControl` `ariaLabel="Vote Reveal"`: Keep Secret / Tap to Reveal / Auto-Show) for all 3 modes; passed via `secretWordConfig`/`undercoverConfig`/`sabotageConfig` and preserved across `nextRound`.
    - Rendered by `src/components/VoteBreakdown.tsx` (`data-testid="vote-breakdown"`, toggle `data-testid="vote-breakdown-toggle"`, rows `data-testid="vote-breakdown-row"` with `data-voter-id`/`data-target-id` and accessible `aria-label` `"<voter> voted for <target>"` or `"<voter> voted to Skip"`). `'hidden'` renders nothing; `'tap'` starts collapsed behind `'Reveal Who Voted for Whom'`; `'auto'` starts expanded. Optional `mode` defaults to `'tap'` when `undefined` (older persisted sessions).
    - **Privacy:** Mounted ONLY on `'vote-result'` (`VoteResultPanel`), `'elimination-reveal'` (SW/UC), `'eject-result'` (SS), and Round History on `ResultsView` — **never** while `phase === 'voting'`. Shows only voter and target names/avatars (plus Skip), never roles or secret words, so `confirmEjects: false` and Undercover word-only rules are unaffected.
    - **Revotes & history:** `ballotHistory?: Vote[][]` on each round state accumulates every completed ballot in the current voting round (`CAST_VOTE` last vote and `SUBMIT_VOTES` append `res.votes`; revote entry keeps `ballotHistory`, fresh voting/clue/describe/action phase resets it to `[]`). `collectBallots` in `src/engine/ballot.ts` returns `ballotHistory` (or `[votes]` fallback for old saved states). When a revote occurred, the breakdown lists `'Initial Vote'` and `'Revote'` sections. Round history stores `ballots` and a `players` (`{id, name, avatar}`) snapshot on `RoundHistoryItem` so names still resolve after roster edits/removals.
  - `resolveVote(votes, eligibleVoterIds, { rule, tieRule, isRevote })` → `VoteResolution`: `{ type: 'eliminate', targetId } | { type: 'skip' } | { type: 'revote', candidateIds } | { type: 'none', reason }`.
  - Rules: `'plurality'` (unique highest count wins, `'skip'` competes as a candidate) or `'majority'` (strict `> eligibleVoterIds.length / 2`, otherwise `{ type: 'none', reason: 'no-majority' }`).
  - Tie handling (`tieRule`): `'revote'` (default in `SetupView` and `DEFAULT_*_CONFIG`) triggers **one** revote restricted to tied players (`candidateIds` excludes `'skip'`, though Skip is still votable on revote via `isTargetAllowed`). If the revote ties, or `tieRule === 'none'`, result is `{ type: 'none', reason: 'tie' }`. Empty votes resolve to `{ type: 'none', reason: 'no-majority' }`.
- **Imposter / Undercover Final Guess Flow (`FinalGuessPanel` + `wordMatch.ts`):**
  - Private entry shield (`HoldButton` — labeled with the guesser's name when `guesserName` is known, or generic *"Guessing player: hold to enter"* when `finalGuesserId` is `null` so a hidden Imposter never has to identify themselves), then text input (`autoComplete="off"`, `autoCorrect="off"`) and submit button (`data-testid="submit-final-guess"`).
  - **Fuzzy match helper (`evaluateGuess(guess, target)` in `src/engine/wordMatch.ts`):** `normalizeWord` strips accents (`NFD` + combining-mark strip), lowercases, and normalizes runs of non-alphanumeric characters to single spaces. Returns `'exact'` (normalized equal), `'wrong'` (empty guess or distance above threshold), or `'close'` when either it's a plural-only mismatch (`s` / `es` suffix added or removed) OR Levenshtein distance is within `threshold = t.length <= 8 ? 1 : 2` (written as `t.length <= 4 ? 1 : t.length <= 8 ? 1 : 2` in code — the `≤ 4` branch is redundant, so effectively `≤ 1` for target normalized length `≤ 8` and `≤ 2` for target length `> 8`). The plural check runs before Levenshtein. `'exact'` submits `isCorrect: true` directly; `'close'` shows a game-master confirmation prompt revealing the real secret word beside the guess with buttons calling `onSubmit(guess, true)` (count it) or `onSubmit(guess, false)` (don't count it), plus a back/cancel option. `onSubmit` dispatches **`SUBMIT_FINAL_GUESS { guess, isCorrect? }`** in Secret Word and **`SUBMIT_LAST_GUESS { guess, isCorrect? }`** in Undercover (if `isCorrect` is omitted, both reducers fall back to `match === 'exact'`).

### 3.3 Multi-Round Scoring
- **Session Roster:** `RosterPlayer { id, name, avatar, color }` — add/rename/remove players with emoji avatar picker and neon colors (`AVATAR_EMOJIS` 16 emojis, `AVATAR_COLORS` 8 hex colors in `src/engine/roster.ts`). Saved roster persists inside `useSessionStore` (`savedRoster`, default `['Alex', 'Sam', 'Maya', 'Leo']`) under `imposter.session.v1` (no separate `imposter.roster.v1` key). IDs are generated in `createRosterPlayer` (`p-${Date.now().toString(36)}-...`, and `uid()` in `src/utils/id.ts` — timestamp + random base36 suffix rather than `crypto.randomUUID()`).
- **Starting Player Rotation:** `SessionData.startingCursor` starts at `0` and increments by `1` on every `nextRound` (`nextCursor = s.startingCursor + 1`), passed into `buildTurnOrder(players, cursor)` so the first speaker/describe order rotates deterministically across rounds. Clue/describe sub-rounds within a single game also advance cursor via `clueRoundNumber` / `describeRoundNumber`. (No randomize-first-player toggle in Setup.)
- **Live Session Scoreboard (`ScoreboardPanel` + `ResultsView`):**
  - Accessible via the in-game header **Scores** modal (shown when `completedRounds > 0`) and always shown on `ResultsView`; displays total points, `completedRounds` ("N rounds done"), and `lastRoundPoints` deltas (when `round.phase === 'round-over'`). Note `ScoreboardPanel` itself shows totals/deltas/round count while the **round history log renders on `ResultsView`**.
  - **Idempotent scoring:** `applyRoundAction` in `useSessionStore` computes `computeRoundScores(nextRound)` once when `nextRound.phase === 'round-over'` and `roundId` is not yet in `session.scoredRoundIds`, adding to `scores`, setting `lastRoundPoints`, incrementing `completedRounds`, appending to `history`, and recording `roundId` in `scoredRoundIds`. Extra dispatches or re-renders at `round-over` never double-count points.
- **Multi-Round Flow (`ResultsView` + `PodiumView`):**
  - **Next Round** (`nextRound(packs, pairs, rosterOverride?, seed?)`): requires `round.phase === 'round-over'`, reshuffles roles, picks an unused word/pair, increments `roundNumber` (`completedRounds + 1`) and `startingCursor`, reuses the previous round's `config`, and preserves accumulated `scores` (new players start at 0). Resets `lastRoundPoints` to 0 for active roster.
  - **Edit Players** (`ResultsView` modal with `PlayerRosterEditor`): allows adding/removing/renaming players **between rounds** and calls `nextRound` with `rosterOverride` (`Save & Start Next Round`). Players removed from `session.players` keep their historical `scores` entries and `history` items.
  - **Final Podium** (`PodiumView`): 1st/2nd/3rd stepped podium cards (sorted by points desc, tie-broken by name `localeCompare`), `fireCelebration(reduceMotion)` confetti on mount, full standings list, **Play Again** button (`onRematch` → navigates to **Setup** for the same mode so starting creates a fresh session with reset scores) and **Back to Home** (`clearSession()` + Home). The in-game Scores modal also has **End Session & Show Podium** and **End & Discard Session** (`clearSession`).
  - **Results → Home:** Clears the active session (`clearSession()` then Home) — returning Home mid-round from the header keeps the session saved for Resume.
- **Game History Log (`SessionData.history`):** Array of `RoundHistoryItem { roundId, roundNumber (session round index), mode, summary, winnerLabel, pointsAwarded }` where `summary` includes the secret word(s) / task progress and imposter names (Secret Word, Space Sabotage) or civilian/undercover words (Undercover). Rendered on `ResultsView` and persisted in `localStorage`.

### 3.4 Multiple Imposters & Hints
- **Imposter Count Selector:** Stepper in `SetupView` dynamically bounded by `getMaxImposters(mode, playerCount)` and clamped by `clampImposterCount` (also enforced in each mode's `create*Round`):
  - **Secret Word:** `max(1, min(3, floor((playerCount - 1) / 2)))` → 3–4 players: max 1; 5–6 players: max 2; 7–8 players: max 3 (capped at 3 for larger groups).
  - **Undercover:** `playerCount >= 5 ? 2 : 1` (4 players → max 1; 5–16 → max 2).
  - **Space Sabotage:** `playerCount >= 7 ? 2 : 1` (4–6 players → max 1; 7–12 → max 2 — note: this is a hard cap at 2 in the UI for Space Sabotage, not an override warning).
- **Imposter Hints (Secret Word `hintLevel`):** `'none'`, `'category'` (default), `'category-first-letter'`. Related Hint Word strings were deferred.
- **Know Fellow Imposters toggle (`impostersKnowEachOther`):**
  - Secret Word default **OFF**; Space Sabotage default **ON**. Controls whether `partnerIds` names are displayed on the private role reveal card.
  - Space Sabotage Eliminate picker **always excludes all imposters** (`target.role === 'imposter'` is rejected in the reducer regardless of this toggle) so imposters can never accidentally kill a partner or themselves.

---

## 4. Screen Map & Player Flows

```text
Home (Mode Selection + Mode Descriptions + How to Play + Resume Card when session exists)
  ├── [How to Play Modal] ── RulesModal (per-mode rules steps, example round, scoring table, tips)
  ├── [Word Packs Manager] ── Word Packs tab (built-in toggles + custom CRUD) / Undercover Pairs tab (category toggles + custom pairs) / Import-Export JSON
  ├── [Settings] ── Theme (Dark/Light), Reduce Motion, Sound FX, Haptics, Keep Screen Awake, Hold-to-Reveal Duration, Clear Session / Delete Custom Data / Reset Settings
  └── [Play on ModeCard] ── also "Resume Game" on Home's saved-session card → Screen { name: 'play' }
        └── Mode Setup Screen (SetupView)
              ├── Shared: PlayerRosterEditor (add/remove/rename/emoji), Imposter Stepper (bounded by getMaxImposters), Imposters Know Each Other toggle,
              │           Discussion Timer (45/60/90/120s), Voting Mode (Secret Ballot / Open Group Vote), Vote Rule (Most Votes / Strict Majority),
              │           Tie Rule (Revote Once / No Elimination)
              ├── Secret Word: Active Word Packs (chips/toggles, All/None), Hint Level (No Hint / Category / Category + 1st Letter), Wrong-Vote Rule, Confirm Ejects
              ├── Undercover: Active Pair Categories (All/None), Difficulty Filter (All/Easy/Medium/Tricky), Undercover Last Guess toggle (Confirm Ejects toggle is hidden for Undercover in SetupView: `{mode !== 'undercover' && ...}`)
              └── Space Sabotage: Tasks per Turn Stepper (1–3), Confirm Ejects toggle
                    └── Role Reveal Loop (RevealView: Pass → Hold to Reveal → Got it — Hide & Pass → ADVANCE_REVEAL → START_CLUES / START_DESCRIBE / BEGIN_ACTION_PHASE)
                          ├── Secret Word → clues (TurnOrderTracker + NEXT_SPEAKER / GO_TO_DISCUSSION) → discussion (DiscussionPanel)
                          │      └── voting (BallotScreen) → vote-result (VoteResultPanel) → [revote | skip/none → next clues | eliminate → elimination-reveal]
                          │           → CONTINUE_AFTER_ELIMINATION → [final-guess (FinalGuessPanel) | next clues | round-over (parity / wrong-vote-imposter-wins)]
                          ├── Undercover → describe (TurnOrderTracker + NEXT_SPEAKER / GO_TO_DISCUSSION) → discussion (DiscussionPanel)
                          │      └── voting → vote-result → [revote | skip/none → next describe | eliminate → elimination-reveal]
                          │           → CONTINUE_AFTER_ELIMINATION → [last-guess (FinalGuessPanel) | next describe | round-over (parity / undercover-caught)]
                          └── Space Sabotage → action-shield → action-turn → [minigame (MiniGameHost) | eliminate picker | sabotage picker]
                                 └── report ("Body Reported!" / "No bodies found" + CALL_EMERGENCY_MEETING) → discussion → voting → vote-result
                                        → [revote | skip/none → next action phase | eject-result → CONTINUE_AFTER_EJECTION → next action phase or round-over]
                                        (reactor CHECK_TIMERS runs across all non-reveal/non-round-over phases)
                                              └── round-over → ResultsView (rendered by App when phase === 'round-over'):
                                                     [Next Round] [Edit Players] [Final Podium → PodiumView] [Home (clears session)]
```

### Key Reusable Screens & Components (as-built paths)
- **`ModeCard.tsx`** — icon, accent border/glow, name, tagline, badges (player count, minutes, vibe tag), description, `Play` & `How to Play` CTAs.
- **`RulesModal.tsx`** — renders `MODES_CONTENT[mode]` (`src/data/modesContent.ts`: rules steps, `exampleRound`, `scoringTable`, win conditions, tips, accent color, icon). Used both on Home and from the in-game header Rules button.
- **`ui.tsx`** (single primitives file, rather than a `ui/` folder) — `Button` (`variant`: primary/secondary/outline/ghost/danger/elevated, `size`, `accent`, `fullWidth`), `Card`, `Badge`, `Modal`, `Toggle`, `SegmentedControl` (generic over `string | number`), `Stepper`, `FieldLabel`, `inputClass`, `getContrastText`. (No separate `Sheet` primitive — `Modal` is used for sheets/dialogs.)
- **`PlayerRosterEditor.tsx`** — add player input (Enter shortcut), avatar emoji picker, inline rename, remove button, min/max player guard per mode.
- **`HoldButton.tsx` + `HoldToRevealCard.tsx`** — `HoldButton` fills over `holdMs` (default 700ms; `holdSeconds * 1000` in `HoldToRevealCard`, 400ms in secret ballot, 500ms in Sabotage shields), cancels hold on pointer up/leave/blur/`visibilitychange`, fires `onComplete` via `setTimeout` when held to completion (works with touch/pointer and keyboard). `HoldToRevealCard` renders the neutral pass shield (`data-testid="pass-shield"`, *"Pass the device to {name}"*) until unlocked, renders secret `children` **only when `unlocked === true`** (`data-testid="secret-reveal-card"`), and locks & advances on the *"Got it — Hide & Pass"* button (locks immediately on `visibilitychange`/`blur` via `usePrivacyGuard`, and on player change).
- **`RevealView.tsx`** — shared reveal-loop view across all 3 modes, built on `HoldToRevealCard` and `ADVANCE_REVEAL` (transitions to `BEGIN_ACTION_PHASE` / start clues / start describe once `revealIndex` reaches player count).
- **`TurnOrderTracker.tsx`** — chips showing living players in speaking order with active speaker highlighted and advance controls.
- **`TimerRing.tsx`** — SVG circular progress + `formatTimer` (`M:SS`), wall-clock `useWallClockTimer` (`src/hooks/useWallClockTimer.ts`), Start/Pause/Restart, +30s, Reset, final-10s tick + time-up sound/vibrate.
- **`DiscussionPanel.tsx`** — wraps `TimerRing` and voting-mode switch (`onChangeVotingMode`) plus `Start Voting` CTA.
- **`BallotScreen.tsx` + `VoteResultPanel.tsx` + `VoteBreakdown.tsx`** — `BallotScreen` implements Secret Ballot (per-voter shield + 400ms `HoldButton` confirm) and Open Vote submission for all 3 modes; `VoteResultPanel` renders `tallyVotes` bars, optional `VoteBreakdown` (who voted for whom), and handles continue/revote flow. Voting UI lives directly inside the three `*PlayView.tsx` files (no standalone `VoteView.tsx`).
- **`FinalGuessPanel.tsx`** — private hold shield (hides guesser name if `guesserName` is null), guess input, `evaluateGuess` close-match game-master confirm prompt; shared by Secret Word and Undercover (no separate `FinalGuessView.tsx`).
- **`TaskBar.tsx`** — Crew Task Bar progress bar for Space Sabotage with Comms Scramble support.
- **`ScoreboardPanel.tsx`** — live totals, last-round deltas, and completed-round count.
- **`ResultsView.tsx`** — winner banner (`outcome.reason`), reveal of roles/words/imposters, round points breakdown, `ScoreboardPanel`, `session.history` log, and `Next Round` / `Edit Players` / `Final Podium` / `Home` actions.

---

## 5. Pass-and-Play UX Safeguards

Pass-and-play lives or dies on **screen privacy**. These are first-class requirements, not polish:

1. **Neutral Pass Screens:** Every private reveal (`HoldToRevealCard`), secret ballot voter (`BallotScreen`), final guess (`FinalGuessPanel`), and Space Sabotage private turn (`action-shield` / turn handoff) starts on a neutral screen showing only the next player/voter name and avatar — secret `children` are **conditionally rendered only after unlock** (not merely hidden with CSS, so secrets are never in the DOM while locked).
2. **Hold-to-Reveal (default 0.7s):** `HoldButton` requires holding continuously for `holdMs` (`holdSeconds` setting: **0.4s Quick / 0.7s Standard (default) / 1.0s Extra Safe** in `SettingsView`). Behavior is **"hold to unlock, tap to hide"**: once unlocked the secret stays visible until *"Got it — Hide & Pass"* (or `visibilitychange`/`blur`) relocks it — there is no release-to-hide or "Hold to peek" mode switch. Releasing early cancels and resets progress. `HoldButton` also listens to `visibilitychange` to cancel an in-progress hold.
3. **App-Switch / Screen-Lock Protection (`src/hooks/usePrivacyGuard.ts`):** Attaches `document.visibilitychange` (fires callback when `document.visibilityState === 'hidden'`) and `window` `blur` listeners while unlocked → immediately calls `setUnlocked(false)` in `HoldToRevealCard` and relocks Space Sabotage's `PrivateTurnMenu` shield so secrets vanish when switching apps, locking the phone, or clicking away. Reveal index (`revealIndex`) does not advance until *"Got it — Hide & Pass"* is tapped, so re-locking keeps the same player on their pass shield.
4. **No Spoiler Notifications:** `document.title` is static (`"Imposter Party"` in `index.html`) and never contains words or roles; no push notifications are used.
5. **Dead/Ghost Handling:** Eliminated players (`isAlive: false`) are marked with ghost badges in trackers/grids and excluded from `turnOrder` (`buildTurnOrder`), `votingVoterIds` (and alive-only target checks), `actionQueue` (Space Sabotage), and Secret Word parity counts.
6. **Back-Button & Home Safety (as-built):** Because `App.tsx` uses **local React state** for screen selection (`screen`) and never pushes browser history entries during gameplay, the browser Back button cannot step backwards into a previously revealed role or skip game phases. Clicking the in-game header's mode title or Home icon navigates to Home **without clearing the session** (game autosaves continuously; Home shows the Resume card). Note: a `window.confirm` leave sheet is **not** currently attached to the in-game Home button (the confirm dialog is used on Home's **Discard** button to prevent accidental session deletion). Leaving mid-round via **Results → Home** explicitly calls `clearSession()` because that round is already over.
7. **Refresh Recovery:** Zustand `persist` writes `imposter.session.v1` synchronously on every store update (including current `phase`, role assignments, `votes` cast so far, `currentVoterIndex`, `actionQueue`, scores, and `usedWordKeys`/`usedPairIds`). On page reload `App.tsx` initializes `screen` to `{ name: 'home' }`, so the player always sees the neutral **"Game In Progress — Resume Game"** card first. Resuming restores the exact `round` phase; if the phase is `'reveal'` it mounts `HoldToRevealCard` at `revealIndex` in its locked state, and in `'voting'` secret ballot `BallotScreen` resumes at `currentVoterIndex` with previous votes already stored and hidden.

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
- **Typography (as-built):** `Fredoka` (weights 600, 700 — `.font-display`, fallback `'Space Grotesk'`), `Space Grotesk` (500, 700 — utility class), and `Inter` (400, 500, 600, 700 — body/UI `font-family` in `src/index.css`), all bundled locally via `@fontsource/*` CSS imports in `src/main.tsx` (no Google Fonts CDN or external requests).
- **Shape & Depth:** Rounded-3xl / rounded-2xl cards, 2px neon borders with soft outer glow (`box-shadow` using accent at low opacity), bold pill buttons with tactile press scale (`active:scale-95`). Theme tokens are CSS custom properties consumed by semantic utility classes (`.surface`, `.surface-elevated`, `.text-main`, `.text-dim`, `.border-theme`, `.app-shell`) with `[data-theme='light']` overrides; `applySettingsSideEffects` sets `document.documentElement.dataset.theme` plus `.dark` / `.light` classes.
- **Motion (as-built):**
  - Animations use **CSS transitions / keyframes** (`transition`, `active:scale-95`, `width ${holdMs}ms linear` progress bars on `HoldButton`, vote tally bars, task bar fill). Although `framer-motion` v11 is present in `package.json` dependencies, current components do **not** import `framer-motion` (keeps bundle light and transitions simple).
  - Privacy over animation: because locked cards never mount secret DOM nodes and transitions apply to neutral shells, private content never flashes during transitions.
  - `canvas-confetti` bursts via `src/utils/confetti.ts` (`fireCelebration(reduceMotion)`) on win/results and podium; suppressed when `reduceMotion` is enabled (`SettingsView` Reduce Motion toggle; `prefers-reduced-motion` also respected in CSS).
- **Mobile Ergonomics:**
  - Designed mobile-first down to **320px width**, scaling cleanly to tablet/desktop (`max-w-3xl` container on large screens so it's comfortable at a table).
  - Primary tap targets minimum **48×48px**; sticky bottom action bar so main CTA is always thumb-reachable without scrolling.
  - Use `100dvh` (dynamic viewport height) to handle mobile browser toolbars cleanly.
- **Icons:** `lucide-react` (tree-shaken, offline-friendly).

---

## 7. Technical Architecture

### 7.1 Stack & Libraries (as installed in `package.json`)
| Layer | Technology | Purpose |
|---|---|---|
| Build / Dev | **Vite ^6.0.5** (6.4.6 installed) + **TypeScript ~5.7.2** (`strict`, `noUnusedLocals`, `noUnusedParameters`, `noFallthroughCasesInSwitch`, `resolveJsonModule`, `isolatedModules`, target ES2022) | Dev server (`host: true`, port **5173**), HMR, `tsc --noEmit` typecheck, static production bundle |
| UI | **React ^18.3.1** (not 19), **Tailwind CSS ^4.0.0** via `@tailwindcss/vite`, **lucide-react ^0.468.0** | Component UI, CSS-variable dark/light theme tokens, offline icons |
| Animation | **CSS transitions/keyframes** + **canvas-confetti ^1.9.3** (wrapped in `src/utils/confetti.ts`). `framer-motion ^11.15.0` is installed in `dependencies` but not imported by components. | Pass shields, hold progress bars, tally/task bars, win/podium confetti |
| State | **Zustand ^5.0.2** + `persist` middleware (`version: 1`) | `useSessionStore` (session, scores, history, saved roster), `usePacksStore` (custom packs/pairs, active toggles), `useSettingsStore` (app preferences + side effects) |
| Routing / Screens | **State-based screen union** in `src/App.tsx` (`useState<Screen>`) + `round.phase` inside active game. `react-router-dom` is **not used**. | Game flow driven by pure reducer `phase`; browser URL/history never bypasses pass shields |
| Fonts | **@fontsource/fredoka**, **@fontsource/inter**, **@fontsource/space-grotesk** | Locally bundled woff2 fonts for 100% offline typography |
| Sound & Haptics | Web Audio API synthesizer (`src/utils/sound.ts`, zero audio files) + `navigator.vibrate` wrapper (`src/utils/haptics.ts`) | Reveal sting, tick, time-up, win fanfare — 100% offline, with global enabled flags set by settings |
| PWA | **vite-plugin-pwa ^0.21.1** (Workbox `generateSW`) | `registerType: 'autoUpdate'`, manifest `Imposter Party` / short name `Imposter`, `theme_color` & `background_color` `#0B0E1A`, `display: 'standalone'`, `orientation: 'portrait'`, icons (192, 512, maskable 512, svg any), `globPatterns` covering `js,css,html,ico,png,svg,woff,woff2,webmanifest`, `navigateFallback: '/index.html'`. **PWA plugin is skipped in `mode === 'test'`** so Vitest never loads Workbox. `App.tsx` dynamically imports `virtual:pwa-register` (`registerSW({ immediate: true })`) only in `import.meta.env.PROD`. |
| Persistence | `localStorage` via Zustand `persist` (keys in §8.3) | Custom packs, settings, saved roster, scores, active session autosave; `src/utils/storage.ts` also provides try/catch `safeReadJson`/`safeWriteJson`/`safeRemove` helpers |
| Node.js | Node **v22.24.0** (local install at `~/.local/node`, symlinks in `~/.local/bin`) — zero-dep scripts `scripts/validate-packs.mjs` & `scripts/generate-icons.mjs`, zero-dep static server `server/index.mjs` (`node:http`, port `4173` via `PORT`, host `0.0.0.0` via `HOST`) | Validates packs/pairs before build (`prebuild`); serves `dist/` with SPA fallback to `index.html`, path-traversal guard, immutable 1-year caching for `/assets/*`, `no-cache` for HTML/manifest, `Service-Worker-Allowed: /`, and prints LAN IPv4 URLs |
| Testing | **Vitest ^2.1.8** (`jsdom ^25.0.1`, globals enabled, `css: false`, `setupFiles: ['./src/test/setup.ts']`, include `src/**/*.{test,spec}.{ts,tsx}`), **@testing-library/react ^16.1.0**, **@testing-library/jest-dom ^6.6.3**, **@testing-library/user-event ^14.5.2**, **@vitest/coverage-v8** (coverage `include: ['src/engine/**/*.ts']`, `exclude` covers `types.ts` & tests, `reporter: ['text', 'html']`, no `thresholds` gate in `vite.config.ts`; `vite.config.ts` also adds a test-only `test-pwa-register-stub` plugin when `mode === 'test'` so `virtual:pwa-register` resolves in Vitest) | Engine & store unit tests + React component/integration tests. **Playwright is NOT installed** — RTL integration tests replace Playwright E2E for this local pass-and-play app. |

**npm scripts (as-defined in `package.json`):**
```json
{
  "dev": "vite",
  "validate": "node scripts/validate-packs.mjs",
  "prebuild": "npm run validate",
  "build": "tsc --noEmit && vite build",
  "preview": "vite preview",
  "start": "node server/index.mjs",
  "typecheck": "tsc --noEmit",
  "test": "vitest run",
  "test:watch": "vitest",
  "test:coverage": "vitest run --coverage"
}
```
`prebuild` runs `validate` automatically before `build` (so `npm run build` validates JSON packs, runs strict `tsc --noEmit`, then builds Vite + generates `dist/manifest.webmanifest` and Workbox service worker).

### 7.2 Project Structure (actual files on disk)
```text
imposter/
├── plan.md
├── package.json / package-lock.json
├── tsconfig.json
├── vite.config.ts                   # React + Tailwind v4 + PWA (non-test) + Vitest config
├── index.html                       # #root mount, theme-color, apple-mobile-web-app meta, static title
├── .gitignore                       # node_modules, dist, dev-dist, coverage, playwright-report, etc.
├── README.md                        # Written — setup, scripts, PWA/offline, architecture
├── public/
│   ├── favicon.svg
│   └── icons/                       # icon.svg, icon-192.png, icon-512.png, apple-touch-icon.png
├── server/
│   └── index.mjs                    # Zero-dep Node static server for dist/ (port 4173, SPA fallback, LAN URLs)
├── scripts/
│   ├── validate-packs.mjs           # Validates JSON packs & pairs (runs in prebuild / npm run validate)
│   └── generate-icons.mjs           # Zero-dep PNG generator (zlib + CRC32) for PWA icons
├── src/
│   ├── main.tsx                     # Imports @fontsource CSS weights + index.css, mounts <App /> in StrictMode
│   ├── App.tsx                      # State-based screen switcher, in-game header, Scoreboard & Rules modals
│   ├── vite-env.d.ts                # vite/client + vite-plugin-pwa/client type references
│   ├── index.css                    # Tailwind v4 import, dark/light CSS vars, neon tokens & utility classes
│   ├── data/
│   │   ├── modesContent.ts          # MODES_CONTENT, MODE_LIST (taglines, descriptions, rules, examples, scoring)
│   │   ├── sabotageTasks.ts         # MINIGAME_LIST metadata & sabotage display config
│   │   ├── packs/                   # index.ts + food/places/movies/animals/objects/sports/music/professions .json
│   │   └── pairs/                   # index.ts (pickNextWord, pickNextPair, filterPairs) + undercover-pairs.json
│   ├── engine/                      # PURE TypeScript, zero React imports
│   │   ├── types.ts                 # GameMode, configs, phases, RoundState union, SessionPlayer, WordPack, WordPair
│   │   ├── rng.ts                   # createSeededRng, makeRng (seeded PRNG or crypto fallback), shuffle, pickRandom
│   │   ├── roster.ts                # Player bounds, getMaxImposters, clampImposterCount, createRosterPlayer, buildTurnOrder
│   │   ├── voting.ts                # Vote, VoteResolution, tallyVotes, resolveVote (plurality/majority/ties/revote)
│   │   ├── ballot.ts                # applyCastVote, applySubmitVotes, isTargetAllowed (BallotSlice)
│   │   ├── scoring.ts               # computeSecretWordScores, computeUndercoverScores, computeSabotageScores, computeRoundScores
│   │   ├── wordMatch.ts             # normalizeWord, levenshteinDistance, evaluateGuess ('exact'|'close'|'wrong')
│   │   ├── secretWord/reducer.ts    # DEFAULT_SECRET_WORD_CONFIG, createSecretWordRound, secretWordReducer
│   │   ├── undercover/reducer.ts    # DEFAULT_UNDERCOVER_CONFIG, createUndercoverRound, undercoverReducer
│   │   └── sabotage/reducer.ts      # DEFAULT_SABOTAGE_CONFIG, createSabotageRound, sabotageReducer (task math, cooldowns,
│   │                                #   sabotage crises, CHECK_TIMERS & win checks live here — no separate tasks.ts)
│   ├── store/
│   │   ├── useSessionStore.ts       # SessionData, startSession, dispatchRound, nextRound, setVotingMode, clearSession
│   │   ├── usePacksStore.ts         # Custom CRUD, pack/category toggles, atomic import/export, sanitizeWords
│   │   └── useSettingsStore.ts      # AppSettings, updateSettings, resetSettings, applySettingsSideEffects
│   ├── components/                  # Flat .tsx files (ui.tsx holds primitives; no ui/ subfolder or Sheet.tsx)
│   │   ├── ui.tsx                   # Button, Card, Badge, Modal, Toggle, SegmentedControl, Stepper, FieldLabel...
│   │   ├── ModeCard.tsx, RulesModal.tsx, PlayerRosterEditor.tsx
│   │   ├── HoldButton.tsx, HoldToRevealCard.tsx
│   │   ├── TurnOrderTracker.tsx, TimerRing.tsx, DiscussionPanel.tsx
│   │   ├── BallotScreen.tsx, VoteResultPanel.tsx, VoteBreakdown.tsx, FinalGuessPanel.tsx
│   │   ├── TaskBar.tsx, ScoreboardPanel.tsx
│   │   └── (PassShield is implemented by the neutral branch of HoldToRevealCard / BallotScreen / private turn shields)
│   ├── minigames/
│   │   ├── MiniGameHost.tsx          # Selects mini-game deterministically + 45s auto-complete safety timeout
│   │   ├── WireConnect.tsx, PatternSequence.tsx, HoldAndRelease.tsx, QuickSort.tsx, SymbolMatch.tsx
│   ├── views/
│   │   ├── HomeView.tsx, SetupView.tsx, RevealView.tsx
│   │   ├── SecretWordPlayView.tsx, UndercoverPlayView.tsx, SabotagePlayView.tsx
│   │   └── ResultsView.tsx, PodiumView.tsx, PacksManagerView.tsx, SettingsView.tsx
│   │       (Vote & Final Guess UIs are shared components embedded in the Play views — no VoteView/FinalGuessView files)
│   ├── hooks/
│   │   ├── useWallClockTimer.ts, useWakeLock.ts
│   │   └── usePrivacyGuard.ts        # visibilitychange (hidden) / window blur → force relock
│   │   (no useConfirmLeave.ts — navigation is state-based so browser Back never replays private steps)
│   ├── utils/
│   │   ├── sound.ts, haptics.ts, confetti.ts, storage.ts, id.ts
│   └── test/
│       ├── setup.ts                  # jest-dom/vitest, cleanup, store resets, localStorage clear, confetti & AudioContext mocks
│       └── unit/                     # rng.test.ts, roster.test.ts, voting.test.ts, wordMatch.test.ts (more unit & RTL tests in progress)
│                                     # (all tests live under src/test/** and are matched by Vitest include 'src/**/*.{test,spec}.{ts,tsx}')
└── dist/                             # Production build output (index.html, assets, manifest.webmanifest, sw.js)
```

### 7.3 Architectural Principles
1. **Pure Reducer Engines:** Every game mode's logic lives in pure `(state, action) => state` reducers in `src/engine/{secretWord,undercover,sabotage}/reducer.ts` returning the **same state reference unchanged** on invalid actions (views can rely on reference equality). `useSessionStore.dispatchRound(action)` delegates to the matching mode reducer and handles idempotent score/history recording when `phase` becomes `'round-over'`. React views render current `phase` and dispatch actions via `dispatchRound`.
   - Benefits: trivial to unit test every win condition, impossible for UI race conditions to corrupt a vote, and ready to move onto a Node + Socket.io authoritative server later if online rooms are added.
2. **Deterministic Seeded PRNG + Crypto Default:** `makeRng(seed?)` uses `createSeededRng(seed)` (deterministic PRNG returning `[0, 1)`) when a non-empty `seed` is supplied and falls back to `crypto.getRandomValues`-based randomness when omitted. `createSecretWordRound` / `createUndercoverRound` / `createSabotageRound` accept `seed?: string | number`, and `StartSessionParams.seed` threads `seed` through `startSession` and `nextRound` (per-round seed derived as `` `${seed}:round:${roundNumber}` ``). `SetupView` accepts an optional `seed` prop, and `pickNextWord` / `pickNextPair` also accept `seed` (salted with used-count). Note: `App.tsx` does **not** auto-parse `?seed=` from the URL (no URL router) — pass `seed` programmatically in tests or via the `SetupView` prop. IDs (`uid`, `roundId`, custom pack IDs) still use `Date.now()` + `Math.random()`.
3. **No URL Routing During Private Phases:** Top-level screen selection lives in `App.tsx` React state (`'home' | 'setup' | 'play' | 'podium' | 'packs' | 'settings'`), and in-game screen rendering is derived from `session.round.phase` (`round-over` → `ResultsView`, otherwise mode-specific `*PlayView`). Browser Back cannot skip a Pass Shield, and reloading always boots to Home's neutral Resume card.
4. **Offline-First Everything:** All fonts (`@fontsource`), icons (`lucide-react` + local SVG/PNG), sounds (Web Audio synthesis), words/pairs (bundled JSON via `resolveJsonModule`), and mini-games are bundled into the app and precached by Workbox — zero runtime CDN calls.

---

## 8. Data Models & State Machines

### 8.1 Core Types (as-defined in `src/engine/types.ts` and `src/engine/voting.ts`)
Key as-built type shapes (matching field names & string literal unions in code; phase strings use **kebab-case** and nullables use `null` rather than `undefined`):

```ts
export type GameMode = 'secret-word' | 'undercover' | 'space-sabotage';
export type PlayerRole = 'civilian' | 'imposter' | 'undercover' | 'crewmate';
export type HintLevel = 'none' | 'category' | 'category-first-letter';
export type VotingMode = 'secret' | 'open';
export type TieRule = 'revote' | 'none';
export type VoteRule = 'plurality' | 'majority';
export type WrongVoteRule = 'final-guess' | 'imposter-wins';

export interface RosterPlayer { id: string; name: string; avatar: string; color: string }

export interface SessionPlayer extends RosterPlayer { // PlayerState in the original sketch
  role: PlayerRole;
  isAlive: boolean;
  assignedWord?: string;       // set for civilian / undercover / crewmate display as appropriate (undefined for imposter)
  partnerIds: string[];        // fellow imposters/undercovers; shown on reveal only if setting allows
  tasksCompleted: number;
  emergencyUsed: boolean;      // non-optional boolean (default false)
  eliminatedRound?: number;
}

export interface RoundOutcome {
  winner: 'civilians' | 'imposters' | 'undercover' | 'crewmates';
  reasonCode: string;          // e.g. 'imposters-majority', 'final-guess-correct', 'imposter-caught',
                               // 'undercover-parity', 'undercover-last-guess-correct', 'undercover-caught',
                               // 'task-bar-complete', 'all-imposters-ejected', 'imposter-parity', 'reactor-meltdown'
  reason: string;              // human-readable explanation shown on Results
}

// Config lives nested on state.config (not flat fields on round):
export interface SecretWordConfig {
  imposterCount: number; hintLevel: HintLevel; impostersKnowEachOther: boolean;
  wrongVoteRule: WrongVoteRule; discussionSeconds: number;
  voteRule: VoteRule; tieRule: TieRule; confirmEjects: boolean; votingMode: VotingMode;
}
export interface UndercoverConfig {
  undercoverCount: number; difficultyFilter: 'all' | 'easy' | 'medium' | 'tricky';
  lastGuessEnabled: boolean; discussionSeconds: number;
  voteRule: VoteRule; tieRule: TieRule; votingMode: VotingMode;
}
export interface SabotageConfig {
  imposterCount: number; impostersKnowEachOther: boolean; tasksPerTurn: number;
  confirmEjects: boolean; voteRule: VoteRule; tieRule: TieRule;
  discussionSeconds: number; killCooldownPhases: number; sabotageCooldownPhases: number;
  reactorSeconds: number; votingMode: VotingMode;
}

export type SecretWordPhase =
  | 'reveal' | 'clues' | 'discussion' | 'voting' | 'vote-result'
  | 'elimination-reveal' | 'final-guess' | 'round-over';

export interface SecretWordRoundState {
  mode: 'secret-word'; roundId: string; roundNumber: number; phase: SecretWordPhase;
  secretWord: string; packId: string; packName: string; categoryHint: string;
  config: SecretWordConfig;
  players: SessionPlayer[]; imposterIds: string[]; revealIndex: number;
  turnOrder: string[]; currentSpeakerIndex: number; clueRoundNumber: number;
  votes: Vote[]; lastVotes: Vote[];              // lastVotes preserved for scoring bonuses
  votingVoterIds: string[]; currentVoterIndex: number;
  revoteCandidateIds: string[] | null; isRevote: boolean;
  lastVoteResolution: VoteResolution | null;
  lastEliminatedId: string | null; finalGuesserId: string | null;
  finalGuessText: string; outcome: RoundOutcome | null;
}

export type UndercoverPhase =
  | 'reveal' | 'describe' | 'discussion' | 'voting' | 'vote-result'
  | 'elimination-reveal' | 'last-guess' | 'round-over';
// UndercoverRoundState mirrors SecretWordRoundState with civilianWord, undercoverWord, pairId,
// pairCategory, undercoverIds, describeRoundNumber, and config: UndercoverConfig.

export type RoundState = SecretWordRoundState | UndercoverRoundState | SabotageRoundState;

export interface WordPack {
  id: string; name: string; icon: string; accent: string;
  description?: string; isCustom: boolean; words: string[];
  // used-word key is derived in data/pairs/index.ts as `${packId}::${normalizeWord(word)}`
}
export interface WordPair {
  id: string; category: string; difficulty: 'easy' | 'medium' | 'tricky';
  civilianWord: string; undercoverWord: string;
}

// Vote & VoteResolution live in src/engine/voting.ts (imported as type into engine/types.ts):
export interface Vote { voterId: string; targetId: string } // 'skip' is a string targetId

// Scores are stored in SessionData as Record<playerId, number> (scores & lastRoundPoints),
// not an array of ScoreEntry objects. AnyRoundAction is the union of the 3 modes' Action types.
```

**Exact action unions (`AnyRoundAction = SecretWordAction | UndercoverAction | SabotageAction` in `src/store/useSessionStore.ts`):**
```ts
export type SecretWordAction =
  | { type: 'ADVANCE_REVEAL' }
  | { type: 'START_CLUES' }                 // requires phase 'reveal' && revealIndex >= players.length
  | { type: 'NEXT_SPEAKER' }                // advances currentSpeakerIndex; at end of turnOrder -> 'discussion'
  | { type: 'GO_TO_DISCUSSION' }            // 'clues' -> 'discussion'
  | { type: 'START_VOTING' }                // 'discussion' -> 'voting' (also used to start votes from discussion)
  | { type: 'CAST_VOTE'; voterId: string; targetId: string }
  | { type: 'SUBMIT_VOTES'; votes: Vote[] }
  | { type: 'RESOLVE_VOTE_RESULT'; nextStartingCursor?: number }
  | { type: 'CONTINUE_AFTER_ELIMINATION'; nextStartingCursor?: number }
  | { type: 'SUBMIT_FINAL_GUESS'; guess: string; isCorrect?: boolean };

export type UndercoverAction =
  | { type: 'ADVANCE_REVEAL' }
  | { type: 'START_DESCRIBE' }               // 'reveal' (all revealed) -> 'describe'
  | { type: 'NEXT_SPEAKER' }                 // end of describe turnOrder -> 'discussion'
  | { type: 'GO_TO_DISCUSSION' }             // 'describe' -> 'discussion'
  | { type: 'START_VOTING' }
  | { type: 'CAST_VOTE'; voterId: string; targetId: string }
  | { type: 'SUBMIT_VOTES'; votes: Vote[] }
  | { type: 'RESOLVE_VOTE_RESULT' }          // skip/none -> next 'describe' round; revote -> 'voting'; eliminate -> 'elimination-reveal'
  | { type: 'CONTINUE_AFTER_ELIMINATION'; nextStartingCursor?: number }
  | { type: 'SUBMIT_LAST_GUESS'; guess: string; isCorrect?: boolean };

// SabotageAction is listed in §8.2 below.
```

`UndercoverRoundState` fields (exact): `mode: 'undercover'`, `roundId`, `roundNumber`, `phase: UndercoverPhase`, `civilianWord`, `undercoverWord`, `pairId`, `pairCategory`, `config: UndercoverConfig`, `players`, `undercoverIds`, `revealIndex`, `turnOrder`, `currentSpeakerIndex`, `describeRoundNumber`, `votes`, `lastVotes`, `votingVoterIds`, `currentVoterIndex`, `revoteCandidateIds`, `isRevote`, `lastVoteResolution`, `lastEliminatedId`, `finalGuesserId`, `finalGuessText`, `outcome`. `AnyRoundAction` is exported from `src/store/useSessionStore.ts` (not `types.ts`).

### 8.2 Space Sabotage State Machine (as-defined in `src/engine/types.ts`)
```ts
export type SabotageKind = 'reactor' | 'lights-out' | 'comms-scramble';

export interface SabotageCrisis {
  type: SabotageKind;
  endsAt?: number;              // wall-clock epoch ms, set only for 'reactor'
}

export type SabotagePhase =
  | 'reveal'          // each player privately sees Crewmate/Imposter (+ partner names if enabled)
  | 'action-shield'   // neutral "Pass to X — hold to start turn" (actionQueue[0] is next actor)
  | 'action-turn'     // private menu: Crew: Do Tasks / Fix Sabotage / Emergency Meeting; Imposter: Fake Task / Eliminate / Sabotage
  | 'minigame'        // MiniGameHost active for currentActorId (isFakeTask flag distinguishes real vs fake)
  | 'report'          // "Body Reported!" (eliminatedRound === roundNumber) or "No bodies found"
  | 'discussion'      // timed debate via TimerRing
  | 'voting'          // secret ballot / open vote
  | 'vote-result'     // VoteResultPanel tally + revote/continue decision via RESOLVE_VOTE_RESULT
  | 'eject-result'    // ejection reveal (respecting confirmEjects) via CONTINUE_AFTER_EJECTION
  | 'round-over';     // victory screen + idempotent scoring

export interface SabotageRoundState {
  mode: 'space-sabotage';
  phase: SabotagePhase;
  roundId: string;
  roundNumber: number;          // action phase number (starts at 1; increments in startNewActionPhase)
  config: SabotageConfig;       // tasksPerTurn, confirmEjects, killCooldownPhases, sabotageCooldownPhases, reactorSeconds...
  players: SessionPlayer[];
  imposterIds: string[];
  revealIndex: number;
  actionQueue: string[];        // remaining living playerIds yet to act this phase (shifted in endActorTurn)
  currentActorId: string | null;
  tasksThisTurn: number;        // tasks completed in current actor's turn (compared to config.tasksPerTurn)
  isFakeTask: boolean;          // true when current minigame run is an imposter fake task
  totalTaskGoal: number;        // startingCrewCount * config.tasksPerTurn * 3 (default 2 => startingCrewCount * 6)
  taskProgressUnits: number;    // sum of real task completions, clamped to totalTaskGoal
  killUsedThisPhase: boolean;   // max 1 kill per action phase across all imposters
  lastKillRound: number;        // initialized to -999; kill cooldown check: roundNumber - lastKillRound <= killCooldownPhases
  lastSabotageRound: number;    // initialized to -999; sabotage cooldown check likewise against sabotageCooldownPhases
  activeSabotage: SabotageCrisis | null;
  votes: Vote[];
  votingVoterIds: string[];
  currentVoterIndex: number;
  revoteCandidateIds: string[] | null;
  isRevote: boolean;
  lastVoteResolution: VoteResolution | null;
  lastEjectedId: string | null;
  outcome: RoundOutcome | null;
}
```

**Space Sabotage action types (`SabotageAction`):** `ADVANCE_REVEAL`, `BEGIN_ACTION_PHASE`, `START_PRIVATE_TURN`, `CHOOSE_TASKS`, `CHOOSE_FAKE_TASK`, `TASK_COMPLETED`, `END_TURN_EARLY`, `FIX_SABOTAGE`, `ELIMINATE_TARGET { targetId }`, `TRIGGER_SABOTAGE { kind, nowMs? }`, `CALL_EMERGENCY_MEETING`, `START_DISCUSSION`, `START_VOTING`, `CAST_VOTE { voterId, targetId }`, `SUBMIT_VOTES { votes }`, `RESOLVE_VOTE_RESULT`, `CONTINUE_AFTER_EJECTION`, and `CHECK_TIMERS { nowMs }` (global reactor-expiry check handled before the `switch`, active in every phase except `'reveal'` and `'round-over'`).

### 8.3 Persistence Keys & Schema Versioning (as-built)
Exactly **three** Zustand `persist` keys exist in `localStorage` (all `version: 1`):

| Key | Store | Persisted fields |
|---|---|---|
| `imposter.settings.v1` | `useSettingsStore` | `partialize` persists only `soundEnabled`, `hapticsEnabled`, `keepScreenAwake`, `reduceMotion`, `theme`, `holdSeconds`. `onRehydrateStorage` runs `applySettingsSideEffects` (syncs sound/haptics flags and `data-theme` / `.dark` / `.light` classes). |
| `imposter.packs.v1` | `usePacksStore` | `customPacks`, `customPairs`, `disabledPackIds`, `disabledPairCategories` |
| `imposter.session.v1` | `useSessionStore` | Persists the **whole store state minus functions** (default `persist` behavior, no `partialize`): `{ session, savedRoster }`. `session` (`SessionData`) holds `mode`, `players` (last round's `SessionPlayer[]` snapshot — during an active round the authoritative live player states are `session.round.players`), `scores`, `lastRoundPoints`, `completedRounds`, `startingCursor`, `usedWordKeys`, `usedPairIds`, `activePackIds` (pack IDs passed at `startSession`, informational), `pairDifficulty`, `round` (full `RoundState`), `history` (`RoundHistoryItem[]`), `scoredRoundIds`; `savedRoster` holds quick-setup names/avatars/colors (updated on `startSession`, `setSavedRoster`, and `nextRound`, so no separate `imposter.roster.v1` key). |

- **Schema versioning & hydration:** All three use Zustand `version: 1` (no custom `migrate` functions yet since v1 is the initial schema; bump `version` and add `migrate` before changing persisted shapes). Zustand's default `createJSONStorage(() => localStorage)` catches JSON parse errors on read and falls back to initial state. `src/utils/storage.ts` additionally exports `safeReadJson` / `safeWriteJson` / `safeRemove` helpers wrapped in `try/catch` (returns fallback / `false` on storage failure).
- **Quota safety (as-built):** `safeWriteJson` returns `false` on `QuotaExceededError` instead of throwing; Zustand `persist` handles `setItem` failures internally. There is **no toast UI** prompting JSON export on quota errors yet (custom packs are small text and export is available in Packs Manager).

---

---

## 9. Built-in Content Plan

### 9.1 Secret Word Built-in Packs (8 packs, 60 words each = 480 words)
Exact names and icons from `src/data/packs/*.json` (`BUILT_IN_PACKS` order in `src/data/packs/index.ts` is food, places, movies, animals, objects, sports, music, professions):
1. **Food & Drinks** 🍕 (`id: "food"`) — Pizza, Sushi, Pancakes, Chocolate, Coffee…
2. **Places & Travel** ✈️ (`id: "places"`) — Beach, Airport, Library, Mars, Disneyland…
3. **Movies & TV** 🎬 (`id: "movies"`) — Titanic, Friends, Harry Potter, Squid Game…
4. **Animals** 🐙 (`id: "animals"`) — Penguin, Kangaroo, Octopus, Giraffe…
5. **Everyday Objects** 💡 (`id: "objects"`) — Umbrella, Toothbrush, Microwave, Mirror…
6. **Sports & Games** ⚽ (`id: "sports"`) — Basketball, Chess, Skateboarding, Monopoly…
7. **Music & Pop Culture** 🎸 (`id: "music"`) — Concert, Guitar, Karaoke…
8. **Professions & People** 🚀 (`id: "professions"`) — Astronaut, Firefighter, Surgeon, Detective…

### 9.2 Undercover Word Pairs (**252 pairs as built**, `src/data/pairs/undercover-pairs.json`)
Curated for *"similar enough to overlap in clues, different enough to catch"*:
- **Easy:** Coffee / Tea, Beach / Pool, Dog / Wolf, Pizza / Burger, Pen / Pencil, Summer / Spring.
- **Medium:** Popcorn / Chips, Guitar / Piano, Taxi / Bus, Horror Movie / Thriller Movie, Rain / Snow, Hotel / Hostel.
- **Tricky:** Instagram / TikTok, Espresso / Americano, Hockey / Ice Skating, Luggage / Backpack, Novel / Comic Book.
- Built-in pair categories (`src/data/pairs/undercover-pairs.json`) are exactly `'Food'`, `'Places'`, `'Animals'`, `'Objects'`, `'Sports'`, `'Music'`, `'Pop Culture'` — similar to, but **not identical** to, Secret Word pack names (e.g. `'Food'` vs pack `'Food & Drinks'`, `'Pop Culture'` grouped separately from `'Music'`, no `'Movies & TV'` or `'Professions'`). `getAllPacks`/`getActivePacks` (for word packs) and `getPairCategories(customPairs)`/`getAllPairs(customPairs)`/`getActivePairs(customPairs, disabledPairCategories)` (for pairs) are exported helper functions from **`src/store/usePacksStore.ts`** (components derive active packs/pairs by combining `usePacksStore` state (`customPacks`, `customPairs`, `disabledPackIds`, `disabledPairCategories`) with `BUILT_IN_PACKS` and these helpers); `getPairCategories` unions categories across `BUILT_IN_PAIRS` + `customPairs` (custom pairs have `category: 'Custom'`). Store actions: `togglePack`, `setPackActive`, `setAllBuiltInPacksActive`, `togglePairCategory`, `setAllPairCategoriesActive(categories, active)`, `addCustomPack`, `updateCustomPack`, `deleteCustomPack`, `addCustomPair`, `deleteCustomPair`, `importCustomData`.

### 9.3 Validation & Icon Scripts (as-built)
**`scripts/validate-packs.mjs`** — zero dependencies; runs in `prebuild` (`npm run build` runs it automatically) and via `npm run validate`:
- **Fails build (exit code 1)** if:
  - Fewer than **8** pack JSON files in `src/data/packs/`, any pack missing non-empty `id`/`name`/`icon`/`accent`, or duplicate pack IDs.
  - Any pack has `< 60` words, non-string/empty words, or duplicate words after normalization (`norm`: NFD accent strip + lowercase + non-alphanumeric → space). *(Note: duplicate check is per-pack.)*
  - Fewer than **200** Undercover pairs, non-array pair JSON (accepts `Pair[]` or `{ pairs: Pair[] }`), any pair missing non-empty `id`/`category`/`civilianWord`/`undercoverWord`, invalid `difficulty` (must be `easy` | `medium` | `tricky`), duplicate pair IDs, normalized `civilianWord === undercoverWord`, or a duplicate **unordered word combination** (sorted `[cw, uw]` key so reversed duplicates also fail).
- The optional substring-overlap warning was not added (only hard errors are checked). On success prints: `✅ Pack validation passed: 8 packs (480 unique words) and 252 undercover pairs.`

**`scripts/generate-icons.mjs`** — zero-dependency Node script using `zlib` deflate + hand-rolled CRC32/PNG chunks to write real PNGs (`public/icons/icon-192.png`, `icon-512.png`, `apple-touch-icon.png`), alongside vector `icon.svg` and `public/favicon.svg`. Icons are already generated and committed on disk.

---

## 10. Edge Cases & Fairness

| Edge Case | As-Built Handling |
|---|---|
| **Too many imposters for player count** | `Stepper` max is `getMaxImposters(mode, playerCount)` and `effectiveImposterCount = clampImposterCount(...)` clamps the value both in UI state and inside `create*Round`. Hard guardrails: SW max 1 at 3–4 players, 2 at 5–6, 3 at 7+; UC/SS max 1 below 5 (UC) / 7 (SS) and max 2 above. There is no separate "imposters ≥ 1/3" warning badge or custom override. |
| **Duplicate player names** | Players are tracked by `id` everywhere (votes, `turnOrder`, `scores`, `partnerIds`, `usedWordKeys` no relation). `PlayerRosterEditor` allows duplicate names without a warning (only requires non-empty trimmed name), and most UI lists render `avatar` + `name` together to disambiguate. `cleanRoster` trims names and drops blank entries; IDs are unique per `createRosterPlayer` call. |
| **Duplicate or empty custom words** | `sanitizeWords` splits on newlines/commas/semicolons, trims, collapses internal whitespace, drops empties, and dedupes by `normalizeWord` (accent + case insensitive). Save/Import is blocked (with error message / `{ ok: false, error }`) if the pack name is blank or sanitized `words` is empty. Custom pairs with identical normalized `civilianWord`/`undercoverWord` or duplicate normalized pair combos in custom pairs are rejected. There is no "Skipped N duplicates" counter string — words are silently deduped during sanitization and rejected on save if nothing valid remains. |
| **All words in selected packs already used** | `pickNextWord` / `pickNextPair` automatically fall back to the full eligible pool and return `recycled: true` (caller in `useSessionStore` appends the picked key/id to `usedWordKeys`/`usedPairIds`). If the selected pool is completely empty (0 words / 0 matching pairs), `pickNextWord`/`pickNextPair` throws and `startSession`/`nextRound` catches it, returning `{ ok: false, error }` displayed in `SetupView`'s `role="alert"` box (and Start is disabled/pre-validated in Setup). No recycle toast is shown. |
| **Page refresh mid-reveal or mid-vote** | Reload boots `App.tsx` to `HomeView` (neutral Resume card — never a revealed secret). Tapping **Resume Game** mounts the current `round.phase` from `localStorage`. In `'reveal'`, `RevealView` renders `HoldToRevealCard` at `round.revealIndex` locked (`unlocked` is local component state, initialized `false`). In `'voting'` secret ballot, `BallotScreen` renders the pass shield for `votingVoterIds[currentVoterIndex]`; already-cast `votes` remain in state and are never displayed on pass shields. In Space Sabotage `'action-turn'` / `'minigame'`, `SabotagePlayView` restores that private turn (if `'minigame'` was persisted mid-mini-game, `MiniGameHost` remounts at task start for `currentActorId`). |
| **Timer backgrounded on phone (screen lock)** | `useWallClockTimer` computes remaining ms from an absolute `endAtRef` timestamp (`Date.now()` delta), so background throttling never drifts. `useWakeLock(keepScreenAwake && (screen.name === 'play' || session !== null))` in `App.tsx` requests `navigator.wakeLock.request('screen')` when enabled and re-requests on `visibilitychange` back to `'visible'`; silently no-ops when unsupported/denied. Note: because condition includes `session !== null`, wake lock is also requested on Home while a saved session exists (not only during active play). |
| **Fuzzy word guess disputes** | `evaluateGuess` returns `'exact'` → auto-submit `isCorrect: true`. `'close'` (plural `s`/`es` difference, or Levenshtein distance `≤ 1` when target length `≤ 8`, `≤ 2` when target length `> 8`) opens a game-master confirmation panel showing the real secret word next to the typed guess with Count it / Don't count it / Back options. `'wrong'` submits `isCorrect: false` directly (no confirmation). |
| **Secret Ballot with tie** | `tieRule: 'revote'` (default): `resolveVote` returns `{ type: 'revote', candidateIds }` on first ballot only (`!isRevote`); `startVotingRound(state, true, candidateIds)` runs 1 revote restricted to tied candidates (`isTargetAllowed` also allows `'skip'` on revote). Second tie, or `tieRule: 'none'`, returns `{ type: 'none', reason: 'tie' }` → no elimination, next clue/describe round (or next action phase in SS). |
| **All remaining players skip vote in Space Sabotage while Reactor active** | Reactor `endsAt` is an absolute wall-clock timestamp and `CHECK_TIMERS { nowMs }` runs before the reducer `switch` in every phase except `'reveal'` and `'round-over'`, so voting to Skip (or skipping straight through `report`/`discussion`) never pauses or clears a Meltdown. Next expiry tick wins for Imposters (`reactor-meltdown`). Lights Out and Comms Scramble **are** cleared on `RESOLVE_VOTE_RESULT`. |
| **Space Sabotage: Imposter tries to eliminate last crewmate or partner** | `ELIMINATE_TARGET` rejects non-`'action-turn'` phases, non-imposter actors, dead actors, targets not found or `!isAlive`, `target.role === 'imposter'` (all imposters blocked, even without partner knowledge), and `killUsedThisPhase` (or kill cooldown). UI picker likewise only lists living crewmates. Win parity check runs immediately after the kill (`imposter-parity` → `round-over`, interrupting remaining action turns cleanly). |
| **Space Sabotage: Task bar reaches 100% mid-action-phase** | `TASK_COMPLETED` increments `taskProgressUnits` (clamped to `totalTaskGoal`) and immediately returns `crewmatesWin(state, 'task-bar-complete', ...)` before `endActorTurn`, so a crew task victory interrupts the phase immediately. |
| **Guest player joins/leaves mid-session** | Roster editing is only exposed on `SetupView` (new session) and `ResultsView` → **Edit Players** (between rounds, calls `nextRound` with `rosterOverride` and checks `roster.length >= minPlayersForMode`). Removed players' past `scores[id]` entries and `history` items remain in `SessionData`, **but both `ScoreboardPanel` and `PodiumView` build their standings lists by mapping over current `session.players`** — so removed players do not appear on the live scoreboard or final podium standings (their per-round points still appear in `ResultsView` round history). |
| **Reduced motion / Photosensitivity** | CSS `@media (prefers-reduced-motion: reduce)` collapses animation/transition durations globally. Settings → **Reduce Motion** passes `reduceMotion` to `fireCelebration(reduceMotion)` so confetti never fires when enabled. (No strobe/flashing effects are used in mini-games or UI.) |
| **Sound restrictions on iOS Safari** | `src/utils/sound.ts` lazily creates `AudioContext` on first `playSound` call (triggered from user interactions such as button taps / Hold complete) and calls `ctx.resume()` when `ctx.state === 'suspended'`. |
| **JSON import edge cases (`importCustomData`)** | Validates pack/pair entries atomically (returns `{ ok: false, error }` before mutating on invalid syntax, blank name, or empty words — verified via RTL). Quirks: unknown/omitted `difficulty` on an imported pair is coerced to `'medium'` (`rec.difficulty === 'easy' \|\| rec.difficulty === 'tricky' ? rec.difficulty : 'medium'`); custom packs are **not** deduped by name; duplicate pairs (by unordered normalized word combo) are skipped via `addCustomPair` rejection during the apply loop while non-duplicate entries still import (import result counts only successful additions); an object with neither packs nor pairs (e.g. `{}`) fails with `'No packs or pairs found to import.'`. Bare `WordPair[]` array import is not a supported shape (bare arrays are treated as packs). |
| **Difficulty filter with zero matching pairs (`filterPairs`)** | `filterPairs(pairs, difficulty)` in `src/data/pairs/index.ts` returns `filtered.length > 0 ? filtered : pairs` — if `pairs` (already narrowed to active categories by the caller) is non-empty but none match the chosen difficulty, it **silently falls back to the unfiltered difficulty `pairs` list** instead of throwing or returning `[]`. Setup only warns when the active category pool itself is empty. |
| **`partnerIds` vs `impostersKnowEachOther` in state** | In Secret Word and Space Sabotage reducers, `partnerIds` on each imposter's `SessionPlayer` is **always populated** (`imposterIds.filter(id => id !== p.id)`) regardless of `impostersKnowEachOther`. The config flag is enforced at the **UI layer only** (`RevealView` gates `'Fellow Imposters: ...'` behind `impostersKnowEachOther && partnerIds.length > 0`; SS secret menu partner display also checks it). Never expose raw `round.players` JSON to someone checking state. |
| **Player–`skip` tie on plurality (`resolveVote`)** | If a player and `'skip'` tie for highest votes, `leaders.length > 1` enters the revote branch and filters `'skip'` out of `candidateIds`, yielding a **single-candidate revote** (`{ type: 'revote', candidateIds: [playerId] }`, not `skip` or `none`). On that revote, `'skip'` remains votable while the lone candidate cannot self-vote — so that candidate's only allowed ballot is `'skip'`. |
| **Bulk `SUBMIT_VOTES` when ballot already complete** | `applySubmitVotes` computes `remainingVoters = votingVoterIds.slice(currentVoterIndex)`. If the ballot is already complete, `remainingVoters` is `[]`, so `incoming: []` passes the length check and returns `{ ok: true, votes: slice.votes, resolution: resolveVote(...) }` (re-resolving prior votes); `incoming.length > 0` is rejected. In the store, phase guards (`phase !== 'voting'`) still block `SUBMIT_VOTES` once a vote resolution has already advanced the phase. |
| **Undercover last-guess scoring when `finalGuesserId` is `null`** | In `computeUndercoverScores`, the `5`/`4` steal branch requires `reasonCode === 'undercover-last-guess-correct' && round.finalGuesserId` (truthy). If dispatched with `finalGuesserId: null`, it falls into the `else` branch, which awards `4` only to `undercoverIds` whose player `isAlive` (or on `undercover-parity`) — i.e. an **alive-only** branch that gives `0` to an ejected last Undercover. |

---

## 11. Implementation Phases & Milestones

Each phase ends in a runnable, testable app state. **Current overall status:** Phases 1–7 **code and automated tests complete** — `npm run validate`, `npm run typecheck`, `npm test` (**22 files, 345 tests passing**, verified across repeated runs with zero `act(...)` warnings), `npm run test:coverage` (**99.43% lines / 98.28% branches / 100% functions** on `src/engine/**`), and `npm run build` (including PWA `sw.js` generation) all pass, and `npm start` serves `dist/` (verified HTTP 200 for `/`, `/sw.js`, `/manifest.webmanifest`). `README.md` is written and published. Only **manual QA on physical phones** remains outstanding.

### Phase 1 — Scaffold, Theme, Mode Catalog & Descriptions — ✅ Code Complete
- Initialized Vite 6 + React 18.3 + TypeScript 5.7 project in `/Users/srihari_s/projects/imposter`.
- Installed & configured Tailwind CSS v4 (`@tailwindcss/vite`), `lucide-react`, `canvas-confetti`, `zustand`, `vite-plugin-pwa`, Vitest + Testing Library. (`framer-motion` installed but unused; Playwright not installed.)
- Created `src/index.css` neon tokens (dark default + `html[data-theme='light']`), local `@fontsource` fonts (Fredoka, Space Grotesk, Inter).
- Built `src/data/modesContent.ts` (`MODES_CONTENT`, `MODE_LIST`) with taglines, descriptions, rules steps, example rounds, win conditions, scoring tables, and tips.
- Built `HomeView` with 3 `ModeCard`s + `RulesModal` + Resume/Scoreboard card. Base UI primitives in `src/components/ui.tsx` (`Button`, `Card`, `Modal`, `Badge`, `Toggle`, `SegmentedControl`, `Stepper`, `FieldLabel` — `Modal` serves sheet/dialog use, no separate `Sheet`).

### Phase 2 — Shared Foundation (Storage, Packs, Roster, Timer, Privacy) — ✅ Code Complete
- Zustand v5 `persist` stores (`version: 1`): `useSettingsStore` (`imposter.settings.v1`), `usePacksStore` (`imposter.packs.v1`), `useSessionStore` (`imposter.session.v1`, embeds `savedRoster`).
- 8 built-in packs (480 words) + 252 pairs + `scripts/validate-packs.mjs` (prebuild + `npm run validate`).
- `PacksManagerView` with custom pack CRUD modal, custom pair creation/deletion, built-in pack & pair-category toggles, atomic JSON import + Blob download / preview / copy export.
- `PlayerRosterEditor` with 16 emojis, 8 neon colors, inline rename, min/max player validation (`minPlayersForMode` / `maxPlayersForMode`).
- `useWallClockTimer` + `TimerRing` (+30s, pause, reset, final-10s tick, time-up sound/vibrate), `HoldButton` + `HoldToRevealCard` (neutral pass shield branch built in) + `usePrivacyGuard`, `TurnOrderTracker`, `BallotScreen` (Secret/Open) + `VoteResultPanel`, pure `voting.ts` + `ballot.ts`, `sound.ts`, `haptics.ts`, `useWakeLock`, `wordMatch.ts`.
- Zero-dep Node server `server/index.mjs` (`npm start`, port 4173, LAN URLs printed).

### Phase 3 — Mode 1: Secret Word Imposter (Full Loop) — ✅ Code Complete & Tested
- `src/engine/secretWord/reducer.ts`: `makeRng(seed)` shuffle, `getMaxImposters`/`clampImposterCount` (1–3), 3 hint levels, `impostersKnowEachOther`, clue order + per-clue-round rotation + session `startingCursor` rotation, discussion timer, secret/open voting, revote, multi-imposter continuation, parity check, `wrongVoteRule`, blind vs named final guess, exact outcome reason codes.
- Views: `SetupView`, `RevealView`, `SecretWordPlayView` (embeds `BallotScreen`, `VoteResultPanel`, and `FinalGuessPanel` — voting and final-guess views are shared components rather than separate `VoteView.tsx`/`FinalGuessView.tsx` files), `ResultsView`.
- Multi-round: `nextRound` keeps scores, increments `startingCursor`, tracks `usedWordKeys` with auto-recycle, preserves round `config`.
- Unit tests (`src/test/unit/secretWord.test.ts`, `35` tests) and full RTL flow tests (`src/test/integration/secretWordFlow.test.tsx`, `11` tests) passing.

### Phase 4 — Mode 2: Undercover (Full Loop) — ✅ Code Complete & Tested
- `src/engine/undercover/reducer.ts`: pair pick via `pickNextPair` (`filterPairs` + `usedPairIds` no-repeat/recycle), word-only reveal (`assignedWord` never labeled civilian/undercover), description order & rotation, `elimination-reveal` (word reveal), `lastGuessEnabled` (`last-guess` with `SUBMIT_LAST_GUESS`), parity win (`ucCount >= civCount`, fixed — no configurable numeric parity slider), scoring.
- `SetupView` Undercover config: active pair categories, difficulty filter, last-guess toggle, timer/vote settings (no parity count field).
- `UndercoverPlayView` reusing `BallotScreen`, `VoteResultPanel`, `FinalGuessPanel`, `ResultsView`.
- Unit tests (`src/test/unit/undercover.test.ts`, `24` tests) and full RTL flow tests (`src/test/integration/undercoverFlow.test.tsx`, `7` tests) covering caught wrong/right last guess, parity, and 2-UC continuation passing.

### Phase 5 — Mode 3: Space Sabotage — ✅ Code Complete & Tested
- 5 mini-games (`WireConnect`, `PatternSequence`, `HoldAndRelease`, `QuickSort`, `SymbolMatch`) + `MiniGameHost` (deterministic pick per task index + actor length, 45s full-credit auto-complete — no half-credit penalty).
- `src/engine/sabotage/reducer.ts` (all logic co-located; **no separate `tasks.ts`**):
  - Reveal (role + optional partner names), `actionQueue` private turns behind `action-shield` + `usePrivacyGuard`.
  - Crewmate: Do Tasks (`tasksPerTurn` mini-games), Fix Sabotage (clears crisis, consumes whole turn), Call Emergency Meeting (crewmate-only, once per player per game via `emergencyUsed` — more specific than draft: not "once per player per game for everyone", only crewmates can call it).
  - Imposter: Fake Task (0 units), Eliminate (max 1/phase shared `killUsedThisPhase`, `killCooldownPhases` default 0, all imposter targets always blocked), Sabotage (3 kinds, `sabotageCooldownPhases` default 1).
  - Report ("Body Reported!" vs no bodies; ghosts marked via `isAlive: false` + `eliminatedRound`; ghosts excluded from `actionQueue` and `votingVoterIds`).
  - Discussion (`discussionSeconds` default 120s, halved under Lights Out), Voting (plurality/majority, skip, revote/none, secret/open), Ejection (`confirmEjects` default OFF).
  - Win checks: `all-imposters-ejected`, `task-bar-complete` (immediate), `imposter-parity` (immediate after kill + on `CONTINUE_AFTER_EJECTION`), `reactor-meltdown` (`CHECK_TIMERS` across phases).
  - Scoring: crew +2 (+1 personal `tasksCompleted >= 2`, ghosts included); imposters +3 (+1 if task ratio < 0.5).
- `SabotagePlayView` renders all phases + `TaskBar` (Comms Scramble scrambling support) + private turn shields. Unit tests (`src/test/unit/sabotage.test.ts`, `64` tests) and full RTL flow tests (`src/test/integration/sabotageFlow.test.tsx`, `13` tests) passing.

### Phase 6 — Multi-Round Scoring Polish, PWA & Offline — ✅ Code Complete (`README.md` written; offline device QA pending)
- `ScoreboardPanel` (totals + `lastRoundPoints` deltas + `completedRounds`), `ResultsView` round history log + `Edit Players` modal, `PodiumView` with top-3 layout, `fireCelebration(reduceMotion)` confetti, **Play Again** (→ `SetupView` for fresh session/reset scores) and **Back to Home** (`clearSession`).
- `vite-plugin-pwa`: manifest (`Imposter Party` / `Imposter`, `standalone`, `#0B0E1A`, `portrait`), real generated PNG icons (192, 512, apple-touch) + SVG, Workbox precache including `woff2` fonts, `registerType: 'autoUpdate'` with `registerSW({ immediate: true })` loaded dynamically only in `import.meta.env.PROD` (silent auto-update, no update toast banner).
- `SettingsView` as-built: Sound FX toggle (no volume slider), Haptics toggle, Keep Screen Awake toggle, Reduce Motion toggle, Theme segmented control (Dark/Light), Hold-to-Reveal duration (Quick 0.4s / Standard 0.7s / Extra Safe 1s). Data section: **Clear Saved Game Session**, **Delete All Custom Packs & Pairs**, **Reset Settings to Default** (each with inline confirmation notice where applicable — note: `clearSession` and delete-all buttons execute immediately on click and show a status notice rather than a confirm dialog). No default timer durations or scoring-weight editors in Settings (timers are per-game in Setup; scoring weights are fixed in `scoring.ts`). Export/Import of custom data lives in `PacksManagerView`, not Settings.
- Resume banner on Home (`Resume Game` / `View Results` + `Discard` with `window.confirm`).
- `README.md`: **written** (setup, Node `~/.local/bin` PATH note, dev/start/build/test scripts, port `4173` static server, PWA/offline behavior, browser-only storage note, architecture overview, and free static-hosting notes). Committed and pushed to GitHub.

### Phase 7 — Full Testing, QA & Release Hardening — ✅ Automated Testing Complete (manual device QA pending)
- Vitest configured (`environment: 'jsdom'`, `globals: true`, `css: false`, `setupFiles: ['./src/test/setup.ts']`, coverage provider `v8` scoped to `src/engine/**/*.ts` excluding `types.ts` and tests, `reporter: ['text', 'html']`, no `thresholds` key configured in `vite.config.ts`). Test-only plugin `test-pwa-register-stub` in `vite.config.ts` stubs `virtual:pwa-register` in Vitest. `src/test/setup.ts` provides jest-dom matchers, auto `cleanup`, `localStorage.clear()`, store resets (`savedRoster` preserved across tests — integration suites reset it explicitly in `beforeEach`), `canvas-confetti` / `AudioContext` / `matchMedia` / `navigator.vibrate` / `window.confirm` mocks, and a `PointerEvent` polyfill. Shared test helpers live in `src/test/helpers.ts` and `src/test/flowHelpers.ts`.
- **Unit suites (13 files):** `rng.test.ts` (5), `wordMatch.test.ts` (5), `voting.test.ts` (11), `roster.test.ts` (4), `scoring.test.ts` (38), `secretWord.test.ts` (35), `undercover.test.ts` (24), `sabotage.test.ts` (64), `ballot.test.ts` (18), `packsPairs.test.ts` (27), `packsStore.test.ts` (10), `sessionStore.test.ts` (14), `settingsStore.test.ts` (4).
- **RTL integration suites (9 files, replacing Playwright E2E — no Playwright installed, no `?seed=` URL parser):** `homeAndRules.test.tsx` (11), `secretWordFlow.test.tsx` (11), `undercoverFlow.test.tsx` (7), `sabotageFlow.test.tsx` (13), `packsAndSettings.test.tsx` (15), `privacy.test.tsx` (11), `timer.test.tsx` (5), `ballotScreen.test.tsx` (8), `persistence.test.tsx` (5) — covering Home + Rules modals, full SW/UC/SS pass-and-play loops through Results and Podium, custom pack/pair CRUD and JSON import/export validation, hold-to-reveal secrecy & blur/visibility relock, secret/open ballot privacy & revotes, fake-timer wall-clock catch-up, and simulated browser-reload rehydration + neutral Resume cards.
- **Verified totals:** **22 test files, 345 tests passing** (repeated runs shuffle-independent, zero `act(...)` warnings); `npm run test:coverage` reports **99.43% lines, 98.28% branches, 100% functions** on `src/engine/**` (exceeding the ≥90% line target).
- Manual QA on real phones (iOS Safari & Android Chrome — offline airplane mode, touch hold, wake lock, safe-area insets, PWA install): **not yet performed** (code is in place: `100dvh`, `env(safe-area-inset-bottom)` utilities, local fonts, Workbox precache).
- Verified commands: `npm run validate`, `npm run typecheck`, `npm test`, `npm run test:coverage`, `npm run build` (all passing; `dist/` + `sw.js` generated); `npm start` serves `dist/` (HTTP 200 verified on test port).

---

## 12. Testing & Acceptance Criteria

> Legend below reflects **final automated verification status**: all code criteria below are both implemented and covered by passing unit/RTL tests (`345` tests across `22` files; `validate`/`typecheck`/`test`/`build` green). Only physical-device checks remain marked *(manual QA pending)*.

### 12.1 Global Acceptance Criteria
- [x] All 3 modes are selectable from Home (`ModeCard` **Play**) and each displays its **short description** on its card and a **full "How to Play" description** in `RulesModal` (rules steps, example round, scoring table, tips).
- [ ] App runs 100% offline after initial load (PWA Workbox precaches JS/CSS/HTML/fonts/icons; airplane-mode check on a real device is **manual QA pending**; `npm run build` producing `sw.js` verified).
- [x] Custom word packs and custom Undercover pairs can be created, edited (word packs), deleted, imported/exported (JSON text / file download), and selected for real games. *(Pair editing after creation is delete-and-recreate rather than an edit form.)*
- [x] Multi-round scores persist across rounds and accumulate idempotently (`scoredRoundIds`); `PodiumView` ranks by points desc (tie-broken alphabetically by name via `localeCompare`).
- [x] Imposter count (1–3 where allowed by `getMaxImposters`) and Imposter hints (`none` / `category` / `category-first-letter`) work as configured.
- [x] Timers are wall-clock accurate (`useWallClockTimer` end-timestamp math), pausable, extendable (`+30s`), and trigger sound/vibration alerts (when enabled in Settings).
- [x] Both Secret Ballot and Open Vote work, handle Skip (`'skip'` candidate) and ties (`revote` once or `none`), and never render prior voters' choices on subsequent pass shields.
- [x] Switching apps / window blur during a reveal (`usePrivacyGuard`) immediately hides secret content, and refreshing boots to Home's neutral Resume card rather than a secret screen. *(Physical phone screen-lock test is manual QA pending.)*

### 12.2 Mode-Specific Acceptance Criteria
- [x] **Secret Word:** Wrong civilian vote behavior matches `wrongVoteRule` (`final-guess` blind guess vs `imposter-wins` immediate `wrong-vote-imposter-wins`); caught imposters get a final guess with `evaluateGuess` fuzzy typo confirmation; 2–3 imposters require catching all imposters subject to parity (`imposters-majority`); results show clear winner banner + reason.
- [x] **Undercover:** Players see only their `assignedWord` (never a role label); eliminated player's word is always revealed on `elimination-reveal` (`eliminated?.assignedWord`, `confirmEjects` is not part of Undercover and its Setup toggle is hidden); `lastGuessEnabled` controls the `last-guess` steal chance; parity win triggers at `ucCount >= civCount` (fixed threshold, not configurable).
- [x] **Space Sabotage:** Every living non-ghost player gets a private action turn per Action Phase behind `action-shield`; max 1 kill per Action Phase (`killUsedThisPhase`); Crew Task Bar only increases from real crew `TASK_COMPLETED` (fake tasks give 0); Reactor Meltdown wall-clock countdown continues through Skip votes and meetings (`CHECK_TIMERS`); Ghosts cannot vote (`votingVoterIds` alive-only) or take action turns (`actionQueue` alive-only); parity, task-bar, ejection, and reactor win conditions implemented in pure reducer and verified by 64 unit tests + 13 RTL flow tests.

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

## 14. Default Settings Reference (as-built defaults)

Sensible defaults so the game is fun immediately while knobs are adjustable in Setup (mode config) or Settings (app preferences). Sources: `DEFAULT_SECRET_WORD_CONFIG`, `DEFAULT_UNDERCOVER_CONFIG`, `DEFAULT_SABOTAGE_CONFIG`, `DEFAULT_SETTINGS` (`src/store/useSettingsStore.ts`), and `SetupView` initial state.

| Setting | Default Value (as-built) |
|---|---|
| Players min / max (`minPlayersForMode` / `maxPlayersForMode`) | Secret Word: **3–16** · Undercover: **4–16** · Space Sabotage: **4–12** |
| Imposter count default & max (`getMaxImposters`) | Secret Word: **1** (max `max(1, min(3, floor((n-1)/2)))` → up to 3 at 7+ players) · Undercover: **1** (max 2 at ≥5 players) · Space Sabotage: **1** (max 2 at ≥7 players, hard cap — not overridable) |
| Imposter Hint (`hintLevel`, Secret Word) | **`'category'`** (options: `none`, `category`, `category-first-letter`) |
| Imposters Know Each Other (`impostersKnowEachOther`) | Secret Word: **OFF** · Space Sabotage: **ON** · Undercover: toggle exists in Setup (defaults OFF) but Undercover never shows partner names (UI explicitly notes words only). |
| Discussion Timer (`discussionSeconds`) | Secret Word: **90s** · Undercover: **90s** · Space Sabotage: **120s** (Setup `SegmentedControl` presets: **45s, 60s, 90s (default selected per mode), 120s** — no Off preset or custom input; SS Lights Out halves this during discussion) |
| Clue / Describe Turn Timer | **Not implemented** in v1 |
| Voting Mode (`votingMode`) | **`'secret'`** (Secret Ballot). Switchable in Setup and during `'voting'` before ballots are cast via `BallotScreen` |
| Vote Reveal (`voteReveal`) | **`'tap'`** (Tap to Reveal — breakdown collapsed behind a button on `VoteResultPanel`, elimination/ejection reveal, and Round History). Options: `'hidden'` (Keep Secret), `'auto'` (Auto-Show). Never shown while voting. |
| Vote Rule (`voteRule`) & Tie Rule (`tieRule`) | **`'plurality'`** ("Most Votes", Skip `'skip'` competes as a target) + **`'revote'`** ("Revote Once" among tied players, Skip still allowed; second tie → No Elimination). Alternatives: `'majority'` (Strict Majority `> voters/2`), `'none'` (No Elimination on tie). |
| Confirm Ejects (`confirmEjects`) | Secret Word: **ON** (shows Imposter/Civilian text on `elimination-reveal` and names guesser on `FinalGuessPanel`; OFF hides both — `finalGuesserId` still scored internally) · Undercover: **not in `UndercoverConfig` and hidden in `SetupView`** (eliminated player's word is always revealed; no role label shown) · Space Sabotage: **OFF** (when OFF, `eject-result` says the player was ejected without revealing their role) |
| Secret Word Wrong Vote Rule (`wrongVoteRule`) | **`'final-guess'`** (hidden imposter gets blind final guess, `finalGuesserId = null`); alternative `'imposter-wins'` (`'imposter-wins'`) |
| Undercover Last Guess (`lastGuessEnabled`) | **ON** (`true`) |
| Undercover Parity Threshold | Fixed rule `aliveUndercovers >= aliveCivilians` (`ucCount >= civCount`, checked on `CONTINUE_AFTER_ELIMINATION` after `ucCount === 0` check) — **not configurable** |
| Space Sabotage `tasksPerTurn` & `totalTaskGoal` | **`tasksPerTurn: 2`** (Setup stepper 1–3). `totalTaskGoal = startingCrewCount × tasksPerTurn × 3` — at default 2 tasks/turn this equals `startingCrewCount × 6` (e.g., 4 crew → 24 units; 3 crew → 18 units; 8 crew with 2 imposters = 6 crew → 36 units) |
| Space Sabotage Kill & Sabotage Cooldowns | `killCooldownPhases: 0` (kill cap `killUsedThisPhase` still limits to **1 kill per Action Phase shared across all imposters**); `sabotageCooldownPhases: 1`; `reactorSeconds: 60` (not exposed as a Setup slider — config default) |
| Sound FX / Haptics / Keep Screen Awake / Reduce Motion / Theme / Hold Duration | `soundEnabled: true` · `hapticsEnabled: true` · `keepScreenAwake: true` · `reduceMotion: false` · `theme: 'dark'` · `holdSeconds: 0.7` (Settings offers 0.4 / 0.7 / 1.0) |

---

## 15. Implementation Status & As-Built Changelog

This section is the single consolidated record of how the delivered codebase differs from the initial draft plan. Individual sections above have already been updated inline with these as-built facts.

### 15.1 Running & Building the App (verified commands)

```bash
# If using a non-interactive shell, ensure local Node 22 is on PATH:
export PATH="$HOME/.local/bin:$PATH"

npm install                 # already installed in node_modules
npm run dev                 # Vite dev server on http://localhost:5173/ (+ LAN URL via host: true)
npm run validate            # scripts/validate-packs.mjs — 8 packs / 480 words + 252 pairs
npm run typecheck           # tsc --noEmit (strict, noUnusedLocals, noUnusedParameters)
npm run build               # prebuild validate → tsc --noEmit → vite build (emits dist/ + manifest + sw.js)
npm start                   # node server/index.mjs → serves dist/ on port 4173 (PORT/HOST env overrides)
npm test                    # vitest run — 22 files, 345 tests passing
npm run test:coverage       # vitest run --coverage (v8) — src/engine/**: 99.43% lines, 98.28% branches, 100% funcs
```

- `npm start` requires `dist/` to exist (exits with an error message if `dist/index.html` is missing; run `npm run build` first).
- PWA service worker registration only runs in production builds (`import.meta.env.PROD` dynamic import of `virtual:pwa-register` with `immediate: true`). Dev mode runs without a service worker so HMR is never stale.

### 15.2 Feature Completeness Summary

| Requirement | Status | Where it lives |
|---|---|---|
| 3 modes playable on Local Pass & Play | ✅ Implemented | `src/engine/{secretWord,undercover,sabotage}/reducer.ts`, views in `src/views/` |
| Each Home mode card has description + How to Play modal (rules, examples, scoring) | ✅ Implemented | `ModeCard.tsx`, `RulesModal.tsx`, `src/data/modesContent.ts` |
| Built-in word packs (8 × 60 = 480 words) + custom pack CRUD | ✅ Implemented | `src/data/packs/`, `usePacksStore.ts`, `PacksManagerView.tsx` |
| Undercover pairs (252 built-in, ≥200 target met) + custom pairs | ✅ Implemented (edit = delete + recreate for custom pairs; custom pair category fixed `'Custom'`) | `src/data/pairs/`, `PacksManagerView.tsx` |
| JSON import/export with validation | ✅ Implemented (paste textarea + Blob download + preview/copy; no `<input type="file">` picker) | `importCustomData` (atomic validation) / `exportCustomData` |
| Timer & voting flow (wall-clock timer, Secret Ballot & Open Vote, Skip, ties/revote) | ✅ Implemented (presets 45/60/90/120s only — no Off preset, no custom s input, no per-player clue soft timer, +30s only in `TimerRing`) | `useWallClockTimer.ts`, `TimerRing.tsx`, `DiscussionPanel.tsx`, `BallotScreen.tsx`, `VoteResultPanel.tsx`, `voting.ts`, `ballot.ts` |
| Multi-round scoring (scoreboard, starting rotation, podium, round history) | ✅ Implemented (`ScoreboardPanel` & `PodiumView` list current `session.players`; `PodiumView` Play Again goes to Setup to start a fresh session) | `scoring.ts`, `useSessionStore.ts`, `ScoreboardPanel.tsx`, `ResultsView.tsx`, `PodiumView.tsx` |
| Multiple imposters & hints (1–3 SW with bounded max, 1–2 UC/SS bounded max, hint levels, know-each-other toggle) | ✅ Implemented (UC never shows partner names; SS always blocks targeting imposters) | `roster.ts`, `SetupView.tsx`, reducers |
| Privacy safeguards (neutral pass screens, hold-to-reveal, blur/visibility relock, neutral reload) | ✅ Implemented (no confirm dialog on in-game Home — session autosaves instead; confirm only on Discard) | `HoldButton.tsx`, `HoldToRevealCard.tsx`, `usePrivacyGuard.ts`, `App.tsx` |
| Offline PWA (local fonts, Web Audio synth sounds, manifest, icons, service worker) | ✅ Implemented (`framer-motion` unused — CSS transitions used; icons are PNG+SVG) | `vite.config.ts`, `scripts/generate-icons.mjs`, `src/utils/sound.ts` |
| Zero-dep Node static server for LAN / `npm start` | ✅ Implemented | `server/index.mjs` |
| Unit & React Testing Library tests | ✅ Complete & passing (13 unit files + 9 RTL integration files = 22 files, 345 tests; engine line coverage 99.43%) | `src/test/unit/`, `src/test/integration/`, `src/test/helpers.ts`, `src/test/flowHelpers.ts` |
| Playwright E2E | ❌ Intentionally not used (not installed; RTL integration tests cover flows) | — |
| `README.md` | ✅ Written & pushed | root |

### 15.3 Consolidated Implementation Differences from Initial Draft

1. **Stack & Navigation**
   - React **18.3.1** (not 19), TypeScript **5.7**, Vite **6**, Tailwind **4**, Zustand **5** (`version: 1` persist stores).
   - **No `react-router-dom`:** `App.tsx` holds `Screen` (`{ name: 'home' } | { name: 'setup'; mode } | { name: 'play' } | { name: 'podium' } | { name: 'packs' } | { name: 'settings' }`) in `useState`. On active game `round.phase === 'round-over'`, `App.tsx` renders `ResultsView` directly. Browser Back never walks through private screens; reload always boots to Home.
   - **No `?seed=` URL query param parsing:** deterministic `seed` is a prop/param on `SetupView` / `startSession` / `create*Round` / `nextRound`. When `seed` is provided, `roundSeed` = `` `${seed}:round:${roundNumber}` ``; `ResultsView` calls `nextRound(packs, pairs, roster)` without passing a seed, so UI-driven subsequent rounds fall back to `crypto` randomness unless `nextRound` is called programmatically with a seed.

2. **Data Model, Phases & Persistence**
   - Interfaces: `RosterPlayer`, `SessionPlayer`, `SecretWordRoundState` / `UndercoverRoundState` / `SabotageRoundState`, configs nested under `round.config`, nullable (`string | null`) fields for `lastEliminatedId` / `finalGuesserId` / `outcome` / etc. `RoundOutcome.winner` is `'civilians' | 'imposters' | 'undercover' | 'crewmates'` (`'undercover'` singular).
   - Phase strings are **kebab-case** (`'vote-result'`, `'elimination-reveal'`, `'final-guess'`, `'round-over'`, `'action-shield'`, `'action-turn'`, `'eject-result'`, `'last-guess'`); no `'revote'` phase (revote re-enters `'voting'` with `isRevote: true` and `revoteCandidateIds`). `RESOLVE_VOTE_RESULT` handles revote/skip/none/eliminate transitions.
   - `Vote` lives in `src/engine/voting.ts` with `targetId: string` (`'skip'` is a plain string). `VoteResolution` = `{ type: 'eliminate'; targetId } | { type: 'skip' } | { type: 'revote'; candidateIds } | { type: 'none'; reason }`.
   - Scores are `Record<string, number>` (`session.scores`, `session.lastRoundPoints`), plus `scoredRoundIds` for idempotency and `history: RoundHistoryItem[]`.
   - Exactly **three** `localStorage` keys, all `version: 1`: `imposter.settings.v1`, `imposter.packs.v1` (not `imposter.customPacks.v1`), `imposter.session.v1` (includes `savedRoster`, so no `imposter.roster.v1`).

3. **Mode Rules & Scoring As-Built**
   - **Secret Word:**
     - Parity `impCount > 0 && impCount >= civCount` checked **before** all-caught/wrong-vote logic on `CONTINUE_AFTER_ELIMINATION` → `imposters-majority`.
     - All imposters caught (`impCount === 0`) → `final-guess` with `finalGuesserId = lastEliminatedId` (last caught imposter).
     - Civilian eliminated while `impCount === 1`: `wrongVoteRule === 'imposter-wins'` → immediate `wrong-vote-imposter-wins`; `'final-guess'` → `final-guess` with `finalGuesserId = null` (blind guess — guesser identity never revealed). Civilian eliminated while `impCount >= 2` (and outnumbered check passed) → next clue round.
     - `confirmEjects` (default ON) hides role confirmation on `elimination-reveal` and passes `guesserName: null` to `FinalGuessPanel` when OFF. Skip/no-elimination votes go straight to next clue round (`startNextClueRound`), not `elimination-reveal`.
     - Scoring: Civilians win → all civilians (+2, +1 if in `lastVotes` for an imposter, regardless of `votingMode`); Imposters win → +3 each, or +4 for `finalGuesserId` on `final-guess-correct` when `finalGuesserId` is non-null (+3 for other imposters). Edge case: a blind wrong-vote final guess (`finalGuesserId === null`) that is correct scores +3 to imposters rather than +4 for the guesser.
   - **Undercover:**
     - Reveal shows `assignedWord` only. `elimination-reveal` always shows `eliminated?.assignedWord`; `confirmEjects` not applicable (Setup toggle hidden).
     - Parity fixed at `ucCount >= civCount` (no numeric threshold config); checked after `ucCount === 0` branch on `CONTINUE_AFTER_ELIMINATION`.
     - When `ucCount === 0`: `lastGuessEnabled` ON → `last-guess` at `civilianWord` with `finalGuesserId = lastEliminatedId` (`SUBMIT_LAST_GUESS`); OFF → `undercover-caught` immediately.
     - Scoring: Civilians win → living civilians only (+2, +1 `lastVotes` UC bonus in either voting mode). `undercover-last-guess-correct` → guesser 5, other `undercoverIds` 4 **only when `finalGuesserId` is non-null**; if `finalGuesserId` is `null`, falls back to the else branch awarding 4 to living `undercoverIds` only (0 to ejected UC). Parity → +4 to all `undercoverIds` (alive or `reasonCode === 'undercover-parity'`). Config `impostersKnowEachOther` is not part of `UndercoverConfig` (and UC reveal never displays partners regardless).
   - **Space Sabotage:**
     - `DEFAULT_SABOTAGE_CONFIG`: `killCooldownPhases: 0`, `sabotageCooldownPhases: 1`, `reactorSeconds: 60`, `tasksPerTurn: 2`, `confirmEjects: false`, `discussionSeconds: 120`, `impostersKnowEachOther: true`.
     - `totalTaskGoal = startingCrewCount * tasksPerTurn * 3`; `SabotageCrisis = { type, endsAt? }` (single active crisis; `FIX_SABOTAGE` clears it entirely and consumes the crewmate's whole turn). Lights Out halves discussion time and clears on `RESOLVE_VOTE_RESULT`; Comms Scramble scrambles task % display and clears on `RESOLVE_VOTE_RESULT`.
     - Reactor `endsAt` is wall-clock ms and `CHECK_TIMERS { nowMs }` is evaluated **before the action `switch`** in every phase except `'reveal'` and `'round-over'` (dispatched on an interval by `SabotagePlayView`) — persists through Skip votes and meetings.
     - `CALL_EMERGENCY_MEETING` is **living crewmate-only** (imposters cannot call it), once per player per round (`emergencyUsed`), goes directly to `'report'`.
     - Eliminate targets always exclude `role === 'imposter'` regardless of `impostersKnowEachOther`; max 1 kill/phase shared via `killUsedThisPhase`; parity checked immediately on kill.
     - Mini-games auto-complete after **45s** via normal `onComplete` (full completion — no half-credit button). `END_TURN_EARLY` exists in reducer.
     - Scoring: Crew win → every crewmate (including Ghosts) +2, +1 if personal `tasksCompleted >= 2`; Imposter win → +3 to every `imposterIds` (including ejected imposters), +1 if final task ratio `< 0.5`.

4. **Voting, Ballot & Word Match Rules**
   - `'skip'` competes as a target under `'plurality'`; `'majority'` requires strict `> eligibleVoterIds.length / 2` (else `{ type: 'none', reason: 'no-majority' }`).
   - Revote `candidateIds` excludes `'skip'` but `isTargetAllowed` still permits voting `'skip'` during a revote. Revote happens at most once (`!isRevote`); subsequent tie or `tieRule: 'none'` yields `{ type: 'none', reason: 'tie' }`.
   - Self-votes rejected (`voterId !== targetId`). Bulk `SUBMIT_VOTES` (`applySubmitVotes`) requires the exact set of remaining voters (`votingVoterIds.slice(currentVoterIndex)` — all present, no extras/duplicates, valid non-self targets, revote candidate restriction enforced); secret `CAST_VOTE` enforces single expected voter at `currentVoterIndex`.
   - `BallotScreen` secret ballot confirm uses `HoldButton` (`holdMs = 400`) and never displays prior votes; tallies appear only on `VoteResultPanel` after phase `'vote-result'`. Per-voter "who voted for whom" breakdown (`VoteBreakdown`) is opt-in/post-ballot only via `config.voteReveal` (`'hidden' | 'tap' | 'auto'`, default `'tap'`), also available on elimination/eject reveal and Round History (`ballotHistory` tracks initial + revote ballots).
   - `evaluateGuess` thresholds: `'exact'` on normalized equality; `'close'` on `s`/`es` plural-only difference or Levenshtein `≤ 1` (target length ≤ 8) / `≤ 2` (target length > 8); else `'wrong'`. Final-guess actions: `SUBMIT_FINAL_GUESS` (SW) and `SUBMIT_LAST_GUESS` (UC), each accepting `{ guess, isCorrect? }`.

5. **Packs, Settings & UI Structure**
   - Used-word tracking is in `useSessionStore` (`usedWordKeys` formatted `` `${packId}::${normalizeWord(word)}` ``, `usedPairIds`), auto-recycles with `recycled: true` return field — no toast, no "Reset used words" button in Packs UI (starting a new session resets used lists).
   - Custom packs/pairs CRUD in `PacksManagerView` with modals; `addCustomPair` defaults `difficulty = 'medium'`, category `'Custom'`. Import accepts `{ version: 1, packs: [{ name, words }], pairs: [{ civilianWord, undercoverWord, difficulty }] }` or a bare array of packs, validated atomically for entry shape (then applied item-by-item: unknown `difficulty` coerces to `'medium'`, pack names are not deduped, duplicate unordered pairs are skipped rather than aborting, and `{}` returns `'No packs or pairs found to import.'`).
   - Other verified engine/store quirks (see §10 table for full behavior): `filterPairs` falls back to its input `pairs` array when 0 match the difficulty; `partnerIds` is always populated on SW/SS imposters (UI gates display via `impostersKnowEachOther`); a player–`skip` tie produces a 1-candidate revote (`candidateIds: [playerId]`); `applySubmitVotes` with empty `incoming` on an already-complete ballot slice returns `ok: true` and re-resolves.
   - Settings only include `soundEnabled`, `hapticsEnabled`, `keepScreenAwake`, `reduceMotion`, `theme`, `holdSeconds` — no default timer/scoring-weight editors, no sound volume slider. Data buttons (`Clear Saved Game Session`, `Delete All Custom Packs & Pairs`) execute immediately on click with a status notice (Home **Discard** uses `window.confirm`).
   - Flat `src/components/` with `ui.tsx` primitives (no `ui/` subfolder, no `Sheet` component — `Modal` used everywhere, no `PassShield.tsx` file — pass shields are branches of `HoldToRevealCard`/`BallotScreen`/`SabotagePlayView`, no `VoteView.tsx` or `FinalGuessView.tsx` — `BallotScreen`/`VoteResultPanel`/`FinalGuessPanel` embedded in `*PlayView.tsx`). `sabotage` logic all in `reducer.ts` (no `tasks.ts`). `minigames/` is a top-level folder under `src/`, matching plan.
   - CSS transitions instead of `framer-motion` (installed but unimported); `canvas-confetti` wrapped in `src/utils/confetti.ts` with `reduceMotion` suppression.
   - Testing: Vitest + React Testing Library + jest-dom + user-event + jsdom + `@vitest/coverage-v8`; Playwright excluded; tests live under `src/test/{unit,integration}/` matched by `src/**/*.{test,spec}.{ts,tsx}`.

### 15.4 Remaining Work Checklist
- [x] Run unit tests (`src/test/unit/` — 13 files, 259 tests passing: `rng` 5, `wordMatch` 5, `voting` 11, `roster` 4, `scoring` 38, `ballot` 18, `packsPairs` 27, `packsStore` 10, `sessionStore` 14, `settingsStore` 4, `secretWord` 35, `undercover` 24, `sabotage` 64).
- [x] Add React Testing Library integration tests (`src/test/integration/` — 9 files, 86 tests passing): Home & Rules modals (`homeAndRules`), full SW / UC / SS flows (`secretWordFlow`, `undercoverFlow`, `sabotageFlow`), Packs CRUD & Settings (`packsAndSettings`), `HoldToRevealCard` & privacy guard (`privacy`), `BallotScreen` vote secrecy & revote UI (`ballotScreen`), `useWallClockTimer` fake-timer accuracy (`timer`), session persistence + neutral reload/Resume flow (`persistence`).
- [x] Achieve and verify strong engine coverage (`npm run test:coverage` → **99.43% lines / 98.28% branches / 100% functions** on `src/engine/**`, target ≥90% lines exceeded; note `vite.config.ts` sets `include`/`exclude` for coverage but no numeric `thresholds` gate).
- [x] Write root `README.md` (setup, Node PATH note, dev/start/build/test scripts, port 4173 static server, PWA/offline behavior, architecture overview) and update the `README.md` status notes in §7.2, §11 Phase 6, §15.2 above.
- [x] Final verification pass: `npm run validate`, `npm run typecheck`, `npm test` (345/345 across repeated runs, 0 warnings), `npm run test:coverage`, and `npm run build` all green; `npm start` verified serving `dist/` with HTTP 200 (`/`, `/sw.js`, `/manifest.webmanifest`).
- [ ] Manual device QA (outside automated environment — the only open item): real iOS/Android browser touch hold-to-reveal, airplane-mode offline reload of installed PWA, screen lock/app-switch relock, Wake Lock, audio unlock on first tap.
