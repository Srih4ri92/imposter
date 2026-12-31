import { describe, expect, it } from 'vitest';
import {
  createSecretWordRound,
  DEFAULT_SECRET_WORD_CONFIG,
  secretWordReducer,
  type CreateSecretWordInput,
  type SecretWordAction,
} from '../../engine/secretWord/reducer';
import { createRosterPlayer, getMaxImposters } from '../../engine/roster';
import type {
  RosterPlayer,
  RoundOutcome,
  SecretWordConfig,
  SecretWordRoundState,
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
  config: Partial<SecretWordConfig> = {},
  extra: Partial<CreateSecretWordInput> = {},
): SecretWordRoundState {
  return createSecretWordRound({
    roster: makeRoster(playerCount),
    secretWord: 'Crème Brûlée',
    packId: 'desserts',
    packName: 'Desserts',
    config,
    seed: 'sw-test-seed',
    ...extra,
  });
}

function aliveIds(s: SecretWordRoundState): string[] {
  return s.players.filter((p) => p.isAlive).map((p) => p.id);
}

function rotatedAliveIds(s: SecretWordRoundState, cursor: number): string[] {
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

function advanceRevealFully(s: SecretWordRoundState): SecretWordRoundState {
  let cur = s;
  while (cur.phase === 'reveal' && cur.revealIndex < cur.players.length) {
    cur = secretWordReducer(cur, { type: 'ADVANCE_REVEAL' });
  }
  return cur;
}

function reachClues(s: SecretWordRoundState): SecretWordRoundState {
  return mustBePhase(secretWordReducer(advanceRevealFully(s), { type: 'START_CLUES' }), 'clues');
}

function reachDiscussion(s: SecretWordRoundState): SecretWordRoundState {
  const clues = s.phase === 'clues' ? s : reachClues(s);
  return mustBePhase(secretWordReducer(clues, { type: 'GO_TO_DISCUSSION' }), 'discussion');
}

function reachVoting(s: SecretWordRoundState): SecretWordRoundState {
  return mustBePhase(secretWordReducer(reachDiscussion(s), { type: 'START_VOTING' }), 'voting');
}

/**
 * Sequential votes to eliminate `targetId` without self-votes:
 * everyone else votes `targetId`; `targetId` itself votes `'skip'`.
 */
function voteEveryoneToEliminate(
  voting: SecretWordRoundState,
  targetId: string,
): SecretWordRoundState {
  let cur = mustBePhase(voting, 'voting');
  const remaining = cur.votingVoterIds.slice(cur.currentVoterIndex);
  for (const voterId of remaining) {
    cur = secretWordReducer(cur, {
      type: 'CAST_VOTE',
      voterId,
      targetId: voterId === targetId ? 'skip' : targetId,
    });
  }
  return mustBePhase(cur, 'vote-result');
}

/**
 * 2-2 tie between voterIds[0] and voterIds[1] with 4 voters, no self-votes and no skip votes.
 * Valid for both the initial ballot and the revote between those two candidates.
 */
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
  s: SecretWordRoundState,
  targetId: string,
): SecretWordRoundState {
  const discussion = reachDiscussion(s);
  const voting = mustBePhase(secretWordReducer(discussion, { type: 'START_VOTING' }), 'voting');
  const voteResult = voteEveryoneToEliminate(voting, targetId);
  return mustBePhase(secretWordReducer(voteResult, { type: 'RESOLVE_VOTE_RESULT' }), 'elimination-reveal');
}

function civilianIds(s: SecretWordRoundState): string[] {
  return s.players.filter((p) => p.role === 'civilian' && p.isAlive).map((p) => p.id);
}

function expectOutcome(
  s: SecretWordRoundState,
  winner: RoundOutcome['winner'],
  reasonCode: string,
): void {
  expect(s.phase).toBe('round-over');
  expect(s.outcome).not.toBeNull();
  expect(s.outcome?.winner).toBe(winner);
  expect(s.outcome?.reasonCode).toBe(reasonCode);
}

describe('secretWord: config & createSecretWordRound', () => {
  it('exposes exact DEFAULT_SECRET_WORD_CONFIG defaults', () => {
    expect(DEFAULT_SECRET_WORD_CONFIG).toEqual({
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
    });
  });

  it('assigns roles, words, and initial round fields correctly', () => {
    const s = makeRound(6, { imposterCount: 2 }, { roundNumber: 3 });
    expect(s.mode).toBe('secret-word');
    expect(s.phase).toBe('reveal');
    expect(s.roundNumber).toBe(3);
    expect(s.revealIndex).toBe(0);
    expect(s.currentSpeakerIndex).toBe(0);
    expect(s.clueRoundNumber).toBe(1);
    expect(s.secretWord).toBe('Crème Brûlée');
    expect(s.packId).toBe('desserts');
    expect(s.packName).toBe('Desserts');
    expect(s.categoryHint).toBe('Desserts');
    expect(s.config.imposterCount).toBe(2);
    expect(s.imposterIds).toHaveLength(2);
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

    let impCount = 0;
    let civCount = 0;
    for (const p of s.players) {
      expect(p.isAlive).toBe(true);
      if (s.imposterIds.includes(p.id)) {
        impCount += 1;
        expect(p.role).toBe('imposter');
        expect(p.assignedWord).toBeUndefined();
      } else {
        civCount += 1;
        expect(p.role).toBe('civilian');
        expect(p.assignedWord).toBe('Crème Brûlée');
      }
    }
    expect(impCount).toBe(2);
    expect(civCount).toBe(4);
  });

  it('produces deterministic imposterIds for the same seed and roster', () => {
    const roster = makeRoster(7);
    const a = createSecretWordRound({
      roster,
      secretWord: 'Pizza',
      packId: 'food',
      packName: 'Food',
      config: { imposterCount: 2 },
      seed: 42,
    });
    const b = createSecretWordRound({
      roster,
      secretWord: 'Pizza',
      packId: 'food',
      packName: 'Food',
      config: { imposterCount: 2 },
      seed: 42,
    });
    expect(a.imposterIds).toEqual(b.imposterIds);
    expect(a.players.map((p) => [p.role, p.assignedWord])).toEqual(
      b.players.map((p) => [p.role, p.assignedWord]),
    );
  });

  it('builds initial turnOrder from roster order rotated by startingCursor', () => {
    const base = makeRound(5, {}, { startingCursor: undefined });
    expect(base.turnOrder).toEqual(['p0', 'p1', 'p2', 'p3', 'p4']);

    const rotated = makeRound(5, {}, { startingCursor: 2 });
    expect(rotated.turnOrder).toEqual(['p2', 'p3', 'p4', 'p0', 'p1']);
    expect(new Set(rotated.turnOrder)).toEqual(new Set(makeRoster(5).map((p) => p.id)));

    const wrapped = makeRound(5, {}, { startingCursor: 5 });
    expect(wrapped.turnOrder).toEqual(['p0', 'p1', 'p2', 'p3', 'p4']);
  });

  it('populates imposter partnerIds regardless of impostersKnowEachOther toggle', () => {
    // Reducer always stores other imposter ids on partnerIds (line 58);
    // RevealView gates showing them with round.config.impostersKnowEachOther.
    for (const know of [false, true]) {
      const s = makeRound(5, { imposterCount: 2, impostersKnowEachOther: know });
      expect(s.config.impostersKnowEachOther).toBe(know);
      for (const p of s.players) {
        if (s.imposterIds.includes(p.id)) {
          const others = s.imposterIds.filter((id) => id !== p.id);
          expect(p.partnerIds).toEqual(others);
          expect(p.partnerIds).toHaveLength(1);
        } else {
          expect(p.partnerIds).toEqual([]);
        }
      }
    }

    const solo = makeRound(4, { imposterCount: 1 });
    for (const p of solo.players) {
      expect(p.partnerIds).toEqual([]);
    }
  });

  it('clamps imposterCount via getMaxImposters across player counts', () => {
    expect(getMaxImposters('secret-word', 3)).toBe(1);
    expect(getMaxImposters('secret-word', 5)).toBe(2);
    expect(getMaxImposters('secret-word', 8)).toBe(3);

    const three = makeRound(3, { imposterCount: 3 });
    expect(three.imposterIds).toHaveLength(1);
    expect(three.config.imposterCount).toBe(1);

    const five = makeRound(5, { imposterCount: 3 });
    expect(five.imposterIds).toHaveLength(2);
    expect(five.config.imposterCount).toBe(2);

    const eight = makeRound(8, { imposterCount: 5 });
    expect(eight.imposterIds).toHaveLength(3);
    expect(eight.config.imposterCount).toBe(3);
    expect(makeRound(8, { imposterCount: 3 }).imposterIds).toHaveLength(3);

    const ten = makeRound(10, { imposterCount: 99 });
    expect(ten.imposterIds).toHaveLength(3);
    expect(ten.config.imposterCount).toBe(3);

    // Lower clamp is 1 as well
    expect(makeRound(6, { imposterCount: 0 }).imposterIds).toHaveLength(1);
  });

  it('filters out roster entries whose trimmed name is empty', () => {
    const roster = [...makeRoster(4), { ...createRosterPlayer('Blank', 8), id: 'blank', name: '   ' }];
    const s = createSecretWordRound({
      roster,
      secretWord: 'Pizza',
      packId: 'p',
      packName: 'P',
      seed: 'blank-filter',
    });
    expect(s.players).toHaveLength(4);
    expect(s.players.some((p) => p.id === 'blank')).toBe(false);
  });
});

describe('secretWord: reveal & clue phases', () => {
  it('ADVANCE_REVEAL increments and clamps revealIndex at players.length', () => {
    let s = makeRound(4);
    for (let i = 1; i <= 4; i++) {
      const prev = s;
      s = secretWordReducer(s, { type: 'ADVANCE_REVEAL' });
      expect(s.revealIndex).toBe(i);
      expect(s).not.toBe(prev);
      expect(s.phase).toBe('reveal');
    }
    const capped = secretWordReducer(s, { type: 'ADVANCE_REVEAL' });
    expect(capped.revealIndex).toBe(4);
    expect(capped).toEqual(s);
  });

  it('START_CLUES is blocked until all players revealed, then enters clues', () => {
    const initial = makeRound(3);
    expect(secretWordReducer(initial, { type: 'START_CLUES' })).toBe(initial);

    const partial = { ...initial, revealIndex: initial.players.length - 1 };
    expect(secretWordReducer(partial, { type: 'START_CLUES' })).toBe(partial);

    const ready = advanceRevealFully(initial);
    const clues = secretWordReducer(ready, { type: 'START_CLUES' });
    expect(clues.phase).toBe('clues');
    expect(clues.currentSpeakerIndex).toBe(0);
    expect(clues.turnOrder).toEqual(initial.turnOrder);
    expect(clues.clueRoundNumber).toBe(1);
  });

  it('NEXT_SPEAKER advances speakers and transitions to discussion after the last speaker', () => {
    let s = reachClues(makeRound(4));
    const len = s.turnOrder.length;
    for (let i = 0; i < len; i++) {
      s = secretWordReducer(s, { type: 'NEXT_SPEAKER' });
      if (i < len - 1) {
        expect(s.phase).toBe('clues');
        expect(s.currentSpeakerIndex).toBe(i + 1);
      } else {
        expect(s.phase).toBe('discussion');
        expect(s.currentSpeakerIndex).toBe(len);
      }
    }
  });

  it('GO_TO_DISCUSSION jumps from clues to discussion keeping speaker index', () => {
    const s = secretWordReducer(reachClues(makeRound(4)), { type: 'NEXT_SPEAKER' });
    expect(s.currentSpeakerIndex).toBe(1);
    const next = secretWordReducer(s, { type: 'GO_TO_DISCUSSION' });
    expect(next.phase).toBe('discussion');
    expect(next.currentSpeakerIndex).toBe(1);
  });

  it('returns exact same state reference for actions in invalid phases', () => {
    const reveal = makeRound(4);
    const clues = reachClues(reveal);
    const discussion = reachDiscussion(reveal);
    const voting = reachVoting(reveal);

    const cases: Array<{ state: SecretWordRoundState; action: SecretWordAction }> = [
      { state: clues, action: { type: 'ADVANCE_REVEAL' } },
      { state: discussion, action: { type: 'ADVANCE_REVEAL' } },
      { state: clues, action: { type: 'START_CLUES' } },
      { state: discussion, action: { type: 'START_CLUES' } },
      { state: reveal, action: { type: 'NEXT_SPEAKER' } },
      { state: discussion, action: { type: 'NEXT_SPEAKER' } },
      { state: reveal, action: { type: 'GO_TO_DISCUSSION' } },
      { state: discussion, action: { type: 'GO_TO_DISCUSSION' } },
      { state: voting, action: { type: 'GO_TO_DISCUSSION' } },
      { state: reveal, action: { type: 'START_VOTING' } },
      { state: clues, action: { type: 'START_VOTING' } },
      { state: clues, action: { type: 'CAST_VOTE', voterId: 'p0', targetId: 'p1' } },
      { state: clues, action: { type: 'SUBMIT_VOTES', votes: [] } },
      { state: discussion, action: { type: 'RESOLVE_VOTE_RESULT' } },
      { state: discussion, action: { type: 'CONTINUE_AFTER_ELIMINATION' } },
      { state: discussion, action: { type: 'SUBMIT_FINAL_GUESS', guess: 'Pizza' } },
    ];

    for (const { state, action } of cases) {
      expect(secretWordReducer(state, action)).toBe(state);
    }
  });
});

describe('secretWord: voting setup & ballot submission', () => {
  it('START_VOTING initializes voting with alive voters in roster order', () => {
    const s = reachDiscussion(makeRound(5, {}, { startingCursor: 2 }));
    const voting = secretWordReducer(s, { type: 'START_VOTING' });
    expect(voting.phase).toBe('voting');
    // votingVoterIds uses getAliveIds (players array order), not rotated turnOrder
    expect(voting.votingVoterIds).toEqual(['p0', 'p1', 'p2', 'p3', 'p4']);
    expect(voting.currentVoterIndex).toBe(0);
    expect(voting.votes).toEqual([]);
    expect(voting.isRevote).toBe(false);
    expect(voting.revoteCandidateIds).toBeNull();
    expect(voting.lastVoteResolution).toBeNull();
  });

  it('START_VOTING excludes eliminated players after a natural elimination', () => {
    const s0 = makeRound(6, { imposterCount: 2 });
    const caughtImp = s0.imposterIds[0];
    const elim = eliminateViaVotes(s0, caughtImp);
    expect(elim.players.find((p) => p.id === caughtImp)?.isAlive).toBe(false);

    const nextClues = secretWordReducer(elim, { type: 'CONTINUE_AFTER_ELIMINATION' });
    expect(nextClues.phase).toBe('clues');
    const discussion = reachDiscussion(nextClues);
    const voting = secretWordReducer(discussion, { type: 'START_VOTING' });

    expect(voting.phase).toBe('voting');
    expect(voting.votingVoterIds).toEqual(aliveIds(nextClues));
    expect(voting.votingVoterIds).toHaveLength(5);
    expect(voting.votingVoterIds).not.toContain(caughtImp);
    expect(voting.currentVoterIndex).toBe(0);
    expect(voting.votes).toEqual([]);
    expect(voting.isRevote).toBe(false);
  });

  it('CAST_VOTE rejects wrong voter, self-vote, dead/nonexistent target, and accepts skip', () => {
    const s = reachVoting(makeRound(4));
    const [v0, v1, v2] = s.votingVoterIds;

    expect(secretWordReducer(s, { type: 'CAST_VOTE', voterId: v1, targetId: v2 })).toBe(s);
    expect(secretWordReducer(s, { type: 'CAST_VOTE', voterId: v0, targetId: v0 })).toBe(s);
    expect(secretWordReducer(s, { type: 'CAST_VOTE', voterId: v0, targetId: 'nonexistent-id' })).toBe(s);

    const skipState = secretWordReducer(s, { type: 'CAST_VOTE', voterId: v0, targetId: 'skip' });
    expect(skipState).not.toBe(s);
    expect(skipState.phase).toBe('voting');
    expect(skipState.votes).toEqual([{ voterId: v0, targetId: 'skip' }]);
    expect(skipState.currentVoterIndex).toBe(1);

    // Same voter cannot vote twice / out of sequence
    expect(secretWordReducer(skipState, { type: 'CAST_VOTE', voterId: v0, targetId: v2 })).toBe(skipState);

    const afterSecond = secretWordReducer(skipState, { type: 'CAST_VOTE', voterId: v1, targetId: v2 });
    expect(afterSecond.votes).toEqual([
      { voterId: v0, targetId: 'skip' },
      { voterId: v1, targetId: v2 },
    ]);
    expect(afterSecond.currentVoterIndex).toBe(2);
  });

  it('CAST_VOTE rejects targets already eliminated', () => {
    const s0 = makeRound(6, { imposterCount: 2 });
    const caught = s0.imposterIds[0];
    const elim = eliminateViaVotes(s0, caught);
    const nextClues = secretWordReducer(elim, { type: 'CONTINUE_AFTER_ELIMINATION' });
    const voting = reachVoting(nextClues);

    expect(voting.players.find((p) => p.id === caught)?.isAlive).toBe(false);
    expect(secretWordReducer(voting, { type: 'CAST_VOTE', voterId: voting.votingVoterIds[0], targetId: caught })).toBe(voting);

    // Also spread-constructed dead target with a consistent voter list
    const deadId = voting.votingVoterIds[3];
    const modified: SecretWordRoundState = {
      ...voting,
      players: voting.players.map((p) => (p.id === deadId ? { ...p, isAlive: false } : p)),
      votingVoterIds: voting.votingVoterIds.filter((id) => id !== deadId),
    };
    expect(
      secretWordReducer(modified, { type: 'CAST_VOTE', voterId: modified.votingVoterIds[0], targetId: deadId }),
    ).toBe(modified);
  });

  it('CAST_VOTE transitions to vote-result with lastVotes and resolution on final voter', () => {
    let s = reachVoting(makeRound(4));
    const [v0, v1, v2, v3] = s.votingVoterIds;
    const targets: Record<string, string> = { [v0]: 'skip', [v1]: v3, [v2]: v3, [v3]: v1 };

    for (let i = 0; i < 4; i++) {
      const voterId = s.votingVoterIds[i];
      s = secretWordReducer(s, { type: 'CAST_VOTE', voterId, targetId: targets[voterId] });
      if (i < 3) {
        expect(s.phase).toBe('voting');
        expect(s.currentVoterIndex).toBe(i + 1);
      }
    }

    expect(s.phase).toBe('vote-result');
    expect(s.currentVoterIndex).toBe(4);
    expect(s.votes).toEqual([
      { voterId: v0, targetId: 'skip' },
      { voterId: v1, targetId: v3 },
      { voterId: v2, targetId: v3 },
      { voterId: v3, targetId: v1 },
    ]);
    expect(s.lastVotes).toEqual(s.votes);
    expect(s.lastVoteResolution).toEqual({ type: 'eliminate', targetId: v3 });
    expect(secretWordReducer(s, { type: 'CAST_VOTE', voterId: v0, targetId: 'skip' })).toBe(s);
  });

  it('SUBMIT_VOTES accepts valid full set and rejects missing/duplicate/invalid ballots', () => {
    const s = reachVoting(makeRound(5, { votingMode: 'open' }));
    const [v0, v1, v2, v3, v4] = s.votingVoterIds;
    const valid: Vote[] = [
      { voterId: v2, targetId: v4 },
      { voterId: v0, targetId: v4 },
      { voterId: v4, targetId: 'skip' },
      { voterId: v1, targetId: v4 },
      { voterId: v3, targetId: v4 },
    ];

    const done = secretWordReducer(s, { type: 'SUBMIT_VOTES', votes: valid });
    expect(done.phase).toBe('vote-result');
    expect(done.votes).toEqual(valid);
    expect(done.lastVotes).toEqual(valid);
    expect(done.currentVoterIndex).toBe(5);
    expect(done.lastVoteResolution).toEqual({ type: 'eliminate', targetId: v4 });

    // Missing voter
    expect(secretWordReducer(s, { type: 'SUBMIT_VOTES', votes: valid.slice(0, 4) })).toBe(s);
    // Duplicate voter (right length)
    const dup: Vote[] = [...valid.slice(0, 4), { voterId: v0, targetId: v4 }];
    expect(secretWordReducer(s, { type: 'SUBMIT_VOTES', votes: dup })).toBe(s);
    // Self-vote in bulk
    const selfVote: Vote[] = [...valid.slice(0, 4), { voterId: v4, targetId: v4 }];
    expect(secretWordReducer(s, { type: 'SUBMIT_VOTES', votes: selfVote })).toBe(s);
    // Nonexistent target in bulk
    const badTarget: Vote[] = [...valid.slice(0, 4), { voterId: v4, targetId: 'ghost' }];
    expect(secretWordReducer(s, { type: 'SUBMIT_VOTES', votes: badTarget })).toBe(s);
  });

  it('SUBMIT_VOTES appends to ballots already cast sequentially for remaining voters only', () => {
    const s = reachVoting(makeRound(4)); // default votingMode 'secret' still allows bulk in reducer
    const [v0, v1, v2, v3] = s.votingVoterIds;

    const afterOne = secretWordReducer(s, { type: 'CAST_VOTE', voterId: v0, targetId: v3 });
    expect(afterOne.currentVoterIndex).toBe(1);

    const remaining: Vote[] = [
      { voterId: v1, targetId: v3 },
      { voterId: v2, targetId: v3 },
      { voterId: v3, targetId: 'skip' },
    ];
    const done = secretWordReducer(afterOne, { type: 'SUBMIT_VOTES', votes: remaining });
    expect(done.phase).toBe('vote-result');
    expect(done.votes).toEqual([
      { voterId: v0, targetId: v3 },
      ...remaining,
    ]);
    expect(done.currentVoterIndex).toBe(4);
    expect(done.lastVoteResolution).toEqual({ type: 'eliminate', targetId: v3 });

    // Including the voter who already voted is rejected (not in remainingVoters)
    const includesPrior: Vote[] = [
      { voterId: v0, targetId: v3 },
      { voterId: v2, targetId: v3 },
      { voterId: v3, targetId: 'skip' },
    ];
    expect(secretWordReducer(afterOne, { type: 'SUBMIT_VOTES', votes: includesPrior })).toBe(afterOne);
  });
});

describe('secretWord: vote resolution & next clue round', () => {
  it('tie triggers revote, restricts revote targets, and revote tie advances clue round without elimination', () => {
    const initial = reachClues(makeRound(4));
    const s = reachVoting(initial);
    const voters = s.votingVoterIds;
    const [a, b] = voters;

    const tiedResult = voteAllSequential(s, tieBallot(voters));
    expect(tiedResult.phase).toBe('vote-result');
    expect(tiedResult.lastVoteResolution?.type).toBe('revote');
    if (tiedResult.lastVoteResolution?.type === 'revote') {
      expect(tiedResult.lastVoteResolution.candidateIds).toHaveLength(2);
      expect(tiedResult.lastVoteResolution.candidateIds).toEqual(expect.arrayContaining([a, b]));
    }

    const revote = mustBePhase(secretWordReducer(tiedResult, { type: 'RESOLVE_VOTE_RESULT' }), 'voting');
    expect(revote.isRevote).toBe(true);
    expect(revote.revoteCandidateIds).toHaveLength(2);
    expect(revote.revoteCandidateIds).toEqual(expect.arrayContaining([a, b]));
    expect(revote.votes).toEqual([]);
    expect(revote.currentVoterIndex).toBe(0);
    expect(revote.votingVoterIds).toEqual(aliveIds(revote));
    expect(revote.lastVoteResolution).toBeNull();

    // Non-candidate alive player rejected on revote
    const nonCandidate = revote.votingVoterIds.find((id) => !revote.revoteCandidateIds?.includes(id));
    expect(nonCandidate).toBeDefined();
    if (nonCandidate) {
      expect(secretWordReducer(revote, { type: 'CAST_VOTE', voterId: voters[0], targetId: nonCandidate })).toBe(revote);
    }

    // Skip is explicitly allowed during a revote
    const skipOnRevote = secretWordReducer(revote, {
      type: 'CAST_VOTE',
      voterId: revote.votingVoterIds[0],
      targetId: 'skip',
    });
    expect(skipOnRevote.phase).toBe('voting');
    expect(skipOnRevote.votes).toEqual([{ voterId: revote.votingVoterIds[0], targetId: 'skip' }]);
    expect(skipOnRevote.currentVoterIndex).toBe(1);

    // Revote ends in another tie between candidates -> no elimination, next clue round
    const revoteTied = voteAllSequential(revote, tieBallot(revote.votingVoterIds));
    expect(revoteTied.lastVoteResolution).toEqual({ type: 'none', reason: 'tie' });

    const nextClues = secretWordReducer(revoteTied, { type: 'RESOLVE_VOTE_RESULT' });
    expect(nextClues.phase).toBe('clues');
    expect(nextClues.clueRoundNumber).toBe(2);
    expect(nextClues.currentSpeakerIndex).toBe(0);
    expect(nextClues.lastEliminatedId).toBeNull();
    expect(nextClues.players.every((p) => p.isAlive)).toBe(true);
    expect(nextClues.isRevote).toBe(false);
    expect(nextClues.revoteCandidateIds).toBeNull();
    expect(nextClues.votes).toEqual([]);
    expect(nextClues.lastVoteResolution).toBeNull();
    // Default rotation cursor is pre-increment clueRoundNumber (1)
    expect(nextClues.turnOrder).toEqual(['p1', 'p2', 'p3', 'p0']);
    expect(nextClues.turnOrder).toEqual(rotatedAliveIds(revoteTied, 1));

    // Explicit nextStartingCursor overrides the rotation cursor
    const explicitCursor = secretWordReducer(revoteTied, {
      type: 'RESOLVE_VOTE_RESULT',
      nextStartingCursor: 3,
    });
    expect(explicitCursor.phase).toBe('clues');
    expect(explicitCursor.clueRoundNumber).toBe(2);
    expect(explicitCursor.turnOrder).toEqual(['p3', 'p0', 'p1', 'p2']);
  });

  it('tieRule none sends first tie straight to next clue round', () => {
    const s = reachVoting(makeRound(4, { tieRule: 'none' }));
    const voteResult = secretWordReducer(s, { type: 'SUBMIT_VOTES', votes: tieBallot(s.votingVoterIds) });
    expect(voteResult.phase).toBe('vote-result');
    expect(voteResult.lastVoteResolution).toEqual({ type: 'none', reason: 'tie' });

    const next = secretWordReducer(voteResult, { type: 'RESOLVE_VOTE_RESULT' });
    expect(next.phase).toBe('clues');
    expect(next.clueRoundNumber).toBe(2);
    expect(next.lastEliminatedId).toBeNull();
    expect(next.players.every((p) => p.isAlive)).toBe(true);
    expect(next.turnOrder).toEqual(['p1', 'p2', 'p3', 'p0']);
  });

  it('skip plurality win advances clue round without elimination', () => {
    const s = reachVoting(makeRound(5));
    const [v0, v1, v2, v3, v4] = s.votingVoterIds;
    const votes: Vote[] = [
      { voterId: v0, targetId: 'skip' },
      { voterId: v1, targetId: 'skip' },
      { voterId: v2, targetId: 'skip' },
      { voterId: v3, targetId: v0 },
      { voterId: v4, targetId: v1 },
    ];
    const voteResult = secretWordReducer(s, { type: 'SUBMIT_VOTES', votes });
    expect(voteResult.lastVoteResolution).toEqual({ type: 'skip' });

    const next = secretWordReducer(voteResult, { type: 'RESOLVE_VOTE_RESULT' });
    expect(next.phase).toBe('clues');
    expect(next.clueRoundNumber).toBe(2);
    expect(next.lastEliminatedId).toBeNull();
    expect(next.players.every((p) => p.isAlive)).toBe(true);
  });

  it('majority voteRule without strict majority resolves to none and next clue round', () => {
    const s = reachVoting(makeRound(5, { voteRule: 'majority' }));
    const [v0, v1, v2, v3, v4] = s.votingVoterIds;
    // v0 gets 2 of 5 votes (needs > 2.5); other votes spread so there is a unique leader
    const votes: Vote[] = [
      { voterId: v0, targetId: v3 },
      { voterId: v1, targetId: v0 },
      { voterId: v2, targetId: v0 },
      { voterId: v3, targetId: v1 },
      { voterId: v4, targetId: v2 },
    ];
    const voteResult = secretWordReducer(s, { type: 'SUBMIT_VOTES', votes });
    expect(voteResult.lastVoteResolution).toEqual({ type: 'none', reason: 'no-majority' });

    const next = secretWordReducer(voteResult, { type: 'RESOLVE_VOTE_RESULT' });
    expect(next.phase).toBe('clues');
    expect(next.clueRoundNumber).toBe(2);
    expect(next.lastEliminatedId).toBeNull();
    expect(next.players.every((p) => p.isAlive)).toBe(true);
  });

  it('eliminate resolution marks target dead only on RESOLVE_VOTE_RESULT', () => {
    const s = reachVoting(makeRound(5));
    const targetId = s.votingVoterIds[2];
    const voteResult = voteEveryoneToEliminate(s, targetId);
    expect(voteResult.lastVoteResolution).toEqual({ type: 'eliminate', targetId });
    expect(voteResult.players.find((p) => p.id === targetId)?.isAlive).toBe(true);

    const elim = secretWordReducer(voteResult, { type: 'RESOLVE_VOTE_RESULT' });
    expect(elim.phase).toBe('elimination-reveal');
    expect(elim.lastEliminatedId).toBe(targetId);
    const target = elim.players.find((p) => p.id === targetId);
    expect(target?.isAlive).toBe(false);
    expect(target?.eliminatedRound).toBe(1);
    expect(elim.players.filter((p) => p.isAlive)).toHaveLength(4);

    // Guard: vote-result without lastVoteResolution is a no-op
    const noRes: SecretWordRoundState = { ...voteResult, lastVoteResolution: null };
    expect(secretWordReducer(noRes, { type: 'RESOLVE_VOTE_RESULT' })).toBe(noRes);
  });
});

function voteAllSequential(
  voting: SecretWordRoundState,
  votes: Vote[],
): SecretWordRoundState {
  let cur = mustBePhase(voting, 'voting');
  for (const v of votes) {
    cur = secretWordReducer(cur, { type: 'CAST_VOTE', voterId: v.voterId, targetId: v.targetId });
  }
  return mustBePhase(cur, 'vote-result');
}

describe('secretWord: CONTINUE_AFTER_ELIMINATION branches', () => {
  it('imposters-majority when impCount > 0 && impCount >= civCount (constructed counts)', () => {
    const base = makeRound(4, { imposterCount: 1 });
    const civs = civilianIds(base);
    // Leave 1 imposter alive and 1 civilian alive (parity 1 >= 1)
    const deadCivA = civs[0];
    const deadCivB = civs[1];
    const state: SecretWordRoundState = {
      ...base,
      phase: 'elimination-reveal',
      clueRoundNumber: 3,
      lastEliminatedId: deadCivB,
      players: base.players.map((p) =>
        p.id === deadCivA || p.id === deadCivB
          ? { ...p, isAlive: false, eliminatedRound: 2 }
          : p,
      ),
    };
    const after = secretWordReducer(state, { type: 'CONTINUE_AFTER_ELIMINATION' });
    expectOutcome(after, 'imposters', 'imposters-majority');
    expect(after.outcome?.reason).toBe('Imposters outnumber the remaining civilians!');
  });

  it('naturally runs (e) civilian caught with 2 imposters -> clues, then (a) parity -> imposters win', () => {
    const s0 = makeRound(6, { imposterCount: 2 }); // 2 imp, 4 civ
    expect(s0.imposterIds).toHaveLength(2);
    const [civ1, civ2] = civilianIds(s0);

    // Round 1: catch a civilian while 2 imposters remain and 3 civilians remain -> (e) next clue round
    const elim1 = eliminateViaVotes(s0, civ1);
    expect(elim1.lastEliminatedId).toBe(civ1);
    expect(elim1.players.find((p) => p.id === civ1)?.isAlive).toBe(false);

    const clues2 = mustBePhase(
      secretWordReducer(elim1, { type: 'CONTINUE_AFTER_ELIMINATION' }),
      'clues',
    );
    expect(clues2.clueRoundNumber).toBe(2);
    expect(clues2.currentSpeakerIndex).toBe(0);
    expect(clues2.turnOrder).toHaveLength(5);
    expect(clues2.turnOrder).not.toContain(civ1);
    expect(clues2.turnOrder).toEqual(rotatedAliveIds(elim1, 1));

    // Advance through all 5 alive speakers naturally to discussion
    let s = clues2;
    for (let i = 0; i < 5; i++) {
      s = secretWordReducer(s, { type: 'NEXT_SPEAKER' });
    }
    s = mustBePhase(s, 'discussion');
    const voting2 = mustBePhase(secretWordReducer(s, { type: 'START_VOTING' }), 'voting');
    expect(voting2.votingVoterIds).toHaveLength(5);
    expect(voting2.votingVoterIds).not.toContain(civ1);

    // Round 2: catch another civilian -> alive counts 2 imp vs 2 civ -> parity (a)
    const voteResult2 = voteEveryoneToEliminate(voting2, civ2);
    const elim2 = mustBePhase(
      secretWordReducer(voteResult2, { type: 'RESOLVE_VOTE_RESULT' }),
      'elimination-reveal',
    );
    expect(elim2.lastEliminatedId).toBe(civ2);
    expect(elim2.players.find((p) => p.id === civ2)?.eliminatedRound).toBe(2);

    const over = secretWordReducer(elim2, { type: 'CONTINUE_AFTER_ELIMINATION' });
    expectOutcome(over, 'imposters', 'imposters-majority');
  });

  it('e) civilian caught with 2 imposters and wrongVoteRule imposter-wins still continues clue rounds', () => {
    // wrongVoteRule only applies when impCount === 1 (lines 286-303)
    const s0 = makeRound(6, { imposterCount: 2, wrongVoteRule: 'imposter-wins' });
    const civ = civilianIds(s0)[0];
    const elim = eliminateViaVotes(s0, civ);
    const next = secretWordReducer(elim, { type: 'CONTINUE_AFTER_ELIMINATION' });
    expect(next.phase).toBe('clues');
    expect(next.clueRoundNumber).toBe(2);
    expect(next.outcome).toBeNull();
    expect(next.turnOrder).toHaveLength(5);
    expect(next.turnOrder).toEqual(rotatedAliveIds(elim, next.clueRoundNumber - 1));
  });

  it('b/c) multi-imposter partial catch (1 of 2 imposters caught) continues next clue round with alive-only rotated turnOrder', () => {
    const s0 = makeRound(6, { imposterCount: 2 });
    const caught = s0.imposterIds[0];
    const otherImp = s0.imposterIds[1];
    const elim = eliminateViaVotes(s0, caught);
    expect(elim.lastEliminatedId).toBe(caught);

    const next = secretWordReducer(elim, { type: 'CONTINUE_AFTER_ELIMINATION' });
    expect(next.phase).toBe('clues');
    expect(next.clueRoundNumber).toBe(2);
    expect(next.turnOrder).toHaveLength(5);
    expect(next.turnOrder).not.toContain(caught);
    expect(next.turnOrder).toContain(otherImp);
    expect(next.turnOrder).toEqual(rotatedAliveIds(elim, 1));
    for (const id of next.turnOrder) {
      expect(next.players.find((p) => p.id === id)?.isAlive).toBe(true);
    }

    const explicit = secretWordReducer(elim, {
      type: 'CONTINUE_AFTER_ELIMINATION',
      nextStartingCursor: 2,
    });
    expect(explicit.turnOrder).toEqual(rotatedAliveIds(elim, 2));
    expect(explicit.turnOrder[0]).toBe(rotatedAliveIds(elim, 2)[0]);
  });

  function reachCaughtLastImposter(config: Partial<SecretWordConfig> = {}, word = 'Crème Brûlée') {
    const s0 = makeRound(4, { imposterCount: 1, ...config }, { secretWord: word });
    const impId = s0.imposterIds[0];
    const elim = eliminateViaVotes(s0, impId);
    const fg = secretWordReducer(elim, { type: 'CONTINUE_AFTER_ELIMINATION' });
    return { elim, fg: mustBePhase(fg, 'final-guess'), impId };
  }

  it('b) last imposter caught via votes enters final-guess with finalGuesserId = lastEliminatedId', () => {
    const { fg, impId } = reachCaughtLastImposter();
    expect(fg.lastEliminatedId).toBe(impId);
    expect(fg.finalGuesserId).toBe(impId);
    expect(fg.finalGuessText).toBe('');
    expect(fg.outcome).toBeNull();
  });

  it('SUBMIT_FINAL_GUESS correct exact normalized guess gives imposters the steal win', () => {
    const { fg } = reachCaughtLastImposter({}, 'Crème Brûlée');
    const after = secretWordReducer(fg, {
      type: 'SUBMIT_FINAL_GUESS',
      guess: '  CREME   brulee! ',
    });
    expectOutcome(after, 'imposters', 'final-guess-correct');
    expect(after.finalGuessText).toBe('  CREME   brulee! ');
  });

  it('SUBMIT_FINAL_GUESS honors explicit isCorrect overrides in both directions', () => {
    const { fg } = reachCaughtLastImposter({}, 'Pizza');

    const overrideTrue = secretWordReducer(fg, {
      type: 'SUBMIT_FINAL_GUESS',
      guess: 'Completely Wrong',
      isCorrect: true,
    });
    expectOutcome(overrideTrue, 'imposters', 'final-guess-correct');

    const overrideFalse = secretWordReducer(fg, {
      type: 'SUBMIT_FINAL_GUESS',
      guess: 'PIZZA',
      isCorrect: false,
    });
    expectOutcome(overrideFalse, 'civilians', 'imposter-caught');
  });

  it('SUBMIT_FINAL_GUESS without isCorrect treats wrong, close plural, and close typo as imposter-caught', () => {
    const cases: Array<{ word: string; guess: string }> = [
      { word: 'Pizza', guess: 'Submarine' },
      { word: 'Pizza', guess: 'Pizzas' }, // close plural -> not exact
      { word: 'Pizza', guess: 'Piza' }, // 1-edit close -> not exact
      { word: 'Pizza', guess: '' }, // empty -> wrong
    ];
    for (const { word, guess } of cases) {
      const { fg } = reachCaughtLastImposter({}, word);
      const after = secretWordReducer(fg, { type: 'SUBMIT_FINAL_GUESS', guess });
      expectOutcome(after, 'civilians', 'imposter-caught');
      expect(after.finalGuessText).toBe(guess);
    }
  });

  it('SUBMIT_FINAL_GUESS in wrong phase or after round-over returns same reference', () => {
    const { fg } = reachCaughtLastImposter({}, 'Pizza');
    const over = secretWordReducer(fg, { type: 'SUBMIT_FINAL_GUESS', guess: 'Pizza' });
    expect(over.phase).toBe('round-over');
    expect(secretWordReducer(over, { type: 'SUBMIT_FINAL_GUESS', guess: 'Pizza' })).toBe(over);
    const discussion = reachDiscussion(makeRound(4));
    expect(secretWordReducer(discussion, { type: 'SUBMIT_FINAL_GUESS', guess: 'x' })).toBe(discussion);
  });

  it('d) civilian caught with 1 imposter and wrongVoteRule final-guess enters final-guess with finalGuesserId null', () => {
    const s0 = makeRound(4, { imposterCount: 1, wrongVoteRule: 'final-guess' }, { secretWord: 'Pizza' });
    const civ = civilianIds(s0)[0];
    const elim = eliminateViaVotes(s0, civ);
    const fg = mustBePhase(secretWordReducer(elim, { type: 'CONTINUE_AFTER_ELIMINATION' }), 'final-guess');

    expect(fg.finalGuesserId).toBeNull();
    expect(fg.lastEliminatedId).toBe(civ);

    const wrongGuess = secretWordReducer(fg, { type: 'SUBMIT_FINAL_GUESS', guess: 'Hamburger' });
    expectOutcome(wrongGuess, 'civilians', 'imposter-caught');

    const correctOverride = secretWordReducer(fg, {
      type: 'SUBMIT_FINAL_GUESS',
      guess: 'totally off',
      isCorrect: true,
    });
    expectOutcome(correctOverride, 'imposters', 'final-guess-correct');

    const exactGuess = secretWordReducer(fg, { type: 'SUBMIT_FINAL_GUESS', guess: 'pizza' });
    expectOutcome(exactGuess, 'imposters', 'final-guess-correct');
  });

  it('d) civilian caught with 1 imposter and wrongVoteRule imposter-wins ends immediately', () => {
    const s0 = makeRound(4, { imposterCount: 1, wrongVoteRule: 'imposter-wins' });
    const civ = civilianIds(s0)[0];
    const elim = eliminateViaVotes(s0, civ);
    const over = secretWordReducer(elim, { type: 'CONTINUE_AFTER_ELIMINATION' });

    expectOutcome(over, 'imposters', 'wrong-vote-imposter-wins');
    expect(over.outcome?.reason).toBe('Wrong person voted out — the Imposter takes the win!');
    expect(over.phase).not.toBe('final-guess');
  });
});
