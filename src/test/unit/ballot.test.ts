import { describe, expect, it } from 'vitest';
import {
  applyCastVote,
  applySubmitVotes,
  isTargetAllowed,
  type BallotRules,
  type BallotSlice,
  type CastVoteResult,
} from '../../engine/ballot';
import { tallyVotes, type Vote } from '../../engine/voting';

const pluralityRevote: BallotRules = { rule: 'plurality', tieRule: 'revote' };

function makeSlice(overrides: Partial<BallotSlice> = {}): BallotSlice {
  return {
    votes: [],
    votingVoterIds: ['p1', 'p2', 'p3'],
    currentVoterIndex: 0,
    revoteCandidateIds: null,
    isRevote: false,
    ...overrides,
  };
}

function castSequence(
  slice: BallotSlice,
  targets: readonly string[],
  aliveIds: readonly string[],
  rules: BallotRules,
): CastVoteResult {
  let current: BallotSlice = { ...slice, votes: [...slice.votes] };
  let last: CastVoteResult | null = null;
  for (const targetId of targets) {
    const voterId = current.votingVoterIds[current.currentVoterIndex];
    const res = applyCastVote(current, voterId, targetId, aliveIds, rules);
    if (!res.ok) throw new Error(`Sequential cast failed for ${voterId}: ${res.reason}`);
    last = res;
    current = { ...current, votes: res.votes, currentVoterIndex: res.currentVoterIndex };
  }
  if (!last) throw new Error('castSequence requires at least one target');
  return last;
}

describe('isTargetAllowed edge cases (beyond voting.test.ts)', () => {
  const aliveIds = ['p1', 'p2', 'p3'];

  it('allows skip even during revote when skip is not a candidate, and with empty aliveIds/revote lists', () => {
    expect(isTargetAllowed('skip', 'p1', aliveIds, ['p2', 'p3'], false)).toBe(true);
    expect(isTargetAllowed('skip', 'p1', aliveIds, [], false)).toBe(true);
    expect(isTargetAllowed('skip', 'ghost', [], [], false)).toBe(true);
  });

  it('treats an empty revoteCandidateIds array (not null) as blocking all non-skip targets', () => {
    expect(isTargetAllowed('p2', 'p1', aliveIds, [], false)).toBe(false);
    expect(isTargetAllowed('p1', 'p1', aliveIds, [], true)).toBe(false);
    expect(isTargetAllowed('p2', 'p1', aliveIds, null, false)).toBe(true);
  });

  it('rejects targets not in aliveIds before considering revote candidates or allowSelfVote', () => {
    expect(isTargetAllowed('p3', 'p1', ['p1', 'p2'], ['p3'], true)).toBe(false);
    expect(isTargetAllowed('ghost', 'ghost', ['p1', 'p2'], ['ghost'], true)).toBe(false);
  });

  it('does not let allowSelfVote bypass revote candidate membership for the voter themself', () => {
    expect(isTargetAllowed('p1', 'p1', aliveIds, ['p2'], true)).toBe(false);
    expect(isTargetAllowed('p1', 'p1', aliveIds, ['p1', 'p2'], true)).toBe(true);
  });
});

describe('applyCastVote edge cases (beyond voting.test.ts)', () => {
  const aliveIds = ['p1', 'p2', 'p3', 'p4'];

  it('returns exact failure reason strings without mutating the input slice', () => {
    const done = makeSlice({
      votingVoterIds: ['p1', 'p2', 'p3'],
      votes: [
        { voterId: 'p1', targetId: 'p2' },
        { voterId: 'p2', targetId: 'p3' },
        { voterId: 'p3', targetId: 'p2' },
      ],
      currentVoterIndex: 3,
    });
    const doneSnapshot = structuredClone(done);
    expect(applyCastVote(done, 'p1', 'p2', aliveIds, pluralityRevote)).toEqual({
      ok: false,
      reason: 'All votes have already been cast.',
    });
    expect(applyCastVote({ ...done, currentVoterIndex: 10 }, 'p1', 'p2', aliveIds, pluralityRevote)).toEqual({
      ok: false,
      reason: 'All votes have already been cast.',
    });
    expect(done).toEqual(doneSnapshot);

    const mid = makeSlice({ votingVoterIds: ['p1', 'p2', 'p3'], currentVoterIndex: 1 });
    const midSnapshot = structuredClone(mid);
    for (const wrongVoter of ['p3', 'p1', 'outsider']) {
      expect(applyCastVote(mid, wrongVoter, 'p1', aliveIds, pluralityRevote)).toEqual({
        ok: false,
        reason: 'It is not this player\u2019s turn to vote.',
      });
    }
    expect(applyCastVote(mid, 'p2', 'not-alive-target', aliveIds, pluralityRevote)).toEqual({
      ok: false,
      reason: 'Invalid vote target.',
    });
    expect(mid).toEqual(midSnapshot);
  });

  it('respects partial currentVoterIndex offset: expects voter at index and appends to prior votes', () => {
    const slice = makeSlice({
      votingVoterIds: ['p1', 'p2', 'p3', 'p4'],
      currentVoterIndex: 2,
      votes: [
        { voterId: 'p1', targetId: 'p4' },
        { voterId: 'p2', targetId: 'p3' },
      ],
    });

    // An earlier voter who already cast a ballot cannot vote again mid-sequence
    expect(applyCastVote(slice, 'p1', 'p3', aliveIds, pluralityRevote)).toEqual({
      ok: false,
      reason: 'It is not this player\u2019s turn to vote.',
    });

    const third = applyCastVote(slice, 'p3', 'p4', aliveIds, pluralityRevote);
    if (!third.ok) throw new Error('expected third vote to succeed');
    expect(third.votes).toEqual([
      { voterId: 'p1', targetId: 'p4' },
      { voterId: 'p2', targetId: 'p3' },
      { voterId: 'p3', targetId: 'p4' },
    ]);
    expect(third.currentVoterIndex).toBe(3);
    expect(third.finished).toBe(false);
    expect(third.resolution).toBeUndefined();
    expect(slice.votes).toHaveLength(2);

    const fourth = applyCastVote(
      { ...slice, votes: third.votes, currentVoterIndex: third.currentVoterIndex },
      'p4',
      'p2',
      aliveIds,
      pluralityRevote,
    );
    if (!fourth.ok) throw new Error('expected fourth vote to succeed');
    expect(fourth.finished).toBe(true);
    expect(fourth.currentVoterIndex).toBe(4);
    expect(fourth.votes).toHaveLength(4);
    expect(fourth.resolution).toEqual({ type: 'eliminate', targetId: 'p4' });
  });

  it('evaluates majority against all votingVoterIds and accumulated votes, not only remaining voters', () => {
    const slice = makeSlice({
      votingVoterIds: ['p1', 'p2', 'p3', 'p4'],
      currentVoterIndex: 2,
      votes: [
        { voterId: 'p1', targetId: 'skip' },
        { voterId: 'p2', targetId: 'p3' },
      ],
    });
    const rules: BallotRules = { rule: 'majority', tieRule: 'revote' };
    const final = castSequence(slice, ['p2', 'p2'], aliveIds, rules);
    if (!final.ok) throw new Error('expected majority sequence to succeed');
    // p2 received 2 of the 2 remaining votes, but only 2 of 4 total eligible voters -> no strict majority
    expect(final.finished).toBe(true);
    expect(final.resolution).toEqual({ type: 'none', reason: 'no-majority' });

    // Same ballots under plurality eliminate p2 (2 votes vs skip 1, p3 1)
    const pluralityFinal = castSequence(slice, ['p2', 'p2'], aliveIds, pluralityRevote);
    if (!pluralityFinal.ok) throw new Error('expected plurality sequence to succeed');
    expect(pluralityFinal.resolution).toEqual({ type: 'eliminate', targetId: 'p2' });
  });

  it('permits self-votes when rules.allowSelfVote is true', () => {
    const rules: BallotRules = { rule: 'plurality', tieRule: 'revote', allowSelfVote: true };
    const res = applyCastVote(makeSlice(), 'p1', 'p1', aliveIds, rules);
    expect(res).toEqual({
      ok: true,
      votes: [{ voterId: 'p1', targetId: 'p1' }],
      currentVoterIndex: 1,
      finished: false,
      resolution: undefined,
    });
  });

  it('enforces revoteCandidateIds during sequential casting while allowing skip and eliminating a unique revote leader', () => {
    const slice = makeSlice({
      votingVoterIds: ['p1', 'p2', 'p3', 'p4'],
      revoteCandidateIds: ['p1', 'p2'],
      isRevote: true,
    });

    expect(applyCastVote(slice, 'p1', 'p3', aliveIds, pluralityRevote)).toEqual({
      ok: false,
      reason: 'Invalid vote target.',
    });
    expect(applyCastVote(slice, 'p1', 'p1', aliveIds, pluralityRevote)).toEqual({
      ok: false,
      reason: 'Invalid vote target.',
    });

    // p1 votes skip (allowed off-candidate), p2->p1, p3->p1, p4->p2 => p1 has 2, p2 1, skip 1
    const final = castSequence(slice, ['skip', 'p1', 'p1', 'p2'], aliveIds, pluralityRevote);
    if (!final.ok) throw new Error('expected revote sequence to succeed');
    expect(final.finished).toBe(true);
    expect(final.resolution).toEqual({ type: 'eliminate', targetId: 'p1' });
  });

  it('handles a player-skip tie as a single-candidate revote where skip remains votable and can win or tie', () => {
    const voterIds = ['p2', 'p3', 'p4', 'p5'];
    const initial = makeSlice({
      votingVoterIds: voterIds,
      revoteCandidateIds: null,
      isRevote: false,
    });
    // 2 votes for skip, 2 votes for p1 (who is alive but not a voter)
    const tieRes = castSequence(initial, ['skip', 'skip', 'p1', 'p1'], aliveIds, pluralityRevote);
    if (!tieRes.ok) throw new Error('expected tie sequence to succeed');
    expect(tieRes.resolution).toEqual({ type: 'revote', candidateIds: ['p1'] });

    const revoteSlice = makeSlice({
      votingVoterIds: voterIds,
      revoteCandidateIds: ['p1'],
      isRevote: true,
    });

    // skip still votable on revote and wins 3-1
    const skipWin = castSequence(revoteSlice, ['skip', 'skip', 'p1', 'skip'], aliveIds, pluralityRevote);
    if (!skipWin.ok) throw new Error('expected revote skip sequence to succeed');
    expect(skipWin.resolution).toEqual({ type: 'skip' });

    // 2-2 tie between p1 and skip on a revote resolves to none/tie (no further revote)
    const revoteTie = castSequence(revoteSlice, ['p1', 'p1', 'skip', 'skip'], aliveIds, pluralityRevote);
    if (!revoteTie.ok) throw new Error('expected revote tie sequence to succeed');
    expect(revoteTie.resolution).toEqual({ type: 'none', reason: 'tie' });
  });
});

describe('applySubmitVotes edge cases (beyond voting.test.ts)', () => {
  const aliveIds = ['p1', 'p2', 'p3', 'p4', 'p5'];

  it('handles partial currentVoterIndex offset: only remaining voters are eligible and prior votes are kept', () => {
    const slice = makeSlice({
      votingVoterIds: ['p1', 'p2', 'p3', 'p4', 'p5'],
      currentVoterIndex: 2,
      votes: [
        { voterId: 'p1', targetId: 'p2' },
        { voterId: 'p2', targetId: 'p3' },
      ],
    });

    // Submitting all 5 voters fails length check because 2 already voted (remaining = 3)
    expect(
      applySubmitVotes(
        slice,
        [
          { voterId: 'p1', targetId: 'p2' },
          { voterId: 'p2', targetId: 'p3' },
          { voterId: 'p3', targetId: 'p4' },
          { voterId: 'p4', targetId: 'p5' },
          { voterId: 'p5', targetId: 'p3' },
        ],
        aliveIds,
        pluralityRevote,
      ),
    ).toEqual({
      ok: false,
      reason: 'Every remaining voter must cast a vote (or choose Skip).',
    });

    // Correct count (3) and no duplicates within incoming, but includes an already-voted voter p1:
    // reaches the remainingVoters membership check rather than length or duplicate checks.
    expect(
      applySubmitVotes(
        slice,
        [
          { voterId: 'p1', targetId: 'p5' },
          { voterId: 'p3', targetId: 'p5' },
          { voterId: 'p4', targetId: 'p3' },
        ],
        aliveIds,
        pluralityRevote,
      ),
    ).toEqual({ ok: false, reason: 'Voter is not eligible in this ballot.' });

    // Outsider voter in place of a remaining voter also hits the eligibility reason
    expect(
      applySubmitVotes(
        slice,
        [
          { voterId: 'p3', targetId: 'p5' },
          { voterId: 'stranger', targetId: 'p5' },
          { voterId: 'p5', targetId: 'p3' },
        ],
        aliveIds,
        pluralityRevote,
      ),
    ).toEqual({ ok: false, reason: 'Voter is not eligible in this ballot.' });

    // Remaining voters submitted out of order are accepted; result preserves prior votes then incoming order
    const incoming: Vote[] = [
      { voterId: 'p5', targetId: 'p3' },
      { voterId: 'p3', targetId: 'p4' },
      { voterId: 'p4', targetId: 'p3' },
    ];
    const incomingSnapshot = structuredClone(incoming);
    const res = applySubmitVotes(slice, incoming, aliveIds, pluralityRevote);
    expect(res).toEqual({
      ok: true,
      votes: [...slice.votes, ...incoming],
      resolution: { type: 'eliminate', targetId: 'p3' },
    });
    expect(incoming).toEqual(incomingSnapshot);
    expect(slice.votes).toHaveLength(2);
  });

  it('accepts an empty submission once all voters have already cast (unlike applyCastVote) and resolves prior votes', () => {
    const priorVotes: Vote[] = [
      { voterId: 'p1', targetId: 'p3' },
      { voterId: 'p2', targetId: 'p3' },
      { voterId: 'p3', targetId: 'p2' },
    ];
    for (const idx of [3, 5]) {
      const slice = makeSlice({
        votingVoterIds: ['p1', 'p2', 'p3'],
        currentVoterIndex: idx,
        votes: priorVotes,
      });
      const res = applySubmitVotes(slice, [], aliveIds, pluralityRevote);
      expect(res).toEqual({
        ok: true,
        votes: priorVotes,
        resolution: { type: 'eliminate', targetId: 'p3' },
      });
      if (res.ok) expect(res.votes).not.toBe(slice.votes);
      expect(applySubmitVotes(slice, [{ voterId: 'p1', targetId: 'p2' }], aliveIds, pluralityRevote)).toEqual({
        ok: false,
        reason: 'Every remaining voter must cast a vote (or choose Skip).',
      });
    }
  });

  it('enforces revoteCandidateIds in bulk submission with per-voter error reasons and skip exception', () => {
    const slice = makeSlice({
      votingVoterIds: ['p1', 'p2', 'p3', 'p4'],
      currentVoterIndex: 1,
      votes: [{ voterId: 'p1', targetId: 'p2' }],
      revoteCandidateIds: ['p2', 'p3'],
      isRevote: true,
    });

    // Last incoming voter p4 targets alive non-candidate p1
    expect(
      applySubmitVotes(
        slice,
        [
          { voterId: 'p2', targetId: 'p3' },
          { voterId: 'p3', targetId: 'p2' },
          { voterId: 'p4', targetId: 'p1' },
        ],
        aliveIds,
        pluralityRevote,
      ),
    ).toEqual({ ok: false, reason: 'Invalid target for voter p4.' });

    // Middle incoming voter p3 targets alive non-candidate p4
    expect(
      applySubmitVotes(
        slice,
        [
          { voterId: 'p2', targetId: 'p3' },
          { voterId: 'p3', targetId: 'p4' },
          { voterId: 'p4', targetId: 'p3' },
        ],
        aliveIds,
        pluralityRevote,
      ),
    ).toEqual({ ok: false, reason: 'Invalid target for voter p3.' });

    // allowSelfVote cannot rescue a self-vote for a voter not in revoteCandidateIds
    expect(
      applySubmitVotes(
        slice,
        [
          { voterId: 'p2', targetId: 'p3' },
          { voterId: 'p3', targetId: 'p2' },
          { voterId: 'p4', targetId: 'p4' },
        ],
        aliveIds,
        { ...pluralityRevote, allowSelfVote: true },
      ),
    ).toEqual({ ok: false, reason: 'Invalid target for voter p4.' });

    // skip is allowed on revote even though not in revoteCandidateIds
    const okSkip = applySubmitVotes(
      slice,
      [
        { voterId: 'p2', targetId: 'p3' },
        { voterId: 'p3', targetId: 'skip' },
        { voterId: 'p4', targetId: 'p3' },
      ],
      aliveIds,
      pluralityRevote,
    );
    expect(okSkip).toEqual({
      ok: true,
      votes: [
        { voterId: 'p1', targetId: 'p2' },
        { voterId: 'p2', targetId: 'p3' },
        { voterId: 'p3', targetId: 'skip' },
        { voterId: 'p4', targetId: 'p3' },
      ],
      resolution: { type: 'eliminate', targetId: 'p3' },
    });
  });

  it('returns ok: true with non-elimination resolutions on revote ties and revote skip wins in bulk submission', () => {
    const slice = makeSlice({
      votingVoterIds: ['p1', 'p2', 'p3', 'p4'],
      currentVoterIndex: 1,
      votes: [{ voterId: 'p1', targetId: 'p2' }],
      revoteCandidateIds: ['p2', 'p3'],
      isRevote: true,
    });

    // Combined: p1->p2, p2->p3, p3->p2, p4->p3? => make p2 and p3 tie 2-2:
    // slice gives p2=1; incoming p2->p3 (p3=1), p3->p2 (p2=2), p4->p3 (p3=2) -> 2-2 tie on revote
    const tieIncoming: Vote[] = [
      { voterId: 'p2', targetId: 'p3' },
      { voterId: 'p3', targetId: 'p2' },
      { voterId: 'p4', targetId: 'p3' },
    ];
    expect(applySubmitVotes(slice, tieIncoming, aliveIds, pluralityRevote)).toEqual({
      ok: true,
      votes: [...slice.votes, ...tieIncoming],
      resolution: { type: 'none', reason: 'tie' },
    });

    // skip wins on revote via bulk submit: slice p1->skip (off-candidate prior vote),
    // incoming p2->skip, p3->p2, p4->skip -> skip 3, p2 1
    const skipSlice = makeSlice({
      votingVoterIds: ['p1', 'p2', 'p3', 'p4'],
      currentVoterIndex: 1,
      votes: [{ voterId: 'p1', targetId: 'skip' }],
      revoteCandidateIds: ['p2', 'p3'],
      isRevote: true,
    });
    expect(
      applySubmitVotes(
        skipSlice,
        [
          { voterId: 'p2', targetId: 'skip' },
          { voterId: 'p3', targetId: 'p2' },
          { voterId: 'p4', targetId: 'skip' },
        ],
        aliveIds,
        pluralityRevote,
      ),
    ).toMatchObject({ ok: true, resolution: { type: 'skip' } });
  });

  it('rejects self-votes and dead/non-alive targets with exact voter-specific reasons, and honors allowSelfVote', () => {
    const slice = makeSlice({ votingVoterIds: ['p1', 'p2', 'p3'] });
    const threeAlive = ['p1', 'p2', 'p3'];

    expect(
      applySubmitVotes(
        slice,
        [
          { voterId: 'p1', targetId: 'p2' },
          { voterId: 'p2', targetId: 'p3' },
          { voterId: 'p3', targetId: 'p3' },
        ],
        threeAlive,
        pluralityRevote,
      ),
    ).toEqual({ ok: false, reason: 'Invalid target for voter p3.' });

    expect(
      applySubmitVotes(
        slice,
        [
          { voterId: 'p1', targetId: 'p2' },
          { voterId: 'p2', targetId: 'eliminated-player' },
          { voterId: 'p3', targetId: 'p1' },
        ],
        threeAlive,
        pluralityRevote,
      ),
    ).toEqual({ ok: false, reason: 'Invalid target for voter p2.' });

    // allowSelfVote: true accepts all self-votes, which here produce a 3-way tie -> revote candidates
    const selfVotes: Vote[] = [
      { voterId: 'p1', targetId: 'p1' },
      { voterId: 'p2', targetId: 'p2' },
      { voterId: 'p3', targetId: 'p3' },
    ];
    expect(
      applySubmitVotes(slice, selfVotes, threeAlive, { ...pluralityRevote, allowSelfVote: true }),
    ).toEqual({
      ok: true,
      votes: selfVotes,
      resolution: { type: 'revote', candidateIds: ['p1', 'p2', 'p3'] },
    });
  });

  it('resolves skip without strict majority under majority rule, while player leaders need > half', () => {
    const votingVoterIds = ['v1', 'v2', 'v3', 'v4', 'v5', 'v6', 'v7', 'v8'];
    const targetsAlive = ['p1', 'p2', 'p3', 'p4'];
    const slice = makeSlice({ votingVoterIds, votes: [], currentVoterIndex: 0 });
    const rules: BallotRules = { rule: 'majority', tieRule: 'revote' };

    // skip has 3 of 8 (< 4 needed for strict majority) but is the unique leader -> skip wins
    const skipBallots: Vote[] = [
      { voterId: 'v1', targetId: 'skip' },
      { voterId: 'v2', targetId: 'skip' },
      { voterId: 'v3', targetId: 'skip' },
      { voterId: 'v4', targetId: 'p1' },
      { voterId: 'v5', targetId: 'p1' },
      { voterId: 'v6', targetId: 'p2' },
      { voterId: 'v7', targetId: 'p3' },
      { voterId: 'v8', targetId: 'p4' },
    ];
    expect(applySubmitVotes(slice, skipBallots, targetsAlive, rules)).toEqual({
      ok: true,
      votes: skipBallots,
      resolution: { type: 'skip' },
    });

    // p1 has 3 of 8 as unique leader -> fails strict majority -> none/no-majority (still ok: true)
    const playerBallots: Vote[] = [
      { voterId: 'v1', targetId: 'p1' },
      { voterId: 'v2', targetId: 'p1' },
      { voterId: 'v3', targetId: 'p1' },
      { voterId: 'v4', targetId: 'skip' },
      { voterId: 'v5', targetId: 'p2' },
      { voterId: 'v6', targetId: 'p3' },
      { voterId: 'v7', targetId: 'p4' },
      { voterId: 'v8', targetId: 'p4' },
    ];
    expect(applySubmitVotes(slice, playerBallots, targetsAlive, rules)).toEqual({
      ok: true,
      votes: playerBallots,
      resolution: { type: 'none', reason: 'no-majority' },
    });
  });
});

describe('tallyVotes edge cases', () => {
  it('counts entries purely by targetId without deduplicating voterIds or pre-populating zero keys', () => {
    const counts = tallyVotes([
      { voterId: 'p1', targetId: 'p2' },
      { voterId: 'p1', targetId: 'p2' },
    ]);
    expect(counts).toEqual({ p2: 2 });
    expect(Object.keys(counts)).toEqual(['p2']);
    expect('p1' in counts).toBe(false);
    expect('skip' in counts).toBe(false);
  });

  it('counts unanimous and interleaved skip ballots distinctly', () => {
    expect(
      tallyVotes([
        { voterId: 'a', targetId: 'skip' },
        { voterId: 'b', targetId: 'skip' },
        { voterId: 'c', targetId: 'skip' },
      ]),
    ).toEqual({ skip: 3 });

    expect(
      tallyVotes([
        { voterId: 'a', targetId: 'skip' },
        { voterId: 'b', targetId: 'p1' },
        { voterId: 'c', targetId: 'skip' },
        { voterId: 'd', targetId: 'p2' },
        { voterId: 'e', targetId: 'p1' },
      ]),
    ).toEqual({ skip: 2, p1: 2, p2: 1 });
  });
});
