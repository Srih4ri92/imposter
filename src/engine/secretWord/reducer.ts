import { applyCastVote, applySubmitVotes } from '../ballot';
import { makeRng, shuffle } from '../rng';
import { buildTurnOrder, clampImposterCount } from '../roster';
import type { Vote } from '../voting';
import type {
  PlayerRole,
  RosterPlayer,
  SecretWordConfig,
  SecretWordRoundState,
  SessionPlayer,
} from '../types';
import { evaluateGuess } from '../wordMatch';

export const DEFAULT_SECRET_WORD_CONFIG: SecretWordConfig = {
  imposterCount: 1,
  hintLevel: 'category',
  impostersKnowEachOther: false,
  wrongVoteRule: 'final-guess',
  discussionSeconds: 90,
  voteRule: 'plurality',
  tieRule: 'revote',
  confirmEjects: true,
  votingMode: 'secret',
  voteReveal: 'tap',
};

export interface CreateSecretWordInput {
  roster: RosterPlayer[];
  secretWord: string;
  packId: string;
  packName: string;
  config?: Partial<SecretWordConfig>;
  roundNumber?: number;
  startingCursor?: number;
  seed?: string | number;
}

export function createSecretWordRound(input: CreateSecretWordInput): SecretWordRoundState {
  const rng = makeRng(input.seed);
  const roster = input.roster.filter((p) => p.name.trim().length > 0);
  const playerCount = roster.length;
  const imposterCount = clampImposterCount('secret-word', input.config?.imposterCount ?? 1, playerCount);
  const config: SecretWordConfig = {
    ...DEFAULT_SECRET_WORD_CONFIG,
    ...input.config,
    imposterCount,
  };

  const shuffledIds = shuffle(roster.map((p) => p.id), rng);
  const imposterIds = shuffledIds.slice(0, imposterCount);

  const players: SessionPlayer[] = roster.map((p) => {
    const isImposter = imposterIds.includes(p.id);
    return {
      ...p,
      role: (isImposter ? 'imposter' : 'civilian') as PlayerRole,
      isAlive: true,
      assignedWord: isImposter ? undefined : input.secretWord,
      partnerIds: isImposter ? imposterIds.filter((id) => id !== p.id) : [],
      tasksCompleted: 0,
      emergencyUsed: false,
    };
  });

  const turnOrder = buildTurnOrder(players, input.startingCursor ?? 0);

  return {
    mode: 'secret-word',
    roundId: `sw-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    roundNumber: input.roundNumber ?? 1,
    phase: 'reveal',
    secretWord: input.secretWord,
    packId: input.packId,
    packName: input.packName,
    categoryHint: input.packName,
    config,
    players,
    imposterIds,
    revealIndex: 0,
    turnOrder,
    currentSpeakerIndex: 0,
    clueRoundNumber: 1,
    votes: [],
    ballotHistory: [],
    lastVotes: [],
    votingVoterIds: [],
    currentVoterIndex: 0,
    revoteCandidateIds: null,
    isRevote: false,
    lastVoteResolution: null,
    lastEliminatedId: null,
    finalGuesserId: null,
    finalGuessText: '',
    outcome: null,
  };
}

export type SecretWordAction =
  | { type: 'ADVANCE_REVEAL' }
  | { type: 'START_CLUES' }
  | { type: 'NEXT_SPEAKER' }
  | { type: 'GO_TO_DISCUSSION' }
  | { type: 'START_VOTING' }
  | { type: 'CAST_VOTE'; voterId: string; targetId: string }
  | { type: 'SUBMIT_VOTES'; votes: Vote[] }
  | { type: 'RESOLVE_VOTE_RESULT'; nextStartingCursor?: number }
  | { type: 'CONTINUE_AFTER_ELIMINATION'; nextStartingCursor?: number }
  | { type: 'SUBMIT_FINAL_GUESS'; guess: string; isCorrect?: boolean };

function getAliveIds(s: SecretWordRoundState): string[] {
  return s.players.filter((p) => p.isAlive).map((p) => p.id);
}

function getAliveRoleCounts(s: SecretWordRoundState) {
  const alive = s.players.filter((p) => p.isAlive);
  const imposters = alive.filter((p) => p.role === 'imposter');
  const civilians = alive.filter((p) => p.role === 'civilian');
  return { aliveImposters: imposters, aliveCivilians: civilians, impCount: imposters.length, civCount: civilians.length };
}

function startNextClueRound(s: SecretWordRoundState, cursor = s.clueRoundNumber): SecretWordRoundState {
  const turnOrder = buildTurnOrder(s.players, cursor);
  return {
    ...s,
    phase: 'clues',
    turnOrder,
    currentSpeakerIndex: 0,
    clueRoundNumber: s.clueRoundNumber + 1,
    votes: [],
    ballotHistory: [],
    revoteCandidateIds: null,
    isRevote: false,
    lastVoteResolution: null,
  };
}

function startVotingRound(
  s: SecretWordRoundState,
  isRevote: boolean,
  revoteCandidateIds: string[] | null,
): SecretWordRoundState {
  const aliveIds = getAliveIds(s);
  return {
    ...s,
    phase: 'voting',
    votes: [],
    ballotHistory: isRevote ? (s.ballotHistory ?? []) : [],
    votingVoterIds: [...aliveIds],
    currentVoterIndex: 0,
    isRevote,
    revoteCandidateIds,
    lastVoteResolution: null,
  };
}

function goToFinalGuess(s: SecretWordRoundState, guesserId: string | null): SecretWordRoundState {
  return {
    ...s,
    phase: 'final-guess',
    finalGuesserId: guesserId,
    finalGuessText: '',
  };
}

export function secretWordReducer(
  state: SecretWordRoundState,
  action: SecretWordAction,
): SecretWordRoundState {
  switch (action.type) {
    case 'ADVANCE_REVEAL': {
      if (state.phase !== 'reveal') return state;
      const next = Math.min(state.players.length, state.revealIndex + 1);
      return { ...state, revealIndex: next };
    }

    case 'START_CLUES': {
      if (state.phase !== 'reveal' || state.revealIndex < state.players.length) return state;
      return { ...state, phase: 'clues', currentSpeakerIndex: 0 };
    }

    case 'NEXT_SPEAKER': {
      if (state.phase !== 'clues') return state;
      const nextIndex = state.currentSpeakerIndex + 1;
      if (nextIndex >= state.turnOrder.length) {
        return { ...state, phase: 'discussion', currentSpeakerIndex: state.turnOrder.length };
      }
      return { ...state, currentSpeakerIndex: nextIndex };
    }

    case 'GO_TO_DISCUSSION': {
      if (state.phase !== 'clues') return state;
      return { ...state, phase: 'discussion' };
    }

    case 'START_VOTING': {
      if (state.phase !== 'discussion') return state;
      return startVotingRound(state, false, null);
    }

    case 'CAST_VOTE': {
      if (state.phase !== 'voting') return state;
      const res = applyCastVote(state, action.voterId, action.targetId, getAliveIds(state), {
        rule: state.config.voteRule,
        tieRule: state.config.tieRule,
      });
      if (!res.ok) return state;
      if (res.finished && res.resolution) {
        return {
          ...state,
          votes: res.votes,
          ballotHistory: [...(state.ballotHistory ?? []), res.votes],
          lastVotes: res.votes,
          currentVoterIndex: res.currentVoterIndex,
          lastVoteResolution: res.resolution,
          phase: 'vote-result',
        };
      }
      return { ...state, votes: res.votes, currentVoterIndex: res.currentVoterIndex };
    }

    case 'SUBMIT_VOTES': {
      if (state.phase !== 'voting') return state;
      const res = applySubmitVotes(state, action.votes, getAliveIds(state), {
        rule: state.config.voteRule,
        tieRule: state.config.tieRule,
      });
      if (!res.ok) return state;
      return {
        ...state,
        votes: res.votes,
        ballotHistory: [...(state.ballotHistory ?? []), res.votes],
        lastVotes: res.votes,
        currentVoterIndex: state.votingVoterIds.length,
        lastVoteResolution: res.resolution,
        phase: 'vote-result',
      };
    }

    case 'RESOLVE_VOTE_RESULT': {
      if (state.phase !== 'vote-result' || !state.lastVoteResolution) return state;
      const res = state.lastVoteResolution;
      if (res.type === 'revote') {
        return startVotingRound(state, true, res.candidateIds);
      }
      if (res.type === 'skip' || res.type === 'none') {
        // Nobody eliminated: group gets another clue round with rotated order.
        return startNextClueRound(state, action.nextStartingCursor ?? state.clueRoundNumber);
      }
      // Eliminate target
      const targetId = res.targetId;
      const target = state.players.find((p) => p.id === targetId);
      if (!target) return state;
      const players = state.players.map((p) =>
        p.id === targetId ? { ...p, isAlive: false, eliminatedRound: state.clueRoundNumber } : p,
      );
      return {
        ...state,
        players,
        lastEliminatedId: targetId,
        phase: 'elimination-reveal',
      };
    }

    case 'CONTINUE_AFTER_ELIMINATION': {
      if (state.phase !== 'elimination-reveal') return state;
      const { impCount, civCount } = getAliveRoleCounts(state);
      const cursor = action.nextStartingCursor ?? state.clueRoundNumber;

      // Imposters equal or outnumber remaining civilians -> imposters seize control.
      if (impCount > 0 && impCount >= civCount) {
        return {
          ...state,
          phase: 'round-over',
          outcome: {
            winner: 'imposters',
            reasonCode: 'imposters-majority',
            reason: 'Imposters outnumber the remaining civilians!',
          },
        };
      }

      // All imposters caught -> last caught imposter gets one final guess.
      if (impCount === 0) {
        const lastCaught =
          state.lastEliminatedId && state.imposterIds.includes(state.lastEliminatedId)
            ? state.lastEliminatedId
            : state.imposterIds[0] ?? null;
        return goToFinalGuess(state, lastCaught);
      }

      const eliminated = state.players.find((p) => p.id === state.lastEliminatedId);
      if (eliminated?.role === 'civilian') {
        // Wrong vote on a civilian:
        // With a single remaining imposter, apply wrongVoteRule; with multiple, continue clue rounds.
        if (impCount === 1) {
          if (state.config.wrongVoteRule === 'imposter-wins') {
            return {
              ...state,
              phase: 'round-over',
              outcome: {
                winner: 'imposters',
                reasonCode: 'wrong-vote-imposter-wins',
                reason: 'Wrong person voted out — the Imposter takes the win!',
              },
            };
          }
          // Imposter identity is still secret here — do NOT expose finalGuesserId.
          return goToFinalGuess(state, null);
        }
      }

      // Imposters remain and are outnumbered: continue with next clue round.
      return startNextClueRound(state, cursor);
    }

    case 'SUBMIT_FINAL_GUESS': {
      if (state.phase !== 'final-guess') return state;
      const match = evaluateGuess(action.guess, state.secretWord);
      const correct =
        action.isCorrect !== undefined
          ? action.isCorrect
          : match === 'exact';
      const outcome = correct
        ? {
            winner: 'imposters' as const,
            reasonCode: 'final-guess-correct',
            reason: `The Imposter guessed "${state.secretWord}" and stole the win!`,
          }
        : {
            winner: 'civilians' as const,
            reasonCode: 'imposter-caught',
            reason:
              action.guess.trim().length > 0
                ? `"${action.guess.trim()}" is not the secret word. Civilians win!`
                : `No correct guess — the word was "${state.secretWord}". Civilians win!`,
          };
      return {
        ...state,
        phase: 'round-over',
        finalGuessText: action.guess,
        outcome,
      };
    }

    default:
      return state;
  }
}
