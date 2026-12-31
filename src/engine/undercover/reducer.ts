import { applyCastVote, applySubmitVotes } from '../ballot';
import { makeRng, shuffle } from '../rng';
import { buildTurnOrder, clampImposterCount } from '../roster';
import type { Vote } from '../voting';
import type {
  PlayerRole,
  RosterPlayer,
  SessionPlayer,
  UndercoverConfig,
  UndercoverRoundState,
} from '../types';
import { evaluateGuess } from '../wordMatch';

export const DEFAULT_UNDERCOVER_CONFIG: UndercoverConfig = {
  undercoverCount: 1,
  difficultyFilter: 'all',
  lastGuessEnabled: true,
  discussionSeconds: 90,
  voteRule: 'plurality',
  tieRule: 'revote',
  votingMode: 'secret',
  voteReveal: 'tap',
};

export interface CreateUndercoverInput {
  roster: RosterPlayer[];
  pairId: string;
  pairCategory: string;
  civilianWord: string;
  undercoverWord: string;
  config?: Partial<UndercoverConfig>;
  roundNumber?: number;
  startingCursor?: number;
  seed?: string | number;
}

export function createUndercoverRound(input: CreateUndercoverInput): UndercoverRoundState {
  const rng = makeRng(input.seed);
  const roster = input.roster.filter((p) => p.name.trim().length > 0);
  const playerCount = roster.length;
  const undercoverCount = clampImposterCount('undercover', input.config?.undercoverCount ?? 1, playerCount);
  const config: UndercoverConfig = {
    ...DEFAULT_UNDERCOVER_CONFIG,
    ...input.config,
    undercoverCount,
  };

  const shuffledIds = shuffle(roster.map((p) => p.id), rng);
  const undercoverIds = shuffledIds.slice(0, undercoverCount);

  const players: SessionPlayer[] = roster.map((p) => {
    const isUndercover = undercoverIds.includes(p.id);
    return {
      ...p,
      role: (isUndercover ? 'undercover' : 'civilian') as PlayerRole,
      isAlive: true,
      assignedWord: isUndercover ? input.undercoverWord : input.civilianWord,
      partnerIds: isUndercover ? undercoverIds.filter((id) => id !== p.id) : [],
      tasksCompleted: 0,
      emergencyUsed: false,
    };
  });

  const turnOrder = buildTurnOrder(players, input.startingCursor ?? 0);

  return {
    mode: 'undercover',
    roundId: `uc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    roundNumber: input.roundNumber ?? 1,
    phase: 'reveal',
    civilianWord: input.civilianWord,
    undercoverWord: input.undercoverWord,
    pairId: input.pairId,
    pairCategory: input.pairCategory,
    config,
    players,
    undercoverIds,
    revealIndex: 0,
    turnOrder,
    currentSpeakerIndex: 0,
    describeRoundNumber: 1,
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

export type UndercoverAction =
  | { type: 'ADVANCE_REVEAL' }
  | { type: 'START_DESCRIBE' }
  | { type: 'NEXT_SPEAKER' }
  | { type: 'GO_TO_DISCUSSION' }
  | { type: 'START_VOTING' }
  | { type: 'CAST_VOTE'; voterId: string; targetId: string }
  | { type: 'SUBMIT_VOTES'; votes: Vote[] }
  | { type: 'RESOLVE_VOTE_RESULT' }
  | { type: 'CONTINUE_AFTER_ELIMINATION'; nextStartingCursor?: number }
  | { type: 'SUBMIT_LAST_GUESS'; guess: string; isCorrect?: boolean };

function getAliveIds(s: UndercoverRoundState): string[] {
  return s.players.filter((p) => p.isAlive).map((p) => p.id);
}

function getAliveCounts(s: UndercoverRoundState) {
  const alive = s.players.filter((p) => p.isAlive);
  const ucs = alive.filter((p) => p.role === 'undercover');
  const civs = alive.filter((p) => p.role === 'civilian');
  return { aliveUcs: ucs, aliveCivs: civs, ucCount: ucs.length, civCount: civs.length };
}

function startNextDescribeRound(s: UndercoverRoundState, cursor = s.describeRoundNumber): UndercoverRoundState {
  const turnOrder = buildTurnOrder(s.players, cursor);
  return {
    ...s,
    phase: 'describe',
    turnOrder,
    currentSpeakerIndex: 0,
    describeRoundNumber: s.describeRoundNumber + 1,
    votes: [],
    ballotHistory: [],
    revoteCandidateIds: null,
    isRevote: false,
    lastVoteResolution: null,
  };
}

function startVotingRound(
  s: UndercoverRoundState,
  isRevote: boolean,
  revoteCandidateIds: string[] | null,
): UndercoverRoundState {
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

export function undercoverReducer(
  state: UndercoverRoundState,
  action: UndercoverAction,
): UndercoverRoundState {
  switch (action.type) {
    case 'ADVANCE_REVEAL': {
      if (state.phase !== 'reveal') return state;
      return { ...state, revealIndex: Math.min(state.players.length, state.revealIndex + 1) };
    }

    case 'START_DESCRIBE': {
      if (state.phase !== 'reveal' || state.revealIndex < state.players.length) return state;
      return { ...state, phase: 'describe', currentSpeakerIndex: 0 };
    }

    case 'NEXT_SPEAKER': {
      if (state.phase !== 'describe') return state;
      const nextIndex = state.currentSpeakerIndex + 1;
      if (nextIndex >= state.turnOrder.length) {
        return { ...state, phase: 'discussion', currentSpeakerIndex: state.turnOrder.length };
      }
      return { ...state, currentSpeakerIndex: nextIndex };
    }

    case 'GO_TO_DISCUSSION': {
      if (state.phase !== 'describe') return state;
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
        return startNextDescribeRound(state, state.describeRoundNumber);
      }
      const targetId = res.targetId;
      const target = state.players.find((p) => p.id === targetId);
      if (!target) return state;
      const players = state.players.map((p) =>
        p.id === targetId ? { ...p, isAlive: false, eliminatedRound: state.describeRoundNumber } : p,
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
      const { ucCount, civCount } = getAliveCounts(state);
      const cursor = action.nextStartingCursor ?? state.describeRoundNumber;

      if (ucCount === 0) {
        // All undercovers eliminated
        if (state.config.lastGuessEnabled && state.lastEliminatedId) {
          return {
            ...state,
            phase: 'last-guess',
            finalGuesserId: state.lastEliminatedId,
            finalGuessText: '',
          };
        }
        return {
          ...state,
          phase: 'round-over',
          outcome: {
            winner: 'civilians',
            reasonCode: 'undercover-caught',
            reason: 'The Undercover was eliminated! Civilians win!',
          },
        };
      }

      // Undercover(s) still in play: parity check (undercovers >= remaining civilians)
      if (ucCount >= civCount) {
        return {
          ...state,
          phase: 'round-over',
          outcome: {
            winner: 'undercover',
            reasonCode: 'undercover-parity',
            reason: 'The Undercover outlasted the group and takes control!',
          },
        };
      }

      // Continue describing with remaining players
      return startNextDescribeRound(state, cursor);
    }

    case 'SUBMIT_LAST_GUESS': {
      if (state.phase !== 'last-guess') return state;
      const match = evaluateGuess(action.guess, state.civilianWord);
      const correct = action.isCorrect !== undefined ? action.isCorrect : match === 'exact';
      const outcome = correct
        ? {
            winner: 'undercover' as const,
            reasonCode: 'undercover-last-guess-correct',
            reason: `The Undercover guessed "${state.civilianWord}" and stole the game!`,
          }
        : {
            winner: 'civilians' as const,
            reasonCode: 'undercover-caught',
            reason:
              action.guess.trim().length > 0
                ? `"${action.guess.trim()}" is wrong — the word was "${state.civilianWord}". Civilians win!`
                : `The word was "${state.civilianWord}". Civilians win!`,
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
