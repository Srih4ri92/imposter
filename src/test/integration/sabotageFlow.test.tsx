import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { App } from '../../App';
import { MiniGameHost } from '../../minigames/MiniGameHost';
import { computeRoundScores } from '../../engine/scoring';
import type { SabotageRoundState } from '../../engine/types';
import { buildDefaultSavedRoster, useSessionStore } from '../../store/useSessionStore';

function hold(button: HTMLElement, ms: number) {
  fireEvent.pointerDown(button, { button: 0 });
  act(() => {
    vi.advanceTimersByTime(ms);
  });
  fireEvent.pointerUp(button, { button: 0 });
}

function getSabotageRound(): SabotageRoundState {
  const session = useSessionStore.getState().session;
  if (!session || session.round.mode !== 'space-sabotage') {
    throw new Error('Expected an active space-sabotage round');
  }
  return session.round;
}

function getAliveCrewmateIds(): string[] {
  const round = getSabotageRound();
  return round.players.filter((p) => p.isAlive && p.role === 'crewmate').map((p) => p.id);
}

function getAliveImposterIds(): string[] {
  const round = getSabotageRound();
  return round.players.filter((p) => p.isAlive && p.role === 'imposter').map((p) => p.id);
}

function startSabotageGameFromSetup(options?: { openVote?: boolean; confirmEjects?: boolean }) {
  fireEvent.click(screen.getByTestId('play-space-sabotage'));
  if (options?.openVote) {
    fireEvent.click(screen.getByRole('button', { name: 'Open Group Vote' }));
  }
  if (options?.confirmEjects !== undefined) {
    const toggle = screen.getByRole('switch', { name: /Confirm Ejects/i });
    if ((toggle.getAttribute('aria-checked') === 'true') !== options.confirmEjects) {
      fireEvent.click(toggle);
    }
  }
  fireEvent.click(screen.getByTestId('start-game-button'));
}

function revealAllPlayersViaUi() {
  const total = getSabotageRound().players.length;
  for (let i = 0; i < total; i++) {
    const revealBtn = screen.getByRole('button', { name: 'Press & hold to reveal' });
    hold(revealBtn, 700);
    // role card should be visible
    const round = getSabotageRound();
    const player = round.players[round.revealIndex];
    if (player.role === 'imposter') {
      expect(screen.getByTestId('sabotage-imposter-card')).toBeInTheDocument();
      expect(screen.getByText('YOU ARE THE IMPOSTER')).toBeInTheDocument();
    } else {
      expect(screen.getByTestId('crewmate-card')).toBeInTheDocument();
      expect(screen.getByText('YOU ARE A CREWMATE')).toBeInTheDocument();
    }
    const isLast = i === total - 1;
    const nextLabel = isLast ? 'Got it — Hide & Finish Reveals' : 'Got it — Hide & Pass';
    fireEvent.click(screen.getByRole('button', { name: nextLabel }));
  }
  expect(screen.getByTestId('all-revealed-screen')).toBeInTheDocument();
}

function holdToStartSecretTurn() {
  const btn = screen.getByRole('button', { name: 'I am here — hold to start secret turn' });
  hold(btn, 500);
}

function dispatchEndTurnEarly() {
  act(() => {
    useSessionStore.getState().dispatchRound({ type: 'END_TURN_EARLY' } as never);
  });
}

function advanceToActionShieldOrPhase(targetPhase: SabotageRoundState['phase'], maxSteps = 30) {
  for (let i = 0; i < maxSteps; i++) {
    const phase = getSabotageRound().phase;
    if (phase === targetPhase) return;
    if (phase === 'action-shield') {
      holdToStartSecretTurn();
      continue;
    }
    if (phase === 'action-turn') {
      dispatchEndTurnEarly();
      continue;
    }
    if (phase === 'minigame') {
      fireEvent.click(screen.getByTestId('quick-complete-task'));
      continue;
    }
    break;
  }
  throw new Error(`Could not reach phase ${targetPhase}, stuck at ${getSabotageRound().phase}`);
}

function openTurnForActor(actorId: string): boolean {
  for (let i = 0; i < 20; i++) {
    const round = getSabotageRound();
    if (round.phase === 'action-turn') {
      if (round.currentActorId === actorId) return true;
      dispatchEndTurnEarly();
      continue;
    }
    if (round.phase !== 'action-shield' || round.actionQueue.length === 0) return false;
    holdToStartSecretTurn();
    const after = getSabotageRound();
    if (after.phase === 'action-turn' && after.currentActorId === actorId) return true;
    dispatchEndTurnEarly();
  }
  return false;
}

describe('Space Sabotage integration flow', () => {
  beforeEach(() => {
    // setup.ts clears localStorage and sets session null but keeps savedRoster.
    // reset roster to deterministic defaults to avoid leakage.
    useSessionStore.setState({
      session: null,
      savedRoster: buildDefaultSavedRoster(),
    });
  });

  it('runs a full UI pass-and-play round where crewmates eject the imposter (confirm ejects OFF)', () => {
    vi.useFakeTimers();
    render(<App />);

    startSabotageGameFromSetup({ openVote: true, confirmEjects: false });
    expect(getSabotageRound().mode).toBe('space-sabotage');

    // Reveal phase: pass shield visible, role not leaked
    expect(screen.getByTestId('pass-shield')).toBeInTheDocument();
    expect(screen.queryByText('YOU ARE THE IMPOSTER')).not.toBeInTheDocument();
    expect(screen.queryByText('YOU ARE A CREWMATE')).not.toBeInTheDocument();

    // Reveal all via UI, checking role cards match store
    revealAllPlayersViaUi();
    fireEvent.click(screen.getByTestId('begin-play-button'));

    // Action phase starts
    expect(getSabotageRound().phase).toBe('action-shield');
    expect(screen.getByTestId('pass-turn-shield')).toBeInTheDocument();
    expect(screen.getByTestId('task-bar')).toBeInTheDocument();
    expect(screen.getByTestId('task-bar-percent')).toHaveTextContent('0%');

    // --- Crewmate does real tasks (progress increases) ---
    const crewId = getAliveCrewmateIds()[0];
    const beforeUnits = getSabotageRound().taskProgressUnits;
    const beforeCrewTasks = getSabotageRound().players.find((p) => p.id === crewId)!.tasksCompleted;
    // Complete one task (first of tasksPerTurn) through the UI; must stay in minigame
    // because 2 tasksPerTurn > 1 completed task. Loop turns until a crewmate acts.
    let taskVerified = false;
    for (let attempt = 0; attempt < 12 && !taskVerified; attempt++) {
      const r = getSabotageRound();
      if (r.phase !== 'action-shield' && r.phase !== 'action-turn') break;
      if (r.phase === 'action-shield') holdToStartSecretTurn();
      const active = getSabotageRound();
      const actor = active.players.find((p) => p.id === active.currentActorId);
      if (actor?.role === 'crewmate' && !active.activeSabotage) {
        fireEvent.click(screen.getByTestId('choose-tasks-button'));
        expect(screen.getByTestId('minigame-host')).toBeInTheDocument();
        fireEvent.click(screen.getByTestId('quick-complete-task'));
        expect(getSabotageRound().taskProgressUnits).toBe(beforeUnits + 1);
        expect(getSabotageRound().players.find((p) => p.id === actor.id)!.tasksCompleted).toBe(beforeCrewTasks + 1);
        taskVerified = true;
        break;
      }
      dispatchEndTurnEarly();
    }
    expect(taskVerified).toBe(true);
    // Finish the current turn's remaining tasks via quick-complete
    while (getSabotageRound().phase === 'minigame') {
      fireEvent.click(screen.getByTestId('quick-complete-task'));
    }
    // Task bar reflects updated percentage
    if (getSabotageRound().phase === 'action-shield') {
      const r = getSabotageRound();
      const expectedPct = Math.round((r.taskProgressUnits / r.totalTaskGoal) * 100);
      expect(screen.getByTestId('task-bar-percent')).toHaveTextContent(`${expectedPct}%`);
    }

    // --- Imposter triggers lights-out sabotage ---
    let sabotageTriggered = false;
    for (let attempt = 0; attempt < 12 && !sabotageTriggered; attempt++) {
      let r = getSabotageRound();
      // If all turns were consumed (imposter was last in queue), skip through a vote
      // to reach a fresh action phase where sabotage is allowed.
      if (r.phase === 'report') {
        fireEvent.click(screen.getByTestId('start-sabotage-discussion'));
        fireEvent.click(screen.getByTestId('start-voting-button'));
        const vr = getSabotageRound();
        for (const vid of vr.votingVoterIds) {
          const v = vr.players.find((pp) => pp.id === vid)!;
          fireEvent.change(screen.getByLabelText(`Vote choice for ${v.name}`), { target: { value: 'skip' } });
        }
        fireEvent.click(screen.getByRole('button', { name: /Submit Votes/i }));
        fireEvent.click(screen.getByRole('button', { name: 'Next Action Phase' }));
        r = getSabotageRound();
      }
      if (r.phase !== 'action-shield' && r.phase !== 'action-turn') break;
      if (r.phase === 'action-shield') holdToStartSecretTurn();
      const active = getSabotageRound();
      const actor = active.players.find((p) => p.id === active.currentActorId);
      if (actor?.role === 'imposter' && active.activeSabotage === null) {
        fireEvent.click(screen.getByTestId('sabotage-lights-out'));
        sabotageTriggered = true;
        break;
      }
      dispatchEndTurnEarly();
    }
    expect(sabotageTriggered).toBe(true);
    const afterSab = getSabotageRound();
    expect(afterSab.activeSabotage?.type).toBe('lights-out');
    expect(afterSab.lastSabotageRound).toBe(afterSab.roundNumber);
    expect(['action-shield', 'report']).toContain(afterSab.phase);

    // finish remaining action turns to get to report (lights-out remains active; cleared after vote)
    while (getSabotageRound().phase === 'action-shield' || getSabotageRound().phase === 'action-turn') {
      if (getSabotageRound().phase === 'action-shield') holdToStartSecretTurn();
      dispatchEndTurnEarly();
    }
    expect(getSabotageRound().phase).toBe('report');
    expect(screen.getByTestId('report-screen')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('start-sabotage-discussion'));

    // Discussion: lights-out is active so timer should be halved (120s / 2 = 60s => 1:00)
    expect(screen.getByTestId('discussion-panel')).toBeInTheDocument();
    expect(screen.getByTestId('timer-value')).toHaveTextContent('1:00');

    fireEvent.click(screen.getByTestId('start-voting-button'));

    // Open vote: vote out the imposter
    const roundAtVote = getSabotageRound();
    expect(roundAtVote.phase).toBe('voting');
    const aliveVoters = roundAtVote.votingVoterIds.map((id) => roundAtVote.players.find((p) => p.id === id)!);
    const imposterId = getAliveImposterIds()[0];

    // set votes: everyone except imposter self votes for imposter; imposter votes skip
    for (const voter of aliveVoters) {
      const select = screen.getByLabelText(`Vote choice for ${voter.name}`) as HTMLSelectElement;
      fireEvent.change(select, { target: { value: voter.id === imposterId ? 'skip' : imposterId } });
    }
    fireEvent.click(screen.getByRole('button', { name: /Submit Votes/i }));

    // Vote result -> eject
    expect(screen.getByTestId('vote-result-panel')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Eject Player' }));

    // Eject result: confirmEjects OFF
    expect(screen.getByTestId('eject-result-screen')).toBeInTheDocument();
    expect(screen.getByText(/was ejected\./)).toBeInTheDocument();
    expect(screen.getByText('Confirm Ejects is OFF — their role remains a mystery. ✨')).toBeInTheDocument();
    expect(screen.queryByText('They were an IMPOSTER!')).not.toBeInTheDocument();
    expect(screen.queryByText('They were a CREWMATE.')).not.toBeInTheDocument();

    // Lights-out clears on vote resolution (non-reactor)
    expect(getSabotageRound().activeSabotage).toBeNull();

    // Continue after ejection -> crewmates win (only 1 imposter at 4 players)
    fireEvent.click(screen.getByTestId('continue-after-ejection'));
    const finalRound = getSabotageRound();
    expect(finalRound.phase).toBe('round-over');
    expect(finalRound.outcome?.winner).toBe('crewmates');
    expect(finalRound.outcome?.reasonCode).toBe('all-imposters-ejected');

    // Results view
    expect(screen.getByTestId('results-view')).toBeInTheDocument();
    expect(screen.getByText('Crewmates Win!')).toBeInTheDocument();
    expect(screen.getByText('Points Earned This Round')).toBeInTheDocument();

    // Scoring matches computeRoundScores
    const session = useSessionStore.getState().session!;
    const expected = computeRoundScores(finalRound);
    expect(session.scores).toEqual(expected);
    expect(session.completedRounds).toBe(1);
    expect(session.lastRoundPoints).toEqual(expected);

    // End to podium
    fireEvent.click(screen.getByTestId('end-to-podium-button'));
    expect(screen.getByTestId('podium-view')).toBeInTheDocument();
    expect(screen.getByText('Final Podium')).toBeInTheDocument();
    expect(screen.getByText('Champion')).toBeInTheDocument();

    // Play again returns to setup for same mode
    fireEvent.click(screen.getByRole('button', { name: /Play Again/i }));
    expect(screen.getByTestId('start-game-button')).toBeInTheDocument();
    expect(screen.getByText('Space Sabotage')).toBeInTheDocument();
  });

  it('shows imposter reveal details (fellow imposter) and confirm ejects ON reveals role', () => {
    vi.useFakeTimers();
    render(<App />);

    // Start with 5 players so 2-imposter possible? max imposters for 5 is 1 in space sabotage (>=7 gives 2)
    // Need 7 players for 2 imposters. Use store start to force 8 players / 2 imposters for reveal test.
    // But also need to cover confirmEjects ON via UI - can do with 4 players.
    fireEvent.click(screen.getByTestId('play-space-sabotage'));
    // Turn confirm ejects on
    const confirmToggle = screen.getByRole('switch', { name: /Confirm Ejects/i });
    fireEvent.click(confirmToggle);
    fireEvent.click(screen.getByRole('button', { name: 'Open Group Vote' }));
    fireEvent.click(screen.getByTestId('start-game-button'));

    // reveal one imposter and verify card
    const round = getSabotageRound();
    const impId = round.imposterIds[0];
    // reveal until we hit imposter
    for (let i = 0; i < round.players.length; i++) {
      const current = getSabotageRound();
      const p = current.players[current.revealIndex];
      hold(screen.getByRole('button', { name: 'Press & hold to reveal' }), 700);
      if (p.id === impId) {
        expect(screen.getByTestId('sabotage-imposter-card')).toBeInTheDocument();
        expect(screen.getByText('YOU ARE THE IMPOSTER')).toBeInTheDocument();
        // with 1 imposter, no fellow imposter line
        expect(screen.queryByText(/Fellow Imposter:/)).not.toBeInTheDocument();
      }
      const isLast = i === round.players.length - 1;
      fireEvent.click(screen.getByRole('button', { name: isLast ? 'Got it — Hide & Finish Reveals' : 'Got it — Hide & Pass' }));
    }
    fireEvent.click(screen.getByTestId('begin-play-button'));

    // fast-forward to report and eject a crewmate to see confirm ejects ON
    // make it simple: skip all turns then vote out a known crewmate
    advanceToActionShieldOrPhase('report');
    fireEvent.click(screen.getByTestId('start-sabotage-discussion'));
    fireEvent.click(screen.getByTestId('start-voting-button'));

    const voteRound = getSabotageRound();
    const crewTarget = voteRound.players.find((p) => p.isAlive && p.role === 'crewmate')!;
    for (const voterId of voteRound.votingVoterIds) {
      const voter = voteRound.players.find((p) => p.id === voterId)!;
      const select = screen.getByLabelText(`Vote choice for ${voter.name}`) as HTMLSelectElement;
      if (voter.id === crewTarget.id) {
        fireEvent.change(select, { target: { value: 'skip' } });
      } else {
        // ensure target is allowed (self excluded). all others can vote crewTarget
        fireEvent.change(select, { target: { value: crewTarget.id } });
      }
    }
    fireEvent.click(screen.getByRole('button', { name: /Submit Votes/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Eject Player' }));

    expect(screen.getByTestId('eject-result-screen')).toBeInTheDocument();
    expect(screen.getByText('They were a CREWMATE.')).toBeInTheDocument();
    expect(screen.queryByText('Confirm Ejects is OFF — their role remains a mystery. ✨')).not.toBeInTheDocument();
  });

  it('keeps secret action menu private on blur and hides via Hide button', () => {
    vi.useFakeTimers();
    render(<App />);
    startSabotageGameFromSetup({ openVote: true });
    revealAllPlayersViaUi();
    fireEvent.click(screen.getByTestId('begin-play-button'));

    // open first actor turn
    holdToStartSecretTurn();
    expect(screen.getByTestId('private-action-turn')).toBeInTheDocument();
    const phaseBefore = getSabotageRound().phase;
    expect(phaseBefore).toBe('action-turn');

    // blur hides menu but does NOT advance turn
    act(() => {
      window.dispatchEvent(new Event('blur'));
    });
    expect(screen.getByTestId('action-privacy-shield')).toBeInTheDocument();
    expect(screen.getByText('Turn Hidden for Privacy')).toBeInTheDocument();
    expect(screen.queryByTestId('private-action-turn')).not.toBeInTheDocument();
    expect(getSabotageRound().phase).toBe('action-turn');
    expect(getSabotageRound().currentActorId).not.toBeNull();

    // re-open
    hold(screen.getByRole('button', { name: 'Hold to re-open my secret turn' }), 700);
    expect(screen.getByTestId('private-action-turn')).toBeInTheDocument();
    expect(screen.queryByTestId('action-privacy-shield')).not.toBeInTheDocument();

    // Hide button also shields
    fireEvent.click(screen.getByRole('button', { name: 'Hide' }));
    expect(screen.getByTestId('action-privacy-shield')).toBeInTheDocument();
    expect(screen.queryByTestId('choose-tasks-button')).not.toBeInTheDocument();
    expect(screen.queryByTestId('fake-task-button')).not.toBeInTheDocument();
    expect(getSabotageRound().phase).toBe('action-turn');
  });

  it('gates crewmate/imposter menus and never renders eliminate for imposters', () => {
    vi.useFakeTimers();
    // Use store start with 8 players and 2 imposters for richer gating
    const roster = [
      { id: 'p1', name: 'Alice', avatar: '🦊', color: '#A855F7' },
      { id: 'p2', name: 'Bob', avatar: '🐼', color: '#22D3EE' },
      { id: 'p3', name: 'Cara', avatar: '🦁', color: '#F472B6' },
      { id: 'p4', name: 'Dan', avatar: '🐸', color: '#34D399' },
      { id: 'p5', name: 'Eve', avatar: '🐙', color: '#FB923C' },
      { id: 'p6', name: 'Finn', avatar: '🦄', color: '#FBBF24' },
      { id: 'p7', name: 'Gia', avatar: '🐯', color: '#60A5FA' },
      { id: 'p8', name: 'Hank', avatar: '🐵', color: '#FB7185' },
    ];
    useSessionStore.getState().startSession({
      mode: 'space-sabotage',
      roster,
      packs: [],
      pairs: [],
      sabotageConfig: {
        imposterCount: 2,
        impostersKnowEachOther: false,
        votingMode: 'open',
      },
      seed: 'gate-test',
    });
    render(<App />);

    // navigate to play screen by moving state; App renders home initially - click resume
    // session exists so Home shows Resume
    fireEvent.click(screen.getByRole('button', { name: /Resume Game/i }));

    const round = getSabotageRound();
    expect(round.imposterIds).toHaveLength(2);

    // complete reveals via store dispatch for speed but assert gating via UI
    act(() => {
      const store = useSessionStore.getState();
      const total = getSabotageRound().players.length;
      for (let i = 0; i < total; i++) store.dispatchRound({ type: 'ADVANCE_REVEAL' } as never);
      store.dispatchRound({ type: 'BEGIN_ACTION_PHASE' } as never);
    });

    // Crewmate turn
    const crewId = getAliveCrewmateIds()[0];
    openTurnForActor(crewId);
    expect(screen.getByTestId('private-action-turn')).toBeInTheDocument();
    expect(screen.getByTestId('choose-tasks-button')).toBeInTheDocument();
    expect(screen.getByTestId('emergency-meeting-button')).toBeInTheDocument();
    expect(screen.queryByTestId('fake-task-button')).not.toBeInTheDocument();
    expect(screen.queryByTestId('sabotage-reactor')).not.toBeInTheDocument();
    // no eliminate buttons at all on crewmate turn
    for (const p of getSabotageRound().players) {
      expect(screen.queryByTestId(`eliminate-${p.id}`)).not.toBeInTheDocument();
    }

    // End crewmate turn
    dispatchEndTurnEarly();

    // Imposter turn
    const imposterId = getAliveImposterIds()[0];
    openTurnForActor(imposterId);
    expect(screen.getByTestId('fake-task-button')).toBeInTheDocument();
    expect(screen.getByTestId('sabotage-reactor')).toBeInTheDocument();
    expect(screen.queryByTestId('choose-tasks-button')).not.toBeInTheDocument();
    expect(screen.queryByTestId('emergency-meeting-button')).not.toBeInTheDocument();

    // eliminate buttons exist only for living crewmates, never for imposters
    const r = getSabotageRound();
    for (const p of r.players) {
      const btn = screen.queryByTestId(`eliminate-${p.id}`);
      if (p.isAlive && p.role === 'crewmate') {
        expect(btn).toBeInTheDocument();
      } else {
        expect(btn).not.toBeInTheDocument();
      }
    }
    // explicitly ensure neither imposter is targetable
    for (const impId of r.imposterIds) {
      expect(screen.queryByTestId(`eliminate-${impId}`)).not.toBeInTheDocument();
    }
  });

  it('imposter fake task gives no task progress and advances turn', () => {
    vi.useFakeTimers();
    const roster = buildDefaultSavedRoster();
    useSessionStore.getState().startSession({
      mode: 'space-sabotage',
      roster,
      packs: [],
      pairs: [],
      sabotageConfig: { votingMode: 'open' },
      seed: 'fake-task-seed',
    });
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Resume Game/i }));

    act(() => {
      const store = useSessionStore.getState();
      const total = getSabotageRound().players.length;
      for (let i = 0; i < total; i++) store.dispatchRound({ type: 'ADVANCE_REVEAL' } as never);
      store.dispatchRound({ type: 'BEGIN_ACTION_PHASE' } as never);
    });

    const impId = getAliveImposterIds()[0];
    openTurnForActor(impId);
    expect(screen.getByTestId('fake-task-button')).toBeInTheDocument();

    const beforeUnits = getSabotageRound().taskProgressUnits;
    fireEvent.click(screen.getByTestId('fake-task-button'));
    expect(screen.getByTestId('minigame-host')).toBeInTheDocument();

    // complete fake task via quick-complete
    fireEvent.click(screen.getByTestId('quick-complete-task'));
    // should finish turn (tasksPerTurn default 2? no - wait: each turn does tasksPerTurn tasks)
    // For fake task, TASK_COMPLETED increments tasksThisTurn but gainedUnits is 0.
    // default tasksPerTurn is 2, so after 1st completion still in minigame.
    const afterOne = getSabotageRound();
    expect(afterOne.taskProgressUnits).toBe(beforeUnits);
    if (afterOne.phase === 'minigame') {
      // complete second fake task
      fireEvent.click(screen.getByTestId('quick-complete-task'));
    }
    const after = getSabotageRound();
    expect(after.taskProgressUnits).toBe(beforeUnits);
    expect(['action-shield', 'report']).toContain(after.phase);
    // imposter's tasksCompleted should not have increased
    const imp = after.players.find((p) => p.id === impId)!;
    expect(imp.tasksCompleted).toBe(0);
  });

  it('allows imposter to kill a crewmate, shows reported body, and dead cannot vote', () => {
    vi.useFakeTimers();
    const roster = buildDefaultSavedRoster();
    useSessionStore.getState().startSession({
      mode: 'space-sabotage',
      roster,
      packs: [],
      pairs: [],
      sabotageConfig: { votingMode: 'open', discussionSeconds: 120 },
      seed: 'kill-seed',
    });
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Resume Game/i }));

    act(() => {
      const store = useSessionStore.getState();
      const total = getSabotageRound().players.length;
      for (let i = 0; i < total; i++) store.dispatchRound({ type: 'ADVANCE_REVEAL' } as never);
      store.dispatchRound({ type: 'BEGIN_ACTION_PHASE' } as never);
    });

    const impId = getAliveImposterIds()[0];
    const victimId = getAliveCrewmateIds()[0];
    openTurnForActor(impId);
    fireEvent.click(screen.getByTestId(`eliminate-${victimId}`));

    const afterKill = getSabotageRound();
    const victim = afterKill.players.find((p) => p.id === victimId)!;
    expect(victim.isAlive).toBe(false);
    expect(victim.eliminatedRound).toBe(afterKill.roundNumber);
    expect(afterKill.killUsedThisPhase).toBe(true);
    expect(['action-shield', 'report', 'round-over']).toContain(afterKill.phase);

    // finish to report
    if (afterKill.phase !== 'report' && afterKill.phase !== 'round-over') {
      advanceToActionShieldOrPhase('report');
    }
    if (getSabotageRound().phase === 'report') {
      expect(screen.getByTestId('report-screen')).toBeInTheDocument();
      expect(screen.getByText('1 Body Reported!')).toBeInTheDocument();
      expect(screen.getAllByText(/Ghost/).length).toBeGreaterThan(0);

      fireEvent.click(screen.getByTestId('start-sabotage-discussion'));
      fireEvent.click(screen.getByTestId('start-voting-button'));

      // dead victim should NOT have a vote selector
      expect(screen.queryByLabelText(`Vote choice for ${victim.name}`)).not.toBeInTheDocument();
      // alive players should have selectors
      const alive = getSabotageRound().players.filter((p) => p.isAlive);
      for (const p of alive) {
        expect(screen.getByLabelText(`Vote choice for ${p.name}`)).toBeInTheDocument();
      }
    }
  });

  it('crewmate can call emergency meeting and sabotage clears after vote resolution (lights-out halves timer)', () => {
    vi.useFakeTimers();
    const roster = buildDefaultSavedRoster();
    useSessionStore.getState().startSession({
      mode: 'space-sabotage',
      roster,
      packs: [],
      pairs: [],
      sabotageConfig: {
        votingMode: 'open',
        discussionSeconds: 120,
        confirmEjects: false,
        sabotageCooldownPhases: 0,
      },
      seed: 'meeting-seed',
    });
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Resume Game/i }));

    act(() => {
      const store = useSessionStore.getState();
      const total = getSabotageRound().players.length;
      for (let i = 0; i < total; i++) store.dispatchRound({ type: 'ADVANCE_REVEAL' } as never);
      store.dispatchRound({ type: 'BEGIN_ACTION_PHASE' } as never);
    });

    const triggerLightsOut = () => {
      for (let attempt = 0; attempt < 12; attempt++) {
        const r = getSabotageRound();
        if (r.phase !== 'action-shield' && r.phase !== 'action-turn') return false;
        if (r.phase === 'action-shield') {
          if (r.actionQueue.length === 0) return false;
          holdToStartSecretTurn();
        }
        const active = getSabotageRound();
        const actor = active.players.find((p) => p.id === active.currentActorId);
        if (actor?.role === 'imposter' && active.activeSabotage === null) {
          fireEvent.click(screen.getByTestId('sabotage-lights-out'));
          return true;
        }
        dispatchEndTurnEarly();
      }
      return false;
    };

    const advanceToFreshActionPhase = () => {
      for (let guard = 0; guard < 12; guard++) {
        const p = getSabotageRound().phase;
        if (p === 'action-shield') return true;
        if (p === 'report') {
          fireEvent.click(screen.getByTestId('start-sabotage-discussion'));
          fireEvent.click(screen.getByTestId('start-voting-button'));
          const vr = getSabotageRound();
          for (const vid of vr.votingVoterIds) {
            const v = vr.players.find((pp) => pp.id === vid)!;
            fireEvent.change(screen.getByLabelText(`Vote choice for ${v.name}`), { target: { value: 'skip' } });
          }
          fireEvent.click(screen.getByRole('button', { name: /Submit Votes/i }));
          fireEvent.click(screen.getByRole('button', { name: 'Next Action Phase' }));
          return getSabotageRound().phase === 'action-shield';
        }
        if (p === 'action-turn') { dispatchEndTurnEarly(); continue; }
        return false;
      }
      return false;
    };

    // Trigger lights-out, then have a crewmate call an emergency meeting in the SAME phase
    // so lights-out is still active during discussion.
    let meetingCallerId: string | null = null;
    for (let phaseTry = 0; phaseTry < 2 && !meetingCallerId; phaseTry++) {
      expect(triggerLightsOut()).toBe(true);
      expect(getSabotageRound().activeSabotage?.type).toBe('lights-out');

      for (let attempt = 0; attempt < 12 && !meetingCallerId; attempt++) {
        const r = getSabotageRound();
        if (r.phase !== 'action-shield' && r.phase !== 'action-turn') break;
        if (r.phase === 'action-shield') {
          if (r.actionQueue.length === 0) break;
          holdToStartSecretTurn();
        }
        const active = getSabotageRound();
        const actor = active.players.find((p) => p.id === active.currentActorId);
        if (actor && actor.role === 'crewmate' && !actor.emergencyUsed) {
          const btn = screen.queryByTestId('emergency-meeting-button');
          if (btn && !btn.hasAttribute('disabled')) {
            meetingCallerId = actor.id;
            fireEvent.click(btn);
            break;
          }
        }
        dispatchEndTurnEarly();
      }
      if (!meetingCallerId) expect(advanceToFreshActionPhase()).toBe(true);
    }
    expect(meetingCallerId).not.toBeNull();

    const afterMeeting = getSabotageRound();
    expect(afterMeeting.phase).toBe('report');
    const crew = afterMeeting.players.find((p) => p.id === meetingCallerId)!;
    expect(crew.emergencyUsed).toBe(true);
    expect(screen.getByTestId('report-screen')).toBeInTheDocument();
    expect(screen.getByText('Meeting Called — No New Bodies')).toBeInTheDocument();

    // discussion should show halved timer due to lights out
    fireEvent.click(screen.getByTestId('start-sabotage-discussion'));
    expect(screen.getByTestId('discussion-panel')).toBeInTheDocument();
    // 120 / 2 = 60 => 1:00
    expect(screen.getByTestId('timer-value')).toHaveTextContent('1:00');

    // vote skip -> lights out clears after vote resolution (non-reactor clears)
    fireEvent.click(screen.getByTestId('start-voting-button'));
    const voteRound = getSabotageRound();
    for (const voterId of voteRound.votingVoterIds) {
      const voter = voteRound.players.find((p) => p.id === voterId)!;
      fireEvent.change(screen.getByLabelText(`Vote choice for ${voter.name}`), { target: { value: 'skip' } });
    }
    fireEvent.click(screen.getByRole('button', { name: /Submit Votes/i }));
    expect(getSabotageRound().phase).toBe('vote-result');
    fireEvent.click(screen.getByRole('button', { name: 'Next Action Phase' }));

    const afterVote = getSabotageRound();
    expect(afterVote.activeSabotage).toBeNull();
    expect(afterVote.phase).toBe('action-shield');
  });

  it('crewmate can fix comms-scramble and task bar returns from scrambled to percent', () => {
    vi.useFakeTimers();
    const roster = buildDefaultSavedRoster();
    useSessionStore.getState().startSession({
      mode: 'space-sabotage',
      roster,
      packs: [],
      pairs: [],
      sabotageConfig: { votingMode: 'open' },
      seed: 'comms-seed',
    });
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Resume Game/i }));

    act(() => {
      const store = useSessionStore.getState();
      const total = getSabotageRound().players.length;
      for (let i = 0; i < total; i++) store.dispatchRound({ type: 'ADVANCE_REVEAL' } as never);
      store.dispatchRound({ type: 'BEGIN_ACTION_PHASE' } as never);
    });

    const impId = getAliveImposterIds()[0];
    openTurnForActor(impId);
    fireEvent.click(screen.getByTestId('sabotage-comms-scramble'));
    expect(getSabotageRound().activeSabotage?.type).toBe('comms-scramble');
    if (getSabotageRound().phase === 'action-shield') {
      expect(screen.getByTestId('task-bar-scrambled')).toHaveTextContent('📡 SIGNAL SCRAMBLED');
    }

    // crewmate fixes comms
    const fixer = getAliveCrewmateIds().find((id) => getSabotageRound().actionQueue.includes(id));
    expect(fixer).toBeTruthy();
    openTurnForActor(fixer!);
    expect(screen.getByTestId('fix-sabotage-button')).toHaveTextContent('Reboot Comms Array');
    fireEvent.click(screen.getByTestId('fix-sabotage-button'));

    expect(getSabotageRound().activeSabotage).toBeNull();
    if (getSabotageRound().phase === 'action-shield') {
      expect(screen.queryByTestId('task-bar-scrambled')).not.toBeInTheDocument();
      expect(screen.getByTestId('task-bar-percent')).toBeInTheDocument();
    }
  });

  it('supports secret ballot voting and confirms imposter ejection role when confirm ejects is ON', () => {
    vi.useFakeTimers();
    const roster = buildDefaultSavedRoster();
    useSessionStore.getState().startSession({
      mode: 'space-sabotage',
      roster,
      packs: [],
      pairs: [],
      sabotageConfig: { votingMode: 'secret', confirmEjects: true, discussionSeconds: 90 },
      seed: 'secret-ballot-seed',
    });
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Resume Game/i }));

    act(() => {
      const store = useSessionStore.getState();
      const total = getSabotageRound().players.length;
      for (let i = 0; i < total; i++) store.dispatchRound({ type: 'ADVANCE_REVEAL' } as never);
      store.dispatchRound({ type: 'BEGIN_ACTION_PHASE' } as never);
    });

    // skip action phase to report
    advanceToActionShieldOrPhase('report');
    fireEvent.click(screen.getByTestId('start-sabotage-discussion'));
    fireEvent.click(screen.getByTestId('start-voting-button'));

    const round = getSabotageRound();
    const impId = getAliveImposterIds()[0];
    const voters = [...round.votingVoterIds];

    // secret ballot pass-and-play: for each voter hold to open then pick target
    for (let i = 0; i < voters.length; i++) {
      const current = getSabotageRound();
      const voterId = current.votingVoterIds[current.currentVoterIndex];
      const voter = current.players.find((p) => p.id === voterId)!;

      expect(screen.getByTestId('ballot-pass-shield')).toBeInTheDocument();
      expect(within(screen.getByTestId('ballot-pass-shield')).getByText(`Pass to ${voter.name}`)).toBeInTheDocument();

      hold(screen.getByRole('button', { name: 'Hold to cast your secret vote' }), 400);
      expect(screen.getByTestId('secret-ballot-card')).toBeInTheDocument();

      // pick target: imposter for everyone except imposter self
      if (voterId === impId) {
        fireEvent.click(screen.getByRole('button', { name: /Skip Vote/i }));
      } else {
        // find imposter button by name
        const imp = current.players.find((p) => p.id === impId)!;
        fireEvent.click(screen.getByRole('button', { name: new RegExp(imp.name) }));
      }
      fireEvent.click(screen.getByRole('button', { name: /Lock In & Hide Vote/i }));
    }

    expect(getSabotageRound().phase).toBe('vote-result');
    fireEvent.click(screen.getByRole('button', { name: 'Eject Player' }));
    expect(screen.getByTestId('eject-result-screen')).toBeInTheDocument();
    expect(screen.getByText('They were an IMPOSTER!')).toBeInTheDocument();
  });

  it('ends in imposters win on reactor meltdown timer expiry', () => {
    vi.useFakeTimers();
    const roster = buildDefaultSavedRoster();
    useSessionStore.getState().startSession({
      mode: 'space-sabotage',
      roster,
      packs: [],
      pairs: [],
      sabotageConfig: { votingMode: 'open', reactorSeconds: 5 },
      seed: 'reactor-seed',
    });
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Resume Game/i }));

    act(() => {
      const store = useSessionStore.getState();
      const total = getSabotageRound().players.length;
      for (let i = 0; i < total; i++) store.dispatchRound({ type: 'ADVANCE_REVEAL' } as never);
      store.dispatchRound({ type: 'BEGIN_ACTION_PHASE' } as never);
    });

    // imposter triggers reactor
    const impId = getAliveImposterIds()[0];
    openTurnForActor(impId);
    fireEvent.click(screen.getByTestId('sabotage-reactor'));
    const afterSab = getSabotageRound();
    expect(afterSab.activeSabotage?.type).toBe('reactor');
    expect(afterSab.activeSabotage?.endsAt).toBeTypeOf('number');

    // move to action-shield view so ReactorBanner is mounted and ticking
    if (getSabotageRound().phase === 'action-turn') {
      dispatchEndTurnEarly();
    }
    expect(['action-shield', 'report']).toContain(getSabotageRound().phase);

    if (getSabotageRound().phase === 'action-shield') {
      expect(screen.getByTestId('reactor-banner')).toBeInTheDocument();
    }

    // advance past reactor timer; ReactorBanner interval dispatches CHECK_TIMERS every 500ms
    act(() => {
      vi.advanceTimersByTime(6_500);
    });

    const ended = getSabotageRound();
    expect(ended.phase).toBe('round-over');
    expect(ended.outcome?.winner).toBe('imposters');
    expect(ended.outcome?.reasonCode).toBe('reactor-meltdown');
    expect(ended.activeSabotage?.type).toBe('reactor');

    expect(screen.getByTestId('results-view')).toBeInTheDocument();
    expect(screen.getByText('Imposters Win!')).toBeInTheDocument();
  });

  it('crewmates win by completing task bar (task-bar-complete) via a real task', () => {
    vi.useFakeTimers();
    const roster = buildDefaultSavedRoster();
    useSessionStore.getState().startSession({
      mode: 'space-sabotage',
      roster,
      packs: [],
      pairs: [],
      sabotageConfig: { votingMode: 'open', tasksPerTurn: 1 },
      seed: 'taskbar-seed',
    });
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Resume Game/i }));

    act(() => {
      const store = useSessionStore.getState();
      const total = getSabotageRound().players.length;
      for (let i = 0; i < total; i++) store.dispatchRound({ type: 'ADVANCE_REVEAL' } as never);
      store.dispatchRound({ type: 'BEGIN_ACTION_PHASE' } as never);
    });

    // Set task progress to 1 away from goal
    act(() => {
      const round = getSabotageRound();
      useSessionStore.setState((s) => {
        if (!s.session || s.session.round.mode !== 'space-sabotage') return s;
        return {
          session: {
            ...s.session,
            round: {
              ...s.session.round,
              taskProgressUnits: s.session.round.totalTaskGoal - 1,
            },
          },
        };
      });
      expect(getSabotageRound().taskProgressUnits).toBe(round.totalTaskGoal - 1);
    });

    // Have a crewmate complete one real task through UI
    const crewId = getAliveCrewmateIds()[0];
    openTurnForActor(crewId);
    fireEvent.click(screen.getByTestId('choose-tasks-button'));
    expect(screen.getByTestId('minigame-host')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('quick-complete-task'));

    const ended = getSabotageRound();
    expect(ended.phase).toBe('round-over');
    expect(ended.outcome?.winner).toBe('crewmates');
    expect(ended.outcome?.reasonCode).toBe('task-bar-complete');

    expect(screen.getByTestId('results-view')).toBeInTheDocument();
    expect(screen.getByText('Crewmates Win!')).toBeInTheDocument();
  });

  it('next round preserves scores/completedRounds and scoreboard opens from header', () => {
    vi.useFakeTimers();
    const roster = buildDefaultSavedRoster();
    useSessionStore.getState().startSession({
      mode: 'space-sabotage',
      roster,
      packs: [],
      pairs: [],
      sabotageConfig: { votingMode: 'open', confirmEjects: true },
      seed: 'next-round-seed',
    });
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Resume Game/i }));

    // Fast play to a win: reveal, skip to report, vote imposter out
    act(() => {
      const store = useSessionStore.getState();
      const total = getSabotageRound().players.length;
      for (let i = 0; i < total; i++) store.dispatchRound({ type: 'ADVANCE_REVEAL' } as never);
      store.dispatchRound({ type: 'BEGIN_ACTION_PHASE' } as never);
    });
    advanceToActionShieldOrPhase('report');
    fireEvent.click(screen.getByTestId('start-sabotage-discussion'));
    fireEvent.click(screen.getByTestId('start-voting-button'));

    const round = getSabotageRound();
    const impId = getAliveImposterIds()[0];
    for (const voterId of round.votingVoterIds) {
      const voter = round.players.find((p) => p.id === voterId)!;
      fireEvent.change(screen.getByLabelText(`Vote choice for ${voter.name}`), {
        target: { value: voterId === impId ? 'skip' : impId },
      });
    }
    fireEvent.click(screen.getByRole('button', { name: /Submit Votes/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Eject Player' }));
    fireEvent.click(screen.getByTestId('continue-after-ejection'));

    const sessionAfterWin = useSessionStore.getState().session!;
    expect(sessionAfterWin.completedRounds).toBe(1);
    const scoresAfterWin = { ...sessionAfterWin.scores };
    const totalScore = Object.values(scoresAfterWin).reduce((a, b) => a + b, 0);
    expect(totalScore).toBeGreaterThan(0);

    // Scoreboard button should be visible in header
    expect(screen.getByTestId('open-scoreboard-button')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('open-scoreboard-button'));
    expect(screen.getAllByRole('heading', { name: 'Session Scoreboard' }).length).toBeGreaterThan(0);
    // close modal
    fireEvent.click(screen.getByRole('button', { name: 'Close dialog' }));

    // Next round
    fireEvent.click(screen.getByTestId('next-round-button'));
    const afterNext = useSessionStore.getState().session!;
    expect(afterNext.completedRounds).toBe(1); // completed rounds preserved (not incremented until next round ends)
    expect(afterNext.scores).toEqual(scoresAfterWin);
    expect(afterNext.round.phase).toBe('reveal');
    expect(screen.getByTestId('pass-shield')).toBeInTheDocument();
  });
});

describe('MiniGameHost anti-stuck', () => {
  it('auto-completes after 45 seconds', () => {
    vi.useFakeTimers();
    const onComplete = vi.fn();
    render(
      <MiniGameHost
        taskNumber={1}
        totalTasks={2}
        actorName="Alex"
        isFakeTask={false}
        onComplete={onComplete}
      />,
    );

    expect(onComplete).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(44_000);
    });
    expect(onComplete).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(1_000);
    });
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(onComplete).toHaveBeenCalledWith();
  });
});
