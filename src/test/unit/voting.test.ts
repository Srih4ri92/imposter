import { describe, expect, it } from 'vitest';
import { resolveVote, tallyVotes, type Vote } from '../../engine/voting';
import { applyCastVote, applySubmitVotes, isTargetAllowed } from '../../engine/ballot';
import type { BallotSlice } from '../../engine/ballot';

describe('voting resolution', () => {
  const eligible = ['p1', 'p2', 'p3', 'p4'];

  it('tallies votes by target', () => {
    const votes: Vote[] = [
      { voterId: 'p1', targetId: 'p2' },
      { voterId: 'p2', targetId: 'p2' },
      { voterId: 'p3', targetId: 'skip' },
    ];
    expect(tallyVotes(votes)).toEqual({ p2: 2, skip: 1 });
    expect(tallyVotes([])).toEqual({});
  });

  it('plurality eliminates the unique highest target', () => {
    const res = resolveVote(
      [
        { voterId: 'p1', targetId: 'p3' },
        { voterId: 'p2', targetId: 'p3' },
        { voterId: 'p3', targetId: 'p1' },
        { voterId: 'p4', targetId: 'skip' },
      ],
      eligible,
      { rule: 'plurality' },
    );
    expect(res).toEqual({ type: 'eliminate', targetId: 'p3' });
  });

  it('skip competes as a target and wins when it leads', () => {
    const res = resolveVote(
      [
        { voterId: 'p1', targetId: 'skip' },
        { voterId: 'p2', targetId: 'skip' },
        { voterId: 'p3', targetId: 'p1' },
      ],
      ['p1', 'p2', 'p3'],
    );
    expect(res).toEqual({ type: 'skip' });
  });

  it('strict majority requires more than half of eligible voters', () => {
    const votes: Vote[] = [
      { voterId: 'p1', targetId: 'p3' },
      { voterId: 'p2', targetId: 'p3' },
      { voterId: 'p3', targetId: 'p1' },
      { voterId: 'p4', targetId: 'skip' },
    ];
    // 2 of 4 is NOT strict majority
    expect(resolveVote(votes, eligible, { rule: 'majority' })).toEqual({
      type: 'none',
      reason: 'no-majority',
    });
    // 3 of 4 IS strict majority
    const maj = resolveVote(
      [...votes.slice(0, 3), { voterId: 'p4', targetId: 'p3' }],
      eligible,
      { rule: 'majority' },
    );
    expect(maj).toEqual({ type: 'eliminate', targetId: 'p3' });
  });

  it('ties trigger a revote among tied players excluding skip from candidates', () => {
    const votes: Vote[] = [
      { voterId: 'p1', targetId: 'p2' },
      { voterId: 'p2', targetId: 'p3' },
      { voterId: 'p3', targetId: 'skip' },
      { voterId: 'p4', targetId: 'skip' },
    ];
    // p2=1, p3=1, skip=2 -> skip wins outright, no tie
    expect(resolveVote(votes, eligible)).toEqual({ type: 'skip' });

    const tieVotes: Vote[] = [
      { voterId: 'p1', targetId: 'p2' },
      { voterId: 'p2', targetId: 'p2' },
      { voterId: 'p3', targetId: 'p3' },
      { voterId: 'p4', targetId: 'skip' },
    ];
    // p2=2, p3=1... adjust to 1-1-1 with skip:
    const tie3: Vote[] = [
      { voterId: 'p1', targetId: 'p2' },
      { voterId: 'p2', targetId: 'p3' },
      { voterId: 'p3', targetId: 'skip' },
      { voterId: 'p4', targetId: 'p1' },
    ];
    const res = resolveVote(tie3, eligible);
    expect(res).toEqual({ type: 'revote', candidateIds: expect.arrayContaining(['p1', 'p2', 'p3']) });
    if (res.type === 'revote') expect(res.candidateIds).toHaveLength(3);
    void tieVotes;
  });

  it('revote tie resolves to none without a second revote', () => {
    const votes: Vote[] = [
      { voterId: 'p1', targetId: 'p2' },
      { voterId: 'p2', targetId: 'p3' },
      { voterId: 'p3', targetId: 'p2' },
      { voterId: 'p4', targetId: 'p3' },
    ];
    expect(resolveVote(votes, eligible, { isRevote: true, tieRule: 'revote' })).toEqual({
      type: 'none',
      reason: 'tie',
    });
    expect(resolveVote(votes, eligible, { isRevote: false, tieRule: 'none' })).toEqual({
      type: 'none',
      reason: 'tie',
    });
  });

  it('handles empty vote list safely', () => {
    expect(resolveVote([], eligible)).toEqual({ type: 'none', reason: 'no-majority' });
  });
});

describe('ballot helpers', () => {
  const slice: BallotSlice = {
    votes: [],
    votingVoterIds: ['p1', 'p2', 'p3'],
    currentVoterIndex: 0,
    revoteCandidateIds: null,
    isRevote: false,
  };
  const aliveIds = ['p1', 'p2', 'p3'];

  it('enforces target rules: no self-vote by default, alive-only, revote candidate restriction', () => {
    expect(isTargetAllowed('p1', 'p1', aliveIds, null, false)).toBe(false);
    expect(isTargetAllowed('p1', 'p1', aliveIds, null, true)).toBe(true);
    expect(isTargetAllowed('ghost', 'p1', aliveIds, null, false)).toBe(false);
    expect(isTargetAllowed('skip', 'p1', aliveIds, null, false)).toBe(true);
    expect(isTargetAllowed('p3', 'p1', aliveIds, ['p2'], false)).toBe(false);
    expect(isTargetAllowed('p2', 'p1', aliveIds, ['p2'], false)).toBe(true);
  });

  it('requires voters to cast in sequence and rejects invalid targets', () => {
    expect(applyCastVote(slice, 'p2', 'p3', aliveIds, { rule: 'plurality', tieRule: 'revote' })).toMatchObject({
      ok: false,
    });
    expect(applyCastVote(slice, 'p1', 'p1', aliveIds, { rule: 'plurality', tieRule: 'revote' })).toMatchObject({
      ok: false,
    });
    const first = applyCastVote(slice, 'p1', 'p3', aliveIds, { rule: 'plurality', tieRule: 'revote' });
    expect(first.ok).toBe(true);
    if (first.ok) {
      expect(first.finished).toBe(false);
      expect(first.currentVoterIndex).toBe(1);
    }
  });

  it('finishes and resolves on the last sequential vote', () => {
    const rules = { rule: 'plurality' as const, tieRule: 'revote' as const };
    const r1 = applyCastVote(slice, 'p1', 'p3', aliveIds, rules);
    if (!r1.ok) throw new Error('r1 failed');
    const r2 = applyCastVote({ ...slice, ...r1 }, 'p2', 'p3', aliveIds, rules);
    if (!r2.ok) throw new Error('r2 failed');
    const r3 = applyCastVote({ ...slice, ...r2 }, 'p3', 'p1', aliveIds, rules);
    expect(r3.ok && r3.finished && r3.resolution).toEqual({ type: 'eliminate', targetId: 'p3' });

    const afterAll = applyCastVote(
      { ...slice, currentVoterIndex: 3 },
      'p3',
      'p1',
      aliveIds,
      rules,
    );
    expect(afterAll.ok).toBe(false);
  });

  it('bulk submit requires exact remaining voters with no duplicates or invalid targets', () => {
    const rules = { rule: 'plurality' as const, tieRule: 'revote' as const };
    expect(applySubmitVotes(slice, [{ voterId: 'p1', targetId: 'p2' }], aliveIds, rules).ok).toBe(false);

    expect(
      applySubmitVotes(
        slice,
        [
          { voterId: 'p1', targetId: 'p2' },
          { voterId: 'p1', targetId: 'p2' },
          { voterId: 'p3', targetId: 'skip' },
        ],
        aliveIds,
        rules,
      ).ok,
    ).toBe(false);

    expect(
      applySubmitVotes(
        slice,
        [
          { voterId: 'p1', targetId: 'p1' },
          { voterId: 'p2', targetId: 'p2' },
          { voterId: 'p3', targetId: 'p2' },
        ],
        aliveIds,
        rules,
      ).ok,
    ).toBe(false);

    const ok = applySubmitVotes(
      slice,
      [
        { voterId: 'p1', targetId: 'p2' },
        { voterId: 'p2', targetId: 'p3' },
        { voterId: 'p3', targetId: 'p2' },
      ],
      aliveIds,
      rules,
    );
    expect(ok).toEqual({
      ok: true,
      votes: [
        { voterId: 'p1', targetId: 'p2' },
        { voterId: 'p2', targetId: 'p3' },
        { voterId: 'p3', targetId: 'p2' },
      ],
      resolution: { type: 'eliminate', targetId: 'p2' },
    });
  });
});
