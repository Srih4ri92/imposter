import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_SABOTAGE_CONFIG,
  createSabotageRound,
  getCurrentActor,
  getReportedDeadIds,
  getSabotageCounts,
  sabotageReducer,
  type SabotageAction,
} from '../../engine/sabotage/reducer';
import { buildTurnOrder, createRosterPlayer, getMaxImposters } from '../../engine/roster';
import type {
  SabotageConfig,
  SabotagePhase,
  SabotageRoundState,
  SessionPlayer,
} from '../../engine/types';
import type { Vote } from '../../engine/voting';

// ---------------------------------------------------------------------------
// Helpers (explicitly typed with SabotageRoundState for strict typechecking)
// ---------------------------------------------------------------------------

function makeRoster(count: number) {
  return Array.from({ length: count }, (_, i) => createRosterPlayer(`Player ${i + 1}`, i));
}

function makeRound(options?: {
  playerCount?: number;
  config?: Partial<SabotageConfig>;
  roundNumber?: number;
  seed?: string | number;
}): SabotageRoundState {
  return createSabotageRound({
    roster: makeRoster(options?.playerCount ?? 6),
    config: options?.config,
    roundNumber: options?.roundNumber,
    seed: options?.seed ?? 'sabotage-unit-seed',
  });
}

function reduce(state: SabotageRoundState, action: SabotageAction): SabotageRoundState {
  return sabotageReducer(state, action);
}

/**
 * ADVANCE_REVEAL only increments revealIndex (capped at players.length) and stays
 * in 'reveal'; BEGIN_ACTION_PHASE transitions 'reveal' -> 'action-shield' once
 * revealIndex >= players.length.
 */
function revealAllAndBegin(state: SabotageRoundState): SabotageRoundState {
  let s = state;
  while (s.phase === 'reveal' && s.revealIndex < s.players.length) {
    s = reduce(s, { type: 'ADVANCE_REVEAL' });
  }
  return reduce(s, { type: 'BEGIN_ACTION_PHASE' });
}

function startActionPhase(options?: {
  playerCount?: number;
  config?: Partial<SabotageConfig>;
  roundNumber?: number;
  seed?: string | number;
}): SabotageRoundState {
  return revealAllAndBegin(makeRound(options));
}

function startPrivateTurn(state: SabotageRoundState): SabotageRoundState {
  const next = reduce(state, { type: 'START_PRIVATE_TURN' });
  expect(next.phase).toBe('action-turn');
  return next;
}

function endTurnEarly(state: SabotageRoundState): SabotageRoundState {
  return reduce(state, { type: 'END_TURN_EARLY' });
}

function playerById(state: SabotageRoundState, id: string): SessionPlayer {
  const p = state.players.find((pl) => pl.id === id);
  if (!p) throw new Error(`Player ${id} not found`);
  return p;
}

function livingPlayers(state: SabotageRoundState): SessionPlayer[] {
  return state.players.filter((p) => p.isAlive);
}

function livingIds(state: SabotageRoundState): string[] {
  return livingPlayers(state).map((p) => p.id);
}

function livingCrew(state: SabotageRoundState): SessionPlayer[] {
  return state.players.filter((p) => p.isAlive && p.role === 'crewmate');
}

function livingImposters(state: SabotageRoundState): SessionPlayer[] {
  return state.players.filter((p) => p.isAlive && p.role === 'imposter');
}

function allImposters(state: SabotageRoundState): SessionPlayer[] {
  return state.players.filter((p) => p.role === 'imposter');
}

/**
 * Legitimately advances via START_PRIVATE_TURN + END_TURN_EARLY until the given
 * living player is the current actor in 'action-turn'.
 */
function reachTurnFor(state: SabotageRoundState, playerId: string): SabotageRoundState {
  let s = state;
  for (let guard = 0; guard < 60; guard++) {
    if (s.phase === 'action-turn' && s.currentActorId === playerId) return s;
    if (s.phase === 'action-shield') {
      if (s.actionQueue[0] === playerId) {
        s = reduce(s, { type: 'START_PRIVATE_TURN' });
        continue;
      }
      if (!s.actionQueue.includes(playerId)) {
        throw new Error(`Player ${playerId} is not in actionQueue`);
      }
      s = reduce(s, { type: 'START_PRIVATE_TURN' });
      if (s.phase === 'action-turn' || s.phase === 'minigame') {
        s = reduce(s, { type: 'END_TURN_EARLY' });
      }
      continue;
    }
    if (s.phase === 'action-turn' || s.phase === 'minigame') {
      if (!s.actionQueue.includes(playerId)) {
        throw new Error(`Player ${playerId} is not in actionQueue`);
      }
      s = reduce(s, { type: 'END_TURN_EARLY' });
      continue;
    }
    throw new Error(`Cannot reach turn for ${playerId} from phase ${s.phase}`);
  }
  throw new Error(`Exceeded guard reaching turn for ${playerId}`);
}

function reachTurnForRole(
  state: SabotageRoundState,
  role: 'crewmate' | 'imposter',
): SabotageRoundState {
  const candidate = state.players.find(
    (p) => p.isAlive && p.role === role && state.actionQueue.includes(p.id),
  );
  if (!candidate) throw new Error(`No living ${role} in actionQueue`);
  return reachTurnFor(state, candidate.id);
}

function completeRemainingTurnsToReport(state: SabotageRoundState): SabotageRoundState {
  let s = state;
  for (let guard = 0; guard < 60 && s.phase !== 'report'; guard++) {
    if (s.phase === 'action-shield') {
      s = reduce(s, { type: 'START_PRIVATE_TURN' });
      if (s.phase === 'action-turn' || s.phase === 'minigame') {
        s = reduce(s, { type: 'END_TURN_EARLY' });
      }
    } else if (s.phase === 'action-turn' || s.phase === 'minigame') {
      s = reduce(s, { type: 'END_TURN_EARLY' });
    } else {
      throw new Error(`Cannot complete turns to report from phase ${s.phase}`);
    }
  }
  expect(s.phase).toBe('report');
  return s;
}

function toDiscussion(state: SabotageRoundState): SabotageRoundState {
  const next = reduce(state, { type: 'START_DISCUSSION' });
  expect(next.phase).toBe('discussion');
  return next;
}

function toVoting(state: SabotageRoundState): SabotageRoundState {
  const next = reduce(state, { type: 'START_VOTING' });
  expect(next.phase).toBe('voting');
  return next;
}

function reportToVoting(state: SabotageRoundState): SabotageRoundState {
  return toVoting(toDiscussion(state));
}

/**
 * Builds a ballot where `winnerId` gets `winnerCount` votes (2 <= winnerCount <= n-1)
 * and is the UNIQUE leader (every other target/skip gets at most 1 vote), with no
 * self-votes and no votes for dead players. Requires `!isRevote` (targets outside candidates).
 */
function pluralityVotesFor(
  state: SabotageRoundState,
  winnerId: string,
  winnerCount: number,
): Vote[] {
  const voterIds = state.votingVoterIds;
  const others = voterIds.filter((id) => id !== winnerId);
  if (winnerCount < 2 || winnerCount > others.length) {
    throw new Error(`Unsupported winnerCount ${winnerCount} for ${voterIds.length} voters`);
  }
  const supporterSet = new Set(others.slice(0, winnerCount));
  const nonSupporters = voterIds.filter((id) => !supporterSet.has(id) && id !== winnerId);
  return voterIds.map((voterId): Vote => {
    if (supporterSet.has(voterId)) return { voterId, targetId: winnerId };
    if (voterId === winnerId) return { voterId, targetId: 'skip' };
    if (nonSupporters.length >= 2) {
      const idx = nonSupporters.indexOf(voterId);
      return { voterId, targetId: nonSupporters[(idx + 1) % nonSupporters.length] };
    }
    // Exactly one non-supporter besides winnerId: vote a supporter (never self, never winnerId).
    const supporterTarget = [...supporterSet][0];
    return { voterId, targetId: supporterTarget };
  });
}

function skipVotes(state: SabotageRoundState): Vote[] {
  return state.votingVoterIds.map((voterId) => ({ voterId, targetId: 'skip' }));
}

function castAllSequentially(state: SabotageRoundState, votes: Vote[]): SabotageRoundState {
  let s = state;
  expect(s.phase).toBe('voting');
  const voterOrder = s.votingVoterIds.slice(s.currentVoterIndex);
  voterOrder.forEach((expectedVoter, idx) => {
    const ballot = votes.find((v) => v.voterId === expectedVoter);
    if (!ballot) throw new Error(`Missing vote for ${expectedVoter}`);
    s = reduce(s, { type: 'CAST_VOTE', voterId: ballot.voterId, targetId: ballot.targetId });
    if (idx < voterOrder.length - 1) {
      expect(s.phase).toBe('voting');
      expect(s.currentVoterIndex).toBe(idx + 1);
      expect(s.lastVoteResolution).toBeNull();
    } else {
      expect(s.phase).toBe('vote-result');
      expect(s.currentVoterIndex).toBe(s.votingVoterIds.length);
    }
  });
  return s;
}

/** From 'action-shield' (or 'report') runs out the action phase and skips the vote. */
function advanceNextRoundViaSkip(state: SabotageRoundState): SabotageRoundState {
  const prevRound = state.roundNumber;
  const atReport = state.phase === 'report' ? state : completeRemainingTurnsToReport(state);
  let s = reportToVoting(atReport);
  s = reduce(s, { type: 'SUBMIT_VOTES', votes: skipVotes(s) });
  expect(s.phase).toBe('vote-result');
  expect(s.lastVoteResolution).toEqual({ type: 'skip' });
  s = reduce(s, { type: 'RESOLVE_VOTE_RESULT' });
  expect(s.phase).toBe('action-shield');
  expect(s.roundNumber).toBe(prevRound + 1);
  return s;
}

// ---------------------------------------------------------------------------
// 1. Defaults, creation, imposter clamping, goals, turn order
// ---------------------------------------------------------------------------

describe('Sabotage defaults and round creation', () => {
  it('DEFAULT_SABOTAGE_CONFIG has the exact expected values', () => {
    expect(DEFAULT_SABOTAGE_CONFIG).toEqual({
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
    });
  });

  it('initializes a fresh round in reveal with clean counters and spreads partial config over defaults', () => {
    const s = makeRound({ playerCount: 6, config: { tasksPerTurn: 3 }, seed: 42 });
    expect(s.mode).toBe('space-sabotage');
    expect(s.phase).toBe('reveal');
    expect(s.roundNumber).toBe(1);
    expect(s.revealIndex).toBe(0);
    expect(s.actionQueue).toEqual([]);
    expect(s.currentActorId).toBeNull();
    expect(s.tasksThisTurn).toBe(0);
    expect(s.isFakeTask).toBe(false);
    expect(s.taskProgressUnits).toBe(0);
    expect(s.killUsedThisPhase).toBe(false);
    expect(s.lastKillRound).toBe(-999);
    expect(s.lastSabotageRound).toBe(-999);
    expect(s.activeSabotage).toBeNull();
    expect(s.votes).toEqual([]);
    expect(s.votingVoterIds).toEqual([]);
    expect(s.currentVoterIndex).toBe(0);
    expect(s.revoteCandidateIds).toBeNull();
    expect(s.isRevote).toBe(false);
    expect(s.lastVoteResolution).toBeNull();
    expect(s.lastEjectedId).toBeNull();
    expect(s.outcome).toBeNull();
    expect(s.config).toEqual({ ...DEFAULT_SABOTAGE_CONFIG, tasksPerTurn: 3, imposterCount: 1 });
    expect(s.players).toHaveLength(6);
    for (const p of s.players) {
      expect(p.isAlive).toBe(true);
      expect(p.tasksCompleted).toBe(0);
      expect(p.emergencyUsed).toBe(false);
      expect(p.eliminatedRound).toBeUndefined();
      expect(p.assignedWord).toBeUndefined();
    }
  });

  it('supports a custom initial roundNumber and numeric/string seeds for deterministic roles', () => {
    const roster = makeRoster(7);
    const a = createSabotageRound({ roster, roundNumber: 5, seed: 'fixed-seed' });
    const b = createSabotageRound({ roster, roundNumber: 5, seed: 'fixed-seed' });
    expect(a.roundNumber).toBe(5);
    expect(a.imposterIds).toEqual(b.imposterIds);
    expect(a.imposterIds).toHaveLength(1);
  });

  it('clamps imposterCount via SS getMaxImposters (<7 -> max 1, >=7 -> max 2) and updates config.imposterCount', () => {
    expect(getMaxImposters('space-sabotage', 6)).toBe(1);
    expect(getMaxImposters('space-sabotage', 7)).toBe(2);

    for (const playerCount of [5, 6]) {
      const s = makeRound({ playerCount, config: { imposterCount: 2 } });
      expect(s.imposterIds).toHaveLength(1);
      expect(s.config.imposterCount).toBe(1);
      expect(allImposters(s)).toHaveLength(1);
    }
    for (const playerCount of [7, 8, 9]) {
      const two = makeRound({ playerCount, config: { imposterCount: 2 } });
      expect(two.imposterIds).toHaveLength(2);
      expect(two.config.imposterCount).toBe(2);
      expect(allImposters(two)).toHaveLength(2);

      const over = makeRound({ playerCount, config: { imposterCount: 5 } });
      expect(over.imposterIds).toHaveLength(2);
      expect(over.config.imposterCount).toBe(2);
    }
    const zero = makeRound({ playerCount: 7, config: { imposterCount: 0 } });
    expect(zero.config.imposterCount).toBe(1);
    expect(zero.imposterIds).toHaveLength(1);
  });

  it('assigns roles matching imposterIds, filters blank names before counting, and sets partnerIds on imposters', () => {
    const roster = makeRoster(7);
    roster.push({ ...createRosterPlayer('Blank', 99), name: '   ' });
    const s = createSabotageRound({
      roster,
      config: { imposterCount: 2, impostersKnowEachOther: false },
      seed: 'partners',
    });
    // Blank name filtered -> 7 effective players -> max 2 imposters.
    expect(s.players).toHaveLength(7);
    expect(s.imposterIds).toHaveLength(2);
    expect(allImposters(s).map((p) => p.id).sort()).toEqual([...s.imposterIds].sort());
    for (const p of s.players) {
      if (p.role === 'imposter') {
        // Reducer always populates partnerIds with co-imposters; impostersKnowEachOther
        // only gates whether the UI displays them (RevealView).
        expect(p.partnerIds).toEqual(s.imposterIds.filter((id) => id !== p.id));
      } else {
        expect(p.role).toBe('crewmate');
        expect(p.partnerIds).toEqual([]);
      }
    }
    expect(s.config.impostersKnowEachOther).toBe(false);
  });

  it('sets partnerIds to co-imposters when impostersKnowEachOther is true and empty for a lone imposter', () => {
    const twoImp = makeRound({ playerCount: 9, config: { imposterCount: 2, impostersKnowEachOther: true } });
    const imps = allImposters(twoImp);
    expect(imps).toHaveLength(2);
    for (const imp of imps) {
      const other = imps.find((i) => i.id !== imp.id);
      expect(other).toBeDefined();
      expect(imp.partnerIds).toEqual([other?.id]);
    }

    const solo = makeRound({ playerCount: 5, config: { imposterCount: 1 } });
    const loneImp = allImposters(solo)[0];
    expect(loneImp.partnerIds).toEqual([]);
  });

  it('computes totalTaskGoal = startingCrewCount * tasksPerTurn * 3 for tasksPerTurn 1, 2, 3', () => {
    const d = makeRound({ playerCount: 5 }); // 4 crew, 1 imp, tasksPerTurn 2
    expect(d.config.tasksPerTurn).toBe(2);
    expect(d.totalTaskGoal).toBe(4 * 2 * 3);

    const one = makeRound({ playerCount: 5, config: { tasksPerTurn: 1 } }); // 4 crew
    expect(one.totalTaskGoal).toBe(4 * 1 * 3);

    const three = makeRound({ playerCount: 6, config: { tasksPerTurn: 3 } }); // 5 crew
    expect(three.totalTaskGoal).toBe(5 * 3 * 3);

    const twoImp = makeRound({ playerCount: 7, config: { imposterCount: 2, tasksPerTurn: 3 } }); // 5 crew
    expect(twoImp.totalTaskGoal).toBe(5 * 3 * 3);
  });

  it('builds initial actionQueue from living players with cursor 0 on BEGIN_ACTION_PHASE and rotates by round-1 afterwards', () => {
    const created = makeRound({ playerCount: 7, config: { imposterCount: 2 } });
    expect(created.actionQueue).toEqual([]);
    const begun = revealAllAndBegin(created);
    expect(begun.phase).toBe('action-shield');
    expect(begun.actionQueue).toEqual(begun.players.map((p) => p.id));
    expect(begun.actionQueue).toHaveLength(7);

    // Start a phase with a pre-eliminated player -> BEGIN_ACTION_PHASE excludes dead players (cursor 0).
    const withDead: SabotageRoundState = {
      ...created,
      revealIndex: created.players.length,
      killUsedThisPhase: true,
      players: created.players.map((p, i) =>
        i === 2 ? { ...p, isAlive: false, eliminatedRound: 0 } : p,
      ),
    };
    const begunFiltered = reduce(withDead, { type: 'BEGIN_ACTION_PHASE' });
    expect(begunFiltered.killUsedThisPhase).toBe(false);
    expect(begunFiltered.actionQueue).toEqual(
      withDead.players.filter((p) => p.isAlive).map((p) => p.id),
    );
    expect(begunFiltered.actionQueue).not.toContain(withDead.players[2].id);

    // startNewActionPhase uses cursor = nextRoundNumber - 1 (= previous roundNumber).
    const nextRound = advanceNextRoundViaSkip(begun);
    const aliveAfterR1 = livingIds(nextRound);
    expect(nextRound.roundNumber).toBe(2);
    expect(nextRound.actionQueue).toEqual([...aliveAfterR1.slice(1), aliveAfterR1[0]]);

    const nextRound2 = advanceNextRoundViaSkip(nextRound);
    const aliveAfterR2 = livingIds(nextRound2);
    expect(nextRound2.roundNumber).toBe(3);
    expect(nextRound2.actionQueue).toEqual([
      ...aliveAfterR2.slice(2),
      ...aliveAfterR2.slice(0, 2),
    ]);
  });

  it('wraps cursor modulo alive count in startNewActionPhase (e.g. cursor === aliveCount gives offset 0)', () => {
    // Initial roundNumber 5 with 5 living players: nextRoundNumber = 6 -> cursor = 5 -> 5 % 5 = 0.
    const s = startActionPhase({ playerCount: 5, roundNumber: 5 });
    const next = advanceNextRoundViaSkip(s);
    expect(next.roundNumber).toBe(6);
    expect(next.actionQueue).toEqual(livingIds(next));
  });

  it('exposes accurate getSabotageCounts and getCurrentActor across phases', () => {
    const s = startActionPhase({ playerCount: 7, config: { imposterCount: 2 } });
    expect(getSabotageCounts(s)).toEqual({ impCount: 2, crewCount: 5, aliveCount: 7 });
    expect(s.phase).toBe('action-shield');
    expect(s.currentActorId).toBeNull();
    expect(getCurrentActor(s)?.id).toBe(s.actionQueue[0]);

    const firstTurn = startPrivateTurn(s);
    expect(getCurrentActor(firstTurn)?.id).toBe(firstTurn.currentActorId);

    const impTurn = reachTurnForRole(s, 'imposter');
    const killed = reduce(impTurn, {
      type: 'ELIMINATE_TARGET',
      targetId: livingCrew(impTurn)[0].id,
    });
    expect(getSabotageCounts(killed)).toEqual({ impCount: 2, crewCount: 4, aliveCount: 6 });
  });
});

// ---------------------------------------------------------------------------
// 2. Reveal transitions, turn lifecycle, tasks & fake tasks
// ---------------------------------------------------------------------------

describe('Reveal and turn lifecycle', () => {
  it('ADVANCE_REVEAL increments revealIndex without auto-transitioning; BEGIN_ACTION_PHASE transitions once complete', () => {
    let s = makeRound({ playerCount: 5 });
    expect(s.phase).toBe('reveal');
    // Cannot begin action phase before everyone has revealed.
    expect(reduce(s, { type: 'BEGIN_ACTION_PHASE' })).toBe(s);

    for (let i = 1; i <= 5; i++) {
      s = reduce(s, { type: 'ADVANCE_REVEAL' });
      expect(s.revealIndex).toBe(i);
      expect(s.phase).toBe('reveal');
    }
    // Extra ADVANCE_REVEAL caps revealIndex at players.length and stays in reveal.
    const capped = reduce(s, { type: 'ADVANCE_REVEAL' });
    expect(capped.revealIndex).toBe(5);
    expect(capped.phase).toBe('reveal');
    expect(reduce(capped, { type: 'BEGIN_ACTION_PHASE' }).phase).toBe('action-shield');

    // ADVANCE_REVEAL outside reveal returns identical state.
    const begun = revealAllAndBegin(makeRound({ playerCount: 5 }));
    expect(reduce(begun, { type: 'ADVANCE_REVEAL' })).toBe(begun);
  });

  it('START_PRIVATE_TURN moves action-shield -> action-turn for actionQueue[0] with tasksThisTurn 0', () => {
    const shield = startActionPhase({ playerCount: 6 });
    const firstId = shield.actionQueue[0];
    const next = reduce(shield, { type: 'START_PRIVATE_TURN' });
    expect(next.phase).toBe('action-turn');
    expect(next.currentActorId).toBe(firstId);
    expect(next.tasksThisTurn).toBe(0);
    expect(next.isFakeTask).toBe(false);
    expect(next.actionQueue).toEqual(shield.actionQueue);

    // START_PRIVATE_TURN is rejected outside action-shield and when actionQueue is empty.
    expect(reduce(next, { type: 'START_PRIVATE_TURN' })).toBe(next);
    const emptyQueue: SabotageRoundState = { ...shield, actionQueue: [] };
    expect(reduce(emptyQueue, { type: 'START_PRIVATE_TURN' })).toBe(emptyQueue);
  });

  it('START_PRIVATE_TURN skips an unexpected dead player at the front of actionQueue via endActorTurn', () => {
    const shield = startActionPhase({ playerCount: 5 });
    const deadFrontId = shield.actionQueue[0];
    const corrupted: SabotageRoundState = {
      ...shield,
      players: shield.players.map((p) =>
        p.id === deadFrontId ? { ...p, isAlive: false, eliminatedRound: 1 } : p,
      ),
    };
    const skipped = reduce(corrupted, { type: 'START_PRIVATE_TURN' });
    expect(skipped.phase).toBe('action-shield');
    expect(skipped.actionQueue).toEqual(corrupted.actionQueue.slice(1));
    expect(skipped.currentActorId).toBeNull();
    expect(skipped.tasksThisTurn).toBe(0);

    const onlyDead: SabotageRoundState = { ...corrupted, actionQueue: [deadFrontId] };
    const toReport = reduce(onlyDead, { type: 'START_PRIVATE_TURN' });
    expect(toReport.phase).toBe('report');
    expect(toReport.actionQueue).toEqual([]);
    expect(toReport.currentActorId).toBeNull();
  });
});

describe('Crew tasks and imposter fake tasks', () => {
  it('crew CHOOSE_TASKS -> minigame (isFakeTask false); TASK_COMPLETED accumulates progress and ends turn after tasksPerTurn', () => {
    const shield = startActionPhase({ playerCount: 6 }); // 5 crew, 1 imp, tasksPerTurn 2
    const turn = reachTurnForRole(shield, 'crewmate');
    const actorId = turn.currentActorId;
    expect(actorId).not.toBeNull();
    const queueBefore = turn.actionQueue;

    const mini = reduce(turn, { type: 'CHOOSE_TASKS' });
    expect(mini.phase).toBe('minigame');
    expect(mini.isFakeTask).toBe(false);
    expect(mini.tasksThisTurn).toBe(0);

    const after1 = reduce(mini, { type: 'TASK_COMPLETED' });
    expect(after1.phase).toBe('minigame');
    expect(after1.taskProgressUnits).toBe(1);
    expect(after1.tasksThisTurn).toBe(1);
    expect(after1.currentActorId).toBe(actorId);
    expect(playerById(after1, actorId as string).tasksCompleted).toBe(1);

    const after2 = reduce(after1, { type: 'TASK_COMPLETED' });
    expect(after2.phase).toBe('action-shield');
    expect(after2.taskProgressUnits).toBe(2);
    expect(after2.tasksThisTurn).toBe(0);
    expect(after2.isFakeTask).toBe(false);
    expect(after2.currentActorId).toBeNull();
    expect(after2.actionQueue).toEqual(queueBefore.filter((id) => id !== actorId));
    expect(playerById(after2, actorId as string).tasksCompleted).toBe(2);
  });

  it('task completion keeps working across turns and for tasksPerTurn 1 and 3, ending at report when queue empties', () => {
    const s1 = startActionPhase({ playerCount: 5, config: { tasksPerTurn: 1 } }); // 4 crew
    expect(s1.totalTaskGoal).toBe(12);
    const t1 = reachTurnForRole(s1, 'crewmate');
    let mini1 = reduce(t1, { type: 'CHOOSE_TASKS' });
    mini1 = reduce(mini1, { type: 'TASK_COMPLETED' });
    // tasksPerTurn 1 -> single task ends turn immediately.
    expect(mini1.phase).toBe('action-shield');
    expect(mini1.taskProgressUnits).toBe(1);
    expect(mini1.tasksThisTurn).toBe(0);

    // Next crewmate also completes tasks -> progress accumulates across players.
    const t2 = reachTurnForRole(mini1, 'crewmate');
    expect(t2.currentActorId).not.toBe(t1.currentActorId);
    let m2 = reduce(t2, { type: 'CHOOSE_TASKS' });
    m2 = reduce(m2, { type: 'TASK_COMPLETED' });
    expect(m2.taskProgressUnits).toBe(2);
    expect(playerById(m2, t2.currentActorId as string).tasksCompleted).toBe(1);
    expect(playerById(m2, t1.currentActorId as string).tasksCompleted).toBe(1);

    // tasksPerTurn 3: 2 completions stay in minigame, 3rd ends turn; last actor in queue goes to report.
    const s3 = startActionPhase({ playerCount: 5, config: { tasksPerTurn: 3 } });
    const lastActorId = s3.actionQueue[s3.actionQueue.length - 1];
    const lastTurn = reachTurnFor(s3, lastActorId);
    let m3 = reduce(lastTurn, { type: 'CHOOSE_TASKS' });
    m3 = reduce(m3, { type: 'TASK_COMPLETED' });
    expect(m3.phase).toBe('minigame');
    m3 = reduce(m3, { type: 'TASK_COMPLETED' });
    expect(m3.phase).toBe('minigame');
    expect(m3.tasksThisTurn).toBe(2);
    m3 = reduce(m3, { type: 'TASK_COMPLETED' });
    expect(m3.phase).toBe('report');
    expect(m3.actionQueue).toEqual([]);
    expect(m3.currentActorId).toBeNull();
    expect(m3.taskProgressUnits).toBe(3);
    expect(m3.tasksThisTurn).toBe(0);
  });

  it('partial tasks then END_TURN_EARLY consumes the turn cleanly and preserves banked taskProgressUnits', () => {
    const shield = startActionPhase({ playerCount: 6 });
    const turn = reachTurnForRole(shield, 'crewmate');
    const actorId = turn.currentActorId as string;
    let s = reduce(turn, { type: 'CHOOSE_TASKS' });
    s = reduce(s, { type: 'TASK_COMPLETED' });
    expect(s.phase).toBe('minigame');
    expect(s.taskProgressUnits).toBe(1);

    const ended = endTurnEarly(s);
    expect(ended.phase).toBe('action-shield');
    expect(ended.currentActorId).toBeNull();
    expect(ended.tasksThisTurn).toBe(0);
    expect(ended.isFakeTask).toBe(false);
    expect(ended.taskProgressUnits).toBe(1);
    expect(ended.actionQueue).toEqual(s.actionQueue.filter((id) => id !== actorId));
    expect(playerById(ended, actorId).tasksCompleted).toBe(1);

    // END_TURN_EARLY also works directly from action-turn without choosing tasks.
    const nextTurn = startPrivateTurn(ended);
    const endedNoTasks = endTurnEarly(nextTurn);
    expect(endedNoTasks.phase).toBe('action-shield');
    expect(endedNoTasks.taskProgressUnits).toBe(1);
  });

  it('completing task goal triggers immediate round-over crewmate win mid-turn', () => {
    const shield = startActionPhase({ playerCount: 6, config: { tasksPerTurn: 5 } });
    const turn = reachTurnForRole(shield, 'crewmate');
    const nearGoal: SabotageRoundState = {
      ...turn,
      taskProgressUnits: shield.totalTaskGoal - 1,
    };
    const mini = reduce(nearGoal, { type: 'CHOOSE_TASKS' });
    const won = reduce(mini, { type: 'TASK_COMPLETED' });
    expect(won.phase).toBe('round-over');
    expect(won.outcome).toMatchObject({
      winner: 'crewmates',
      reasonCode: 'task-bar-complete',
    });
    expect(won.outcome?.reason).toBeTruthy();
    expect(won.taskProgressUnits).toBe(shield.totalTaskGoal);
    // Won mid-turn before reaching tasksPerTurn (5): endActorTurn did not run.
    expect(won.tasksThisTurn).toBe(1);
    expect(won.currentActorId).toBe(turn.currentActorId);
  });

  it('rejects crew CHOOSE_FAKE_TASK and imposter CHOOSE_TASKS with exact same state reference', () => {
    const shield = startActionPhase({ playerCount: 7, config: { imposterCount: 2 } });
    const crewTurn = reachTurnForRole(shield, 'crewmate');
    expect(reduce(crewTurn, { type: 'CHOOSE_FAKE_TASK' })).toBe(crewTurn);

    const impTurn = reachTurnForRole(shield, 'imposter');
    expect(reduce(impTurn, { type: 'CHOOSE_TASKS' })).toBe(impTurn);
  });

  it('imposter CHOOSE_FAKE_TASK -> minigame isFakeTask true; TASK_COMPLETED adds 0 units, leaves tasksCompleted unchanged, still ends turn at tasksPerTurn', () => {
    const shield = startActionPhase({ playerCount: 7, config: { imposterCount: 2 } }); // tasksPerTurn 2
    const turn = reachTurnForRole(shield, 'imposter');
    const actorId = turn.currentActorId as string;
    const progressBefore = turn.taskProgressUnits;

    const mini = reduce(turn, { type: 'CHOOSE_FAKE_TASK' });
    expect(mini.phase).toBe('minigame');
    expect(mini.isFakeTask).toBe(true);
    expect(mini.tasksThisTurn).toBe(0);

    const fake1 = reduce(mini, { type: 'TASK_COMPLETED' });
    expect(fake1.phase).toBe('minigame');
    expect(fake1.isFakeTask).toBe(true);
    expect(fake1.taskProgressUnits).toBe(progressBefore);
    expect(playerById(fake1, actorId).tasksCompleted).toBe(0);
    expect(fake1.tasksThisTurn).toBe(1);

    // Fake tasks never trigger task-bar win even if already at goal.
    const fakeNearGoal = reduce(
      { ...mini, taskProgressUnits: shield.totalTaskGoal },
      { type: 'TASK_COMPLETED' },
    );
    expect(fakeNearGoal.phase).toBe('minigame');
    expect(fakeNearGoal.outcome).toBeNull();

    const fake2 = reduce(fake1, { type: 'TASK_COMPLETED' });
    expect(fake2.phase).toBe('action-shield');
    expect(fake2.taskProgressUnits).toBe(progressBefore);
    expect(playerById(fake2, actorId).tasksCompleted).toBe(0);
    expect(fake2.tasksThisTurn).toBe(0);
    expect(fake2.isFakeTask).toBe(false);
    expect(fake2.currentActorId).toBeNull();
    expect(fake2.actionQueue).not.toContain(actorId);
  });

  it('rejects task actions in invalid phases or roles and END_TURN_EARLY outside minigame/action-turn', () => {
    const shield = startActionPhase({ playerCount: 6 });
    expect(reduce(shield, { type: 'CHOOSE_TASKS' })).toBe(shield);
    expect(reduce(shield, { type: 'CHOOSE_FAKE_TASK' })).toBe(shield);
    expect(reduce(shield, { type: 'TASK_COMPLETED' })).toBe(shield);
    expect(reduce(shield, { type: 'END_TURN_EARLY' })).toBe(shield);

    const turn = reachTurnForRole(shield, 'crewmate');
    expect(reduce(turn, { type: 'CHOOSE_TASKS' }).phase).toBe('minigame');
    expect(reduce(turn, { type: 'TASK_COMPLETED' })).toBe(turn); // not minigame yet

    const mini = reduce(turn, { type: 'CHOOSE_TASKS' });
    expect(reduce(mini, { type: 'CHOOSE_TASKS' })).toBe(mini); // already minigame
    expect(reduce(mini, { type: 'CHOOSE_FAKE_TASK' })).toBe(mini);
    const noActorMini: SabotageRoundState = { ...mini, currentActorId: null };
    expect(reduce(noActorMini, { type: 'TASK_COMPLETED' })).toBe(noActorMini);
  });
});

// ---------------------------------------------------------------------------
// 3. Eliminate rules, cooldowns, parity
// ---------------------------------------------------------------------------

describe('ELIMINATE_TARGET rules and cooldowns', () => {
  it('imposter eliminates a living crewmate -> isAlive false, eliminatedRound set, killUsedThisPhase true, turn ends', () => {
    const shield = startActionPhase({ playerCount: 7, config: { imposterCount: 2 } }); // 5 crew, 2 imp
    const turn = reachTurnForRole(shield, 'imposter');
    const impId = turn.currentActorId as string;
    const targetId = livingCrew(turn)[0].id;
    const queueBefore = turn.actionQueue;

    const next = reduce(turn, { type: 'ELIMINATE_TARGET', targetId });
    const victim = playerById(next, targetId);
    expect(victim.isAlive).toBe(false);
    expect(victim.eliminatedRound).toBe(turn.roundNumber);
    expect(victim.role).toBe('crewmate');
    expect(next.killUsedThisPhase).toBe(true);
    expect(next.lastKillRound).toBe(turn.roundNumber);
    expect(getSabotageCounts(next)).toEqual({ impCount: 2, crewCount: 4, aliveCount: 6 });
    // No parity (2 < 4) -> normal endActorTurn path (imposter not last in queue).
    expect(queueBefore.length).toBeGreaterThan(1);
    expect(next.phase).toBe('action-shield');
    expect(next.currentActorId).toBeNull();
    expect(next.actionQueue).toEqual(queueBefore.filter((id) => id !== impId));
    expect(next.taskProgressUnits).toBe(turn.taskProgressUnits);
  });

  it('kill by the LAST player in actionQueue ends phase directly into report with body reported fields', () => {
    const shield = startActionPhase({ playerCount: 6 }); // 5 crew, 1 imp
    const imp = allImposters(shield)[0];
    const turn = reachTurnFor(shield, imp.id);
    expect(turn.actionQueue).toEqual([imp.id]); // imposter was last in queue, everyone else ended turn

    const crewTarget = livingCrew(turn)[0];
    const next = reduce(turn, { type: 'ELIMINATE_TARGET', targetId: crewTarget.id });
    expect(next.phase).toBe('report');
    expect(next.killUsedThisPhase).toBe(true);
    expect(next.actionQueue).toEqual([]);
    expect(getReportedDeadIds(next)).toEqual([crewTarget.id]);
    expect(playerById(next, crewTarget.id).eliminatedRound).toBe(next.roundNumber);
  });

  it('rejects targeting another imposter (even with impostersKnowEachOther false), self, dead, or nonexistent ids', () => {
    for (const know of [true, false]) {
      const shield = startActionPhase({
        playerCount: 7,
        config: { imposterCount: 2, impostersKnowEachOther: know },
      });
      const turn = reachTurnForRole(shield, 'imposter');
      const impId = turn.currentActorId as string;
      const otherImp = allImposters(turn).find((p) => p.id !== impId);
      expect(otherImp).toBeDefined();

      expect(reduce(turn, { type: 'ELIMINATE_TARGET', targetId: otherImp!.id })).toBe(turn);
      expect(reduce(turn, { type: 'ELIMINATE_TARGET', targetId: impId })).toBe(turn);
      expect(reduce(turn, { type: 'ELIMINATE_TARGET', targetId: 'p-does-not-exist' })).toBe(turn);

      // Already dead crewmate -> rejected.
      const deadCrew = livingCrew(turn)[0];
      const withDead: SabotageRoundState = {
        ...turn,
        players: turn.players.map((p) =>
          p.id === deadCrew.id ? { ...p, isAlive: false, eliminatedRound: turn.roundNumber } : p,
        ),
      };
      expect(reduce(withDead, { type: 'ELIMINATE_TARGET', targetId: deadCrew.id })).toBe(withDead);

      // Dead imposter actor cannot kill either.
      const deadActor: SabotageRoundState = {
        ...turn,
        players: turn.players.map((p) => (p.id === impId ? { ...p, isAlive: false } : p)),
      };
      expect(reduce(deadActor, { type: 'ELIMINATE_TARGET', targetId: deadCrew.id })).toBe(deadActor);
    }
  });

  it('rejects kill in same phase by another imposter (killUsedThisPhase true), by a crewmate, and outside action-turn', () => {
    const shield = startActionPhase({ playerCount: 7, config: { imposterCount: 2 } });
    const firstImpTurn = reachTurnForRole(shield, 'imposter');
    const firstImpId = firstImpTurn.currentActorId as string;
    const victim1 = livingCrew(firstImpTurn)[0];

    // Kill by a crewmate (in a fresh action-turn before any kill) -> rejected.
    const crewTurn = reachTurnForRole(shield, 'crewmate');
    expect(
      reduce(crewTurn, { type: 'ELIMINATE_TARGET', targetId: livingCrew(crewTurn)[0].id }),
    ).toBe(crewTurn);
    expect(
      reduce(crewTurn, { type: 'ELIMINATE_TARGET', targetId: allImposters(crewTurn)[0].id }),
    ).toBe(crewTurn);

    const afterKill = reduce(firstImpTurn, { type: 'ELIMINATE_TARGET', targetId: victim1.id });
    expect(afterKill.killUsedThisPhase).toBe(true);

    // Second imposter reaches a turn in the SAME phase -> blocked by killUsedThisPhase.
    const secondImp = livingImposters(afterKill).find((p) => p.id !== firstImpId);
    expect(secondImp).toBeDefined();
    const secondImpTurn = reachTurnFor(afterKill, secondImp!.id);
    expect(secondImpTurn.phase).toBe('action-turn');
    expect(secondImpTurn.killUsedThisPhase).toBe(true);
    expect(
      reduce(secondImpTurn, { type: 'ELIMINATE_TARGET', targetId: livingCrew(secondImpTurn)[0].id }),
    ).toBe(secondImpTurn);

    // ELIMINATE_TARGET during imposter minigame or action-shield -> rejected.
    const fakeMini = reduce(secondImpTurn, { type: 'CHOOSE_FAKE_TASK' });
    expect(fakeMini.phase).toBe('minigame');
    expect(
      reduce(fakeMini, { type: 'ELIMINATE_TARGET', targetId: livingCrew(fakeMini)[0].id }),
    ).toBe(fakeMini);
  });

  it('killCooldownPhases 0 (default) allows killing in next action phase after killUsedThisPhase resets', () => {
    let s = startActionPhase({ playerCount: 7, config: { imposterCount: 1, killCooldownPhases: 0 } });
    const r1Turn = reachTurnForRole(s, 'imposter');
    const victim1 = livingCrew(r1Turn)[0];
    s = reduce(r1Turn, { type: 'ELIMINATE_TARGET', targetId: victim1.id });
    expect(s.killUsedThisPhase).toBe(true);
    expect(s.lastKillRound).toBe(1);

    // Advance to round 2 via skip vote (no ejection, nobody else dies).
    s = advanceNextRoundViaSkip(s);
    expect(s.roundNumber).toBe(2);
    expect(s.killUsedThisPhase).toBe(false);
    expect(s.lastKillRound).toBe(1);

    const r2Turn = reachTurnForRole(s, 'imposter');
    const victim2 = livingCrew(r2Turn)[0];
    const killed2 = reduce(r2Turn, { type: 'ELIMINATE_TARGET', targetId: victim2.id });
    expect(playerById(killed2, victim2.id).isAlive).toBe(false);
    expect(playerById(killed2, victim2.id).eliminatedRound).toBe(2);
    expect(killed2.lastKillRound).toBe(2);
    expect(killed2.killUsedThisPhase).toBe(true);
  });

  it('killCooldownPhases 1 blocks kills in round R+1 and allows in R+2 (exact boundary diff <= killCooldownPhases)', () => {
    let s = startActionPhase({ playerCount: 7, config: { imposterCount: 1, killCooldownPhases: 1 } });
    const r1Turn = reachTurnForRole(s, 'imposter');
    s = reduce(r1Turn, { type: 'ELIMINATE_TARGET', targetId: livingCrew(r1Turn)[0].id });
    expect(s.lastKillRound).toBe(1);

    // Round 2: diff = 2 - 1 = 1 <= 1 -> blocked even though killUsedThisPhase is false.
    s = advanceNextRoundViaSkip(s);
    expect(s.roundNumber).toBe(2);
    expect(s.killUsedThisPhase).toBe(false);
    const r2Turn = reachTurnForRole(s, 'imposter');
    const tryVictim = livingCrew(r2Turn)[0];
    expect(reduce(r2Turn, { type: 'ELIMINATE_TARGET', targetId: tryVictim.id })).toBe(r2Turn);
    expect(r2Turn.killUsedThisPhase).toBe(false);
    expect(r2Turn.lastKillRound).toBe(1);

    // Round 3: diff = 3 - 1 = 2 > 1 -> allowed.
    s = advanceNextRoundViaSkip(endTurnEarly(r2Turn));
    expect(s.roundNumber).toBe(3);
    const r3Turn = reachTurnForRole(s, 'imposter');
    const r3Killed = reduce(r3Turn, { type: 'ELIMINATE_TARGET', targetId: livingCrew(r3Turn)[0].id });
    expect(playerById(r3Killed, livingCrew(r3Turn)[0].id).isAlive).toBe(false);
    expect(r3Killed.lastKillRound).toBe(3);
    expect(r3Killed.killUsedThisPhase).toBe(true);

    // Direct boundary check for killCooldownPhases: 2 (diff 2 blocked, diff 3 allowed).
    const base = startActionPhase({
      playerCount: 7,
      config: { imposterCount: 2, killCooldownPhases: 2 },
    });
    const impTurn = reachTurnForRole(base, 'imposter');
    const atDiff2: SabotageRoundState = { ...impTurn, roundNumber: 3, lastKillRound: 1 };
    expect(
      reduce(atDiff2, { type: 'ELIMINATE_TARGET', targetId: livingCrew(atDiff2)[0].id }),
    ).toBe(atDiff2);
    const atDiff3: SabotageRoundState = { ...impTurn, roundNumber: 4, lastKillRound: 1 };
    const okKill = reduce(atDiff3, {
      type: 'ELIMINATE_TARGET',
      targetId: livingCrew(atDiff3)[0].id,
    });
    expect(okKill.lastKillRound).toBe(4);
    expect(playerById(okKill, livingCrew(atDiff3)[0].id).eliminatedRound).toBe(4);
  });

  it('triggers immediate imposter-parity win on kill when living imposters >= living crew', () => {
    const shield = startActionPhase({ playerCount: 7, config: { imposterCount: 2 } }); // 5 crew, 2 imp
    // Two crew already dead (2 crew left + 2 imp left alive). Killing 1 crew -> 1 crew vs 2 imp.
    // Use 5 alive (3 crew, 2 imp) so one kill makes 2 imp vs 2 crew -> exact parity boundary.
    const twoDeadCrew = livingCrew(shield).slice(0, 2).map((p) => p.id);
    const fixture: SabotageRoundState = {
      ...shield,
      players: shield.players.map((p) =>
        twoDeadCrew.includes(p.id) ? { ...p, isAlive: false, eliminatedRound: 1 } : p,
      ),
    };
    fixture.actionQueue = fixture.actionQueue.filter((id) => !twoDeadCrew.includes(id));
    expect(getSabotageCounts(fixture)).toEqual({ impCount: 2, crewCount: 3, aliveCount: 5 });

    const turn = reachTurnForRole(fixture, 'imposter');
    const victim = livingCrew(turn)[0];
    const won = reduce(turn, { type: 'ELIMINATE_TARGET', targetId: victim.id });
    expect(won.phase).toBe('round-over');
    expect(won.outcome).toMatchObject({ winner: 'imposters', reasonCode: 'imposter-parity' });
    expect(getSabotageCounts(won)).toEqual({ impCount: 2, crewCount: 2, aliveCount: 4 });
    expect(playerById(won, victim.id).isAlive).toBe(false);
    expect(won.killUsedThisPhase).toBe(true);
    expect(won.lastKillRound).toBe(won.roundNumber);
  });

  it('ELIMINATE_TARGET can reject previously killed dead player legitimately across rounds', () => {
    let s = startActionPhase({ playerCount: 8, config: { imposterCount: 2, killCooldownPhases: 0 } });
    const r1Turn = reachTurnForRole(s, 'imposter');
    const victim1 = livingCrew(r1Turn)[0];
    s = reduce(r1Turn, { type: 'ELIMINATE_TARGET', targetId: victim1.id });
    s = advanceNextRoundViaSkip(s);

    const r2Turn = reachTurnForRole(s, 'imposter');
    expect(playerById(r2Turn, victim1.id).isAlive).toBe(false);
    expect(reduce(r2Turn, { type: 'ELIMINATE_TARGET', targetId: victim1.id })).toBe(r2Turn);
  });
});

// ---------------------------------------------------------------------------
// 4. Sabotage triggering, cooldowns, fixing, timers
// ---------------------------------------------------------------------------

describe('TRIGGER_SABOTAGE and FIX_SABOTAGE', () => {
  it('TRIGGER_SABOTAGE reactor sets endsAt = nowMs + reactorSeconds * 1000, records lastSabotageRound, and ends turn', () => {
    const shield = startActionPhase({
      playerCount: 7,
      config: { imposterCount: 1, reactorSeconds: 45 },
      seed: 'seed-7-1-3', // pattern CICCCCC: imposter at index 1 with crew before and after
    });
    const turn = reachTurnForRole(shield, 'imposter');
    const impId = turn.currentActorId as string;
    const queueBefore = turn.actionQueue;
    expect(queueBefore.length).toBeGreaterThan(1);

    const next = reduce(turn, { type: 'TRIGGER_SABOTAGE', kind: 'reactor', nowMs: 100_000 });
    expect(next.activeSabotage).toEqual({ type: 'reactor', endsAt: 100_000 + 45 * 1000 });
    expect(next.lastSabotageRound).toBe(next.roundNumber);
    expect(next.phase).toBe('action-shield');
    expect(next.currentActorId).toBeNull();
    expect(next.actionQueue).toEqual(queueBefore.filter((id) => id !== impId));
    expect(next.taskProgressUnits).toBe(turn.taskProgressUnits);
  });

  it('TRIGGER_SABOTAGE uses default reactorSeconds 60 and falls back to Date.now() when nowMs omitted', () => {
    vi.spyOn(Date, 'now').mockReturnValue(500_000);
    const shield = startActionPhase({ playerCount: 6 });
    const turn = reachTurnForRole(shield, 'imposter');
    const next = reduce(turn, { type: 'TRIGGER_SABOTAGE', kind: 'reactor' });
    expect(next.activeSabotage).toEqual({ type: 'reactor', endsAt: 560_000 });
  });

  it('blocks a second sabotage while activeSabotage !== null even when cooldown has elapsed', () => {
    // sabotageCooldownPhases 0 so cooldown is NOT the blocker in round 2; active reactor is.
    let s = startActionPhase({
      playerCount: 7,
      config: { imposterCount: 2, sabotageCooldownPhases: 0 },
    });
    const turn1 = reachTurnForRole(s, 'imposter');
    s = reduce(turn1, { type: 'TRIGGER_SABOTAGE', kind: 'reactor', nowMs: 100_000 });
    expect(s.activeSabotage?.type).toBe('reactor');

    s = advanceNextRoundViaSkip(s); // round 2: 2 - 1 = 1 > sabotageCooldownPhases (0)
    expect(s.roundNumber).toBe(2);
    expect(s.activeSabotage?.type).toBe('reactor');

    const turn2 = reachTurnForRole(s, 'imposter');
    expect(reduce(turn2, { type: 'TRIGGER_SABOTAGE', kind: 'lights-out' })).toBe(turn2);
    expect(reduce(turn2, { type: 'TRIGGER_SABOTAGE', kind: 'comms-scramble' })).toBe(turn2);
    expect(reduce(turn2, { type: 'TRIGGER_SABOTAGE', kind: 'reactor', nowMs: 999_999 })).toBe(turn2);
  });

  it('sabotageCooldownPhases 1 blocks re-triggering after fix in same round and next round, allows round R+2', () => {
    let s = startActionPhase({
      playerCount: 7,
      config: { imposterCount: 2, sabotageCooldownPhases: 1 },
    }); // default 1
    const impTurn = reachTurnForRole(s, 'imposter');
    s = reduce(impTurn, { type: 'TRIGGER_SABOTAGE', kind: 'lights-out', nowMs: 50_000 });
    expect(s.activeSabotage).toEqual({ type: 'lights-out' });
    expect(s.lastSabotageRound).toBe(1);

    // A crewmate fixes it later in round 1 -> activeSabotage null, but lastSabotageRound stays 1.
    const crewFixTurn = reachTurnForRole(s, 'crewmate');
    s = reduce(crewFixTurn, { type: 'FIX_SABOTAGE' });
    expect(s.activeSabotage).toBeNull();
    expect(s.lastSabotageRound).toBe(1);

    // Another imposter in SAME round 1 is still blocked by cooldown (diff 0 <= 1) despite activeSabotage null.
    const otherImp = livingImposters(s).find((p) => p.id !== impTurn.currentActorId);
    expect(otherImp).toBeDefined();
    const sameRoundImpTurn = reachTurnFor(s, otherImp!.id);
    expect(
      reduce(sameRoundImpTurn, { type: 'TRIGGER_SABOTAGE', kind: 'comms-scramble' }),
    ).toBe(sameRoundImpTurn);

    // Round 2: diff = 2 - 1 = 1 <= 1 -> still blocked.
    s = advanceNextRoundViaSkip(sameRoundImpTurn);
    const r2ImpTurn = reachTurnForRole(s, 'imposter');
    expect(r2ImpTurn.activeSabotage).toBeNull();
    expect(reduce(r2ImpTurn, { type: 'TRIGGER_SABOTAGE', kind: 'lights-out' })).toBe(r2ImpTurn);

    // Round 3: diff = 3 - 1 = 2 > 1 -> allowed.
    s = advanceNextRoundViaSkip(endTurnEarly(r2ImpTurn));
    expect(s.roundNumber).toBe(3);
    const r3ImpTurn = reachTurnForRole(s, 'imposter');
    const r3Sab = reduce(r3ImpTurn, { type: 'TRIGGER_SABOTAGE', kind: 'lights-out' });
    expect(r3Sab.activeSabotage).toEqual({ type: 'lights-out' });
    expect(r3Sab.lastSabotageRound).toBe(3);
  });

  it('sabotageCooldownPhases 0 allows triggering in the immediately following action phase once fixed', () => {
    let s = startActionPhase({
      playerCount: 7,
      config: { imposterCount: 1, sabotageCooldownPhases: 0 },
      seed: 'seed-7-1-3',
    });
    const impTurn = reachTurnForRole(s, 'imposter');
    s = reduce(impTurn, { type: 'TRIGGER_SABOTAGE', kind: 'comms-scramble' });
    const fixTurn = reachTurnForRole(s, 'crewmate');
    s = reduce(fixTurn, { type: 'FIX_SABOTAGE' });
    expect(s.activeSabotage).toBeNull();

    s = advanceNextRoundViaSkip(s);
    expect(s.roundNumber).toBe(2);
    const r2ImpTurn = reachTurnForRole(s, 'imposter');
    const ok = reduce(r2ImpTurn, { type: 'TRIGGER_SABOTAGE', kind: 'lights-out' });
    expect(ok.activeSabotage).toEqual({ type: 'lights-out' });
    expect(ok.lastSabotageRound).toBe(2);
  });

  it('rejects TRIGGER_SABOTAGE by crewmate and outside action-turn', () => {
    const shield = startActionPhase({ playerCount: 7, config: { imposterCount: 2 } });
    expect(reduce(shield, { type: 'TRIGGER_SABOTAGE', kind: 'reactor' })).toBe(shield);

    const crewTurn = reachTurnForRole(shield, 'crewmate');
    expect(reduce(crewTurn, { type: 'TRIGGER_SABOTAGE', kind: 'reactor' })).toBe(crewTurn);
    expect(reduce(crewTurn, { type: 'TRIGGER_SABOTAGE', kind: 'lights-out' })).toBe(crewTurn);

    const impTurn = reachTurnForRole(shield, 'imposter');
    const mini = reduce(impTurn, { type: 'CHOOSE_FAKE_TASK' });
    expect(mini.phase).toBe('minigame');
    expect(reduce(mini, { type: 'TRIGGER_SABOTAGE', kind: 'reactor' })).toBe(mini);

    const reveal = makeRound({ playerCount: 6 });
    expect(reduce(reveal, { type: 'TRIGGER_SABOTAGE', kind: 'reactor' })).toBe(reveal);
  });

  for (const kind of ['lights-out', 'comms-scramble'] as const) {
    it(`${kind} sets activeSabotage without endsAt, does not alter config.discussionSeconds, and persists until RESOLVE_VOTE_RESULT`, () => {
      const shield = startActionPhase({
        playerCount: 7,
        config: { imposterCount: 1, discussionSeconds: 90 },
        seed: 'seed-7-1-3',
      });
      const turn = reachTurnForRole(shield, 'imposter');
      let s = reduce(turn, { type: 'TRIGGER_SABOTAGE', kind });
      expect(s.activeSabotage).toEqual({ type: kind });
      expect(s.activeSabotage && 'endsAt' in s.activeSabotage).toBe(false);
      // Reducer leaves config.discussionSeconds untouched; view computes halved discussion timer.
      expect(s.config.discussionSeconds).toBe(90);
      expect(s.phase).toBe('action-shield');

      // Survives remaining turns -> report -> discussion -> voting and ignores CHECK_TIMERS.
      s = completeRemainingTurnsToReport(s);
      expect(s.activeSabotage).toEqual({ type: kind });
      expect(reduce(s, { type: 'CHECK_TIMERS', nowMs: Number.MAX_SAFE_INTEGER })).toBe(s);
      s = toDiscussion(s);
      expect(s.activeSabotage).toEqual({ type: kind });
      s = toVoting(s);
      expect(s.activeSabotage).toEqual({ type: kind });
      expect(reduce(s, { type: 'CHECK_TIMERS', nowMs: Number.MAX_SAFE_INTEGER })).toBe(s);

      // Clears on RESOLVE_VOTE_RESULT with skip.
      s = reduce(s, { type: 'SUBMIT_VOTES', votes: skipVotes(s) });
      expect(s.phase).toBe('vote-result');
      expect(s.activeSabotage).toEqual({ type: kind }); // still set at vote-result
      s = reduce(s, { type: 'RESOLVE_VOTE_RESULT' });
      expect(s.phase).toBe('action-shield');
      expect(s.activeSabotage).toBeNull();
    });
  }

  it('lights-out and comms-scramble clear on eliminate, none (no-majority), and revote resolutions too', () => {
    // 1) eliminate path -> cleared at RESOLVE_VOTE_RESULT ('eject-result').
    for (const kind of ['lights-out', 'comms-scramble'] as const) {
      let elim = reportToVoting(completeRemainingTurnsToReport(startActionPhase({
        playerCount: 7,
        config: { imposterCount: 1 },
      })));
      elim = { ...elim, activeSabotage: { type: kind } };
      const target = livingCrew(elim)[0].id;
      elim = reduce(elim, { type: 'SUBMIT_VOTES', votes: pluralityVotesFor(elim, target, 4) });
      elim = reduce(elim, { type: 'RESOLVE_VOTE_RESULT' });
      expect(elim.phase).toBe('eject-result');
      expect(elim.activeSabotage).toBeNull();

      // 2) revote path -> cleared entering revote 'voting'.
      let rev = reportToVoting(completeRemainingTurnsToReport(startActionPhase({
        playerCount: 8,
        config: { imposterCount: 1, tieRule: 'revote' },
      })));
      rev = { ...rev, activeSabotage: { type: kind } };
      const voters = rev.votingVoterIds;
      const a = voters[0];
      const b = voters[1];
      // 6 non-candidates -> 3 vote a, 3 vote b; a and b vote skip -> a=3, b=3, skip=2.
      const nonCandidates = voters.filter((id) => id !== a && id !== b);
      const tieBallots: Vote[] = voters.map((voterId) => {
        if (voterId === a || voterId === b) return { voterId, targetId: 'skip' };
        return {
          voterId,
          targetId: nonCandidates.indexOf(voterId) < 3 ? a : b,
        };
      });
      rev = reduce(rev, { type: 'SUBMIT_VOTES', votes: tieBallots });
      expect(rev.lastVoteResolution?.type).toBe('revote');
      rev = reduce(rev, { type: 'RESOLVE_VOTE_RESULT' });
      expect(rev.phase).toBe('voting');
      expect(rev.isRevote).toBe(true);
      expect(rev.activeSabotage).toBeNull();
    }

    // 3) none path (majority rule, unique leader without >50%).
    let noneState = reportToVoting(
      completeRemainingTurnsToReport(
        startActionPhase({ playerCount: 6, config: { voteRule: 'majority' } }),
      ),
    );
    noneState = { ...noneState, activeSabotage: { type: 'lights-out' } };
    const target = livingCrew(noneState)[0].id;
    noneState = reduce(noneState, {
      type: 'SUBMIT_VOTES',
      votes: pluralityVotesFor(noneState, target, 3), // 3 of 6 is not >50%
    });
    expect(noneState.lastVoteResolution).toEqual({ type: 'none', reason: 'no-majority' });
    noneState = reduce(noneState, { type: 'RESOLVE_VOTE_RESULT' });
    expect(noneState.phase).toBe('action-shield');
    expect(noneState.activeSabotage).toBeNull();
  });

  it('reactor survives non-skip vote resolutions (eliminate and revote) as well', () => {
    let s = reportToVoting(
      completeRemainingTurnsToReport(
        startActionPhase({ playerCount: 8, config: { imposterCount: 1 } }),
      ),
    );
    const reactor = { type: 'reactor' as const, endsAt: 999_999 };
    s = { ...s, activeSabotage: reactor };
    const target = livingCrew(s)[0].id;
    s = reduce(s, { type: 'SUBMIT_VOTES', votes: pluralityVotesFor(s, target, 5) });
    s = reduce(s, { type: 'RESOLVE_VOTE_RESULT' });
    expect(s.phase).toBe('eject-result');
    expect(s.activeSabotage).toEqual(reactor);
    s = reduce(s, { type: 'CONTINUE_AFTER_EJECTION' });
    expect(s.phase).toBe('action-shield');
    expect(s.activeSabotage).toEqual(reactor);
  });

  it('FIX_SABOTAGE by crewmate clears activeSabotage, consumes whole turn, and leaves tasks untouched', () => {
    const shield = startActionPhase({
      playerCount: 7,
      config: { imposterCount: 1, reactorSeconds: 60 },
      seed: 'seed-7-1-3',
    });
    const impTurn = reachTurnForRole(shield, 'imposter');
    const sabotaged = reduce(impTurn, {
      type: 'TRIGGER_SABOTAGE',
      kind: 'reactor',
      nowMs: 10_000,
    });
    const withProgress: SabotageRoundState = { ...sabotaged, taskProgressUnits: 3 };
    const crewTurn = reachTurnForRole(withProgress, 'crewmate');
    const fixerId = crewTurn.currentActorId as string;
    const queueBefore = crewTurn.actionQueue;
    expect(queueBefore.length).toBeGreaterThan(1);

    const fixed = reduce(crewTurn, { type: 'FIX_SABOTAGE' });
    expect(fixed.activeSabotage).toBeNull();
    expect(fixed.phase).toBe('action-shield');
    expect(fixed.currentActorId).toBeNull();
    expect(fixed.actionQueue).toEqual(queueBefore.filter((id) => id !== fixerId));
    expect(fixed.taskProgressUnits).toBe(3);
    expect(fixed.tasksThisTurn).toBe(0);
    expect(playerById(fixed, fixerId).tasksCompleted).toBe(0);
    expect(fixed.killUsedThisPhase).toBe(false);
  });

  it('FIX_SABOTAGE by last crewmate in queue goes to report; rejected with no crisis, by imposter, or wrong phase', () => {
    const shield = startActionPhase({ playerCount: 6, seed: 'seed-6-1-3' });
    const impId = allImposters(shield)[0].id;
    const turn = reachTurnFor(shield, impId);
    const sab = reduce(turn, { type: 'TRIGGER_SABOTAGE', kind: 'lights-out' });
    expect(sab.activeSabotage).toEqual({ type: 'lights-out' });

    // Rejected by imposter even with active crisis.
    const impFixAttempt: SabotageRoundState = {
      ...turn,
      phase: 'action-turn',
      currentActorId: impId,
      activeSabotage: { type: 'lights-out' },
    };
    expect(reduce(impFixAttempt, { type: 'FIX_SABOTAGE' })).toBe(impFixAttempt);

    // Wrong phase (action-shield) even with active crisis -> rejected.
    expect(reduce(sab, { type: 'FIX_SABOTAGE' })).toBe(sab);

    // sab.actionQueue now holds only crewmates (imposter already acted); last one fixes -> report.
    const lastCrewId = sab.actionQueue[sab.actionQueue.length - 1];
    expect(playerById(sab, lastCrewId).role).toBe('crewmate');
    const lastCrewTurn = reachTurnFor(sab, lastCrewId);
    expect(lastCrewTurn.actionQueue).toEqual([lastCrewId]);
    const reported = reduce(lastCrewTurn, { type: 'FIX_SABOTAGE' });
    expect(reported.phase).toBe('report');
    expect(reported.activeSabotage).toBeNull();

    // Rejected when activeSabotage === null or in minigame phase.
    const freshTurn = reachTurnForRole(startActionPhase({ playerCount: 6 }), 'crewmate');
    expect(reduce(freshTurn, { type: 'FIX_SABOTAGE' })).toBe(freshTurn);
    const withCrisisTurn = reachTurnForRole(sab, 'crewmate');
    expect(withCrisisTurn.activeSabotage).toEqual({ type: 'lights-out' });
    const crisisMini = reduce(withCrisisTurn, { type: 'CHOOSE_TASKS' });
    expect(reduce(crisisMini, { type: 'FIX_SABOTAGE' })).toBe(crisisMini);
  });
});

describe('CHECK_TIMERS reactor meltdown rules', () => {
  it('melts down in every active phase (except reveal/round-over) when nowMs >= endsAt, never before', () => {
    const endsAt = 100_000 + 60_000;
    const base = startActionPhase({ playerCount: 7, config: { imposterCount: 1 } });
    const phases: SabotagePhase[] = [
      'action-shield',
      'action-turn',
      'minigame',
      'report',
      'discussion',
      'voting',
      'vote-result',
      'eject-result',
    ];
    for (const phase of phases) {
      const fixture: SabotageRoundState = {
        ...base,
        phase,
        activeSabotage: { type: 'reactor', endsAt },
      };
      expect(reduce(fixture, { type: 'CHECK_TIMERS', nowMs: endsAt - 1 })).toBe(fixture);
      expect(reduce(fixture, { type: 'CHECK_TIMERS', nowMs: 0 })).toBe(fixture);

      for (const nowMs of [endsAt, endsAt + 10_000]) {
        const melted = reduce(fixture, { type: 'CHECK_TIMERS', nowMs });
        expect(melted.phase).toBe('round-over');
        expect(melted.outcome).toMatchObject({
          winner: 'imposters',
          reasonCode: 'reactor-meltdown',
        });
        expect(melted.activeSabotage).toEqual({ type: 'reactor', endsAt });
      }
    }
  });

  it('melts down legitimately through report -> discussion -> voting and in action-turn/minigame', () => {
    // Report phase legitimate flow.
    let s = startActionPhase({
      playerCount: 6,
      config: { reactorSeconds: 30 },
      seed: 'seed-6-1-3',
    });
    const impTurn = reachTurnForRole(s, 'imposter');
    s = reduce(impTurn, { type: 'TRIGGER_SABOTAGE', kind: 'reactor', nowMs: 1_000 });
    const endsAt = 1_000 + 30_000;

    // action-shield and next crewmate action-turn while reactor active.
    expect(s.activeSabotage).toEqual({ type: 'reactor', endsAt });
    expect(reduce(s, { type: 'CHECK_TIMERS', nowMs: endsAt })).toMatchObject({
      phase: 'round-over',
      outcome: { winner: 'imposters', reasonCode: 'reactor-meltdown' },
    });

    const nextActorTurn = startPrivateTurn(s);
    expect(nextActorTurn.activeSabotage).toEqual({ type: 'reactor', endsAt });
    expect(reduce(nextActorTurn, { type: 'CHECK_TIMERS', nowMs: endsAt - 1 })).toBe(nextActorTurn);
    expect(reduce(nextActorTurn, { type: 'CHECK_TIMERS', nowMs: endsAt }).phase).toBe('round-over');

    // minigame legitimately.
    const nextCrewTurn = reachTurnForRole(s, 'crewmate');
    const mini = reduce(nextCrewTurn, { type: 'CHOOSE_TASKS' });
    expect(mini.phase).toBe('minigame');
    expect(mini.activeSabotage).toEqual({ type: 'reactor', endsAt });
    expect(reduce(mini, { type: 'CHECK_TIMERS', nowMs: endsAt - 1 })).toBe(mini);
    expect(reduce(mini, { type: 'CHECK_TIMERS', nowMs: endsAt }).outcome?.reasonCode).toBe(
      'reactor-meltdown',
    );

    // report -> discussion -> voting all keep reactor and melt down at endsAt.
    const atReport = completeRemainingTurnsToReport(s);
    expect(atReport.activeSabotage).toEqual({ type: 'reactor', endsAt });
    expect(reduce(atReport, { type: 'CHECK_TIMERS', nowMs: endsAt }).outcome?.reasonCode).toBe(
      'reactor-meltdown',
    );
    const atDiscussion = toDiscussion(atReport);
    expect(atDiscussion.activeSabotage).toEqual({ type: 'reactor', endsAt });
    expect(reduce(atDiscussion, { type: 'CHECK_TIMERS', nowMs: endsAt }).outcome?.reasonCode).toBe(
      'reactor-meltdown',
    );
    const atVoting = toVoting(atDiscussion);
    expect(atVoting.activeSabotage).toEqual({ type: 'reactor', endsAt });
    expect(reduce(atVoting, { type: 'CHECK_TIMERS', nowMs: endsAt - 1 })).toBe(atVoting);
    expect(reduce(atVoting, { type: 'CHECK_TIMERS', nowMs: endsAt }).outcome).toMatchObject({
      winner: 'imposters',
      reasonCode: 'reactor-meltdown',
    });
  });

  it('never melts down for lights-out, comms-scramble, null, or reactor missing endsAt', () => {
    const base = startActionPhase({ playerCount: 6 });
    const crises: SabotageRoundState['activeSabotage'][] = [
      null,
      { type: 'lights-out' },
      { type: 'comms-scramble' },
      { type: 'reactor' }, // endsAt undefined
    ];
    for (const crisis of crises) {
      const s: SabotageRoundState = { ...base, activeSabotage: crisis };
      expect(reduce(s, { type: 'CHECK_TIMERS', nowMs: Number.MAX_SAFE_INTEGER })).toBe(s);
    }
  });

  it('does NOT trigger in reveal or round-over (preserves existing crewmate win too)', () => {
    const reactor = { type: 'reactor' as const, endsAt: 1000 };
    const revealWithReactor: SabotageRoundState = { ...makeRound(), activeSabotage: reactor };
    expect(reduce(revealWithReactor, { type: 'CHECK_TIMERS', nowMs: 999_999 })).toBe(
      revealWithReactor,
    );

    // Already round-over from meltdown -> subsequent CHECK_TIMERS returns same reference.
    const s = startActionPhase({ playerCount: 6 });
    const melted = reduce(
      { ...s, activeSabotage: reactor },
      { type: 'CHECK_TIMERS', nowMs: 2000 },
    );
    expect(melted.phase).toBe('round-over');
    expect(reduce(melted, { type: 'CHECK_TIMERS', nowMs: 5000 })).toBe(melted);

    // Round-over via task win with reactor spread on must NOT be overwritten by reactor meltdown.
    const crewWin: SabotageRoundState = {
      ...s,
      phase: 'round-over',
      activeSabotage: reactor,
      outcome: { winner: 'crewmates', reasonCode: 'task-bar-complete', reason: 'Done' },
    };
    expect(reduce(crewWin, { type: 'CHECK_TIMERS', nowMs: 999_999 })).toBe(crewWin);
  });

  it('reactor keeps running through Skip votes into next action phase and then melts down past endsAt', () => {
    let s = startActionPhase({ playerCount: 7, config: { imposterCount: 1, reactorSeconds: 60 } });
    const impTurn = reachTurnForRole(s, 'imposter');
    s = reduce(impTurn, { type: 'TRIGGER_SABOTAGE', kind: 'reactor', nowMs: 1_000_000 });
    const reactor = { type: 'reactor', endsAt: 1_060_000 };
    expect(s.activeSabotage).toEqual(reactor);

    s = completeRemainingTurnsToReport(s);
    expect(s.phase).toBe('report');
    expect(s.activeSabotage).toEqual(reactor);

    s = reportToVoting(s);
    expect(s.activeSabotage).toEqual(reactor);
    for (const voterId of s.votingVoterIds) {
      s = reduce(s, { type: 'CAST_VOTE', voterId, targetId: 'skip' });
    }
    expect(s.phase).toBe('vote-result');
    expect(s.lastVoteResolution).toEqual({ type: 'skip' });
    expect(s.activeSabotage).toEqual(reactor);

    s = reduce(s, { type: 'RESOLVE_VOTE_RESULT' });
    expect(s.phase).toBe('action-shield');
    expect(s.roundNumber).toBe(2);
    expect(s.activeSabotage).toEqual(reactor);

    // In round 2 before endsAt -> unchanged; at endsAt -> meltdown.
    expect(reduce(s, { type: 'CHECK_TIMERS', nowMs: reactor.endsAt - 1 })).toBe(s);
    const melted = reduce(s, { type: 'CHECK_TIMERS', nowMs: reactor.endsAt + 5 });
    expect(melted.phase).toBe('round-over');
    expect(melted.outcome).toMatchObject({
      winner: 'imposters',
      reasonCode: 'reactor-meltdown',
    });
  });
});

// ---------------------------------------------------------------------------
// 5. Emergency meeting, report, discussion, voting setup & ghosts
// ---------------------------------------------------------------------------

describe('CALL_EMERGENCY_MEETING and report/discussion/voting setup', () => {
  it('living crewmate CALL_EMERGENCY_MEETING -> report, emergencyUsed true, clears actionQueue and currentActorId', () => {
    const shield = startActionPhase({ playerCount: 6, config: { imposterCount: 1 } });
    // Pick a crewmate who is NOT last in actionQueue so >=2 entries remain when their turn starts.
    const lastQueueId = shield.actionQueue[shield.actionQueue.length - 1];
    const targetCrew = livingCrew(shield).find((p) => p.id !== lastQueueId);
    expect(targetCrew).toBeDefined();

    const s = reachTurnFor(shield, targetCrew!.id);
    expect(s.phase).toBe('action-turn');
    expect(s.currentActorId).toBe(targetCrew!.id);
    expect(s.actionQueue.length).toBeGreaterThan(1);
    expect(s.actionQueue[0]).toBe(targetCrew!.id);

    const next = reduce(s, { type: 'CALL_EMERGENCY_MEETING' });
    expect(next.phase).toBe('report');
    expect(playerById(next, targetCrew!.id).emergencyUsed).toBe(true);
    for (const p of next.players) {
      if (p.id !== targetCrew!.id) expect(p.emergencyUsed).toBe(false);
    }
    expect(next.actionQueue).toEqual([]);
    expect(next.currentActorId).toBeNull();
    expect(next.tasksThisTurn).toBe(0);
    expect(next.taskProgressUnits).toBe(s.taskProgressUnits);
  });

  it('same player cannot call a second emergency meeting later in game; a different crewmate can', () => {
    let s = startActionPhase({ playerCount: 7, config: { imposterCount: 1 } });
    // startNewActionPhase rotates living ids by cursor = roundNumber (1 when entering round 2).
    const round2Queue = buildTurnOrder(s.players, 1);
    // Choose a round-1 crewmate who will still have another crewmate AFTER them in round 2's queue.
    const firstCaller = livingCrew(s).find((c) => {
      const idx = round2Queue.indexOf(c.id);
      return round2Queue.slice(idx + 1).some((id) => playerById(s, id).role === 'crewmate');
    });
    expect(firstCaller).toBeDefined();

    const turn1 = reachTurnFor(s, firstCaller!.id);
    s = reduce(turn1, { type: 'CALL_EMERGENCY_MEETING' });
    expect(s.phase).toBe('report');
    expect(playerById(s, firstCaller!.id).emergencyUsed).toBe(true);

    // Resolve meeting via skip -> round 2 action-shield; actionQueue repopulated with living players.
    s = advanceNextRoundViaSkip(s);
    expect(s.roundNumber).toBe(2);
    expect(s.actionQueue).toEqual(round2Queue);
    expect(s.actionQueue).toHaveLength(7);

    const turn2 = reachTurnFor(s, firstCaller!.id);
    expect(playerById(turn2, firstCaller!.id).emergencyUsed).toBe(true);
    expect(reduce(turn2, { type: 'CALL_EMERGENCY_MEETING' })).toBe(turn2);

    // Another crewmate still remaining in actionQueue who has not used EM can still call one.
    const otherCrewId = turn2.actionQueue.find(
      (id) => id !== firstCaller!.id && playerById(turn2, id).role === 'crewmate',
    );
    expect(otherCrewId).toBeDefined();
    const otherTurn = reachTurnFor(turn2, otherCrewId!);
    const secondMeeting = reduce(otherTurn, { type: 'CALL_EMERGENCY_MEETING' });
    expect(secondMeeting.phase).toBe('report');
    expect(playerById(secondMeeting, otherCrewId!).emergencyUsed).toBe(true);
    expect(playerById(secondMeeting, firstCaller!.id).emergencyUsed).toBe(true);
  });

  it('rejects CALL_EMERGENCY_MEETING by imposter, dead crewmate, or outside action-turn', () => {
    const shield = startActionPhase({ playerCount: 6 });
    expect(reduce(shield, { type: 'CALL_EMERGENCY_MEETING' })).toBe(shield);

    const impTurn = reachTurnForRole(shield, 'imposter');
    expect(reduce(impTurn, { type: 'CALL_EMERGENCY_MEETING' })).toBe(impTurn);

    const crewTurn = reachTurnForRole(shield, 'crewmate');
    const deadCrewTurn: SabotageRoundState = {
      ...crewTurn,
      players: crewTurn.players.map((p) =>
        p.id === crewTurn.currentActorId ? { ...p, isAlive: false, eliminatedRound: 1 } : p,
      ),
    };
    expect(reduce(deadCrewTurn, { type: 'CALL_EMERGENCY_MEETING' })).toBe(deadCrewTurn);

    const report = completeRemainingTurnsToReport(shield);
    expect(reduce(report, { type: 'CALL_EMERGENCY_MEETING' })).toBe(report);
  });

  it('emergency meeting preserves active reactor so it can melt down during report', () => {
    const shield = startActionPhase({
      playerCount: 6,
      config: { reactorSeconds: 60 },
      seed: 'seed-6-1-3',
    });
    const impTurn = reachTurnForRole(shield, 'imposter');
    const sab = reduce(impTurn, { type: 'TRIGGER_SABOTAGE', kind: 'reactor', nowMs: 0 });
    const reactor = { type: 'reactor' as const, endsAt: 60_000 };
    expect(sab.activeSabotage).toEqual(reactor);

    const crewTurn = reachTurnForRole(sab, 'crewmate');
    const report = reduce(crewTurn, { type: 'CALL_EMERGENCY_MEETING' });
    expect(report.phase).toBe('report');
    expect(report.activeSabotage).toEqual(reactor);
    expect(reduce(report, { type: 'CHECK_TIMERS', nowMs: 60_000 }).outcome?.reasonCode).toBe(
      'reactor-meltdown',
    );
  });

  it('completing all living players turns via endActorTurn leads to report with no-kill fields clean', () => {
    const shield = startActionPhase({ playerCount: 7, config: { imposterCount: 2 } });
    const report = completeRemainingTurnsToReport(shield);
    expect(report.phase).toBe('report');
    expect(report.actionQueue).toEqual([]);
    expect(report.currentActorId).toBeNull();
    expect(getSabotageCounts(report).aliveCount).toBe(7);
    for (const p of report.players) {
      expect(p.isAlive).toBe(true);
      expect(p.eliminatedRound).toBeUndefined();
    }
    expect(report.players.some((p) => p.eliminatedRound === report.roundNumber)).toBe(false);
    expect(getReportedDeadIds(report)).toEqual([]);
  });

  it('after a kill this round, report fields show isAlive false and eliminatedRound === roundNumber (only current round bodies)', () => {
    let s = startActionPhase({ playerCount: 8, config: { imposterCount: 2 } });
    const r1Imp = reachTurnForRole(s, 'imposter');
    const r1Victim = livingCrew(r1Imp)[0];
    s = reduce(r1Imp, { type: 'ELIMINATE_TARGET', targetId: r1Victim.id });
    s = advanceNextRoundViaSkip(s);
    expect(s.roundNumber).toBe(2);
    expect(getReportedDeadIds(s)).toEqual([]); // round 1 body is no longer "reported this round"

    const r2Imp = reachTurnForRole(s, 'imposter');
    const r2Victim = livingCrew(r2Imp)[0];
    s = reduce(r2Imp, { type: 'ELIMINATE_TARGET', targetId: r2Victim.id });
    s = completeRemainingTurnsToReport(s);

    expect(s.phase).toBe('report');
    const v1 = playerById(s, r1Victim.id);
    const v2 = playerById(s, r2Victim.id);
    expect(v1.isAlive).toBe(false);
    expect(v1.eliminatedRound).toBe(1);
    expect(v2.isAlive).toBe(false);
    expect(v2.eliminatedRound).toBe(2);
    expect(v2.eliminatedRound).toBe(s.roundNumber);
    expect(getReportedDeadIds(s)).toEqual([r2Victim.id]);
    expect(s.players.filter((p) => p.eliminatedRound === s.roundNumber).map((p) => p.id)).toEqual([
      r2Victim.id,
    ]);
  });

  it('START_DISCUSSION (report -> discussion) and START_VOTING (discussion -> voting) enforce phases and exclude ghosts', () => {
    const shield = startActionPhase({ playerCount: 7, config: { imposterCount: 1 } });
    expect(reduce(shield, { type: 'START_DISCUSSION' })).toBe(shield);
    expect(reduce(shield, { type: 'START_VOTING' })).toBe(shield);

    const impTurn = reachTurnForRole(shield, 'imposter');
    const victim = livingCrew(impTurn)[0];
    const killed = reduce(impTurn, { type: 'ELIMINATE_TARGET', targetId: victim.id });
    const report = completeRemainingTurnsToReport(killed);
    expect(reduce(report, { type: 'START_VOTING' })).toBe(report); // must go via discussion

    const discussion = reduce(report, { type: 'START_DISCUSSION' });
    expect(discussion.phase).toBe('discussion');
    expect(discussion.roundNumber).toBe(report.roundNumber);
    expect(reduce(discussion, { type: 'START_DISCUSSION' })).toBe(discussion);

    const voting = reduce(discussion, { type: 'START_VOTING' });
    expect(voting.phase).toBe('voting');
    expect(voting.votingVoterIds).toEqual(livingIds(voting));
    expect(voting.votingVoterIds).toHaveLength(6);
    expect(voting.votingVoterIds).not.toContain(victim.id);
    expect(voting.votes).toEqual([]);
    expect(voting.currentVoterIndex).toBe(0);
    expect(voting.isRevote).toBe(false);
    expect(voting.revoteCandidateIds).toBeNull();
    expect(voting.lastVoteResolution).toBeNull();

    // Ghost cannot cast a vote, alive voter cannot target a ghost, no self-vote, no out-of-order vote.
    const firstVoter = voting.votingVoterIds[0];
    const secondVoter = voting.votingVoterIds[1];
    expect(reduce(voting, { type: 'CAST_VOTE', voterId: victim.id, targetId: firstVoter })).toBe(voting);
    expect(reduce(voting, { type: 'CAST_VOTE', voterId: firstVoter, targetId: victim.id })).toBe(voting);
    expect(reduce(voting, { type: 'CAST_VOTE', voterId: firstVoter, targetId: firstVoter })).toBe(voting);
    expect(reduce(voting, { type: 'CAST_VOTE', voterId: secondVoter, targetId: firstVoter })).toBe(voting);
    expect(reduce(voting, { type: 'CAST_VOTE', voterId: firstVoter, targetId: 'nobody' })).toBe(voting);

    // SUBMIT_VOTES validations: missing voter, duplicate voter, self target, dead target.
    const good = skipVotes(voting);
    expect(reduce(voting, { type: 'SUBMIT_VOTES', votes: good.slice(0, -1) })).toBe(voting);
    const dup = good.map((v, i) => (i === 1 ? { ...v, voterId: good[0].voterId } : v));
    expect(reduce(voting, { type: 'SUBMIT_VOTES', votes: dup })).toBe(voting);
    const selfTarget = good.map((v, i) => (i === 0 ? { ...v, targetId: v.voterId } : v));
    expect(reduce(voting, { type: 'SUBMIT_VOTES', votes: selfTarget })).toBe(voting);
    const deadTarget = good.map((v, i) => (i === 0 ? { ...v, targetId: victim.id } : v));
    expect(reduce(voting, { type: 'SUBMIT_VOTES', votes: deadTarget })).toBe(voting);
  });

  it('majority uses votingVoterIds (alive voters only) as denominator, not total roster size', () => {
    // 8 total players (1 imp, 7 crew). Kill 1 crew in round 1 and 1 in round 2 -> 6 alive, 2 ghosts.
    let s = startActionPhase({
      playerCount: 8,
      config: { imposterCount: 1, voteRule: 'majority', killCooldownPhases: 0 },
    });
    const r1Imp = reachTurnForRole(s, 'imposter');
    s = reduce(r1Imp, { type: 'ELIMINATE_TARGET', targetId: livingCrew(r1Imp)[0].id });
    s = advanceNextRoundViaSkip(s);
    const r2Imp = reachTurnForRole(s, 'imposter');
    s = reduce(r2Imp, { type: 'ELIMINATE_TARGET', targetId: livingCrew(r2Imp)[0].id });
    s = reportToVoting(completeRemainingTurnsToReport(s));

    expect(s.votingVoterIds).toHaveLength(6);
    expect(s.players).toHaveLength(8);

    // Target gets 4 of 6 alive votes: 4 > 3 (half of 6) -> eliminates, even though 4 of 8 total would not be >50%.
    const targetId = livingCrew(s)[0].id;
    const resolved = reduce(s, { type: 'SUBMIT_VOTES', votes: pluralityVotesFor(s, targetId, 4) });
    expect(resolved.phase).toBe('vote-result');
    expect(resolved.lastVoteResolution).toEqual({ type: 'eliminate', targetId });
    expect(resolved.votes).toHaveLength(6);
    expect(playerById(resolved, targetId).isAlive).toBe(true); // not dead until RESOLVE_VOTE_RESULT
  });
});

// ---------------------------------------------------------------------------
// 6. Vote resolution paths: ejection, wins, skip, majority, ties & revotes
// ---------------------------------------------------------------------------

describe('Voting resolution and ejection lifecycle', () => {
  it('secret CAST_VOTE sequence -> vote-result -> eject-result -> next action phase with exact field transitions', () => {
    let s = reportToVoting(completeRemainingTurnsToReport(startActionPhase({ playerCount: 7 })));
    const targetId = livingCrew(s)[0].id;
    const ballots = pluralityVotesFor(s, targetId, 4);

    s = castAllSequentially(s, ballots);
    expect(s.phase).toBe('vote-result');
    expect(s.votes).toHaveLength(7);
    expect(s.lastVoteResolution).toEqual({ type: 'eliminate', targetId });
    // Target is still alive and outcome still null in vote-result.
    expect(playerById(s, targetId).isAlive).toBe(true);
    expect(s.lastEjectedId).toBeNull();
    expect(s.outcome).toBeNull();
    // CONTINUE_AFTER_EJECTION and CAST_VOTE are no-ops in vote-result.
    expect(reduce(s, { type: 'CONTINUE_AFTER_EJECTION' })).toBe(s);
    expect(reduce(s, { type: 'CAST_VOTE', voterId: s.votingVoterIds[0], targetId: 'skip' })).toBe(s);

    const beforeEject = s;
    s = reduce(s, { type: 'RESOLVE_VOTE_RESULT' });
    expect(s.phase).toBe('eject-result');
    expect(s.lastEjectedId).toBe(targetId);
    expect(playerById(s, targetId).isAlive).toBe(false);
    expect(playerById(s, targetId).eliminatedRound).toBe(s.roundNumber);
    expect(s.outcome).toBeNull();
    expect(getSabotageCounts(s)).toEqual({ impCount: 1, crewCount: 5, aliveCount: 6 });
    // RESOLVE_VOTE_RESULT twice in eject-result is a no-op.
    expect(reduce(s, { type: 'RESOLVE_VOTE_RESULT' })).toBe(s);
    expect(beforeEject.phase).toBe('vote-result');

    const prevRound = s.roundNumber;
    const prevLivingOrdered = s.players.filter((p) => p.isAlive).map((p) => p.id); // 6 survivors
    s = reduce(s, { type: 'CONTINUE_AFTER_EJECTION' });
    expect(s.phase).toBe('action-shield');
    expect(s.roundNumber).toBe(prevRound + 1);
    expect(s.killUsedThisPhase).toBe(false);
    expect(s.currentActorId).toBeNull();
    expect(s.lastEjectedId).toBeNull();
    expect(s.lastVoteResolution).toBeNull();
    expect(s.votes).toEqual([]);
    expect(s.votingVoterIds).toEqual([]);
    expect(s.currentVoterIndex).toBe(0);
    expect(s.revoteCandidateIds).toBeNull();
    expect(s.isRevote).toBe(false);
    // Cursor = nextRoundNumber - 1 = prevRound (1 here) -> rotated left by 1 among survivors.
    expect(prevLivingOrdered).toHaveLength(6);
    expect(s.actionQueue).toEqual([...prevLivingOrdered.slice(1), prevLivingOrdered[0]]);
    expect(s.actionQueue).not.toContain(targetId);
  });

  it('bulk SUBMIT_VOTES and hybrid partial CAST_VOTE + SUBMIT_VOTES produce identical ejection outcomes', () => {
    const base = reportToVoting(completeRemainingTurnsToReport(startActionPhase({ playerCount: 6 })));
    const targetId = livingCrew(base)[0].id;
    const ballots = pluralityVotesFor(base, targetId, 4);

    const bulk = reduce(base, { type: 'SUBMIT_VOTES', votes: ballots });
    expect(bulk.phase).toBe('vote-result');
    expect(bulk.currentVoterIndex).toBe(base.votingVoterIds.length);
    expect(bulk.votes).toEqual(ballots);
    expect(bulk.lastVoteResolution).toEqual({ type: 'eliminate', targetId });

    // Hybrid: 2 secret CAST_VOTEs then SUBMIT_VOTES for remaining 4 voters.
    let hybrid = reduce(base, {
      type: 'CAST_VOTE',
      voterId: ballots[0].voterId,
      targetId: ballots[0].targetId,
    });
    hybrid = reduce(hybrid, {
      type: 'CAST_VOTE',
      voterId: ballots[1].voterId,
      targetId: ballots[1].targetId,
    });
    expect(hybrid.phase).toBe('voting');
    expect(hybrid.currentVoterIndex).toBe(2);
    const remaining = ballots.filter((v) => v.voterId !== ballots[0].voterId && v.voterId !== ballots[1].voterId);
    hybrid = reduce(hybrid, { type: 'SUBMIT_VOTES', votes: remaining });
    expect(hybrid.phase).toBe('vote-result');
    expect(hybrid.currentVoterIndex).toBe(base.votingVoterIds.length);
    expect(hybrid.lastVoteResolution).toEqual(bulk.lastVoteResolution);

    for (const voted of [bulk, hybrid]) {
      const eject = reduce(voted, { type: 'RESOLVE_VOTE_RESULT' });
      expect(eject.phase).toBe('eject-result');
      expect(eject.lastEjectedId).toBe(targetId);
      expect(playerById(eject, targetId).isAlive).toBe(false);
    }
  });

  it('ejecting all imposters wins with all-imposters-ejected only on CONTINUE_AFTER_EJECTION', () => {
    let s = startActionPhase({ playerCount: 7, config: { imposterCount: 2 } });
    const imps = allImposters(s).map((p) => p.id);
    expect(imps).toHaveLength(2);

    // Round 1: eject imposter 1.
    s = reportToVoting(completeRemainingTurnsToReport(s));
    s = reduce(s, { type: 'SUBMIT_VOTES', votes: pluralityVotesFor(s, imps[0], 4) });
    expect(s.lastVoteResolution).toEqual({ type: 'eliminate', targetId: imps[0] });
    s = reduce(s, { type: 'RESOLVE_VOTE_RESULT' });
    expect(s.phase).toBe('eject-result');
    expect(s.lastEjectedId).toBe(imps[0]);
    s = reduce(s, { type: 'CONTINUE_AFTER_EJECTION' });
    expect(s.phase).toBe('action-shield');
    expect(s.roundNumber).toBe(2);
    expect(getSabotageCounts(s)).toEqual({ impCount: 1, crewCount: 5, aliveCount: 6 });
    expect(s.actionQueue).not.toContain(imps[0]);

    // Round 2: vote out remaining imposter (6 alive voters).
    s = reportToVoting(completeRemainingTurnsToReport(s));
    expect(s.votingVoterIds).toHaveLength(6);
    expect(s.votingVoterIds).not.toContain(imps[0]);
    s = reduce(s, { type: 'SUBMIT_VOTES', votes: pluralityVotesFor(s, imps[1], 5) });
    expect(s.phase).toBe('vote-result');
    expect(s.lastVoteResolution).toEqual({ type: 'eliminate', targetId: imps[1] });
    expect(getSabotageCounts(s).impCount).toBe(1);

    s = reduce(s, { type: 'RESOLVE_VOTE_RESULT' });
    expect(s.phase).toBe('eject-result');
    expect(getSabotageCounts(s).impCount).toBe(0);
    expect(s.outcome).toBeNull(); // win check deferred to CONTINUE_AFTER_EJECTION

    s = reduce(s, { type: 'CONTINUE_AFTER_EJECTION' });
    expect(s.phase).toBe('round-over');
    expect(s.outcome).toMatchObject({
      winner: 'crewmates',
      reasonCode: 'all-imposters-ejected',
    });
  });

  it('ejection causing living imposters >= living crew wins with imposter-parity on CONTINUE_AFTER_EJECTION', () => {
    // 5 players: 1 imp, 4 crew. Eject 3 crew across 3 legitimate votes -> last ejection makes 1 imp vs 1 crew.
    let s = startActionPhase({ playerCount: 5, config: { imposterCount: 1 } });

    // Ejection 1: 4 crew -> 3 crew (1 imp vs 3 crew, no parity).
    s = reportToVoting(completeRemainingTurnsToReport(s));
    const c1 = livingCrew(s)[0].id;
    s = reduce(s, { type: 'SUBMIT_VOTES', votes: pluralityVotesFor(s, c1, 3) }); // 3 of 5, nonSupporters = 1 -> handled
    s = reduce(s, { type: 'RESOLVE_VOTE_RESULT' });
    expect(s.phase).toBe('eject-result');
    s = reduce(s, { type: 'CONTINUE_AFTER_EJECTION' });
    expect(s.phase).toBe('action-shield');
    expect(getSabotageCounts(s)).toEqual({ impCount: 1, crewCount: 3, aliveCount: 4 });

    // Ejection 2: 3 crew -> 2 crew (1 imp vs 2 crew, still no parity).
    s = reportToVoting(completeRemainingTurnsToReport(s));
    expect(s.votingVoterIds).toHaveLength(4);
    const c2 = livingCrew(s)[0].id;
    // With 4 voters and target getting 2 votes -> unique leader (others get <=1 vote each).
    s = reduce(s, { type: 'SUBMIT_VOTES', votes: pluralityVotesFor(s, c2, 2) });
    expect(s.lastVoteResolution).toEqual({ type: 'eliminate', targetId: c2 });
    s = reduce(s, { type: 'RESOLVE_VOTE_RESULT' });
    s = reduce(s, { type: 'CONTINUE_AFTER_EJECTION' });
    expect(s.phase).toBe('action-shield');
    expect(s.roundNumber).toBe(3);
    expect(getSabotageCounts(s)).toEqual({ impCount: 1, crewCount: 2, aliveCount: 3 });

    // Ejection 3: 2 crew -> 1 crew (1 imp vs 1 crew -> parity on continue).
    s = reportToVoting(completeRemainingTurnsToReport(s));
    expect(s.votingVoterIds).toHaveLength(3);
    const c3 = livingCrew(s)[0].id;
    s = reduce(s, { type: 'SUBMIT_VOTES', votes: pluralityVotesFor(s, c3, 2) });
    expect(s.lastVoteResolution).toEqual({ type: 'eliminate', targetId: c3 });
    s = reduce(s, { type: 'RESOLVE_VOTE_RESULT' });
    expect(s.phase).toBe('eject-result');
    expect(s.lastEjectedId).toBe(c3);
    expect(s.outcome).toBeNull();
    expect(getSabotageCounts(s)).toEqual({ impCount: 1, crewCount: 1, aliveCount: 2 });

    s = reduce(s, { type: 'CONTINUE_AFTER_EJECTION' });
    expect(s.phase).toBe('round-over');
    expect(s.outcome).toMatchObject({ winner: 'imposters', reasonCode: 'imposter-parity' });
    expect(getSabotageCounts(s).crewCount).toBe(1);
  });

  it('skip plurality (unanimous and contested) goes straight to next action-shield without ejection or eject-result', () => {
    // Unanimous skip via secret CAST_VOTE.
    let s = reportToVoting(completeRemainingTurnsToReport(startActionPhase({ playerCount: 6 })));
    s = castAllSequentially(s, skipVotes(s));
    expect(s.phase).toBe('vote-result');
    expect(s.lastVoteResolution).toEqual({ type: 'skip' });
    expect(s.lastEjectedId).toBeNull();
    const beforeResolve = s;
    s = reduce(s, { type: 'RESOLVE_VOTE_RESULT' });
    expect(s.phase).toBe('action-shield'); // direct, never visits eject-result
    expect(s.roundNumber).toBe(2);
    expect(s.lastEjectedId).toBeNull();
    expect(s.lastVoteResolution).toBeNull();
    expect(getSabotageCounts(s).aliveCount).toBe(6);
    expect(beforeResolve.phase).toBe('vote-result');

    // Contested skip where skip gets most votes (skip=3, targetA=2) -> skip wins plurality.
    const nextVoting = reportToVoting(completeRemainingTurnsToReport(s));
    const v = nextVoting.votingVoterIds;
    // v0..v5 with 6 voters: v1,v2 vote skip? Let's build explicit non-self votes:
    // targetA = v0, voters voting targetA = v2, v3 (2 votes); skip voters = v0, v1, v4, v5? That is 4 skip.
    // Do skip=3, targetA=2, other=1: skip voters = v0 (targetA itself), v1, v4 (3 votes); targetA votes = v2, v3; v5 votes v1.
    const targetA = v[0];
    const other = v[1];
    const contested: Vote[] = [
      { voterId: v[0], targetId: 'skip' },
      { voterId: v[1], targetId: 'skip' },
      { voterId: v[2], targetId: targetA },
      { voterId: v[3], targetId: targetA },
      { voterId: v[4], targetId: 'skip' },
      { voterId: v[5], targetId: other },
    ];
    // Verify no self-vote in constructed ballots.
    for (const b of contested) expect(b.voterId).not.toBe(b.targetId);
    const skipWon = reduce(nextVoting, { type: 'SUBMIT_VOTES', votes: contested });
    expect(skipWon.phase).toBe('vote-result');
    expect(skipWon.lastVoteResolution).toEqual({ type: 'skip' });
    const afterSkip = reduce(skipWon, { type: 'RESOLVE_VOTE_RESULT' });
    expect(afterSkip.phase).toBe('action-shield');
    expect(afterSkip.roundNumber).toBe(3);
    expect(afterSkip.lastEjectedId).toBeNull();
    expect(getSabotageCounts(afterSkip).aliveCount).toBe(6);
  });

  it('strict voteRule majority rejects <=50% leader with none/no-majority (even with tieRule revote) and advances without ejection', () => {
    // 6 alive voters -> majority needs >3 (4+). Exactly 3 votes for unique leader -> no-majority, NOT revote.
    const base = reportToVoting(
      completeRemainingTurnsToReport(
        startActionPhase({ playerCount: 6, config: { voteRule: 'majority', tieRule: 'revote' } }),
      ),
    );
    const targetId = livingCrew(base)[0].id;
    const votes = pluralityVotesFor(base, targetId, 3);

    // Same votes under plurality WOULD eliminate -> confirms rule difference.
    const pluralityBase = { ...base, config: { ...base.config, voteRule: 'plurality' as const } };
    const underPlurality = reduce(pluralityBase, { type: 'SUBMIT_VOTES', votes });
    expect(underPlurality.lastVoteResolution).toEqual({ type: 'eliminate', targetId });

    let s = reduce(base, { type: 'SUBMIT_VOTES', votes });
    expect(s.phase).toBe('vote-result');
    expect(s.lastVoteResolution).toEqual({ type: 'none', reason: 'no-majority' });
    s = reduce(s, { type: 'RESOLVE_VOTE_RESULT' });
    expect(s.phase).toBe('action-shield');
    expect(s.roundNumber).toBe(2);
    expect(s.lastEjectedId).toBeNull();
    expect(getSabotageCounts(s).aliveCount).toBe(6);
    expect(s.isRevote).toBe(false);

    // Boundary >50% (4 of 6) under majority DOES eliminate.
    const votingAgain = reportToVoting(completeRemainingTurnsToReport(s));
    const target2 = livingCrew(votingAgain)[0].id;
    const passMajority = reduce(votingAgain, {
      type: 'SUBMIT_VOTES',
      votes: pluralityVotesFor(votingAgain, target2, 4),
    });
    expect(passMajority.lastVoteResolution).toEqual({ type: 'eliminate', targetId: target2 });
  });

  it('tie with tieRule revote -> revote among candidateIds, all living still vote, non-candidates rejected on revote, revote winner ejected', () => {
    // 8 players, 2 imposters (all 8 alive -> 8 voters).
    let s = reportToVoting(
      completeRemainingTurnsToReport(
        startActionPhase({ playerCount: 8, config: { imposterCount: 2, tieRule: 'revote' } }),
      ),
    );
    const voters = s.votingVoterIds;
    const a = voters[0];
    const b = voters[1];
    const nonCandidates = voters.filter((id) => id !== a && id !== b); // 6 voters
    const tieVotes: Vote[] = voters.map((voterId) => {
      if (voterId === a || voterId === b) return { voterId, targetId: 'skip' };
      return { voterId, targetId: nonCandidates.indexOf(voterId) < 3 ? a : b };
    });

    // Cast via secret sequence to also verify revote resolution on last sequential vote.
    s = castAllSequentially(s, tieVotes);
    expect(s.lastVoteResolution?.type).toBe('revote');
    if (s.lastVoteResolution?.type === 'revote') {
      expect(s.lastVoteResolution.candidateIds).toHaveLength(2);
      expect(s.lastVoteResolution.candidateIds).toEqual(expect.arrayContaining([a, b]));
    }

    const beforeRevote = s;
    s = reduce(s, { type: 'RESOLVE_VOTE_RESULT' });
    expect(s.phase).toBe('voting'); // direct to voting revote, same roundNumber
    expect(s.roundNumber).toBe(beforeRevote.roundNumber);
    expect(s.isRevote).toBe(true);
    expect(s.revoteCandidateIds).toHaveLength(2);
    expect(s.revoteCandidateIds).toEqual(expect.arrayContaining([a, b]));
    // votingVoterIds remains ALL living voters (8), NOT restricted to revoteCandidateIds.
    expect(s.votingVoterIds).toEqual(livingIds(s));
    expect(s.votingVoterIds).toHaveLength(8);
    expect(s.votes).toEqual([]);
    expect(s.currentVoterIndex).toBe(0);
    expect(s.lastVoteResolution).toBeNull();

    // On revote, voting a living non-candidate player is rejected; self-vote rejected; skip allowed.
    const nonCandidate = livingIds(s).find((id) => id !== a && id !== b && id !== s.votingVoterIds[0])!;
    const firstVoter = s.votingVoterIds[0];
    expect(reduce(s, { type: 'CAST_VOTE', voterId: firstVoter, targetId: nonCandidate })).toBe(s);
    expect(reduce(s, { type: 'CAST_VOTE', voterId: firstVoter, targetId: firstVoter })).toBe(s);
    const skipProbe = reduce(s, { type: 'CAST_VOTE', voterId: firstVoter, targetId: 'skip' });
    expect(skipProbe.phase).toBe('voting');
    expect(skipProbe.votes).toEqual([{ voterId: firstVoter, targetId: 'skip' }]);
    expect(s.votes).toEqual([]); // original revote state untouched

    // Finish revote with A winning: non-candidates vote A or B with majority for A, candidates vote skip.
    // Build votes valid on revote (targets only a, b, or 'skip', never self).
    const revoteVoters = s.votingVoterIds;
    const revoteBallots: Vote[] = revoteVoters.map((voterId) => {
      if (voterId === a) return { voterId, targetId: b }; // a votes b (1 vote for b)
      if (voterId === b) return { voterId, targetId: a }; // b votes a (1 vote for a)
      // Remaining 6 non-candidates: 4 vote a, 2 vote b -> a = 5, b = 3.
      const others = revoteVoters.filter((id) => id !== a && id !== b);
      return { voterId, targetId: others.indexOf(voterId) < 4 ? a : b };
    });
    s = reduce(s, { type: 'SUBMIT_VOTES', votes: revoteBallots });
    expect(s.phase).toBe('vote-result');
    expect(s.lastVoteResolution).toEqual({ type: 'eliminate', targetId: a });

    s = reduce(s, { type: 'RESOLVE_VOTE_RESULT' });
    expect(s.phase).toBe('eject-result');
    expect(s.lastEjectedId).toBe(a);
    expect(playerById(s, a).isAlive).toBe(false);

    s = reduce(s, { type: 'CONTINUE_AFTER_EJECTION' });
    expect(s.phase).toBe('action-shield');
    expect(s.roundNumber).toBe(2);
    expect(s.isRevote).toBe(false);
    expect(s.revoteCandidateIds).toBeNull();
  });

  it('revote tie resolves to none/tie without a second revote; skip is excluded from revoteCandidateIds on initial tie', () => {
    // Part A: initial tie where skip also ties at max count -> candidateIds excludes skip.
    let s = reportToVoting(
      completeRemainingTurnsToReport(
        startActionPhase({ playerCount: 6, config: { imposterCount: 1, tieRule: 'revote' } }),
      ),
    );
    const v = s.votingVoterIds; // 6 alive: v0..v5
    const a = v[2];
    const b = v[3];
    const tieWithSkip: Vote[] = [
      { voterId: v[0], targetId: a },
      { voterId: v[1], targetId: a },
      { voterId: v[2], targetId: 'skip' }, // a votes skip
      { voterId: v[3], targetId: 'skip' }, // b votes skip
      { voterId: v[4], targetId: b },
      { voterId: v[5], targetId: b },
    ];
    // Counts: a=2, b=2, skip=2 -> leaders 3 incl skip -> candidateIds = [a, b] (length 2).
    s = reduce(s, { type: 'SUBMIT_VOTES', votes: tieWithSkip });
    expect(s.lastVoteResolution?.type).toBe('revote');
    if (s.lastVoteResolution?.type === 'revote') {
      expect(s.lastVoteResolution.candidateIds).toHaveLength(2);
      expect(s.lastVoteResolution.candidateIds).toEqual(expect.arrayContaining([a, b]));
      expect(s.lastVoteResolution.candidateIds).not.toContain('skip');
    }

    // Resolve into revote.
    s = reduce(s, { type: 'RESOLVE_VOTE_RESULT' });
    expect(s.phase).toBe('voting');
    expect(s.isRevote).toBe(true);
    expect(s.revoteCandidateIds).toEqual(expect.arrayContaining([a, b]));

    // Revote ballots all referencing only candidates/skip (no self votes):
    // Give a and b equal votes: non-candidates (4 of them: v0,v1,v4,v5) split 2 and 2.
    const nonCands = s.votingVoterIds.filter((id) => id !== a && id !== b); // v0, v1, v4, v5
    const revoteTie: Vote[] = s.votingVoterIds.map((voterId) => {
      if (voterId === a || voterId === b) return { voterId, targetId: 'skip' };
      return { voterId, targetId: nonCands.indexOf(voterId) < 2 ? a : b };
    });
    s = reduce(s, { type: 'SUBMIT_VOTES', votes: revoteTie });
    expect(s.phase).toBe('vote-result');
    // a=2, b=2, skip=2 -> leaders > 1 and isRevote true -> { type: 'none', reason: 'tie' }
    expect(s.lastVoteResolution).toEqual({ type: 'none', reason: 'tie' });

    const prevRound = s.roundNumber;
    s = reduce(s, { type: 'RESOLVE_VOTE_RESULT' });
    expect(s.phase).toBe('action-shield'); // straight to next action phase, no ejection, no 2nd revote
    expect(s.roundNumber).toBe(prevRound + 1);
    expect(s.lastEjectedId).toBeNull();
    expect(s.isRevote).toBe(false);
    expect(s.revoteCandidateIds).toBeNull();
    expect(getSabotageCounts(s).aliveCount).toBe(6);
  });

  it('tie with tieRule none -> none/tie and next action phase without ejection', () => {
    const base = reportToVoting(
      completeRemainingTurnsToReport(
        startActionPhase({ playerCount: 6, config: { tieRule: 'none', voteRule: 'plurality' } }),
      ),
    );
    const v = base.votingVoterIds; // 6 voters
    // A = v[2], B = v[3]: v0->A, v1->A, v4->B, v5->B, A->v[5]? v5 already votes B... use explicit:
    // v0->v2(A), v1->v2(A), v4->v3(B), v5->v3(B), v2(A)->v5, v3(B)->v4 -> A=2, B=2, v5=1, v4=1, no self!
    const votes: Vote[] = [
      { voterId: v[0], targetId: v[2] },
      { voterId: v[1], targetId: v[2] },
      { voterId: v[2], targetId: v[5] },
      { voterId: v[3], targetId: v[4] },
      { voterId: v[4], targetId: v[3] },
      { voterId: v[5], targetId: v[3] },
    ];
    let s = reduce(base, { type: 'SUBMIT_VOTES', votes });
    expect(s.phase).toBe('vote-result');
    expect(s.lastVoteResolution).toEqual({ type: 'none', reason: 'tie' });
    s = reduce(s, { type: 'RESOLVE_VOTE_RESULT' });
    expect(s.phase).toBe('action-shield');
    expect(s.roundNumber).toBe(2);
    expect(s.lastEjectedId).toBeNull();
    expect(getSabotageCounts(s).aliveCount).toBe(6);
  });

  it('RESOLVE_VOTE_RESULT guards against non vote-result phase, null resolution, or missing target; CONTINUE_AFTER_EJECTION guards phase', () => {
    const voting = reportToVoting(completeRemainingTurnsToReport(startActionPhase({ playerCount: 6 })));
    expect(reduce(voting, { type: 'RESOLVE_VOTE_RESULT' })).toBe(voting);
    expect(reduce(voting, { type: 'CONTINUE_AFTER_EJECTION' })).toBe(voting);

    const fakeVoteResultNull: SabotageRoundState = {
      ...voting,
      phase: 'vote-result',
      lastVoteResolution: null,
    };
    expect(reduce(fakeVoteResultNull, { type: 'RESOLVE_VOTE_RESULT' })).toBe(fakeVoteResultNull);

    const fakeVoteResultBadTarget: SabotageRoundState = {
      ...voting,
      phase: 'vote-result',
      lastVoteResolution: { type: 'eliminate', targetId: 'not-a-player' },
    };
    expect(reduce(fakeVoteResultBadTarget, { type: 'RESOLVE_VOTE_RESULT' })).toBe(
      fakeVoteResultBadTarget,
    );

    const roundOver = startActionPhase({ playerCount: 5 });
    expect(reduce(roundOver, { type: 'CONTINUE_AFTER_EJECTION' })).toBe(roundOver);
  });
});

// ---------------------------------------------------------------------------
// 7. Invalid-phase reference equality sweep
// ---------------------------------------------------------------------------

describe('Invalid-phase actions return exact same state reference', () => {
  it('returns identical state reference for representative invalid actions in reveal, action-shield, report, voting, round-over', () => {
    const reveal = makeRound({ playerCount: 6 });
    const shield = startActionPhase({ playerCount: 6 });
    const crewTurn = reachTurnForRole(shield, 'crewmate');
    const report = completeRemainingTurnsToReport(shield);
    const voting = reportToVoting(report);
    const roundOver: SabotageRoundState = {
      ...shield,
      phase: 'round-over',
      outcome: { winner: 'crewmates', reasonCode: 'task-bar-complete', reason: 'done' },
    };

    const cases: Array<{ label: string; state: SabotageRoundState; action: SabotageAction }> = [
      { label: 'BEGIN_ACTION_PHASE before reveal done', state: reveal, action: { type: 'BEGIN_ACTION_PHASE' } },
      { label: 'START_PRIVATE_TURN in reveal', state: reveal, action: { type: 'START_PRIVATE_TURN' } },
      { label: 'CHOOSE_TASKS in reveal', state: reveal, action: { type: 'CHOOSE_TASKS' } },
      { label: 'ELIMINATE_TARGET in reveal', state: reveal, action: { type: 'ELIMINATE_TARGET', targetId: reveal.players[0].id } },
      { label: 'START_DISCUSSION in reveal', state: reveal, action: { type: 'START_DISCUSSION' } },
      { label: 'CAST_VOTE in reveal', state: reveal, action: { type: 'CAST_VOTE', voterId: reveal.players[0].id, targetId: 'skip' } },
      { label: 'CHECK_TIMERS in reveal', state: reveal, action: { type: 'CHECK_TIMERS', nowMs: Number.MAX_SAFE_INTEGER } },

      { label: 'ADVANCE_REVEAL in action-shield', state: shield, action: { type: 'ADVANCE_REVEAL' } },
      { label: 'BEGIN_ACTION_PHASE in action-shield', state: shield, action: { type: 'BEGIN_ACTION_PHASE' } },
      { label: 'START_DISCUSSION in action-shield', state: shield, action: { type: 'START_DISCUSSION' } },
      { label: 'START_VOTING in action-shield', state: shield, action: { type: 'START_VOTING' } },
      { label: 'SUBMIT_VOTES in action-shield', state: shield, action: { type: 'SUBMIT_VOTES', votes: [] } },
      { label: 'RESOLVE_VOTE_RESULT in action-shield', state: shield, action: { type: 'RESOLVE_VOTE_RESULT' } },

      { label: 'START_PRIVATE_TURN in action-turn', state: crewTurn, action: { type: 'START_PRIVATE_TURN' } },
      { label: 'START_DISCUSSION in action-turn', state: crewTurn, action: { type: 'START_DISCUSSION' } },
      { label: 'START_VOTING in action-turn', state: crewTurn, action: { type: 'START_VOTING' } },
      { label: 'CONTINUE_AFTER_EJECTION in action-turn', state: crewTurn, action: { type: 'CONTINUE_AFTER_EJECTION' } },

      { label: 'START_DISCUSSION twice in discussion', state: toDiscussion(report), action: { type: 'START_DISCUSSION' } },
      { label: 'START_VOTING in report', state: report, action: { type: 'START_VOTING' } },
      { label: 'START_PRIVATE_TURN in report', state: report, action: { type: 'START_PRIVATE_TURN' } },
      { label: 'END_TURN_EARLY in report', state: report, action: { type: 'END_TURN_EARLY' } },

      { label: 'START_VOTING in voting', state: voting, action: { type: 'START_VOTING' } },
      { label: 'START_DISCUSSION in voting', state: voting, action: { type: 'START_DISCUSSION' } },
      { label: 'CHOOSE_TASKS in voting', state: voting, action: { type: 'CHOOSE_TASKS' } },

      { label: 'ADVANCE_REVEAL in round-over', state: roundOver, action: { type: 'ADVANCE_REVEAL' } },
      { label: 'CHOOSE_TASKS in round-over', state: roundOver, action: { type: 'CHOOSE_TASKS' } },
      { label: 'ELIMINATE_TARGET in round-over', state: roundOver, action: { type: 'ELIMINATE_TARGET', targetId: roundOver.players[0].id } },
      { label: 'CALL_EMERGENCY_MEETING in round-over', state: roundOver, action: { type: 'CALL_EMERGENCY_MEETING' } },
      { label: 'RESOLVE_VOTE_RESULT in round-over', state: roundOver, action: { type: 'RESOLVE_VOTE_RESULT' } },
      { label: 'CHECK_TIMERS in round-over', state: roundOver, action: { type: 'CHECK_TIMERS', nowMs: Number.MAX_SAFE_INTEGER } },
    ];

    for (const c of cases) {
      expect(reduce(c.state, c.action), c.label).toBe(c.state);
    }
  });
});
