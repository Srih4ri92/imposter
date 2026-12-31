import { describe, expect, it } from 'vitest';
import {
  createUndercoverRound,
  DEFAULT_UNDERCOVER_CONFIG,
  undercoverReducer,
  type CreateUndercoverInput,
  type UndercoverAction,
} from '../../engine/undercover/reducer';
import { createRosterPlayer, getMaxImposters } from '../../engine/roster';
import type {
  RosterPlayer,
  RoundOutcome,
  UndercoverConfig,
  UndercoverRoundState,
} from '../../engine/types';
import type { Vote } from '../../engine/voting';

const NAMES = ['Asha', 'Boris', 'Chloe', 'Dev', 'Elena', 'Farid', 'Grace', 'Hugo', 'Iris', 'Jules'];

function makeRoster(count: number): RosterPlayer[] {
  return NAMES.slice(0, count).map((name, i) => ({
    ...createRosterPlayer(name, i),
    id: `p${i}`,
  }));
}

function makeRound(
  playerCount = 5,
  config: Partial<UndercoverConfig> = {},
  extra: Partial<CreateUndercoverInput> = {},
): UndercoverRoundState {
  return createUndercoverRound({
    roster: makeRoster(playerCount),
    pairId: 'coffee-pair',
    pairCategory: 'Drinks',
    civilianWord: 'Cappuccino',
    undercoverWord: 'Latte',
    config,
    seed: 'uc-test-seed',
    ...extra,
  });
}

function aliveIds(s: UndercoverRoundState): string[] {
  return s.players.filter((p) => p.isAlive).map((p) => p.id);
}

function rotatedAliveIds(s: UndercoverRoundState, cursor: number): string[] {
  const ids = aliveIds(s);
  if (ids.length === 0) return [];
  const offset = ((cursor % ids.length) + ids.length) % ids.length;
  return [...ids.slice(offset), ...ids.slice(0, offset)];
}

function mustBePhase<T extends { phase: string }>(s: T, phase: string): T {
  if (s.phase !== phase) {
    throw new Error(`Test driver expected phase "${phase}", got "${s.phase}"`);
  }
  return s;
}

function advanceRevealFully(s: UndercoverRoundState): UndercoverRoundState {
  let cur = s;
  while (cur.phase === 'reveal' && cur.revealIndex < cur.players.length) {
    cur = undercoverReducer(cur, { type: 'ADVANCE_REVEAL' });
  }
  return cur;
}

function reachDescribe(s: UndercoverRoundState): UndercoverRoundState {
  return mustBePhase(undercoverReducer(advanceRevealFully(s), { type: 'START_DESCRIBE' }), 'describe');
}

function reachDiscussion(s: UndercoverRoundState): UndercoverRoundState {
  const describe = s.phase === 'describe' ? s : reachDescribe(s);
  return mustBePhase(undercoverReducer(describe, { type: 'GO_TO_DISCUSSION' }), 'discussion');
}

function reachVoting(s: UndercoverRoundState): UndercoverRoundState {
  return mustBePhase(undercoverReducer(reachDiscussion(s), { type: 'START_VOTING' }), 'voting');
}

function voteAllSequential(
  voting: UndercoverRoundState,
  votes: Vote[],
): UndercoverRoundState {
  let cur = mustBePhase(voting, 'voting');
  for (const v of votes) {
    cur = undercoverReducer(cur, { type: 'CAST_VOTE', voterId: v.voterId, targetId: v.targetId });
  }
  return mustBePhase(cur, 'vote-result');
}

function voteEveryoneToEliminate(
  voting: UndercoverRoundState,
  targetId: string,
): UndercoverRoundState {
  let cur = mustBePhase(voting, 'voting');
  const remaining = cur.votingVoterIds.slice(cur.currentVoterIndex);
  for (const voterId of remaining) {
    cur = undercoverReducer(cur, {
      type: 'CAST_VOTE',
      voterId,
      targetId: voterId === targetId ? 'skip' : targetId,
    });
  }
  return mustBePhase(cur, 'vote-result');
}

function tieBallot(voterIds: string[]): Vote[] {
  const [x, y, o1, o2] = voterIds;
  return [
    { voterId: x, targetId: y },
    { voterId: y, targetId: x },
    { voterId: o1, targetId: x },
    { voterId: o2, targetId: y },
  ];
}

function eliminateViaVotes(
  s: UndercoverRoundState,
  targetId: string,
): UndercoverRoundState {
  const discussion = reachDiscussion(s);
  const voting = mustBePhase(undercoverReducer(discussion, { type: 'START_VOTING' }), 'voting');
  const voteResult = voteEveryoneToEliminate(voting, targetId);
  return mustBePhase(undercoverReducer(voteResult, { type: 'RESOLVE_VOTE_RESULT' }), 'elimination-reveal');
}

function civilianIds(s: UndercoverRoundState): string[] {
  return s.players.filter((p) => p.role === 'civilian' && p.isAlive).map((p) => p.id);
}

function expectOutcome(
  s: UndercoverRoundState,
  winner: RoundOutcome['winner'],
  reasonCode: string,
): void {
  expect(s.phase).toBe('round-over');
  expect(s.outcome).not.toBeNull();
  expect(s.outcome?.winner).toBe(winner);
  expect(s.outcome?.reasonCode).toBe(reasonCode);
}

describe('undercover: config & createUndercoverRound', () => {
  it('exposes exact DEFAULT_UNDERCOVER_CONFIG defaults', () => {
    expect(DEFAULT_UNDERCOVER_CONFIG).toEqual({
      undercoverCount: 1,
      difficultyFilter: 'all',
      lastGuessEnabled: true,
      discussionSeconds: 90,
      voteRule: 'plurality',
      tieRule: 'revote',
      votingMode: 'secret',
      voteReveal: 'tap',
    });
  });

  it('assigns roles, words, partnerIds, and initial round fields correctly', () => {
    const s = makeRound(6, { undercoverCount: 2 }, { roundNumber: 4 });
    expect(s.mode).toBe('undercover');
    expect(s.phase).toBe('reveal');
    expect(s.roundNumber).toBe(4);
    expect(s.civilianWord).toBe('Cappuccino');
    expect(s.undercoverWord).toBe('Latte');
    expect(s.pairId).toBe('coffee-pair');
    expect(s.pairCategory).toBe('Drinks');
    expect(s.revealIndex).toBe(0);
    expect(s.currentSpeakerIndex).toBe(0);
    expect(s.describeRoundNumber).toBe(1);
    expect(s.undercoverIds).toHaveLength(2);
    expect(s.config.undercoverCount).toBe(2);
    expect(s.outcome).toBeNull();
    expect(s.votes).toEqual([]);
    expect(s.lastVotes).toEqual([]);
    expect(s.votingVoterIds).toEqual([]);
    expect(s.currentVoterIndex).toBe(0);
    expect(s.revoteCandidateIds).toBeNull();
    expect(s.isRevote).toBe(false);
    expect(s.lastVoteResolution).toBeNull();
    expect(s.lastEliminatedId).toBeNull();
    expect(s.finalGuesserId).toBeNull();
    expect(s.finalGuessText).toBe('');

    let ucCount = 0;
    let civCount = 0;
    for (const p of s.players) {
      expect(p.isAlive).toBe(true);
      if (s.undercoverIds.includes(p.id)) {
        ucCount += 1;
        expect(p.role).toBe('undercover');
        expect(p.assignedWord).toBe('Latte');
        expect(p.partnerIds).toEqual(s.undercoverIds.filter((id) => id !== p.id));
        expect(p.partnerIds).toHaveLength(1);
      } else {
        civCount += 1;
        expect(p.role).toBe('civilian');
        expect(p.assignedWord).toBe('Cappuccino');
        expect(p.partnerIds).toEqual([]);
      }
    }
    expect(ucCount).toBe(2);
    expect(civCount).toBe(4);
  });

  it('clamps undercoverCount via getMaxImposters (4 players max 1, 5+ max 2)', () => {
    expect(getMaxImposters('undercover', 4)).toBe(1);
    expect(getMaxImposters('undercover', 5)).toBe(2);

    const four = makeRound(4, { undercoverCount: 2 });
    expect(four.undercoverIds).toHaveLength(1);
    expect(four.config.undercoverCount).toBe(1);
    expect(four.players.filter((p) => p.role === 'undercover')).toHaveLength(1);
    expect(four.players.filter((p) => p.role === 'civilian')).toHaveLength(3);

    expect(makeRound(4).undercoverIds).toHaveLength(1);
    expect(makeRound(4, { undercoverCount: 0 }).undercoverIds).toHaveLength(1);

    const five = makeRound(5, { undercoverCount: 2 });
    expect(five.undercoverIds).toHaveLength(2);
    expect(five.config.undercoverCount).toBe(2);

    const eight = makeRound(8, { undercoverCount: 99 });
    expect(eight.undercoverIds).toHaveLength(2);
    expect(eight.config.undercoverCount).toBe(2);
  });

  it('produces deterministic undercoverIds for the same seed and roster', () => {
    const roster = makeRoster(6);
    const a = createUndercoverRound({
      roster,
      pairId: 'p1',
      pairCategory: 'C',
      civilianWord: 'Tea',
      undercoverWord: 'Coffee',
      config: { undercoverCount: 2 },
      seed: 'uc-seed',
    });
    const b = createUndercoverRound({
      roster,
      pairId: 'p1',
      pairCategory: 'C',
      civilianWord: 'Tea',
      undercoverWord: 'Coffee',
      config: { undercoverCount: 2 },
      seed: 'uc-seed',
    });
    expect(a.undercoverIds).toEqual(b.undercoverIds);
    expect(a.players.map((p) => [p.role, p.assignedWord])).toEqual(
      b.players.map((p) => [p.role, p.assignedWord]),
    );
  });

  it('builds initial turnOrder rotated by startingCursor and filters blank names', () => {
    const s = makeRound(5, {}, { startingCursor: 2 });
    expect(s.turnOrder).toEqual(['p2', 'p3', 'p4', 'p0', 'p1']);
    expect(s.turnOrder).toHaveLength(5);

    const roster = [...makeRoster(4), { ...createRosterPlayer('Blank', 9), id: 'blank', name: '  ' }];
    const filtered = createUndercoverRound({
      roster,
      pairId: 'p',
      pairCategory: 'c',
      civilianWord: 'Cat',
      undercoverWord: 'Dog',
      seed: 's',
    });
    expect(filtered.players).toHaveLength(4);
    expect(filtered.players.some((p) => p.id === 'blank')).toBe(false);
  });
});

describe('undercover: reveal & describe phases', () => {
  it('ADVANCE_REVEAL increments and clamps revealIndex at players.length', () => {
    let s = makeRound(4);
    for (let i = 1; i <= 4; i++) {
      s = undercoverReducer(s, { type: 'ADVANCE_REVEAL' });
      expect(s.revealIndex).toBe(i);
      expect(s.phase).toBe('reveal');
    }
    const capped = undercoverReducer(s, { type: 'ADVANCE_REVEAL' });
    expect(capped.revealIndex).toBe(4);
    expect(capped).toEqual(s);
  });

  it('START_DESCRIBE requires full reveal, then enters describe at speaker 0', () => {
    const initial = makeRound(4);
    expect(undercoverReducer(initial, { type: 'START_DESCRIBE' })).toBe(initial);

    const partial: UndercoverRoundState = { ...initial, revealIndex: initial.players.length - 1 };
    expect(undercoverReducer(partial, { type: 'START_DESCRIBE' })).toBe(partial);

    const describe = undercoverReducer(advanceRevealFully(initial), { type: 'START_DESCRIBE' });
    expect(describe.phase).toBe('describe');
    expect(describe.currentSpeakerIndex).toBe(0);
    expect(describe.describeRoundNumber).toBe(1);
  });

  it('NEXT_SPEAKER advances and ends in discussion; GO_TO_DISCUSSION skips ahead', () => {
    let s = reachDescribe(makeRound(5));
    const len = s.turnOrder.length;
    for (let i = 0; i < len; i++) {
      s = undercoverReducer(s, { type: 'NEXT_SPEAKER' });
      if (i < len - 1) {
        expect(s.phase).toBe('describe');
        expect(s.currentSpeakerIndex).toBe(i + 1);
      } else {
        expect(s.phase).toBe('discussion');
        expect(s.currentSpeakerIndex).toBe(len);
      }
    }

    const early = reachDescribe(makeRound(5));
    const skipped = undercoverReducer(early, { type: 'GO_TO_DISCUSSION' });
    expect(skipped.phase).toBe('discussion');
    expect(skipped.currentSpeakerIndex).toBe(0);
  });

  it('returns exact same reference for actions in wrong phases', () => {
    const reveal = makeRound(4);
    const describe = reachDescribe(reveal);
    const discussion = reachDiscussion(reveal);
    const voting = reachVoting(reveal);

    const cases: Array<{ state: UndercoverRoundState; action: UndercoverAction }> = [
      { state: describe, action: { type: 'ADVANCE_REVEAL' } },
      { state: discussion, action: { type: 'ADVANCE_REVEAL' } },
      { state: describe, action: { type: 'START_DESCRIBE' } },
      { state: discussion, action: { type: 'START_DESCRIBE' } },
      { state: reveal, action: { type: 'NEXT_SPEAKER' } },
      { state: discussion, action: { type: 'NEXT_SPEAKER' } },
      { state: reveal, action: { type: 'GO_TO_DISCUSSION' } },
      { state: discussion, action: { type: 'GO_TO_DISCUSSION' } },
      { state: voting, action: { type: 'GO_TO_DISCUSSION' } },
      { state: reveal, action: { type: 'START_VOTING' } },
      { state: describe, action: { type: 'START_VOTING' } },
      { state: describe, action: { type: 'CAST_VOTE', voterId: 'p0', targetId: 'p1' } },
      { state: describe, action: { type: 'SUBMIT_VOTES', votes: [] } },
      { state: discussion, action: { type: 'RESOLVE_VOTE_RESULT' } },
      { state: discussion, action: { type: 'CONTINUE_AFTER_ELIMINATION' } },
      { state: discussion, action: { type: 'SUBMIT_LAST_GUESS', guess: 'Cappuccino' } },
    ];

    for (const { state, action } of cases) {
      expect(undercoverReducer(state, action)).toBe(state);
    }
  });
});

describe('undercover: voting & resolution to next describe round', () => {
  it('CAST_VOTE enforces sequence/targets and SUBMIT_VOTES validates bulk ballots', () => {
    const s = reachVoting(makeRound(4));
    const [v0, v1, v2, v3] = s.votingVoterIds;

    expect(votingVoterIdsAlive(s)).toBe(true);
    expect(undercoverReducer(s, { type: 'CAST_VOTE', voterId: v1, targetId: v2 })).toBe(s);
    expect(undercoverReducer(s, { type: 'CAST_VOTE', voterId: v0, targetId: v0 })).toBe(s);
    expect(undercoverReducer(s, { type: 'CAST_VOTE', voterId: v0, targetId: 'ghost' })).toBe(s);

    const skipped = undercoverReducer(s, { type: 'CAST_VOTE', voterId: v0, targetId: 'skip' });
    expect(skipped.currentVoterIndex).toBe(1);
    expect(skipped.votes).toEqual([{ voterId: v0, targetId: 'skip' }]);

    // Bulk: missing & duplicate rejected; valid full set resolves
    expect(undercoverReducer(s, { type: 'SUBMIT_VOTES', votes: [{ voterId: v0, targetId: v2 }] })).toBe(s);
    const dup: Vote[] = [
      { voterId: v0, targetId: v2 },
      { voterId: v0, targetId: v2 },
      { voterId: v2, targetId: v3 },
      { voterId: v3, targetId: 'skip' },
    ];
    expect(undercoverReducer(s, { type: 'SUBMIT_VOTES', votes: dup })).toBe(s);

    const good: Vote[] = [
      { voterId: v0, targetId: v3 },
      { voterId: v1, targetId: v3 },
      { voterId: v2, targetId: v3 },
      { voterId: v3, targetId: 'skip' },
    ];
    const done = undercoverReducer(s, { type: 'SUBMIT_VOTES', votes: good });
    expect(done.phase).toBe('vote-result');
    expect(done.votes).toEqual(good);
    expect(done.lastVotes).toEqual(good);
    expect(done.currentVoterIndex).toBe(4);
    expect(done.lastVoteResolution).toEqual({ type: 'eliminate', targetId: v3 });
  });

  function votingVoterIdsAlive(s: UndercoverRoundState): boolean {
    return s.votingVoterIds.every((id) => s.players.find((p) => p.id === id)?.isAlive);
  }

  it('skip win and no-majority resolve to next describe round with rotated alive turnOrder', () => {
    const s = reachVoting(makeRound(5));
    expect(s.votingVoterIds).toEqual(['p0', 'p1', 'p2', 'p3', 'p4']);

    const votes: Vote[] = [
      { voterId: 'p0', targetId: 'skip' },
      { voterId: 'p1', targetId: 'skip' },
      { voterId: 'p2', targetId: 'skip' },
      { voterId: 'p3', targetId: 'p0' },
      { voterId: 'p4', targetId: 'p1' },
    ];
    const voteResult = undercoverReducer(s, { type: 'SUBMIT_VOTES', votes });
    expect(voteResult.phase).toBe('vote-result');
    expect(voteResult.lastVoteResolution).toEqual({ type: 'skip' });

    // UC RESOLVE_VOTE_RESULT takes no nextStartingCursor; uses describeRoundNumber as cursor
    const action: UndercoverAction = { type: 'RESOLVE_VOTE_RESULT' };
    const next = undercoverReducer(voteResult, action);
    expect(next.phase).toBe('describe');
    expect(next.describeRoundNumber).toBe(2);
    expect(next.currentSpeakerIndex).toBe(0);
    expect(next.turnOrder).toEqual(['p1', 'p2', 'p3', 'p4', 'p0']);
    expect(next.turnOrder).toEqual(rotatedAliveIds(voteResult, 1));
    expect(next.lastEliminatedId).toBeNull();
    expect(next.votes).toEqual([]);
    expect(next.isRevote).toBe(false);
    expect(next.revoteCandidateIds).toBeNull();
    expect(next.lastVoteResolution).toBeNull();
    expect(next.players.every((p) => p.isAlive)).toBe(true);

    // Second no-elimination round: describeRoundNumber is now 2 -> cursor 2, next number 3
    const secondVoting = reachVoting(next);
    const secondVotes: Vote[] = secondVoting.votingVoterIds.map((voterId, i) => ({
      voterId,
      targetId: i < 3 ? 'skip' : voterId === 'p0' ? 'p1' : 'p0',
    }));
    const secondResult = undercoverReducer(secondVoting, { type: 'SUBMIT_VOTES', votes: secondVotes });
    expect(secondResult.lastVoteResolution).toEqual({ type: 'skip' });
    const next2 = undercoverReducer(secondResult, { type: 'RESOLVE_VOTE_RESULT' });
    expect(next2.phase).toBe('describe');
    expect(next2.describeRoundNumber).toBe(3);
    expect(next2.turnOrder).toEqual(rotatedAliveIds(secondResult, 2));
  });

  it('majority rule without strict majority gives no-majority -> next describe round', () => {
    const s = reachVoting(makeRound(5, { voteRule: 'majority' }));
    const [v0, v1, v2, v3, v4] = s.votingVoterIds;
    const votes: Vote[] = [
      { voterId: v0, targetId: v3 },
      { voterId: v1, targetId: v0 },
      { voterId: v2, targetId: v0 },
      { voterId: v3, targetId: v1 },
      { voterId: v4, targetId: v2 },
    ];
    const voteResult = undercoverReducer(s, { type: 'SUBMIT_VOTES', votes });
    expect(voteResult.lastVoteResolution).toEqual({ type: 'none', reason: 'no-majority' });

    const next = undercoverReducer(voteResult, { type: 'RESOLVE_VOTE_RESULT' });
    expect(next.phase).toBe('describe');
    expect(next.describeRoundNumber).toBe(2);
    expect(next.lastEliminatedId).toBeNull();
    expect(next.players.every((p) => p.isAlive)).toBe(true);
  });

  it('tie with tieRule none goes straight to next describe round without elimination', () => {
    const s = reachVoting(makeRound(4, { tieRule: 'none' }));
    const voteResult = undercoverReducer(s, { type: 'SUBMIT_VOTES', votes: tieBallot(s.votingVoterIds) });
    expect(voteResult.lastVoteResolution).toEqual({ type: 'none', reason: 'tie' });

    const next = undercoverReducer(voteResult, { type: 'RESOLVE_VOTE_RESULT' });
    expect(next.phase).toBe('describe');
    expect(next.describeRoundNumber).toBe(2);
    expect(next.turnOrder).toEqual(['p1', 'p2', 'p3', 'p0']);
    expect(next.lastEliminatedId).toBeNull();
    expect(next.players.every((p) => p.isAlive)).toBe(true);
  });

  it('revote restricts candidates and a revote tie advances describe round without elimination', () => {
    const s = reachVoting(makeRound(4));
    const tiedResult = voteAllSequential(s, tieBallot(s.votingVoterIds));
    expect(tiedResult.lastVoteResolution?.type).toBe('revote');
    if (tiedResult.lastVoteResolution?.type === 'revote') {
      expect(tiedResult.lastVoteResolution.candidateIds).toHaveLength(2);
    }

    const revote = mustBePhase(undercoverReducer(tiedResult, { type: 'RESOLVE_VOTE_RESULT' }), 'voting');
    expect(revote.isRevote).toBe(true);
    expect(revote.revoteCandidateIds).toHaveLength(2);
    expect(revote.votes).toEqual([]);
    expect(revote.currentVoterIndex).toBe(0);

    const candidates = revote.revoteCandidateIds ?? [];
    const nonCandidate = revote.votingVoterIds.find((id) => !candidates.includes(id));
    expect(nonCandidate).toBeDefined();
    if (nonCandidate) {
      // voter[0] voting non-candidate is rejected because of revoteCandidateIds
      expect(
        undercoverReducer(revote, { type: 'CAST_VOTE', voterId: revote.votingVoterIds[0], targetId: nonCandidate }),
      ).toBe(revote);
    }

    const skipRevote = undercoverReducer(revote, {
      type: 'CAST_VOTE',
      voterId: revote.votingVoterIds[0],
      targetId: 'skip',
    });
    expect(skipRevote.votes).toEqual([{ voterId: revote.votingVoterIds[0], targetId: 'skip' }]);

    const revoteTied = voteAllSequential(revote, tieBallot(revote.votingVoterIds));
    expect(revoteTied.lastVoteResolution).toEqual({ type: 'none', reason: 'tie' });

    const next = undercoverReducer(revoteTied, { type: 'RESOLVE_VOTE_RESULT' });
    expect(next.phase).toBe('describe');
    expect(next.describeRoundNumber).toBe(2);
    expect(next.turnOrder).toEqual(rotatedAliveIds(revoteTied, 1));
    expect(next.lastEliminatedId).toBeNull();
    expect(next.players.every((p) => p.isAlive)).toBe(true);
    expect(next.isRevote).toBe(false);
    expect(next.revoteCandidateIds).toBeNull();
    expect(next.lastVoteResolution).toBeNull();
  });

  it('START_VOTING after elimination includes only surviving players', () => {
    const s0 = makeRound(5, { undercoverCount: 2 });
    const caught = s0.undercoverIds[0];
    const elim = eliminateViaVotes(s0, caught);
    const nextDescribe = mustBePhase(
      undercoverReducer(elim, { type: 'CONTINUE_AFTER_ELIMINATION' }),
      'describe',
    );
    const voting = reachVoting(nextDescribe);

    expect(voting.phase).toBe('voting');
    expect(voting.votingVoterIds).toEqual(aliveIds(nextDescribe));
    expect(voting.votingVoterIds).toHaveLength(4);
    expect(voting.votingVoterIds).not.toContain(caught);

    // Dead target cannot be voted for
    expect(
      undercoverReducer(voting, { type: 'CAST_VOTE', voterId: voting.votingVoterIds[0], targetId: caught }),
    ).toBe(voting);
  });
});

describe('undercover: CONTINUE_AFTER_ELIMINATION & SUBMIT_LAST_GUESS', () => {
  function reachLastGuess(config: Partial<UndercoverConfig> = {}, extra: Partial<CreateUndercoverInput> = {}) {
    const s0 = makeRound(4, { undercoverCount: 1, ...config }, extra);
    const ucId = s0.undercoverIds[0];
    const elim = eliminateViaVotes(s0, ucId);
    const lg = undercoverReducer(elim, { type: 'CONTINUE_AFTER_ELIMINATION' });
    return { elim, lg, ucId };
  }

  it('eliminating the only UC via votes marks them dead and enters last-guess when lastGuessEnabled', () => {
    const { elim, lg, ucId } = reachLastGuess();
    expect(elim.phase).toBe('elimination-reveal');
    expect(elim.lastEliminatedId).toBe(ucId);
    expect(elim.players.find((p) => p.id === ucId)?.isAlive).toBe(false);
    expect(elim.players.find((p) => p.id === ucId)?.eliminatedRound).toBe(1);

    expect(lg.phase).toBe('last-guess');
    expect(lg.lastEliminatedId).toBe(ucId);
    expect(lg.finalGuesserId).toBe(ucId);
    expect(lg.finalGuessText).toBe('');
    expect(lg.outcome).toBeNull();
  });

  it('SUBMIT_LAST_GUESS exact civilianWord steals win for undercover', () => {
    const { lg } = reachLastGuess({}, { civilianWord: 'Cappuccino' });
    const after = undercoverReducer(lg, { type: 'SUBMIT_LAST_GUESS', guess: '  CAPPUCCINO ' });
    expectOutcome(after, 'undercover', 'undercover-last-guess-correct');
    expect(after.finalGuessText).toBe('  CAPPUCCINO ');
  });

  it('SUBMIT_LAST_GUESS explicit isCorrect overrides match in both directions', () => {
    const { lg } = reachLastGuess();

    const forceTrue = undercoverReducer(lg, {
      type: 'SUBMIT_LAST_GUESS',
      guess: 'Not The Word At All',
      isCorrect: true,
    });
    expectOutcome(forceTrue, 'undercover', 'undercover-last-guess-correct');

    const forceFalse = undercoverReducer(lg, {
      type: 'SUBMIT_LAST_GUESS',
      guess: 'Cappuccino',
      isCorrect: false,
    });
    expectOutcome(forceFalse, 'civilians', 'undercover-caught');
  });

  it('SUBMIT_LAST_GUESS without isCorrect fails on wrong guess, own undercoverWord, close plural', () => {
    const cases: Array<{ civilianWord: string; undercoverWord: string; guess: string }> = [
      { civilianWord: 'Cappuccino', undercoverWord: 'Latte', guess: 'Espresso' },
      // Match is evaluated against civilianWord, NOT undercoverWord (line 290)
      { civilianWord: 'Cappuccino', undercoverWord: 'Latte', guess: 'Latte' },
      { civilianWord: 'Cookie', undercoverWord: 'Brownie', guess: 'Cookies' }, // close plural -> not exact
      { civilianWord: 'Cookie', undercoverWord: 'Brownie', guess: '' },
    ];
    for (const { civilianWord, undercoverWord, guess } of cases) {
      const { lg } = reachLastGuess({}, { civilianWord, undercoverWord });
      const after = undercoverReducer(lg, { type: 'SUBMIT_LAST_GUESS', guess });
      expectOutcome(after, 'civilians', 'undercover-caught');
      expect(after.finalGuessText).toBe(guess);
    }
  });

  it('SUBMIT_LAST_GUESS in wrong phase returns same state reference', () => {
    const { elim, lg } = reachLastGuess();
    expect(undercoverReducer(elim, { type: 'SUBMIT_LAST_GUESS', guess: 'Cappuccino' })).toBe(elim);

    const over = undercoverReducer(lg, { type: 'SUBMIT_LAST_GUESS', guess: 'Cappuccino' });
    expect(over.phase).toBe('round-over');
    expect(undercoverReducer(over, { type: 'SUBMIT_LAST_GUESS', guess: 'Cappuccino' })).toBe(over);
  });

  it('lastGuessEnabled false ends immediately in undercover-caught with finalGuesserId null', () => {
    const { lg } = reachLastGuess({ lastGuessEnabled: false });
    expectOutcome(lg, 'civilians', 'undercover-caught');
    expect(lg.outcome?.reason).toBe('The Undercover was eliminated! Civilians win!');
    expect(lg.finalGuesserId).toBeNull();
    expect(lg.finalGuessText).toBe('');
  });

  it('checks ucCount === 0 BEFORE parity (ucCount >= civCount)', () => {
    // Construct elimination-reveal with 0 UCs and 0 civilians alive: 0 >= 0 would be parity
    // if parity ran first, but ucCount === 0 branch must win.
    const base = makeRound(4, { undercoverCount: 1 });
    const ucId = base.undercoverIds[0];
    const allDead: UndercoverRoundState = {
      ...base,
      phase: 'elimination-reveal',
      lastEliminatedId: ucId,
      players: base.players.map((p) => ({ ...p, isAlive: false })),
    };

    const withGuess = undercoverReducer(allDead, { type: 'CONTINUE_AFTER_ELIMINATION' });
    expect(withGuess.phase).toBe('last-guess');
    expect(withGuess.finalGuesserId).toBe(ucId);
    expect(withGuess.outcome).toBeNull();

    const noGuessCfg: UndercoverRoundState = {
      ...allDead,
      config: { ...allDead.config, lastGuessEnabled: false },
    };
    const noGuess = undercoverReducer(noGuessCfg, { type: 'CONTINUE_AFTER_ELIMINATION' });
    expectOutcome(noGuess, 'civilians', 'undercover-caught');
    expect(noGuess.outcome?.reasonCode).not.toBe('undercover-parity');

    // lastGuessEnabled true but missing lastEliminatedId also falls back to immediate caught
    const missingElimId: UndercoverRoundState = { ...allDead, lastEliminatedId: null };
    const fallback = undercoverReducer(missingElimId, { type: 'CONTINUE_AFTER_ELIMINATION' });
    expectOutcome(fallback, 'civilians', 'undercover-caught');
  });

  it('2 UCs: partial catch (1 UC left vs 3 civ) -> describe; then civilian eliminations reach 1v1 parity and 2v2 parity', () => {
    const s0 = makeRound(5, { undercoverCount: 2 }); // 2 UC, 3 civ
    const [uc1] = s0.undercoverIds;
    const [civ1, civ2] = civilianIds(s0);

    // Eliminate UC #1 naturally -> ucCount = 1, civCount = 3 (not parity)
    const elim1 = eliminateViaVotes(s0, uc1);
    const desc2 = mustBePhase(
      undercoverReducer(elim1, { type: 'CONTINUE_AFTER_ELIMINATION' }),
      'describe',
    );
    expect(desc2.describeRoundNumber).toBe(2);
    expect(desc2.currentSpeakerIndex).toBe(0);
    expect(desc2.turnOrder).toHaveLength(4);
    expect(desc2.turnOrder).not.toContain(uc1);
    expect(desc2.turnOrder).toEqual(rotatedAliveIds(elim1, 1));
    for (const id of desc2.turnOrder) {
      expect(desc2.players.find((p) => p.id === id)?.isAlive).toBe(true);
    }

    // Explicit nextStartingCursor is respected on CONTINUE_AFTER_ELIMINATION in UC
    const explicitCursor = undercoverReducer(elim1, {
      type: 'CONTINUE_AFTER_ELIMINATION',
      nextStartingCursor: 0,
    });
    expect(explicitCursor.phase).toBe('describe');
    expect(explicitCursor.turnOrder).toEqual(rotatedAliveIds(elim1, 0));

    // Eliminate civilian #1 naturally from next describe round -> 1 UC vs 2 civ (still not parity)
    const elimCiv1 = eliminateViaVotes(desc2, civ1);
    expect(elimCiv1.players.find((p) => p.id === civ1)?.eliminatedRound).toBe(2);
    const desc3 = mustBePhase(
      undercoverReducer(elimCiv1, { type: 'CONTINUE_AFTER_ELIMINATION' }),
      'describe',
    );
    expect(desc3.describeRoundNumber).toBe(3);
    expect(desc3.turnOrder).toHaveLength(3);
    expect(desc3.turnOrder).toEqual(rotatedAliveIds(elimCiv1, 2));

    // Eliminate civilian #2 -> 1 UC vs 1 civ -> ucCount === civCount -> undercover parity
    const elimCiv2 = eliminateViaVotes(desc3, civ2);
    const aliveRoles = elimCiv2.players.filter((p) => p.isAlive).map((p) => p.role);
    expect(aliveRoles).toHaveLength(2);
    expect(aliveRoles).toContain('undercover');
    expect(aliveRoles).toContain('civilian');

    const parity = undercoverReducer(elimCiv2, { type: 'CONTINUE_AFTER_ELIMINATION' });
    expectOutcome(parity, 'undercover', 'undercover-parity');
    expect(parity.outcome?.reason).toBe('The Undercover outlasted the group and takes control!');
  });

  it('2 UCs vs 2 civilians alive (2 >= 2) and 2 UCs vs 1 civilian (2 > 1) both trigger undercover-parity', () => {
    const base = makeRound(6, { undercoverCount: 2 }); // 2 UC, 4 civ
    const civs = civilianIds(base);

    const twoVsTwo: UndercoverRoundState = {
      ...base,
      phase: 'elimination-reveal',
      lastEliminatedId: civs[1],
      players: base.players.map((p) =>
        p.id === civs[0] || p.id === civs[1] ? { ...p, isAlive: false } : p,
      ),
    };
    const afterTwoVsTwo = undercoverReducer(twoVsTwo, { type: 'CONTINUE_AFTER_ELIMINATION' });
    expectOutcome(afterTwoVsTwo, 'undercover', 'undercover-parity');

    const twoVsOne: UndercoverRoundState = {
      ...twoVsTwo,
      lastEliminatedId: civs[2],
      players: twoVsTwo.players.map((p) => (p.id === civs[2] ? { ...p, isAlive: false } : p)),
    };
    const afterTwoVsOne = undercoverReducer(twoVsOne, { type: 'CONTINUE_AFTER_ELIMINATION' });
    expectOutcome(afterTwoVsOne, 'undercover', 'undercover-parity');
  });
});
