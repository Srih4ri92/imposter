import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  createSecretWordRound,
  secretWordReducer,
  type SecretWordAction,
} from '../engine/secretWord/reducer';
import {
  createUndercoverRound,
  undercoverReducer,
  type UndercoverAction,
} from '../engine/undercover/reducer';
import {
  createSabotageRound,
  sabotageReducer,
  type SabotageAction,
} from '../engine/sabotage/reducer';
import { computeRoundScores } from '../engine/scoring';
import { collectBallots } from '../engine/ballot';
import type { Vote } from '../engine/voting';
import { createRosterPlayer, maxPlayersForMode, minPlayersForMode } from '../engine/roster';
import { pickNextPair, pickNextWord } from '../data/pairs';
import type {
  GameMode,
  RosterPlayer,
  RoundState,
  SabotageConfig,
  SecretWordConfig,
  SessionPlayer,
  UndercoverConfig,
  VotingMode,
  WordPack,
  WordPair,
} from '../engine/types';

export interface RoundHistoryItem {
  roundId: string;
  roundNumber: number;
  mode: GameMode;
  summary: string;
  winnerLabel: string;
  pointsAwarded: Record<string, number>;
  /** Completed ballots for that round's final vote (includes initial ballot if a revote happened). */
  ballots?: Vote[][];
  /** Snapshot of player names/avatars so vote breakdowns still resolve removed players. */
  players?: { id: string; name: string; avatar: string }[];
}

export interface SessionData {
  mode: GameMode;
  players: SessionPlayer[];
  scores: Record<string, number>;
  lastRoundPoints: Record<string, number>;
  completedRounds: number;
  startingCursor: number;
  usedWordKeys: string[];
  usedPairIds: string[];
  activePackIds: string[];
  pairDifficulty: 'all' | 'easy' | 'medium' | 'tricky';
  round: RoundState;
  history: RoundHistoryItem[];
  scoredRoundIds: string[];
}

export type AnyRoundAction = SecretWordAction | UndercoverAction | SabotageAction;

export interface StartSessionParams {
  mode: GameMode;
  roster: RosterPlayer[];
  packs: WordPack[];
  pairs: WordPair[];
  pairDifficulty?: 'all' | 'easy' | 'medium' | 'tricky';
  secretWordConfig?: Partial<SecretWordConfig>;
  undercoverConfig?: Partial<UndercoverConfig>;
  sabotageConfig?: Partial<SabotageConfig>;
  seed?: string | number;
}

interface SessionStore {
  session: SessionData | null;
  savedRoster: RosterPlayer[];

  setSavedRoster: (roster: RosterPlayer[]) => void;
  startSession: (params: StartSessionParams) => { ok: boolean; error?: string };
  dispatchRound: (action: AnyRoundAction) => void;
  nextRound: (
    packs: WordPack[],
    pairs: WordPair[],
    rosterOverride?: RosterPlayer[],
    seed?: string | number,
  ) => { ok: boolean; error?: string };
  setVotingMode: (mode: VotingMode) => void;
  clearSession: () => void;
}

const DEFAULT_SAVED_NAMES = ['Alex', 'Sam', 'Maya', 'Leo'];

export function buildDefaultSavedRoster(): RosterPlayer[] {
  return DEFAULT_SAVED_NAMES.map((n, i) => createRosterPlayer(n, i));
}

function cleanRoster(roster: RosterPlayer[]): RosterPlayer[] {
  return roster
    .map((p) => ({ ...p, name: p.name.trim() }))
    .filter((p) => p.name.length > 0);
}

function buildRoundFromParams(
  mode: GameMode,
  roster: RosterPlayer[],
  roundNumber: number,
  startingCursor: number,
  usedWordKeys: string[],
  usedPairIds: string[],
  packs: WordPack[],
  pairs: WordPair[],
  pairDifficulty: 'all' | 'easy' | 'medium' | 'tricky',
  configs: {
    secretWordConfig?: Partial<SecretWordConfig>;
    undercoverConfig?: Partial<UndercoverConfig>;
    sabotageConfig?: Partial<SabotageConfig>;
  },
  seed?: string | number,
): {
  round: RoundState;
  nextUsedWordKeys: string[];
  nextUsedPairIds: string[];
} {
  const roundSeed = seed !== undefined ? `${seed}:round:${roundNumber}` : undefined;

  if (mode === 'secret-word') {
    const sel = pickNextWord(packs, usedWordKeys, roundSeed);
    const round = createSecretWordRound({
      roster,
      secretWord: sel.word,
      packId: sel.packId,
      packName: sel.packName,
      config: configs.secretWordConfig,
      roundNumber,
      startingCursor,
      seed: roundSeed,
    });
    return { round, nextUsedWordKeys: [...usedWordKeys, sel.key], nextUsedPairIds: usedPairIds };
  }

  if (mode === 'undercover') {
    const sel = pickNextPair(pairs, usedPairIds, pairDifficulty, roundSeed);
    const round = createUndercoverRound({
      roster,
      pairId: sel.pair.id,
      pairCategory: sel.pair.category,
      civilianWord: sel.pair.civilianWord,
      undercoverWord: sel.pair.undercoverWord,
      config: configs.undercoverConfig,
      roundNumber,
      startingCursor,
      seed: roundSeed,
    });
    return { round, nextUsedWordKeys: usedWordKeys, nextUsedPairIds: [...usedPairIds, sel.pair.id] };
  }

  const round = createSabotageRound({
    roster,
    config: configs.sabotageConfig,
    roundNumber,
    seed: roundSeed,
  });
  return { round, nextUsedWordKeys: usedWordKeys, nextUsedPairIds: usedPairIds };
}

function getSummaryForRound(round: RoundState): { summary: string; winnerLabel: string } {
  if (round.mode === 'secret-word') {
    const impNames = round.players
      .filter((p) => round.imposterIds.includes(p.id))
      .map((p) => `${p.name} ${p.avatar}`)
      .join(', ');
    return {
      summary: `Word: ${round.secretWord} · Imposter${round.imposterIds.length > 1 ? 's' : ''}: ${impNames}`,
      winnerLabel: round.outcome?.winner === 'civilians' ? 'Civilians Win!' : 'Imposters Win!',
    };
  }
  if (round.mode === 'undercover') {
    return {
      summary: `Civilians: ${round.civilianWord} · Undercover: ${round.undercoverWord}`,
      winnerLabel: round.outcome?.winner === 'civilians' ? 'Civilians Win!' : 'Undercover Wins!',
    };
  }
  const impNames = round.players
    .filter((p) => round.imposterIds.includes(p.id))
    .map((p) => `${p.name} ${p.avatar}`)
    .join(', ');
  return {
    summary: `Imposter${round.imposterIds.length > 1 ? 's' : ''}: ${impNames} · Tasks: ${round.taskProgressUnits}/${round.totalTaskGoal}`,
    winnerLabel: round.outcome?.winner === 'crewmates' ? 'Crewmates Win!' : 'Imposters Win!',
  };
}

function applyRoundAction(session: SessionData, action: AnyRoundAction): SessionData {
  const r = session.round;
  let nextRound: RoundState = r;

  if (r.mode === 'secret-word') {
    nextRound = secretWordReducer(r, action as SecretWordAction);
  } else if (r.mode === 'undercover') {
    nextRound = undercoverReducer(r, action as UndercoverAction);
  } else if (r.mode === 'space-sabotage') {
    nextRound = sabotageReducer(r, action as SabotageAction);
  }

  if (nextRound === r) return session;

  let next: SessionData = { ...session, round: nextRound };

  // Idempotently record scores when a round finishes for the first time
  if (nextRound.phase === 'round-over' && !session.scoredRoundIds.includes(nextRound.roundId)) {
    const pointsAwarded = computeRoundScores(nextRound);
    const scores = { ...session.scores };
    for (const [pid, pts] of Object.entries(pointsAwarded)) {
      scores[pid] = (scores[pid] || 0) + pts;
    }
    const meta = getSummaryForRound(nextRound);
    const roundBallots = collectBallots(nextRound);
    const historyItem: RoundHistoryItem = {
      roundId: nextRound.roundId,
      roundNumber: session.completedRounds + 1,
      mode: session.mode,
      summary: meta.summary,
      winnerLabel: meta.winnerLabel,
      pointsAwarded,
      ...(roundBallots.length > 0
        ? {
            ballots: roundBallots,
            players: nextRound.players.map((p) => ({ id: p.id, name: p.name, avatar: p.avatar })),
          }
        : {}),
    };
    next = {
      ...next,
      scores,
      lastRoundPoints: pointsAwarded,
      completedRounds: session.completedRounds + 1,
      history: [...session.history, historyItem],
      scoredRoundIds: [...session.scoredRoundIds, nextRound.roundId],
    };
  }

  return next;
}

export const useSessionStore = create<SessionStore>()(
  persist(
    (set, get) => ({
      session: null,
      savedRoster: buildDefaultSavedRoster(),

      setSavedRoster: (roster) => set({ savedRoster: cleanRoster(roster) }),

      startSession: (params) => {
        const clean = cleanRoster(params.roster);
        const min = minPlayersForMode(params.mode);
        const max = maxPlayersForMode(params.mode);
        if (clean.length < min) {
          return { ok: false, error: `Add at least ${min} players for this mode.` };
        }
        if (clean.length > max) {
          return { ok: false, error: `Maximum ${max} players for this mode.` };
        }

        const pairDifficulty = params.pairDifficulty ?? 'all';
        let built: ReturnType<typeof buildRoundFromParams>;
        try {
          built = buildRoundFromParams(
            params.mode,
            clean,
            1,
            0,
            [],
            [],
            params.packs,
            params.pairs,
            pairDifficulty,
            {
              secretWordConfig: params.secretWordConfig,
              undercoverConfig: params.undercoverConfig,
              sabotageConfig: params.sabotageConfig,
            },
            params.seed,
          );
        } catch (err) {
          return { ok: false, error: err instanceof Error ? err.message : 'Could not start game.' };
        }

        const scores: Record<string, number> = {};
        const lastRoundPoints: Record<string, number> = {};
        for (const p of clean) {
          scores[p.id] = 0;
          lastRoundPoints[p.id] = 0;
        }

        const session: SessionData = {
          mode: params.mode,
          players: built.round.players,
          scores,
          lastRoundPoints,
          completedRounds: 0,
          startingCursor: 0,
          usedWordKeys: built.nextUsedWordKeys,
          usedPairIds: built.nextUsedPairIds,
          activePackIds: params.packs.map((p) => p.id),
          pairDifficulty,
          round: built.round,
          history: [],
          scoredRoundIds: [],
        };

        set({ session, savedRoster: clean });
        return { ok: true };
      },

      dispatchRound: (action) => {
        const s = get().session;
        if (!s) return;
        const next = applyRoundAction(s, action);
        if (next !== s) set({ session: next });
      },

      nextRound: (packs, pairs, rosterOverride, seed) => {
        const s = get().session;
        if (!s) return { ok: false, error: 'No active session.' };
        if (s.round.phase !== 'round-over') return { ok: false, error: 'Current round is not over yet.' };

        const roster =
          rosterOverride !== undefined
            ? cleanRoster(rosterOverride)
            : cleanRoster(s.players.map((p) => ({ id: p.id, name: p.name, avatar: p.avatar, color: p.color })));

        const min = minPlayersForMode(s.mode);
        if (roster.length < min) {
          return { ok: false, error: `Need at least ${min} players to continue.` };
        }

        // Preserve existing scores for all players; initialize 0 for newcomers
        const scores = { ...s.scores };
        for (const p of roster) {
          if (scores[p.id] === undefined) scores[p.id] = 0;
        }

        let built: ReturnType<typeof buildRoundFromParams>;
        try {
          const nextCursor = s.startingCursor + 1;
          const commonConfigs =
            s.round.mode === 'secret-word'
              ? { secretWordConfig: s.round.config }
              : s.round.mode === 'undercover'
                ? { undercoverConfig: s.round.config }
                : { sabotageConfig: s.round.config };
          built = buildRoundFromParams(
            s.mode,
            roster,
            s.completedRounds + 1,
            nextCursor,
            s.usedWordKeys,
            s.usedPairIds,
            packs,
            pairs,
            s.pairDifficulty,
            commonConfigs,
            seed,
          );
          const nextSession: SessionData = {
            ...s,
            players: built.round.players,
            scores,
            lastRoundPoints: Object.fromEntries(roster.map((p) => [p.id, 0])),
            startingCursor: nextCursor,
            usedWordKeys: built.nextUsedWordKeys,
            usedPairIds: built.nextUsedPairIds,
            round: built.round,
          };
          set({ session: nextSession, savedRoster: roster });
          return { ok: true };
        } catch (err) {
          return { ok: false, error: err instanceof Error ? err.message : 'Could not start next round.' };
        }
      },

      setVotingMode: (mode) => {
        const s = get().session;
        if (!s) return;
        const r = s.round;
        if (r.phase === 'round-over') return;
        if (r.mode === 'secret-word') {
          set({ session: { ...s, round: { ...r, config: { ...r.config, votingMode: mode } } } });
        } else if (r.mode === 'undercover') {
          set({ session: { ...s, round: { ...r, config: { ...r.config, votingMode: mode } } } });
        } else {
          set({ session: { ...s, round: { ...r, config: { ...r.config, votingMode: mode } } } });
        }
      },

      clearSession: () => set({ session: null }),
    }),
    {
      name: 'imposter.session.v1',
      version: 1,
    },
  ),
);
