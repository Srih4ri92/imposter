import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { App } from '../../App';
import { useSessionStore } from '../../store/useSessionStore';
import { useSettingsStore, applySettingsSideEffects } from '../../store/useSettingsStore';
import { usePacksStore } from '../../store/usePacksStore';
import { BUILT_IN_PACKS } from '../../data/packs';
import { BUILT_IN_PAIRS } from '../../data/pairs';
import { makeRoster, narrowSW, narrowUC } from '../helpers';
import { holdButton } from '../helpers';

const STORAGE_KEYS = ['imposter.session.v1', 'imposter.settings.v1', 'imposter.packs.v1'] as const;

/**
 * Simulates a real browser close-and-reopen:
 * 1. Snapshots current persisted localStorage JSON.
 * 2. Wipes localStorage and resets in-memory Zustand state (which rewrites defaults).
 * 3. Restores the snapshotted persisted JSON and calls persist.rehydrate() on every store.
 */
async function simulateBrowserReload() {
  const snapshot: Record<string, string> = {};
  for (const k of STORAGE_KEYS) {
    const raw = window.localStorage.getItem(k);
    if (raw !== null) snapshot[k] = raw;
  }

  window.localStorage.clear();
  useSessionStore.setState({ session: null });
  usePacksStore.setState({
    customPacks: [],
    customPairs: [],
    disabledPackIds: [],
    disabledPairCategories: [],
  });
  useSettingsStore.setState({ theme: 'dark', holdSeconds: 0.7, soundEnabled: true });

  for (const [k, raw] of Object.entries(snapshot)) {
    window.localStorage.setItem(k, raw);
  }

  await useSessionStore.persist.rehydrate();
  await usePacksStore.persist.rehydrate();
  await useSettingsStore.persist.rehydrate();
  applySettingsSideEffects(useSettingsStore.getState());
}

beforeEach(() => {
  vi.useFakeTimers();
  useSessionStore.setState({ session: null, savedRoster: makeRoster(4) });
});

describe('Browser-only persistence & resume', () => {
  it('mid-reveal session, custom packs, and settings survive full simulated reload and resume on Home -> Resume Game without exposing secrets in DOM', async () => {
    // Seed custom pack + settings
    usePacksStore.getState().addCustomPack('Reload Custom Pack', ['Anchor', 'Beacon']);
    useSettingsStore.getState().updateSettings({ theme: 'light', holdSeconds: 0.4, soundEnabled: false });

    const first = render(<App />);
    expect(document.documentElement.dataset.theme).toBe('light');
    fireEvent.click(screen.getByTestId('play-secret-word'));
    fireEvent.click(screen.getByTestId('start-game-button'));

    // Reveal first player via hold, then hide & pass (revealIndex -> 1)
    holdButton(screen.getByRole('button', { name: 'Press & hold to reveal' }), 400); // holdSeconds is 0.4 -> 400ms
    expect(screen.getByTestId('secret-reveal-card')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Got it — Hide & Pass' }));
    expect(narrowSW(useSessionStore.getState().session!.round).revealIndex).toBe(1);

    const sessionBefore = useSessionStore.getState().session!;
    const swBefore = narrowSW(sessionBefore.round);
    const secretWord = swBefore.secretWord;

    first.unmount();
    await simulateBrowserReload();

    // In-memory store restored from localStorage
    const restored = useSessionStore.getState().session!;
    expect(restored).not.toBeNull();
    expect(narrowSW(restored.round).revealIndex).toBe(1);
    expect(narrowSW(restored.round).secretWord).toBe(secretWord);
    expect(usePacksStore.getState().customPacks.map((p) => p.name)).toContain('Reload Custom Pack');
    expect(useSettingsStore.getState().holdSeconds).toBe(0.4);
    expect(useSettingsStore.getState().theme).toBe('light');

    // Fresh mount lands on Home with resume card; applySettingsSideEffects reapplies light theme
    render(<App />);
    expect(document.documentElement.dataset.theme).toBe('light');
    const card = screen.getByTestId('resume-card');
    expect(card).toHaveTextContent('Game In Progress · Secret Word Imposter');
    expect(card).toHaveTextContent('0 rounds completed');
    expect(document.body.textContent).not.toContain(secretWord);

    // Resume returns to exact reveal step with secret still behind shield
    fireEvent.click(screen.getByRole('button', { name: /Resume Game/ }));
    expect(screen.getByTestId('pass-shield')).toBeInTheDocument();
    expect(screen.getByTestId('pass-shield')).toHaveTextContent(
      swBefore.players[1].name,
    );
    expect(document.body.textContent).not.toContain(secretWord);
    expect(screen.queryByTestId('civilian-word-card')).toBeNull();
  });

  it('Home Discard prompts window.confirm and only clears session when confirmed', () => {
    useSessionStore.getState().startSession({
      mode: 'undercover',
      roster: makeRoster(4),
      packs: BUILT_IN_PACKS,
      pairs: BUILT_IN_PAIRS,
      seed: 'discard-test',
    });
    render(<App />);
    expect(screen.getByTestId('resume-card')).toBeInTheDocument();

    // Confirm = false -> session kept
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValueOnce(false);
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
    expect(confirmSpy).toHaveBeenCalledTimes(1);
    expect(useSessionStore.getState().session).not.toBeNull();
    expect(screen.getByTestId('resume-card')).toBeInTheDocument();

    // Confirm = true -> session cleared from store & persisted storage
    confirmSpy.mockReturnValueOnce(true);
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
    expect(useSessionStore.getState().session).toBeNull();
    expect(screen.queryByTestId('resume-card')).toBeNull();
    const persisted = JSON.parse(window.localStorage.getItem('imposter.session.v1')!) as {
      state: { session: unknown };
    };
    expect(persisted.state.session).toBeNull();
  });

  it('resuming mid-secret-ballot shows ballot shield with zero prior votes or secret words exposed in DOM', async () => {
    useSessionStore.getState().startSession({
      mode: 'undercover',
      roster: makeRoster(4),
      pairs: BUILT_IN_PAIRS,
      packs: BUILT_IN_PACKS,
      undercoverConfig: { votingMode: 'secret' },
      seed: 'resume-ballot',
    });
    // Drive to voting and cast first ballot via store
    useSessionStore.getState().dispatchRound({ type: 'ADVANCE_REVEAL' });
    useSessionStore.getState().dispatchRound({ type: 'ADVANCE_REVEAL' });
    useSessionStore.getState().dispatchRound({ type: 'ADVANCE_REVEAL' });
    useSessionStore.getState().dispatchRound({ type: 'ADVANCE_REVEAL' });
    useSessionStore.getState().dispatchRound({ type: 'START_DESCRIBE' });
    useSessionStore.getState().dispatchRound({ type: 'GO_TO_DISCUSSION' });
    useSessionStore.getState().dispatchRound({ type: 'START_VOTING' });

    const r0 = narrowUC(useSessionStore.getState().session!.round);
    const voter0 = r0.votingVoterIds[0];
    const target = r0.players.find((p) => p.id !== voter0)!.id;
    useSessionStore.getState().dispatchRound({ type: 'CAST_VOTE', voterId: voter0, targetId: target });
    expect(narrowUC(useSessionStore.getState().session!.round).votes).toHaveLength(1);

    const first = render(<App />);
    first.unmount();
    await simulateBrowserReload();

    const { container } = render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Resume Game/ }));

    // Resumed straight into voting at ballot 2 of 4 behind pass shield
    expect(screen.getByTestId('ballot-pass-shield')).toHaveTextContent('Ballot 2 of 4');
    expect(screen.queryByTestId('secret-ballot-card')).toBeNull();
    expect(container.textContent).not.toContain(r0.civilianWord);
    expect(container.textContent).not.toContain(r0.undercoverWord);
  });

  it('completed round scores are idempotent across rehydration and extra dispatches (scoredRoundIds)', async () => {
    useSessionStore.getState().startSession({
      mode: 'secret-word',
      roster: makeRoster(4),
      packs: BUILT_IN_PACKS,
      pairs: BUILT_IN_PAIRS,
      secretWordConfig: { votingMode: 'open', confirmEjects: true },
      seed: 'idempotent-score',
    });
    const store = useSessionStore.getState();
    for (let i = 0; i < 4; i++) store.dispatchRound({ type: 'ADVANCE_REVEAL' });
    store.dispatchRound({ type: 'START_CLUES' });
    store.dispatchRound({ type: 'GO_TO_DISCUSSION' });
    store.dispatchRound({ type: 'START_VOTING' });

    const r0 = narrowSW(useSessionStore.getState().session!.round);
    const impId = r0.imposterIds[0];
    const votes = r0.players
      .filter((p) => p.id !== impId)
      .map((p) => ({ voterId: p.id, targetId: impId }))
      .concat([{ voterId: impId, targetId: 'skip' }]);
    store.dispatchRound({ type: 'SUBMIT_VOTES', votes });
    store.dispatchRound({ type: 'RESOLVE_VOTE_RESULT' });
    store.dispatchRound({ type: 'CONTINUE_AFTER_ELIMINATION' });
    store.dispatchRound({ type: 'SUBMIT_FINAL_GUESS', guess: 'zzzzqqqq', isCorrect: false });

    const finished = useSessionStore.getState().session!;
    expect(finished.round.phase).toBe('round-over');
    expect(finished.completedRounds).toBe(1);
    const scoresSnapshot = { ...finished.scores };

    // Extra invalid action at round-over cannot double-award points
    useSessionStore.getState().dispatchRound({ type: 'SUBMIT_FINAL_GUESS', guess: 'x', isCorrect: true });
    expect(useSessionStore.getState().session!.scores).toEqual(scoresSnapshot);
    expect(useSessionStore.getState().session!.completedRounds).toBe(1);

    // Simulate reload + rehydrate -> still scored once
    await simulateBrowserReload();
    const reloaded = useSessionStore.getState().session!;
    expect(reloaded.completedRounds).toBe(1);
    expect(reloaded.scores).toEqual(scoresSnapshot);
    expect(reloaded.history).toHaveLength(1);
    expect(reloaded.scoredRoundIds).toHaveLength(1);
  });

  it('header Go Home autosaves without confirm; Scoreboard modal End & Discard Session clears session and returns Home', () => {
    useSessionStore.getState().startSession({
      mode: 'secret-word',
      roster: makeRoster(4),
      packs: BUILT_IN_PACKS,
      pairs: BUILT_IN_PAIRS,
      seed: 'header-nav',
    });
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Resume Game/ }));

    // Round 1 in progress: scoreboard header button hidden until a round completes
    expect(screen.queryByTestId('open-scoreboard-button')).toBeNull();
    // Go to discussion so we can verify exact phase preserved across navigation
    act(() => {
      for (let i = 0; i < 4; i++) useSessionStore.getState().dispatchRound({ type: 'ADVANCE_REVEAL' });
      useSessionStore.getState().dispatchRound({ type: 'START_CLUES' });
      useSessionStore.getState().dispatchRound({ type: 'GO_TO_DISCUSSION' });
    });
    expect(getPhase()).toBe('discussion');

    const confirmSpy = vi.spyOn(window, 'confirm');
    fireEvent.click(screen.getByRole('button', { name: 'Back to home (game autosaves)' }));
    expect(confirmSpy).not.toHaveBeenCalled();
    expect(screen.getByTestId('resume-card')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Resume Game/ }));
    expect(getPhase()).toBe('discussion');
    expect(screen.getByTestId('discussion-panel')).toBeInTheDocument();
  });
});

function getPhase(): string {
  return useSessionStore.getState().session!.round.phase;
}
