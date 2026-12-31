import { applyCastVote, applySubmitVotes } from '../ballot';
import { makeRng, shuffle } from '../rng';
import { buildTurnOrder, clampImposterCount } from '../roster';
import type { Vote } from '../voting';
import type { SabotageKind } from '../types';
import type {
  PlayerRole,
  RosterPlayer,
  SabotageConfig,
  SabotageRoundState,
  SessionPlayer,
} from '../types';

export const DEFAULT_SABOTAGE_CONFIG: SabotageConfig = {
  imposterCount: 1,
  impostersKnowEachOther: true,
  tasksPerTurn: 2,
  confirmEjects: false,
  voteRule: 'plurality',
  tieRule: 'revote',
  discussionSeconds: 120,
  killCooldownPhases: 0,
  sabotageCooldownPhases: 1,
  reactorSeconds: 60,
  votingMode: 'secret',
  voteReveal: 'tap',
};

export interface CreateSabotageInput {
  roster: RosterPlayer[];
  config?: Partial<SabotageConfig>;
  roundNumber?: number;
  seed?: string | number;
}

export function createSabotageRound(input: CreateSabotageInput): SabotageRoundState {
  const rng = makeRng(input.seed);
  const roster = input.roster.filter((p) => p.name.trim().length > 0);
  const playerCount = roster.length;
  const imposterCount = clampImposterCount('space-sabotage', input.config?.imposterCount ?? 1, playerCount);
  const config: SabotageConfig = {
    ...DEFAULT_SABOTAGE_CONFIG,
    ...input.config,
    imposterCount,
  };

  const shuffledIds = shuffle(roster.map((p) => p.id), rng);
  const imposterIds = shuffledIds.slice(0, imposterCount);

  const players: SessionPlayer[] = roster.map((p) => {
    const isImposter = imposterIds.includes(p.id);
    return {
      ...p,
      role: (isImposter ? 'imposter' : 'crewmate') as PlayerRole,
      isAlive: true,
      assignedWord: undefined,
      partnerIds: isImposter ? imposterIds.filter((id) => id !== p.id) : [],
      tasksCompleted: 0,
      emergencyUsed: false,
    };
  });

  const startingCrewCount = players.length - imposterIds.length;
  const totalTaskGoal = startingCrewCount * config.tasksPerTurn * 3;

  return {
    mode: 'space-sabotage',
    roundId: `ss-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    roundNumber: input.roundNumber ?? 1,
    phase: 'reveal',
    config,
    players,
    imposterIds,
    revealIndex: 0,
    actionQueue: [],
    currentActorId: null,
    tasksThisTurn: 0,
    isFakeTask: false,
    totalTaskGoal,
    taskProgressUnits: 0,
    killUsedThisPhase: false,
    lastKillRound: -999,
    lastSabotageRound: -999,
    activeSabotage: null,
    votes: [],
    ballotHistory: [],
    votingVoterIds: [],
    currentVoterIndex: 0,
    revoteCandidateIds: null,
    isRevote: false,
    lastVoteResolution: null,
    lastEjectedId: null,
    outcome: null,
  };
}

export type SabotageAction =
  | { type: 'ADVANCE_REVEAL' }
  | { type: 'BEGIN_ACTION_PHASE' }
  | { type: 'START_PRIVATE_TURN' }
  | { type: 'CHOOSE_TASKS' }
  | { type: 'CHOOSE_FAKE_TASK' }
  | { type: 'TASK_COMPLETED' }
  | { type: 'END_TURN_EARLY' }
  | { type: 'FIX_SABOTAGE' }
  | { type: 'ELIMINATE_TARGET'; targetId: string }
  | { type: 'TRIGGER_SABOTAGE'; kind: SabotageKind; nowMs?: number }
  | { type: 'CALL_EMERGENCY_MEETING' }
  | { type: 'START_DISCUSSION' }
  | { type: 'START_VOTING' }
  | { type: 'CAST_VOTE'; voterId: string; targetId: string }
  | { type: 'SUBMIT_VOTES'; votes: Vote[] }
  | { type: 'RESOLVE_VOTE_RESULT' }
  | { type: 'CONTINUE_AFTER_EJECTION' }
  | { type: 'CHECK_TIMERS'; nowMs: number };

export function getSabotageCounts(s: SabotageRoundState) {
  const alive = s.players.filter((p) => p.isAlive);
  const imposters = alive.filter((p) => p.role === 'imposter');
  const crew = alive.filter((p) => p.role === 'crewmate');
  return { impCount: imposters.length, crewCount: crew.length, aliveCount: alive.length };
}

export function getCurrentActor(s: SabotageRoundState): SessionPlayer | undefined {
  if (s.phase === 'action-shield') {
    const nextId = s.actionQueue[0];
    return s.players.find((p) => p.id === nextId);
  }
  return s.players.find((p) => p.id === s.currentActorId);
}

export function getReportedDeadIds(s: SabotageRoundState): string[] {
  return s.players
    .filter((p) => !p.isAlive && p.eliminatedRound === s.roundNumber)
    .map((p) => p.id);
}

function startNewActionPhase(s: SabotageRoundState): SabotageRoundState {
  const nextRoundNumber = s.roundNumber + 1;
  const actionQueue = buildTurnOrder(s.players, nextRoundNumber - 1);
  return {
    ...s,
    roundNumber: nextRoundNumber,
    phase: 'action-shield',
    actionQueue,
    currentActorId: null,
    tasksThisTurn: 0,
    isFakeTask: false,
    killUsedThisPhase: false,
    votes: [],
    ballotHistory: [],
    votingVoterIds: [],
    currentVoterIndex: 0,
    revoteCandidateIds: null,
    isRevote: false,
    lastVoteResolution: null,
    lastEjectedId: null,
  };
}

function endActorTurn(s: SabotageRoundState): SabotageRoundState {
  const remaining = s.actionQueue.filter((id) => id !== s.currentActorId);
  const base: SabotageRoundState = {
    ...s,
    actionQueue: remaining,
    currentActorId: null,
    tasksThisTurn: 0,
    isFakeTask: false,
  };
  if (remaining.length === 0) {
    return { ...base, phase: 'report' };
  }
  return { ...base, phase: 'action-shield' };
}

function crewmatesWin(s: SabotageRoundState, reasonCode: string, reason: string): SabotageRoundState {
  return {
    ...s,
    phase: 'round-over',
    outcome: { winner: 'crewmates', reasonCode, reason },
  };
}

function impostersWin(s: SabotageRoundState, reasonCode: string, reason: string): SabotageRoundState {
  return {
    ...s,
    phase: 'round-over',
    outcome: { winner: 'imposters', reasonCode, reason },
  };
}

function startVoting(s: SabotageRoundState, isRevote: boolean, revoteCandidateIds: string[] | null) {
  const aliveIds = s.players.filter((p) => p.isAlive).map((p) => p.id);
  return {
    ...s,
    phase: 'voting' as const,
    votes: [],
    ballotHistory: isRevote ? (s.ballotHistory ?? []) : [],
    votingVoterIds: aliveIds,
    currentVoterIndex: 0,
    isRevote,
    revoteCandidateIds,
    lastVoteResolution: null,
  };
}

export function sabotageReducer(state: SabotageRoundState, action: SabotageAction): SabotageRoundState {
  // Reactor timer check can happen at any active moment except reveal/round-over
  if (action.type === 'CHECK_TIMERS') {
    if (state.phase === 'reveal' || state.phase === 'round-over') return state;
    if (
      state.activeSabotage?.type === 'reactor' &&
      state.activeSabotage.endsAt !== undefined &&
      action.nowMs >= state.activeSabotage.endsAt
    ) {
      return impostersWin(state, 'reactor-meltdown', 'Reactor Meltdown reached zero! Imposters win!');
    }
    return state;
  }

  switch (action.type) {
    case 'ADVANCE_REVEAL': {
      if (state.phase !== 'reveal') return state;
      return { ...state, revealIndex: Math.min(state.players.length, state.revealIndex + 1) };
    }

    case 'BEGIN_ACTION_PHASE': {
      if (state.phase !== 'reveal' || state.revealIndex < state.players.length) return state;
      const actionQueue = buildTurnOrder(state.players, 0);
      return {
        ...state,
        phase: 'action-shield',
        actionQueue,
        currentActorId: null,
        tasksThisTurn: 0,
        killUsedThisPhase: false,
      };
    }

    case 'START_PRIVATE_TURN': {
      if (state.phase !== 'action-shield' || state.actionQueue.length === 0) return state;
      const actorId = state.actionQueue[0];
      const actor = state.players.find((p) => p.id === actorId);
      if (!actor || !actor.isAlive) return endActorTurn({ ...state, currentActorId: actorId });
      return {
        ...state,
        phase: 'action-turn',
        currentActorId: actorId,
        tasksThisTurn: 0,
        isFakeTask: false,
      };
    }

    case 'CHOOSE_TASKS': {
      if (state.phase !== 'action-turn') return state;
      const actor = getCurrentActor(state);
      if (!actor || actor.role !== 'crewmate' || !actor.isAlive) return state;
      return { ...state, phase: 'minigame', isFakeTask: false, tasksThisTurn: 0 };
    }

    case 'CHOOSE_FAKE_TASK': {
      if (state.phase !== 'action-turn') return state;
      const actor = getCurrentActor(state);
      if (!actor || actor.role !== 'imposter' || !actor.isAlive) return state;
      return { ...state, phase: 'minigame', isFakeTask: true, tasksThisTurn: 0 };
    }

    case 'TASK_COMPLETED': {
      if (state.phase !== 'minigame' || !state.currentActorId) return state;
      const gainedUnits = state.isFakeTask ? 0 : 1;
      const nextUnits = Math.min(state.totalTaskGoal, state.taskProgressUnits + gainedUnits);
      const nextTasksThisTurn = state.tasksThisTurn + 1;
      const players = state.players.map((p) =>
        p.id === state.currentActorId && !state.isFakeTask
          ? { ...p, tasksCompleted: p.tasksCompleted + 1 }
          : p,
      );

      const next: SabotageRoundState = {
        ...state,
        players,
        taskProgressUnits: nextUnits,
        tasksThisTurn: nextTasksThisTurn,
      };

      if (!state.isFakeTask && nextUnits >= state.totalTaskGoal) {
        return crewmatesWin(next, 'task-bar-complete', 'Crewmates completed all ship tasks! Crewmates win!');
      }

      if (nextTasksThisTurn >= state.config.tasksPerTurn) {
        return endActorTurn(next);
      }
      return next;
    }

    case 'END_TURN_EARLY': {
      if (state.phase !== 'minigame' && state.phase !== 'action-turn') return state;
      return endActorTurn(state);
    }

    case 'FIX_SABOTAGE': {
      if (state.phase !== 'action-turn' || !state.activeSabotage) return state;
      const actor = getCurrentActor(state);
      if (!actor || actor.role !== 'crewmate' || !actor.isAlive) return state;
      return endActorTurn({ ...state, activeSabotage: null });
    }

    case 'ELIMINATE_TARGET': {
      if (state.phase !== 'action-turn') return state;
      const actor = getCurrentActor(state);
      if (!actor || actor.role !== 'imposter' || !actor.isAlive) return state;
      if (state.killUsedThisPhase) return state;
      if (state.roundNumber - state.lastKillRound <= state.config.killCooldownPhases) return state;

      const target = state.players.find((p) => p.id === action.targetId);
      if (!target || !target.isAlive || target.role === 'imposter') return state;

      const players = state.players.map((p) =>
        p.id === target.id ? { ...p, isAlive: false, eliminatedRound: state.roundNumber } : p,
      );
      const next: SabotageRoundState = {
        ...state,
        players,
        killUsedThisPhase: true,
        lastKillRound: state.roundNumber,
      };

      const { impCount, crewCount } = getSabotageCounts(next);
      if (impCount >= crewCount) {
        return impostersWin(next, 'imposter-parity', 'Imposters reached parity with the Crew!');
      }

      return endActorTurn(next);
    }

    case 'TRIGGER_SABOTAGE': {
      if (state.phase !== 'action-turn' || state.activeSabotage !== null) return state;
      const actor = getCurrentActor(state);
      if (!actor || actor.role !== 'imposter' || !actor.isAlive) return state;
      if (state.roundNumber - state.lastSabotageRound <= state.config.sabotageCooldownPhases) return state;

      const now = action.nowMs ?? Date.now();
      const crisis =
        action.kind === 'reactor'
          ? { type: 'reactor' as const, endsAt: now + state.config.reactorSeconds * 1000 }
          : { type: action.kind };

      const next: SabotageRoundState = {
        ...state,
        activeSabotage: crisis,
        lastSabotageRound: state.roundNumber,
      };
      return endActorTurn(next);
    }

    case 'CALL_EMERGENCY_MEETING': {
      if (state.phase !== 'action-turn') return state;
      const actor = getCurrentActor(state);
      if (!actor || actor.role !== 'crewmate' || !actor.isAlive || actor.emergencyUsed) return state;
      const players = state.players.map((p) =>
        p.id === actor.id ? { ...p, emergencyUsed: true } : p,
      );
      return {
        ...state,
        players,
        phase: 'report',
        actionQueue: [],
        currentActorId: null,
        tasksThisTurn: 0,
      };
    }

    case 'START_DISCUSSION': {
      if (state.phase !== 'report') return state;
      return { ...state, phase: 'discussion' };
    }

    case 'START_VOTING': {
      if (state.phase !== 'discussion') return state;
      return startVoting(state, false, null);
    }

    case 'CAST_VOTE': {
      if (state.phase !== 'voting') return state;
      const aliveIds = state.players.filter((p) => p.isAlive).map((p) => p.id);
      const res = applyCastVote(state, action.voterId, action.targetId, aliveIds, {
        rule: state.config.voteRule,
        tieRule: state.config.tieRule,
      });
      if (!res.ok) return state;
      if (res.finished && res.resolution) {
        return {
          ...state,
          votes: res.votes,
          ballotHistory: [...(state.ballotHistory ?? []), res.votes],
          currentVoterIndex: res.currentVoterIndex,
          lastVoteResolution: res.resolution,
          phase: 'vote-result',
        };
      }
      return { ...state, votes: res.votes, currentVoterIndex: res.currentVoterIndex };
    }

    case 'SUBMIT_VOTES': {
      if (state.phase !== 'voting') return state;
      const aliveIds = state.players.filter((p) => p.isAlive).map((p) => p.id);
      const res = applySubmitVotes(state, action.votes, aliveIds, {
        rule: state.config.voteRule,
        tieRule: state.config.tieRule,
      });
      if (!res.ok) return state;
      return {
        ...state,
        votes: res.votes,
        ballotHistory: [...(state.ballotHistory ?? []), res.votes],
        currentVoterIndex: state.votingVoterIds.length,
        lastVoteResolution: res.resolution,
        phase: 'vote-result',
      };
    }

    case 'RESOLVE_VOTE_RESULT': {
      if (state.phase !== 'vote-result' || !state.lastVoteResolution) return state;
      const res = state.lastVoteResolution;
      // Lights Out and Comms Scramble wear off after a completed vote; Reactor keeps ticking.
      const activeSabotage = state.activeSabotage?.type === 'reactor' ? state.activeSabotage : null;
      const base = { ...state, activeSabotage };

      if (res.type === 'revote') {
        return startVoting(base, true, res.candidateIds);
      }
      if (res.type === 'skip' || res.type === 'none') {
        return startNewActionPhase(base);
      }
      const targetId = res.targetId;
      const target = state.players.find((p) => p.id === targetId);
      if (!target) return state;
      const players = state.players.map((p) =>
        p.id === targetId ? { ...p, isAlive: false, eliminatedRound: state.roundNumber } : p,
      );
      return {
        ...base,
        players,
        lastEjectedId: targetId,
        phase: 'eject-result',
      };
    }

    case 'CONTINUE_AFTER_EJECTION': {
      if (state.phase !== 'eject-result') return state;
      const { impCount, crewCount } = getSabotageCounts(state);
      if (impCount === 0) {
        return crewmatesWin(state, 'all-imposters-ejected', 'All Imposters were ejected! Crewmates win!');
      }
      if (impCount >= crewCount) {
        return impostersWin(state, 'imposter-parity', 'Imposters equal or outnumber the Crew!');
      }
      return startNewActionPhase(state);
    }

    default:
      return state;
  }
}
