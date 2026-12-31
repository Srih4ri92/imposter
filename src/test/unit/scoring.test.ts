import { describe, expect, it } from 'vitest';
import {
  computeRoundScores,
  computeSabotageScores,
  computeSecretWordScores,
  computeUndercoverScores,
} from '../../engine/scoring';
import { createSecretWordRound } from '../../engine/secretWord/reducer';
import { createUndercoverRound } from '../../engine/undercover/reducer';
import { createSabotageRound } from '../../engine/sabotage/reducer';
import type { Vote } from '../../engine/voting';
import type {
  PlayerRole,
  RosterPlayer,
  RoundOutcome,
  SabotageRoundState,
  SecretWordRoundState,
  SessionPlayer,
  UndercoverRoundState,
  VotingMode,
} from '../../engine/types';

function makeRoster(ids: string[]): RosterPlayer[] {
  return ids.map((id) => ({
    id,
    name: `Player ${id}`,
    avatar: '🦊',
    color: '#A855F7',
  }));
}

function makePlayer(
  id: string,
  role: PlayerRole,
  overrides: Partial<SessionPlayer> = {},
): SessionPlayer {
  return {
    id,
    name: `Player ${id}`,
    avatar: '🦊',
    color: '#A855F7',
    role,
    isAlive: true,
    partnerIds: [],
    tasksCompleted: 0,
    emergencyUsed: false,
    ...overrides,
  };
}

function outcome(winner: RoundOutcome['winner'], reasonCode: string): RoundOutcome {
  return { winner, reasonCode, reason: reasonCode };
}

function swRound(overrides: Partial<SecretWordRoundState> = {}): SecretWordRoundState {
  const base = createSecretWordRound({
    roster: makeRoster(['c1', 'c2', 'c3', 'c4', 'i1', 'i2']),
    secretWord: 'Pizza',
    packId: 'food',
    packName: 'Food & Drinks',
    config: { imposterCount: 2 },
    seed: 'sw-scoring-test',
  });
  return {
    ...base,
    phase: 'round-over',
    players: [
      makePlayer('c1', 'civilian'),
      makePlayer('c2', 'civilian', { isAlive: false, eliminatedRound: 1 }),
      makePlayer('c3', 'civilian'),
      makePlayer('c4', 'civilian', { isAlive: false, eliminatedRound: 2 }),
      makePlayer('i1', 'imposter'),
      makePlayer('i2', 'imposter', { isAlive: false, eliminatedRound: 1 }),
    ],
    imposterIds: ['i1', 'i2'],
    ...overrides,
  };
}

function ucRound(overrides: Partial<UndercoverRoundState> = {}): UndercoverRoundState {
  const base = createUndercoverRound({
    roster: makeRoster(['c1', 'c2', 'c3', 'c4', 'u1', 'u2', 'u3']),
    pairId: 'pair-test',
    pairCategory: 'Food',
    civilianWord: 'Coffee',
    undercoverWord: 'Tea',
    config: { undercoverCount: 2 },
    seed: 'uc-scoring-test',
  });
  return {
    ...base,
    phase: 'round-over',
    players: [
      makePlayer('c1', 'civilian'),
      makePlayer('c2', 'civilian', { isAlive: false, eliminatedRound: 1 }),
      makePlayer('c3', 'civilian'),
      makePlayer('c4', 'civilian'),
      makePlayer('u1', 'undercover'),
      makePlayer('u2', 'undercover', { isAlive: false, eliminatedRound: 1 }),
      makePlayer('u3', 'undercover'),
    ],
    undercoverIds: ['u1', 'u2', 'u3'],
    ...overrides,
  };
}

function ssRound(overrides: Partial<SabotageRoundState> = {}): SabotageRoundState {
  const base = createSabotageRound({
    roster: makeRoster(['crew1', 'crew2', 'crew3', 'crew4', 'crew5', 'imp1', 'imp2']),
    config: { imposterCount: 2 },
    seed: 'ss-scoring-test',
  });
  return {
    ...base,
    phase: 'round-over',
    players: [
      makePlayer('crew1', 'crewmate', { tasksCompleted: 0 }),
      makePlayer('crew2', 'crewmate', { tasksCompleted: 1 }),
      makePlayer('crew3', 'crewmate', { isAlive: false, tasksCompleted: 2, eliminatedRound: 1 }),
      makePlayer('crew4', 'crewmate', { tasksCompleted: 3 }),
      makePlayer('crew5', 'crewmate', { isAlive: false, tasksCompleted: 0, eliminatedRound: 2 }),
      makePlayer('imp1', 'imposter'),
      makePlayer('imp2', 'imposter', { isAlive: false, eliminatedRound: 1 }),
    ],
    imposterIds: ['imp1', 'imp2'],
    ...overrides,
  };
}

describe('computeSecretWordScores', () => {
  it('returns zeros for every player when outcome is null, ignoring votes and finalGuesserId', () => {
    const round = swRound({
      outcome: null,
      finalGuesserId: 'i1',
      lastVotes: [{ voterId: 'c1', targetId: 'i1' }],
    });
    expect(computeSecretWordScores(round)).toEqual({
      c1: 0,
      c2: 0,
      c3: 0,
      c4: 0,
      i1: 0,
      i2: 0,
    });
  });

  it('gives civilians 2 plus 1 for lastVotes targeting any imposterIds, including eliminated civilians, and 0 for non-civilians', () => {
    const lastVotes: Vote[] = [
      { voterId: 'c1', targetId: 'i1' },
      { voterId: 'c2', targetId: 'i2' }, // eliminated civilian still in lastVotes
      { voterId: 'c3', targetId: 'skip' },
      { voterId: 'c4', targetId: 'c1' },
      { voterId: 'i1', targetId: 'i2' }, // imposter voting an imposter gets no bonus
    ];
    const round = swRound({
      outcome: outcome('civilians', 'all-imposters-eliminated'),
      lastVotes,
    });
    expect(computeSecretWordScores(round)).toEqual({
      c1: 3,
      c2: 3,
      c3: 2,
      c4: 2,
      i1: 0,
      i2: 0,
    });
  });

  it('awards at most one vote bonus per civilian and reads lastVotes rather than current votes', () => {
    const round = swRound({
      outcome: outcome('civilians', 'imposters-caught'),
      votes: [{ voterId: 'c3', targetId: 'i1' }],
      lastVotes: [
        { voterId: 'c1', targetId: 'i1' },
        { voterId: 'c1', targetId: 'i2' }, // second imposter vote by same civilian must not stack
        { voterId: 'c4', targetId: 'i2' },
        { voterId: 'c4', targetId: 'skip' },
      ],
    });
    expect(computeSecretWordScores(round)).toEqual({
      c1: 3,
      c2: 2,
      c3: 2,
      c4: 3,
      i1: 0,
      i2: 0,
    });
  });

  it('applies the same civilian scoring in both secret and open votingMode', () => {
    const lastVotes: Vote[] = [
      { voterId: 'c1', targetId: 'i1' },
      { voterId: 'c2', targetId: 'i2' },
      { voterId: 'c3', targetId: 'skip' },
    ];
    const expected = { c1: 3, c2: 3, c3: 2, c4: 2, i1: 0, i2: 0 };
    const modes: VotingMode[] = ['secret', 'open'];
    for (const votingMode of modes) {
      const base = swRound();
      const round = swRound({
        config: { ...base.config, votingMode },
        outcome: outcome('civilians', 'imposters-caught'),
        lastVotes,
      });
      expect(computeSecretWordScores(round)).toEqual(expected);
    }
  });

  it('gives 4 to finalGuesserId and 3 to other imposterIds (even eliminated ones) on final-guess-correct', () => {
    const round = swRound({
      outcome: outcome('imposters', 'final-guess-correct'),
      finalGuesserId: 'i1',
      lastVotes: [{ voterId: 'c1', targetId: 'i2' }],
    });
    expect(computeSecretWordScores(round)).toEqual({
      c1: 0,
      c2: 0,
      c3: 0,
      c4: 0,
      i1: 4,
      i2: 3,
    });
  });

  it('gives 4 to an eliminated finalGuesserId and 3 to living fellow imposters', () => {
    const round = swRound({
      outcome: outcome('imposters', 'final-guess-correct'),
      finalGuesserId: 'i2',
    });
    expect(computeSecretWordScores(round)).toMatchObject({ i1: 3, i2: 4, c1: 0 });
  });

  it('gives all imposterIds 3 when final-guess-correct has null finalGuesserId', () => {
    const round = swRound({
      outcome: outcome('imposters', 'final-guess-correct'),
      finalGuesserId: null,
    });
    expect(computeSecretWordScores(round)).toEqual({
      c1: 0,
      c2: 0,
      c3: 0,
      c4: 0,
      i1: 3,
      i2: 3,
    });
  });

  it.each(['imposters-majority', 'wrong-vote-imposter-wins'])(
    'gives all imposterIds 3 for %s regardless of finalGuesserId',
    (reasonCode) => {
      for (const finalGuesserId of [null, 'i1']) {
        const round = swRound({
          outcome: outcome('imposters', reasonCode),
          finalGuesserId,
        });
        expect(computeSecretWordScores(round)).toEqual({
          c1: 0,
          c2: 0,
          c3: 0,
          c4: 0,
          i1: 3,
          i2: 3,
        });
      }
    },
  );

  it('gives all imposterIds 3 when finalGuesserId on final-guess-correct is not among imposterIds', () => {
    const round = swRound({
      outcome: outcome('imposters', 'final-guess-correct'),
      finalGuesserId: 'c1',
    });
    expect(computeSecretWordScores(round)).toEqual({
      c1: 0,
      c2: 0,
      c3: 0,
      c4: 0,
      i1: 3,
      i2: 3,
    });
  });
});

describe('computeUndercoverScores', () => {
  it('returns zeros for every player when outcome is null', () => {
    const round = ucRound({
      outcome: null,
      finalGuesserId: 'u1',
      lastVotes: [{ voterId: 'c1', targetId: 'u1' }],
    });
    expect(computeUndercoverScores(round)).toEqual({
      c1: 0,
      c2: 0,
      c3: 0,
      c4: 0,
      u1: 0,
      u2: 0,
      u3: 0,
    });
  });

  it('gives living civilians 2 (+1 for lastVotes targeting undercoverIds), eliminated civilians 0, and UCs 0', () => {
    const lastVotes: Vote[] = [
      { voterId: 'c1', targetId: 'u1' },
      { voterId: 'c2', targetId: 'u2' }, // eliminated civilian: still 0 despite voting a UC
      { voterId: 'c3', targetId: 'skip' },
      { voterId: 'c4', targetId: 'c1' },
      { voterId: 'u1', targetId: 'u3' }, // undercover players never score on civilian win
    ];
    const round = ucRound({
      outcome: outcome('civilians', 'undercover-eliminated'),
      lastVotes,
    });
    expect(computeUndercoverScores(round)).toEqual({
      c1: 3,
      c2: 0,
      c3: 2,
      c4: 2,
      u1: 0,
      u2: 0,
      u3: 0,
    });
  });

  it('does not stack civilian UC-vote bonuses and ignores current votes in favor of lastVotes', () => {
    const round = ucRound({
      outcome: outcome('civilians', 'undercover-eliminated'),
      votes: [{ voterId: 'c3', targetId: 'u3' }],
      lastVotes: [
        { voterId: 'c1', targetId: 'u1' },
        { voterId: 'c1', targetId: 'u3' },
      ],
    });
    expect(computeUndercoverScores(round)).toMatchObject({ c1: 3, c2: 0, c3: 2, c4: 2, u1: 0 });
  });

  it('gives 5 to finalGuesserId and 4 to every other undercoverIds (even dead ones) on undercover-last-guess-correct', () => {
    const round = ucRound({
      outcome: outcome('undercover', 'undercover-last-guess-correct'),
      finalGuesserId: 'u1',
      lastVotes: [{ voterId: 'c1', targetId: 'u2' }],
    });
    expect(computeUndercoverScores(round)).toEqual({
      c1: 0,
      c2: 0,
      c3: 0,
      c4: 0,
      u1: 5,
      u2: 4,
      u3: 4,
    });
  });

  it('gives 5 to a dead finalGuesserId undercover and 4 to living fellow UCs', () => {
    const round = ucRound({
      outcome: outcome('undercover', 'undercover-last-guess-correct'),
      finalGuesserId: 'u2',
    });
    expect(computeUndercoverScores(round)).toMatchObject({ u1: 4, u2: 5, u3: 4, c1: 0 });
  });

  it('gives 4 to all undercoverIds including dead ones on undercover-parity', () => {
    const round = ucRound({
      outcome: outcome('undercover', 'undercover-parity'),
      finalGuesserId: null,
    });
    expect(computeUndercoverScores(round)).toEqual({
      c1: 0,
      c2: 0,
      c3: 0,
      c4: 0,
      u1: 4,
      u2: 4,
      u3: 4,
    });
  });

  it('gives 4 only to alive undercoverIds on non-parity reasonCodes, giving dead UCs 0', () => {
    const round = ucRound({
      outcome: outcome('undercover', 'undercover-timeout'),
      finalGuesserId: null,
    });
    expect(computeUndercoverScores(round)).toEqual({
      c1: 0,
      c2: 0,
      c3: 0,
      c4: 0,
      u1: 4,
      u2: 0,
      u3: 4,
    });
  });

  it('falls through to alive-only scoring when undercover-last-guess-correct has null finalGuesserId', () => {
    const round = ucRound({
      outcome: outcome('undercover', 'undercover-last-guess-correct'),
      finalGuesserId: null,
    });
    expect(computeUndercoverScores(round)).toMatchObject({ u1: 4, u2: 0, u3: 4 });
  });

  it('does not give the 5-point guesser award on undercover-parity even if finalGuesserId is set', () => {
    const round = ucRound({
      outcome: outcome('undercover', 'undercover-parity'),
      finalGuesserId: 'u1',
    });
    expect(computeUndercoverScores(round)).toMatchObject({ u1: 4, u2: 4, u3: 4 });
  });

  it('handles undercoverIds missing from players via optional chaining (skipped off-parity, 4 on parity)', () => {
    const players = ucRound().players.filter((p) => p.id !== 'u2');
    const nonParity = ucRound({
      players,
      outcome: outcome('undercover', 'undercover-timeout'),
    });
    expect(computeUndercoverScores(nonParity)).toEqual({
      c1: 0,
      c2: 0,
      c3: 0,
      c4: 0,
      u1: 4,
      u3: 4,
    });
    expect('u2' in computeUndercoverScores(nonParity)).toBe(false);

    const parity = ucRound({
      players,
      outcome: outcome('undercover', 'undercover-parity'),
    });
    expect(computeUndercoverScores(parity)).toEqual({
      c1: 0,
      c2: 0,
      c3: 0,
      c4: 0,
      u1: 4,
      u2: 4,
      u3: 4,
    });
  });
});

describe('computeSabotageScores', () => {
  it('returns zeros for every player when outcome is null', () => {
    const round = ssRound({
      outcome: null,
      taskProgressUnits: 0,
      totalTaskGoal: 10,
    });
    expect(computeSabotageScores(round)).toEqual({
      crew1: 0,
      crew2: 0,
      crew3: 0,
      crew4: 0,
      crew5: 0,
      imp1: 0,
      imp2: 0,
    });
  });

  it('gives crewmates 2 plus 1 iff tasksCompleted >= 2 (alive and ghost crewmates), and imposters 0', () => {
    const round = ssRound({
      outcome: outcome('crewmates', 'tasks-completed'),
      taskProgressUnits: 0,
      totalTaskGoal: 60,
    });
    // crew1: 0 tasks -> 2, crew2: 1 task -> 2, crew3 (dead ghost): 2 tasks -> 3,
    // crew4: 3 tasks -> 3, crew5 (dead ghost): 0 tasks -> 2
    expect(computeSabotageScores(round)).toEqual({
      crew1: 2,
      crew2: 2,
      crew3: 3,
      crew4: 3,
      crew5: 2,
      imp1: 0,
      imp2: 0,
    });
  });

  it.each([
    { tasksCompleted: 0, expected: 2 },
    { tasksCompleted: 1, expected: 2 },
    { tasksCompleted: 2, expected: 3 },
    { tasksCompleted: 3, expected: 3 },
  ])('maps tasksCompleted $tasksCompleted to $expected on crewmates win for both alive and dead crewmates', ({ tasksCompleted, expected }) => {
    const base = ssRound({ outcome: outcome('crewmates', 'crewmates-win') });
    const players = base.players.map((p) =>
      p.role === 'crewmate' ? { ...p, tasksCompleted } : p,
    );
    const scores = computeSabotageScores({ ...base, players });
    expect(scores.crew1).toBe(expected);
    expect(scores.crew3).toBe(expected);
    expect(scores.crew5).toBe(expected);
  });

  it('gives imposters 0 on crewmates win even if crewmates have low tasks or imposters completed tasks', () => {
    const base = ssRound({ outcome: outcome('crewmates', 'crewmates-win') });
    const players = base.players.map((p) =>
      p.role === 'imposter' ? { ...p, tasksCompleted: 5 } : { ...p, tasksCompleted: 0 },
    );
    const scores = computeSabotageScores({
      ...base,
      players,
      taskProgressUnits: 0,
      totalTaskGoal: 100,
    });
    expect(scores.imp1).toBe(0);
    expect(scores.imp2).toBe(0);
    expect(scores.crew1).toBe(2);
  });

  it.each([
    { label: 'ratio 0', units: 0, goal: 10, expected: 4 },
    { label: 'ratio 0.49 below half', units: 49, goal: 100, expected: 4 },
    { label: 'ratio exactly 0.5 (5/10)', units: 5, goal: 10, expected: 3 },
    { label: 'ratio exactly 0.5 (50/100)', units: 50, goal: 100, expected: 3 },
    { label: 'ratio 1 (full tasks)', units: 10, goal: 10, expected: 3 },
    { label: 'ratio above 1', units: 12, goal: 10, expected: 3 },
    { label: 'zero totalTaskGoal with zero progress -> ratio 0', units: 0, goal: 0, expected: 4 },
    { label: 'zero totalTaskGoal with positive progress still ratio 0', units: 25, goal: 0, expected: 4 },
  ])('imposters win task bonus: $label gives $expected to all imposterIds (alive or ejected)', ({ units, goal, expected }) => {
    const base = ssRound({
      outcome: outcome('imposters', 'imposters-majority'),
      taskProgressUnits: units,
      totalTaskGoal: goal,
    });
    const players = base.players.map((p) =>
      p.role === 'crewmate' ? { ...p, tasksCompleted: 4 } : p,
    );
    const scores = computeSabotageScores({ ...base, players });
    expect(scores).toEqual({
      crew1: 0,
      crew2: 0,
      crew3: 0,
      crew4: 0,
      crew5: 0,
      imp1: expected,
      imp2: expected,
    });
  });
});

describe('computeRoundScores', () => {
  it('dispatches secret-word rounds to computeSecretWordScores', () => {
    const round = swRound({
      outcome: outcome('civilians', 'imposters-caught'),
      lastVotes: [
        { voterId: 'c1', targetId: 'i2' },
        { voterId: 'c3', targetId: 'skip' },
      ],
    });
    const expected = { c1: 3, c2: 2, c3: 2, c4: 2, i1: 0, i2: 0 };
    expect(computeRoundScores(round)).toEqual(expected);
    expect(computeRoundScores(round)).toEqual(computeSecretWordScores(round));
  });

  it('dispatches undercover rounds to computeUndercoverScores', () => {
    const round = ucRound({
      outcome: outcome('undercover', 'undercover-last-guess-correct'),
      finalGuesserId: 'u3',
    });
    const expected = { c1: 0, c2: 0, c3: 0, c4: 0, u1: 4, u2: 4, u3: 5 };
    expect(computeRoundScores(round)).toEqual(expected);
    expect(computeRoundScores(round)).toEqual(computeUndercoverScores(round));
  });

  it('dispatches space-sabotage rounds to computeSabotageScores', () => {
    const round = ssRound({
      outcome: outcome('crewmates', 'tasks-completed'),
    });
    const expected = {
      crew1: 2,
      crew2: 2,
      crew3: 3,
      crew4: 3,
      crew5: 2,
      imp1: 0,
      imp2: 0,
    };
    expect(computeRoundScores(round)).toEqual(expected);
    expect(computeRoundScores(round)).toEqual(computeSabotageScores(round));
  });
});
