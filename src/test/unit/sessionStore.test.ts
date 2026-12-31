import { describe, expect, it } from 'vitest';
import { BUILT_IN_PACKS } from '../../data/packs';
import { BUILT_IN_PAIRS } from '../../data/pairs';
import { computeRoundScores } from '../../engine/scoring';
import type { RosterPlayer, WordPack, WordPair } from '../../engine/types';
import {
  buildDefaultSavedRoster,
  useSessionStore,
} from '../../store/useSessionStore';

const STORAGE_KEY = 'imposter.session.v1';

const roster5: RosterPlayer[] = [
  { id: 'p1', name: 'Alice', avatar: '🦊', color: '#f00' },
  { id: 'p2', name: 'Bob', avatar: '🐼', color: '#0f0' },
  { id: 'p3', name: 'Cara', avatar: '🦁', color: '#00f' },
  { id: 'p4', name: 'Dan', avatar: '🐯', color: '#ff0' },
  { id: 'p5', name: 'Eve', avatar: '🐸', color: '#0ff' },
];

const roster8: RosterPlayer[] = [
  ...roster5,
  { id: 'p6', name: 'Finn', avatar: '🐶', color: '#111' },
  { id: 'p7', name: 'Gia', avatar: '🐱', color: '#222' },
  { id: 'p8', name: 'Hank', avatar: '🐵', color: '#333' },
];

function getSession() {
  const s = useSessionStore.getState().session;
  if (!s) throw new Error('expected active session');
  return s;
}

function dispatch(type: string, extra: Record<string, unknown> = {}) {
  useSessionStore.getState().dispatchRound({ type, ...extra } as never);
}

function playSecretWordRoundToCompletion(targetImposter: boolean) {
  // Drive a SW round from current state to round-over.
  // Strategy: reveal all, start clues, advance through speakers, go discussion, start voting,
  // cast votes from every alive voter toward a chosen target (an imposter to make civilians win quickly,
  // or a civilian to harm civilians). Handle revotes by repeating with same target.
  for (let guard = 0; guard < 500; guard++) {
    const s = getSession();
    const r = s.round;
    if (r.mode !== 'secret-word') throw new Error('expected secret-word round');
    if (r.phase === 'round-over') return;

    switch (r.phase) {
      case 'reveal': {
        if (r.revealIndex < r.players.length) {
          dispatch('ADVANCE_REVEAL');
        } else {
          dispatch('START_CLUES');
        }
        break;
      }
      case 'clues': {
        // advance speakers until discussion
        if (r.currentSpeakerIndex < r.turnOrder.length) {
          dispatch('NEXT_SPEAKER');
        } else {
          dispatch('GO_TO_DISCUSSION');
        }
        break;
      }
      case 'discussion': {
        dispatch('START_VOTING');
        break;
      }
      case 'voting': {
        const aliveIds = r.players.filter((p) => p.isAlive).map((p) => p.id);
        const imposterAlive = aliveIds.find((id) => r.imposterIds.includes(id));
        const civilianAlive = aliveIds.find((id) => !r.imposterIds.includes(id));
        const preferred = targetImposter ? imposterAlive : civilianAlive;
        const fallback = targetImposter ? civilianAlive : imposterAlive;
        // cast remaining votes one by one (self-votes are disallowed, so avoid self-target)
        const voterId = r.votingVoterIds[r.currentVoterIndex];
        if (!voterId) {
          const remaining = r.votingVoterIds.slice(r.currentVoterIndex);
          dispatch('SUBMIT_VOTES', { votes: remaining.map((vid) => ({ voterId: vid, targetId: 'skip' })) });
        } else {
          let target = preferred;
          if (!target || target === voterId) target = fallback;
          if (!target || target === voterId) target = 'skip';
          dispatch('CAST_VOTE', { voterId, targetId: target });
        }
        break;
      }
      case 'vote-result': {
        dispatch('RESOLVE_VOTE_RESULT');
        break;
      }
      case 'elimination-reveal': {
        dispatch('CONTINUE_AFTER_ELIMINATION');
        break;
      }
      case 'final-guess': {
        // guess wrong to make civilians win when imposter was eliminated and final guess triggered
        dispatch('SUBMIT_FINAL_GUESS', { guess: 'totally wrong guess zzz' });
        break;
      }
      default: {
        throw new Error(`unhandled phase: ${r.phase}`);
      }
    }
  }
  throw new Error('playSecretWordRoundToCompletion: safety limit reached');
}

function playUndercoverRoundToCompletion() {
  // eliminate undercover players by voting them consistently
  for (let guard = 0; guard < 500; guard++) {
    const s = getSession();
    const r = s.round;
    if (r.mode !== 'undercover') throw new Error('expected undercover round');
    if (r.phase === 'round-over') return;

    switch (r.phase) {
      case 'reveal':
        if (r.revealIndex < r.players.length) dispatch('ADVANCE_REVEAL');
        else dispatch('START_DESCRIBE');
        break;
      case 'describe':
        if (r.currentSpeakerIndex < r.turnOrder.length) dispatch('NEXT_SPEAKER');
        else dispatch('GO_TO_DISCUSSION');
        break;
      case 'discussion':
        dispatch('START_VOTING');
        break;
      case 'voting': {
        const aliveIds = r.players.filter((p) => p.isAlive).map((p) => p.id);
        const ucAlive = aliveIds.find((id) => r.undercoverIds.includes(id));
        const civAlive = aliveIds.find((id) => !r.undercoverIds.includes(id));
        const voterId = r.votingVoterIds[r.currentVoterIndex];
        if (!voterId) {
          const remaining = r.votingVoterIds.slice(r.currentVoterIndex);
          dispatch('SUBMIT_VOTES', { votes: remaining.map((vid) => ({ voterId: vid, targetId: 'skip' })) });
        } else {
          let target = ucAlive ?? civAlive;
          if (!target || target === voterId) target = civAlive;
          if (!target || target === voterId) target = 'skip';
          dispatch('CAST_VOTE', { voterId, targetId: target });
        }
        break;
      }
      case 'vote-result':
        dispatch('RESOLVE_VOTE_RESULT');
        break;
      case 'elimination-reveal':
        dispatch('CONTINUE_AFTER_ELIMINATION');
        break;
      case 'last-guess':
        dispatch('SUBMIT_LAST_GUESS', { guess: 'wrong guess xyz' });
        break;
      default:
        throw new Error(`unhandled phase: ${r.phase}`);
    }
  }
  throw new Error('playUndercoverRoundToCompletion: safety limit reached');
}

describe('sessionStore', () => {
  it('buildDefaultSavedRoster returns 4 named players with distinct ids', () => {
    const roster = buildDefaultSavedRoster();
    expect(roster).toHaveLength(4);
    expect(roster.map((p) => p.name)).toEqual(['Alex', 'Sam', 'Maya', 'Leo']);
    const ids = new Set(roster.map((p) => p.id));
    expect(ids.size).toBe(4);
    for (const p of roster) {
      expect(p.id).toBeTruthy();
      expect(p.avatar).toBeTruthy();
      expect(p.color).toMatch(/^#/);
    }
  });

  it('setSavedRoster trims names and drops whitespace-only names', () => {
    useSessionStore.getState().setSavedRoster([
      { id: '1', name: '  Alice  ', avatar: 'A', color: '#000' },
      { id: '2', name: '   ', avatar: 'B', color: '#111' },
      { id: '3', name: 'Bob', avatar: 'C', color: '#222' },
    ]);
    expect(useSessionStore.getState().savedRoster).toEqual([
      { id: '1', name: 'Alice', avatar: 'A', color: '#000' },
      { id: '3', name: 'Bob', avatar: 'C', color: '#222' },
    ]);
  });

  it('startSession rejects too-small roster and leaves session null', () => {
    useSessionStore.setState({ session: null });
    const res = useSessionStore.getState().startSession({
      mode: 'secret-word',
      roster: roster5.slice(0, 2),
      packs: BUILT_IN_PACKS,
      pairs: BUILT_IN_PAIRS,
    });
    expect(res).toEqual({ ok: false, error: 'Add at least 3 players for this mode.' });
    expect(useSessionStore.getState().session).toBeNull();

    // blank names are cleaned out and can trip min count (UC min = 4)
    const resBlank = useSessionStore.getState().startSession({
      mode: 'undercover',
      roster: [
        { id: '1', name: 'A', avatar: 'A', color: '#000' },
        { id: '2', name: '   ', avatar: 'B', color: '#111' },
        { id: '3', name: 'B', avatar: 'C', color: '#222' },
        { id: '4', name: ' ', avatar: 'D', color: '#333' },
      ],
      packs: BUILT_IN_PACKS,
      pairs: BUILT_IN_PAIRS,
    });
    expect(resBlank.ok).toBe(false);
    expect(resBlank.error).toContain('at least 4');
    expect(useSessionStore.getState().session).toBeNull();

    const resSSMin = useSessionStore.getState().startSession({
      mode: 'space-sabotage',
      roster: roster5.slice(0, 3),
      packs: BUILT_IN_PACKS,
      pairs: BUILT_IN_PAIRS,
    });
    expect(resSSMin.ok).toBe(false);
    expect(resSSMin.error).toContain('at least 4');
  });

  it('startSession rejects too-large roster', () => {
    const many: RosterPlayer[] = Array.from({ length: 17 }, (_, i) => ({
      id: `p${i}`,
      name: `P${i}`,
      avatar: 'A',
      color: '#000',
    }));
    const res = useSessionStore.getState().startSession({
      mode: 'secret-word',
      roster: many,
      packs: BUILT_IN_PACKS,
      pairs: BUILT_IN_PAIRS,
    });
    expect(res).toEqual({ ok: false, error: 'Maximum 16 players for this mode.' });
    expect(useSessionStore.getState().session).toBeNull();

    const manySS: RosterPlayer[] = Array.from({ length: 13 }, (_, i) => ({
      id: `s${i}`,
      name: `S${i}`,
      avatar: 'A',
      color: '#000',
    }));
    const resSS = useSessionStore.getState().startSession({
      mode: 'space-sabotage',
      roster: manySS,
      packs: BUILT_IN_PACKS,
      pairs: BUILT_IN_PAIRS,
    });
    expect(resSS.ok).toBe(false);
    expect(resSS.error).toContain('Maximum 12');
  });

  it('starts SW/UC/SS sessions successfully with expected initial state', () => {
    // SW
    const sw = useSessionStore.getState().startSession({
      mode: 'secret-word',
      roster: roster5,
      packs: BUILT_IN_PACKS,
      pairs: BUILT_IN_PAIRS,
      seed: 'sw-seed',
    });
    expect(sw).toEqual({ ok: true });
    let s = getSession();
    expect(s.mode).toBe('secret-word');
    expect(s.round.mode).toBe('secret-word');
    expect(s.round.phase).toBe('reveal');
    expect(Object.keys(s.scores).sort()).toEqual(roster5.map((p) => p.id).sort());
    expect(Object.values(s.scores).every((v) => v === 0)).toBe(true);
    expect(Object.values(s.lastRoundPoints).every((v) => v === 0)).toBe(true);
    expect(s.completedRounds).toBe(0);
    expect(s.startingCursor).toBe(0);
    expect(s.usedWordKeys).toHaveLength(1);
    expect(s.usedPairIds).toHaveLength(0);
    expect(s.round.roundId).toBeTruthy();
    expect(s.history).toEqual([]);
    expect(s.scoredRoundIds).toEqual([]);
    expect(useSessionStore.getState().savedRoster.map((p) => p.name)).toEqual(roster5.map((p) => p.name));

    // UC
    const uc = useSessionStore.getState().startSession({
      mode: 'undercover',
      roster: roster5,
      packs: BUILT_IN_PACKS,
      pairs: BUILT_IN_PAIRS,
      seed: 'uc-seed',
      pairDifficulty: 'all',
    });
    expect(uc).toEqual({ ok: true });
    s = getSession();
    expect(s.mode).toBe('undercover');
    expect(s.round.mode).toBe('undercover');
    expect(s.round.phase).toBe('reveal');
    expect(s.usedWordKeys).toHaveLength(0);
    expect(s.usedPairIds).toHaveLength(1);

    // SS
    const ss = useSessionStore.getState().startSession({
      mode: 'space-sabotage',
      roster: roster5,
      packs: BUILT_IN_PACKS,
      pairs: BUILT_IN_PAIRS,
      seed: 'ss-seed',
    });
    expect(ss).toEqual({ ok: true });
    s = getSession();
    expect(s.mode).toBe('space-sabotage');
    expect(s.round.mode).toBe('space-sabotage');
    expect(s.round.phase).toBe('reveal');
    expect(s.usedWordKeys).toHaveLength(0);
    expect(s.usedPairIds).toHaveLength(0);
  });

  it('startSession is deterministic with same seed (SW roles/word)', () => {
    useSessionStore.getState().startSession({
      mode: 'secret-word',
      roster: roster8,
      packs: BUILT_IN_PACKS,
      pairs: BUILT_IN_PAIRS,
      seed: 'same-seed',
    });
    const a = getSession();
    const aRound = a.round;
    if (aRound.mode !== 'secret-word') throw new Error('expected sw');

    useSessionStore.getState().startSession({
      mode: 'secret-word',
      roster: roster8,
      packs: BUILT_IN_PACKS,
      pairs: BUILT_IN_PAIRS,
      seed: 'same-seed',
    });
    const b = getSession();
    const bRound = b.round;
    if (bRound.mode !== 'secret-word') throw new Error('expected sw');

    expect(bRound.imposterIds).toEqual(aRound.imposterIds);
    expect(bRound.secretWord).toBe(aRound.secretWord);
    expect(bRound.packId).toBe(aRound.packId);
  });

  it('startSession returns error on empty word pool / empty pair pool and keeps session null', () => {
    useSessionStore.setState({ session: null });
    const emptyPack: WordPack = {
      id: 'empty',
      name: 'Empty',
      icon: 'X',
      accent: '#000',
      isCustom: true,
      words: [],
    };
    const res = useSessionStore.getState().startSession({
      mode: 'secret-word',
      roster: roster5,
      packs: [emptyPack],
      pairs: BUILT_IN_PAIRS,
    });
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/No words available/);
    expect(useSessionStore.getState().session).toBeNull();

    const resPairs = useSessionStore.getState().startSession({
      mode: 'undercover',
      roster: roster5,
      packs: BUILT_IN_PACKS,
      pairs: [],
    });
    expect(resPairs.ok).toBe(false);
    expect(resPairs.error).toMatch(/No Undercover pairs/);
    expect(useSessionStore.getState().session).toBeNull();
  });

  it('dispatchRound scores SW round once at round-over and is idempotent after', () => {
    const start = useSessionStore.getState().startSession({
      mode: 'secret-word',
      roster: roster5,
      packs: BUILT_IN_PACKS,
      pairs: BUILT_IN_PAIRS,
      seed: 'score-seed',
    });
    expect(start.ok).toBe(true);

    const before = getSession();
    const roundBefore = before.round;
    if (roundBefore.mode !== 'secret-word') throw new Error('expected sw');

    // Play to completion, targeting imposters so civilians win (deterministic with this seed/roster)
    playSecretWordRoundToCompletion(true);

    const after = getSession();
    const finished = after.round;
    if (finished.mode !== 'secret-word') throw new Error('expected sw');
    expect(finished.phase).toBe('round-over');
    expect(after.completedRounds).toBe(1);
    expect(after.history).toHaveLength(1);
    expect(after.scoredRoundIds).toContain(finished.roundId);

    const expectedPoints = computeRoundScores(finished);
    expect(after.lastRoundPoints).toEqual(expectedPoints);
    // scores should equal awarded points for round 1
    for (const p of roster5) {
      expect(after.scores[p.id]).toBe(expectedPoints[p.id] ?? 0);
    }
    // total awarded is > 0 in a normal round (civilians get points)
    expect(Object.values(after.scores).reduce((a, b) => a + b, 0)).toBeGreaterThan(0);

    const historyItem = after.history[0];
    expect(historyItem.roundId).toBe(finished.roundId);
    expect(historyItem.roundNumber).toBe(1);
    expect(historyItem.mode).toBe('secret-word');
    expect(historyItem.summary).toContain(`Word: ${finished.secretWord}`);
    expect(historyItem.pointsAwarded).toEqual(expectedPoints);
    expect(typeof historyItem.winnerLabel).toBe('string');
    expect(historyItem.winnerLabel.length).toBeGreaterThan(0);

    // Idempotency: dispatch more actions after round-over
    const scoreSnapshot = JSON.parse(JSON.stringify(after.scores)) as Record<string, number>;
    const lastRoundSnapshot = JSON.parse(JSON.stringify(after.lastRoundPoints)) as Record<string, number>;
    dispatch('START_VOTING');
    dispatch('ADVANCE_REVEAL');
    dispatch('SUBMIT_FINAL_GUESS', { guess: 'anything' });
    dispatch('NEXT_SPEAKER');

    const afterExtra = getSession();
    expect(afterExtra.completedRounds).toBe(1);
    expect(afterExtra.history).toHaveLength(1);
    expect(afterExtra.scoredRoundIds).toHaveLength(1);
    expect(afterExtra.scores).toEqual(scoreSnapshot);
    expect(afterExtra.lastRoundPoints).toEqual(lastRoundSnapshot);
  });

  it('rehydrate of a completed round does not re-score', async () => {
    useSessionStore.getState().startSession({
      mode: 'secret-word',
      roster: roster5,
      packs: BUILT_IN_PACKS,
      pairs: BUILT_IN_PAIRS,
      seed: 'rehydrate-score',
    });
    playSecretWordRoundToCompletion(true);
    const scored = getSession();
    expect(scored.completedRounds).toBe(1);
    const scoreSnapshot = { ...scored.scores };
    const raw = window.localStorage.getItem(STORAGE_KEY)!;

    // Mutate in-memory state then rehydrate from persisted round-over snapshot
    useSessionStore.setState({ session: { ...scored, scores: {} } });
    window.localStorage.setItem(STORAGE_KEY, raw);
    await useSessionStore.persist.rehydrate();
    const restored = getSession();
    expect(restored.completedRounds).toBe(1);
    expect(restored.scores).toEqual(scoreSnapshot);
    expect(restored.history).toHaveLength(1);
  });

  it('nextRound rejects when no session or round not over; then succeeds after round-over', () => {
    useSessionStore.setState({ session: null });
    const noSession = useSessionStore.getState().nextRound(BUILT_IN_PACKS, BUILT_IN_PAIRS);
    expect(noSession).toEqual({ ok: false, error: 'No active session.' });

    useSessionStore.getState().startSession({
      mode: 'secret-word',
      roster: roster5,
      packs: BUILT_IN_PACKS,
      pairs: BUILT_IN_PAIRS,
      seed: 'next-seed',
      secretWordConfig: { discussionSeconds: 45, hintLevel: 'none' },
    });
    const notOver = useSessionStore.getState().nextRound(BUILT_IN_PACKS, BUILT_IN_PAIRS);
    expect(notOver).toEqual({ ok: false, error: 'Current round is not over yet.' });

    // finish round 1
    playSecretWordRoundToCompletion(true);
    const finished = getSession();
    expect(finished.round.phase).toBe('round-over');
    if (finished.round.mode !== 'secret-word') throw new Error('expected sw');
    const prevWord = finished.round.secretWord;
    const prevTotal = { ...finished.scores };
    const prevLast = { ...finished.lastRoundPoints };
    const prevRoundId = finished.round.roundId;
    const prevCompleted = finished.completedRounds;

    const res = useSessionStore.getState().nextRound(BUILT_IN_PACKS, BUILT_IN_PAIRS, undefined, 'next-seed');
    expect(res).toEqual({ ok: true });

    const next = getSession();
    expect(next.round.phase).toBe('reveal');
    expect(next.round.roundNumber).toBe(finished.round.roundNumber + 1);
    // completedRounds stays as finished count (not incremented until next round finishes)
    expect(next.completedRounds).toBe(prevCompleted);
    expect(next.startingCursor).toBe(finished.startingCursor + 1);
    // cumulative scores preserved (lastRoundPoints of prev round were already added to scores)
    for (const p of roster5) {
      expect(next.scores[p.id]).toBe(prevTotal[p.id]);
      // lastRoundPoints reset to 0 for next round
      expect(next.lastRoundPoints[p.id]).toBe(0);
    }
    // config preserved
    if (next.round.mode !== 'secret-word') throw new Error('expected sw');
    expect(next.round.config.discussionSeconds).toBe(45);
    expect(next.round.config.hintLevel).toBe('none');
    // new round has a new id
    expect(next.round.roundId).not.toBe(prevRoundId);
    // usedWordKeys grew and word should differ given large pool
    expect(next.usedWordKeys.length).toBe(finished.usedWordKeys.length + 1);
    expect(next.usedWordKeys).toContain(finished.usedWordKeys[0]);
    expect(next.usedWordKeys[next.usedWordKeys.length - 1]).toContain(next.round.packId);
    expect(next.round.secretWord).not.toBe(prevWord);
    // previous lastRoundPoints were non-negative numbers (sanity)
    expect(Object.values(prevLast).every((n) => typeof n === 'number')).toBe(true);
  });

  it('nextRound applies rosterOverride: adds/removes players, initializes new player score, rejects too-small', () => {
    useSessionStore.getState().startSession({
      mode: 'secret-word',
      roster: roster5,
      packs: BUILT_IN_PACKS,
      pairs: BUILT_IN_PAIRS,
      seed: 'roster-seed',
    });
    playSecretWordRoundToCompletion(true);
    const finished = getSession();
    const keptScore = finished.scores['p1'];

    // add a 6th player and drop p5
    const override: RosterPlayer[] = [
      ...roster5.slice(0, 4),
      { id: 'p9', name: 'Ivy', avatar: '🦉', color: '#999' },
    ];
    const res = useSessionStore.getState().nextRound(BUILT_IN_PACKS, BUILT_IN_PAIRS, override, 'roster-seed');
    expect(res).toEqual({ ok: true });
    const next = getSession();
    expect(next.players.map((p) => p.id).sort()).toEqual(override.map((p) => p.id).sort());
    expect(next.scores['p1']).toBe(keptScore); // preserved
    expect(next.scores['p9']).toBe(0); // new player initialized
    expect(next.scores['p5']).toBe(finished.scores['p5']); // old score kept in map (harmless) - but player not in roster
    expect(useSessionStore.getState().savedRoster.map((p) => p.id)).toEqual(override.map((p) => p.id));

    // Too-small override
    playSecretWordRoundToCompletion(true);
    const bad = useSessionStore.getState().nextRound(
      BUILT_IN_PACKS,
      BUILT_IN_PAIRS,
      [{ id: 'p1', name: 'Solo', avatar: 'A', color: '#000' }],
      'x',
    );
    expect(bad.ok).toBe(false);
    expect(bad.error).toContain('Need at least 3');
    // session unchanged
    expect(getSession().round.phase).toBe('round-over');
  });

  it('setVotingMode updates mode and no-ops when no session or round over', () => {
    useSessionStore.setState({ session: null });
    // should not throw
    useSessionStore.getState().setVotingMode('open');
    expect(useSessionStore.getState().session).toBeNull();

    useSessionStore.getState().startSession({
      mode: 'secret-word',
      roster: roster5,
      packs: BUILT_IN_PACKS,
      pairs: BUILT_IN_PAIRS,
      seed: 'vote-mode',
    });
    useSessionStore.getState().setVotingMode('open');
    let s = getSession();
    if (s.round.mode !== 'secret-word') throw new Error('expected sw');
    expect(s.round.config.votingMode).toBe('open');

    useSessionStore.getState().setVotingMode('secret');
    s = getSession();
    if (s.round.mode !== 'secret-word') throw new Error('expected sw');
    expect(s.round.config.votingMode).toBe('secret');

    // undercover mode
    useSessionStore.getState().startSession({
      mode: 'undercover',
      roster: roster5,
      packs: BUILT_IN_PACKS,
      pairs: BUILT_IN_PAIRS,
      seed: 'vote-mode-uc',
    });
    useSessionStore.getState().setVotingMode('open');
    s = getSession();
    if (s.round.mode !== 'undercover') throw new Error('expected uc');
    expect(s.round.config.votingMode).toBe('open');

    // no-op at round-over
    playUndercoverRoundToCompletion();
    const over = getSession();
    expect(over.round.phase).toBe('round-over');
    useSessionStore.getState().setVotingMode('secret'); // was open
    const stillOver = getSession();
    if (stillOver.round.mode !== 'undercover') throw new Error('expected uc');
    expect(stillOver.round.config.votingMode).toBe('open');
  });

  it('clearSession nulls session and persists null session; rehydrate restores session', async () => {
    useSessionStore.getState().startSession({
      mode: 'secret-word',
      roster: roster5,
      packs: BUILT_IN_PACKS,
      pairs: BUILT_IN_PAIRS,
      seed: 'persist-seed',
    });
    expect(getSession().mode).toBe('secret-word');

    const raw = window.localStorage.getItem(STORAGE_KEY);
    expect(raw).not.toBeNull();
    const parsed = JSON.parse(raw!) as { state: { session: unknown; savedRoster: unknown }; version: number };
    expect(parsed.version).toBe(1);
    expect(parsed.state.session).toBeTruthy();
    expect(Array.isArray(parsed.state.savedRoster)).toBe(true);

    // rehydrate test: overwrite in-memory then rehydrate
    const snapshot = raw!;
    useSessionStore.setState({ session: null });
    expect(useSessionStore.getState().session).toBeNull();
    window.localStorage.setItem(STORAGE_KEY, snapshot);
    await useSessionStore.persist.rehydrate();
    const restored = useSessionStore.getState().session;
    expect(restored).not.toBeNull();
    expect(restored?.mode).toBe('secret-word');
    if (restored?.round.mode === 'secret-word') {
      expect(restored.round.secretWord).toBeTruthy();
    }

    // clearSession
    useSessionStore.getState().clearSession();
    expect(useSessionStore.getState().session).toBeNull();
    const rawAfter = window.localStorage.getItem(STORAGE_KEY);
    expect(rawAfter).not.toBeNull();
    const parsedAfter = JSON.parse(rawAfter!) as { state: { session: unknown } };
    expect(parsedAfter.state.session).toBeNull();
  });

  it('nextRound on undercover grows usedPairIds and keeps pair different when pool > 1', () => {
    const twoPairs: WordPair[] = [
      { id: 'pair-a', category: 'Test', difficulty: 'easy', civilianWord: 'Apple', undercoverWord: 'Pear' },
      { id: 'pair-b', category: 'Test', difficulty: 'easy', civilianWord: 'Cat', undercoverWord: 'Dog' },
    ];
    const res = useSessionStore.getState().startSession({
      mode: 'undercover',
      roster: roster5,
      packs: BUILT_IN_PACKS,
      pairs: twoPairs,
      pairDifficulty: 'all',
      seed: 'uc-next',
    });
    expect(res.ok).toBe(true);
    const first = getSession();
    if (first.round.mode !== 'undercover') throw new Error('expected uc');
    const firstPairId = first.round.pairId;
    expect(first.usedPairIds).toEqual([firstPairId]);

    playUndercoverRoundToCompletion();
    const done = getSession();
    expect(done.round.phase).toBe('round-over');
    const nextRes = useSessionStore.getState().nextRound(BUILT_IN_PACKS, twoPairs, undefined, 'uc-next');
    expect(nextRes.ok).toBe(true);
    const next = getSession();
    if (next.round.mode !== 'undercover') throw new Error('expected uc');
    expect(next.usedPairIds).toHaveLength(2);
    expect(next.usedPairIds).toContain(firstPairId);
    expect(next.round.pairId).not.toBe(firstPairId);
  });
});
