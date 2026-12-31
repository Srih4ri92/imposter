import { expect } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import { useSessionStore } from '../store/useSessionStore';
import { useSettingsStore } from '../store/useSettingsStore';
import type { RoundState } from '../engine/types';
import { holdButton } from './helpers';

export function getLiveRound(): RoundState {
  const s = useSessionStore.getState().session;
  if (!s) throw new Error('No active session in store');
  return s.round;
}

export function openVoteViaUI(choiceFor: (voterId: string) => string) {
  const r = getLiveRound();
  if (r.phase !== 'voting') throw new Error(`Expected voting phase, got ${r.phase}`);
  const voterIds = r.votingVoterIds.slice(r.currentVoterIndex);
  for (const vid of voterIds) {
    const voter = r.players.find((p) => p.id === vid)!;
    const select = screen.getByLabelText(`Vote choice for ${voter.name}`) as HTMLSelectElement;
    const target = choiceFor(vid);
    const values = Array.from(select.options).map((o) => o.value);
    if (!values.includes(target)) {
      throw new Error(
        `Target ${target} is not an allowed option for voter ${voter.name} (${vid}). Options: ${values.join(', ')}`,
      );
    }
    fireEvent.change(select, { target: { value: target } });
  }
  fireEvent.click(screen.getByRole('button', { name: /Submit Votes/ }));
}

export function secretVoteSequenceViaUI(choiceFor: (voterId: string) => string) {
  let guard = 0;
  while (getLiveRound().phase === 'voting') {
    if (guard++ > 64) throw new Error('Secret ballot did not finish after 64 casts');
    const r = getLiveRound();
    const vid = r.votingVoterIds[r.currentVoterIndex];
    const voter = r.players.find((p) => p.id === vid)!;

    expect(screen.getByTestId('ballot-pass-shield')).toHaveTextContent(`Pass to ${voter.name}`);
    holdButton(screen.getByRole('button', { name: 'Hold to cast your secret vote' }), 400);

    const card = screen.getByTestId('secret-ballot-card');
    const target = choiceFor(vid);
    const buttons = within(card)
      .getAllByRole('button')
      .filter((b) => b.getAttribute('aria-pressed') !== null);

    let chosen: HTMLElement | undefined;
    if (target === 'skip') {
      chosen = buttons.find((b) => b.textContent?.includes('Skip Vote'));
    } else {
      const tp = r.players.find((p) => p.id === target)!;
      chosen = buttons.find((b) =>
        Array.from(b.querySelectorAll('span')).some((s) => s.textContent === tp.name),
      );
    }
    if (!chosen) throw new Error(`Candidate button for target ${target} not found for voter ${voter.name}`);
    fireEvent.click(chosen);
    expect(chosen).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(within(card).getByRole('button', { name: /Lock In & Hide Vote/ }));
    expect(screen.queryByTestId('secret-ballot-card')).toBeNull();
  }
}

export function voteViaUI(choiceFor: (voterId: string) => string) {
  const r = getLiveRound();
  if (r.phase !== 'voting') throw new Error(`Expected voting phase, got ${r.phase}`);
  if (r.config.votingMode === 'open') openVoteViaUI(choiceFor);
  else secretVoteSequenceViaUI(choiceFor);
}

export function skipToDiscussionAndStartVoting() {
  if (getLiveRound().phase === 'clues' || getLiveRound().phase === 'describe') {
    fireEvent.click(screen.getByRole('button', { name: 'Skip to Vote' }));
  }
  expect(getLiveRound().phase).toBe('discussion');
  expect(screen.getByTestId('discussion-panel')).toBeInTheDocument();
  fireEvent.click(screen.getByTestId('start-voting-button'));
  expect(getLiveRound().phase).toBe('voting');
}

/**
 * Clicks through every speaker in TurnOrderTracker via UI buttons and verifies the
 * current speaker name and final transition into Discussion.
 */
export function clickThroughAllSpeakers() {
  let guard = 0;
  while (getLiveRound().phase === 'clues' || getLiveRound().phase === 'describe') {
    if (guard++ > 40) throw new Error('Speaker tracker did not finish');
    const r = getLiveRound();
    if (!('turnOrder' in r)) throw new Error('Round has no turnOrder');
    const speakerId = r.turnOrder[r.currentSpeakerIndex];
    const speaker = r.players.find((p) => p.id === speakerId)!;
    expect(screen.getByRole('heading', { name: speaker.name })).toBeInTheDocument();
    const isLast = r.currentSpeakerIndex >= r.turnOrder.length - 1;
    fireEvent.click(
      screen.getByRole('button', { name: isLast ? /Finish — Go to Discussion/ : /Next Speaker/ }),
    );
  }
  expect(getLiveRound().phase).toBe('discussion');
}

/**
 * Reveals every remaining player via HoldToRevealCard UI, asserting privacy shield between turns,
 * then clicks the begin-play button.
 */
export function revealAllRemainingViaUI(onReveal?: (round: RoundState) => void) {
  let guard = 0;
  while (getLiveRound().phase === 'reveal') {
    if (guard++ > 40) throw new Error('Reveal phase did not finish');
    const r = getLiveRound();
    if (r.revealIndex >= r.players.length) break;

    expect(screen.getByTestId('pass-shield')).toBeInTheDocument();
    expect(screen.queryByTestId('imposter-card')).toBeNull();
    expect(screen.queryByTestId('civilian-word-card')).toBeNull();
    expect(screen.queryByTestId('undercover-word-card')).toBeNull();
    expect(screen.queryByTestId('sabotage-imposter-card')).toBeNull();
    expect(screen.queryByTestId('crewmate-card')).toBeNull();

    const holdMs = Math.round(useSettingsStore.getState().holdSeconds * 1000);
    holdButton(screen.getByRole('button', { name: 'Press & hold to reveal' }), holdMs);
    expect(screen.getByTestId('secret-reveal-card')).toBeInTheDocument();
    onReveal?.(getLiveRound());

    const idxAfter = getLiveRound().revealIndex;
    const total = getLiveRound().players.length;
    fireEvent.click(
      screen.getByRole('button', {
        name: idxAfter === total - 1 ? 'Got it — Hide & Finish Reveals' : 'Got it — Hide & Pass',
      }),
    );
    expect(screen.queryByTestId('secret-reveal-card')).toBeNull();
    const after = getLiveRound();
    if (after.phase === 'reveal' && after.revealIndex < after.players.length) {
      expect(screen.getByTestId('pass-shield')).toBeInTheDocument();
    }
  }

  expect(screen.getByTestId('all-revealed-screen')).toBeInTheDocument();
  fireEvent.click(screen.getByTestId('begin-play-button'));
}
