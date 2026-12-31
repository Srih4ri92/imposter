# Imposter Party

A **local pass-and-play** social deduction party game for a group sharing **one device** (phone, tablet, or laptop). Built with **React 18 + TypeScript + Vite 6 + Tailwind CSS v4 + Zustand v5**, installable as an **offline PWA**, with zero backend or account requirements.

## Game Modes

Each mode card on the Home screen shows its description and a **How to Play** modal with numbered rules, an example round, scoring table, and tips.

1. **Secret Word Imposter** — Civilians know a secret word; 1–3 Imposters do not. Give one-word clues in turn, debate, and vote. Caught Imposters get **one final guess** to steal the win; hidden Imposters win by reaching parity with civilians (or surviving a wrong vote under hardcore rules). Optional Imposter hints: none, category, or category + first letter.
2. **Undercover** — Everyone gets a secret word from a closely related pair (Civilian Word vs Undercover Word), but **nobody sees a role label** — you only see your word. Describe in turn, vote out suspects (only their word is revealed), and catch all Undercovers. A caught Undercover gets one last chance to guess the Civilian Word (toggleable). Undercovers win by reaching parity.
3. **Space Sabotage** — Crewmates complete quick mini-game tasks on secret private turns; Imposters fake tasks, secretly eliminate Crewmates (max 1 kill per Action Phase), and trigger crises (**Reactor Meltdown**, **Lights Out**, **Comms Scramble**). Report bodies, debate, vote/eject (Plurality or Strict Majority, Skip vote, tie revote), or call an Emergency Meeting (Crewmates only, once per game). Crewmates win by ejecting all Imposters or filling the Crew Task Bar; Imposters win by reaching parity or letting Reactor Meltdown hit zero.

Full design, rules, scoring formulas, and as-built architecture notes are documented in **[`plan.md`](./plan.md)** (see especially §15 *Implementation Status & As-Built Changelog*).

---

## Prerequisites (Node.js)

- **Node.js 20+** (developed and verified on **Node v22.24.0**) and `npm`.
- On this machine, Node 22 is installed locally at `~/.local/node` and symlinked into `~/.local/bin`.
  - Interactive zsh shells load `~/.local/bin` via `~/.zshrc`.
  - In non-interactive shells or scripts, run first:
    ```bash
    export PATH="$HOME/.local/bin:$PATH"
    ```

---

## Quick Start (Development)

```bash
export PATH="$HOME/.local/bin:$PATH"   # only if node/npm are not already on PATH
npm install
npm run dev
```

- Dev server runs at **http://localhost:5173/** and prints a **Network** URL (e.g., `http://192.168.x.x:5173/`) because `host: true` is set in `vite.config.ts` — friends on the same Wi-Fi can open it in their browser, or just pass one device around.
- HMR works without a service worker getting in the way (PWA service worker registration is **production-only**).

---

## Production Build & LAN Server

```bash
npm run build     # runs prebuild pack validation -> tsc --noEmit -> vite build + PWA service worker
npm start        # serves dist/ via zero-dependency Node server (server/index.mjs)
```

- `npm start` listens on **port `4173`** by default (`http://localhost:4173/`) and binds to **`0.0.0.0`** so other devices on the same network can connect via the printed LAN URLs.
- Override with environment variables: `PORT=8080 HOST=127.0.0.1 npm start`.
- Serves `/assets/*` with immutable 1-year caching and HTML/manifest with `no-cache`, sets `Service-Worker-Allowed: /`, guards against path traversal, and falls back to `index.html` for unknown non-file routes.
- If `dist/index.html` is missing, `npm start` exits with an error telling you to run `npm run build` first.

---

## All npm Scripts

| Script | Command | What it does |
|---|---|---|
| `npm run dev` | `vite` | Starts the dev server on port 5173 (`host: true`). |
| `npm run validate` | `node scripts/validate-packs.mjs` | Validates all 8 word packs (60 unique words each, ≥8 packs, unique IDs) and 252 Undercover pairs (≥200 pairs, valid difficulty, distinct words, no duplicate pairs). |
| `npm run build` | `tsc --noEmit && vite build` | Runs `prebuild` (`npm run validate`) automatically, type-checks strictly, builds the production bundle into `dist/`, and generates `manifest.webmanifest` and the Workbox service worker (`sw.js`). |
| `npm start` | `node server/index.mjs` | Serves the built `dist/` folder for production / LAN play on port 4173. |
| `npm run preview` | `vite preview` | Alternative Vite static preview of `dist/`. |
| `npm run typecheck` | `tsc --noEmit` | Strict TypeScript check (includes `noUnusedLocals`, `noUnusedParameters`). |
| `npm test` | `vitest run` | Runs all unit and React Testing Library integration tests once (jsdom environment). |
| `npm run test:watch` | `vitest` | Runs Vitest in interactive watch mode. |
| `npm run test:coverage` | `vitest run --coverage` | Runs tests with V8 coverage (coverage scoped to `src/engine/**/*.ts`). |

Icons in `public/icons/` are already generated and committed. To regenerate them: `node scripts/generate-icons.mjs` (zero external dependencies, uses `node:zlib`).

---

## Testing

Tests live under `src/test/` and are executed with **Vitest + jsdom + React Testing Library + jest-dom**:

- `src/test/setup.ts` — jest-dom matchers, automatic `cleanup`, `localStorage` cleanup, store resets before each test, mocks for `canvas-confetti`, Web Audio `AudioContext`, `matchMedia`, `navigator.vibrate`, and `window.confirm`, and a `PointerEvent` polyfill.
- `src/test/unit/` — pure reducer tests (all phases, win conditions, scoring, voting, ballot rules), fuzzy word matching, seeded RNG, roster bounds/rotation, pack/pair selection and no-repeat recycling, and Zustand store CRUD/import-export/persistence/idempotent-scoring tests.
- `src/test/integration/` — UI flow tests for mode cards & rules modals, full Secret Word / Undercover / Space Sabotage pass-and-play rounds, privacy relock on blur/tab-hide, ballot secrecy, custom pack/pair management and import errors, wall-clock timers, and session persistence / resume.

Run a single file while developing:

```bash
npx vitest run src/test/unit/secretWord.test.ts
```

---

## Offline & PWA Behavior

- **100% offline assets:** Fonts (`Fredoka`, `Space Grotesk`, `Inter` via `@fontsource/*`), icons (`lucide-react` SVG components + local PNG/SVG app icons), words/pairs (bundled JSON), mini-games, and sound effects (synthesized live with the **Web Audio API** — no `.mp3` downloads) are all bundled locally. There are **zero CDN calls**.
- **Installable:** Includes a web app manifest (`Imposter Party` / `Imposter`, standalone display, `#0B0E1A` theme/background color, portrait orientation, 192px/512px/maskable/Apple-touch icons) and a Workbox service worker generated by `vite-plugin-pwa` that precaches the app shell and fonts and uses `navigateFallback` to `/index.html`.
- **Auto-update:** In production builds `App.tsx` dynamically loads `virtual:pwa-register` (`registerSW({ immediate: true })`) so updates apply automatically on reload.
- **To install on a phone/desktop:** Open the **production** server (`npm run build && npm start`) over localhost or LAN (note: browsers require HTTPS or `localhost` for service-worker installation on remote origins) and choose **Add to Home Screen** / **Install App** in the browser menu, then test in airplane mode.

---

## Pass-and-Play Privacy & Storage

### Privacy Safeguards
- Every secret screen starts behind a **neutral pass shield** (*"Pass the device to [Name]"*) — secret words/roles are **not mounted in the DOM** until unlocked.
- **Hold-to-Reveal:** Press and hold continuously (default **0.7s**, adjustable in Settings to 0.4s / 0.7s / 1s). Releasing early cancels. Once unlocked, tap **"Got it — Hide & Pass"** to lock and advance.
- **Auto-Relock (`usePrivacyGuard`):** Switching apps, locking the phone (`visibilitychange` → `hidden`), or window blur (`blur`) immediately snaps open secrets back to the pass shield without advancing to the next player.
- **Secret Ballot:** Each voter gets their own pass shield and private ballot; prior votes are never shown to subsequent voters, and tallies appear only after voting ends on `VoteResultPanel`. Final-guess screens never label a hidden Imposter when identity must stay secret.
- **Vote Breakdown (Who Voted for Whom):** After voting ends (never during `voting`), players can inspect who voted for each target (`VoteBreakdown` on `VoteResultPanel`, elimination/ejection reveal screens, and Round History on `ResultsView`). Setup → **Who Voted for Whom** (`voteReveal`) offers **Keep Secret** (`'hidden'`), **Tap to Reveal** (`'tap'`, default — collapsed behind a reveal button), or **Auto-Show** (`'auto'`). If a revote happens, both the initial ballot and the revote ballot are available (`ballotHistory`). It only reveals names and vote targets, never hidden roles.
- **Refresh Safety:** Reloading the browser always lands on the neutral **Home** screen with a **Resume Game** card — never directly on someone's revealed role.

### Local Browser Storage Only
All data stays in your browser's `localStorage` — nothing is sent to a server:

| Key | Contents |
|---|---|
| `imposter.settings.v1` | Sound, haptics, wake lock, reduce motion, theme (dark/light), hold-to-reveal duration |
| `imposter.packs.v1` | Custom word packs, custom Undercover pairs, active/disabled pack & pair-category toggles |
| `imposter.session.v1` | Active game session (autosaved every transition), scores, round history, starting-player cursor, used-word/pair tracking, and your saved player roster |

Because storage is per-browser/per-origin:
- Custom packs, scores, and an in-progress game survive page refreshes and browser restarts on the same device/browser.
- Clearing browser site data wipes custom packs and sessions. Export custom packs/pairs as JSON from **Word Packs → Export** to back them up or share them with friends (**Import** validates the entire JSON atomically before applying).

---

## Project Structure Overview

```text
src/
  engine/            # Pure TypeScript game logic — zero React imports
    secretWord/      # Secret Word reducer + defaults
    undercover/      # Undercover reducer + defaults
    sabotage/        # Space Sabotage reducer (tasks, crises, cooldowns, win checks)
    types.ts         # Shared types, configs, phases, RoundState union
    voting.ts        # Tally, plurality/majority, tie & revote resolution
    ballot.ts        # Single/bulk vote validation & state helpers
    scoring.ts       # Per-mode round scoring (pure)
    roster.ts        # Player bounds, max imposters, turn-order rotation
    rng.ts           # Seeded PRNG + crypto-random shuffle helpers
    wordMatch.ts     # Normalization + Levenshtein fuzzy guess matching
  store/             # Zustand v5 stores with versioned localStorage persistence
  data/              # Mode catalog & rules content, 8 word packs, 252 pairs, selection helpers
  components/        # Shared UI (cards, rules modal, hold-to-reveal, timer, ballots, scoreboard)
  minigames/         # 5 Space Sabotage task mini-games + MiniGameHost (45s anti-stuck timer)
  views/             # Home, Setup, Reveal, 3 Play views, Results, Podium, Packs Manager, Settings
  hooks/             # useWallClockTimer, usePrivacyGuard, useWakeLock
  utils/             # sound (Web Audio), haptics, confetti, storage, id helpers
  test/              # Vitest setup + unit & integration tests
server/index.mjs     # Zero-dependency production static server for dist/
scripts/             # Pack validator and zero-dependency PNG icon generator
```

For full details on type shapes, phase state machines, scoring formulas, and deliberate differences from early draft plans, see [`plan.md`](./plan.md).

---

## Troubleshooting

- **`node: command not found`** → Run `export PATH="$HOME/.local/bin:$PATH"` first.
- **`npm start` says `dist/index.html` not found** → Run `npm run build` first.
- **Port 4173 or 5173 already in use** → For `npm start`, use `PORT=4174 npm start`. For dev, run `npx vite --port 5174`.
- **No sound on iOS Safari** → Sound effects synthesize via Web Audio API, which unlocks on your first tap/press; make sure **Settings → Sound Effects** is ON and the device is not muted if Safari enforces the silent switch for your audio session.
- **Want to start fresh?** Go to **Settings → Data & Storage** to clear the saved game session, delete all custom packs/pairs, or reset settings to defaults.
