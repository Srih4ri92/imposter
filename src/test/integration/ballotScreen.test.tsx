import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { BallotScreen } from '../../components/BallotScreen';
import type { SessionPlayer, VotingMode } from '../../engine/types';
import type { Vote } from '../../engine/voting';
import { holdButton, makeSessionPlayer } from '../helpers';

const players: SessionPlayer[] = [
  makeSessionPlayer({ id: 'p1', name: 'Alex', avatar: '🦊' }),
  makeSessionPlayer({ id: 'p2', name: 'Sam', avatar: '🐼' }),
  makeSessionPlayer({ id: 'p3', name: 'Maya', avatar: '🦄' }),
  makeSessionPlayer({ id: 'p4', name: 'Leo', avatar: '🐸' }),
];

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

function renderBallot(overrides: Partial<React.ComponentProps<typeof BallotScreen>> = {}) {
  const onCastVote = vi.fn();
  const onSubmitVotes = vi.fn<(votes: Vote[]) => void>();
  const onChangeVotingMode = vi.fn<(mode: VotingMode) => void>();
  const props: React.ComponentProps<typeof BallotScreen> = {
    players,
    aliveIds: ['p1', 'p2', 'p3', 'p4'],
    votingVoterIds: ['p1', 'p2', 'p3', 'p4'],
    currentVoterIndex: 0,
    revoteCandidateIds: null,
    isRevote: false,
    votingMode: 'secret',
    accent: '#A855F7',
    onCastVote,
    onSubmitVotes,
    onChangeVotingMode,
    ...overrides,
  };
  const utils = render(<BallotScreen {...props} />);
  return { ...utils, props, onCastVote, onSubmitVotes, onChangeVotingMode };
}

function candidateButtons(card: HTMLElement): HTMLButtonElement[] {
  return within(card)
    .getAllByRole('button')
    .filter((b) => b.getAttribute('aria-pressed') !== null) as HTMLButtonElement[];
}

describe('BallotScreen secret ballot privacy', () => {
  it('opens behind pass shield, shows only current voter ballot, hides prior votes, locks in choice', () => {
    const { onCastVote, rerender, props } = renderBallot();

    const shield = screen.getByTestId('ballot-pass-shield');
    expect(shield).toHaveTextContent('Secret Ballot · Ballot 1 of 4');
    expect(shield).toHaveTextContent('Pass to Alex');
    expect(screen.queryByTestId('secret-ballot-card')).toBeNull();
    // Candidates for p1 must not be selectable on shield
    expect(screen.queryByRole('button', { name: /Skip Vote \(No Elimination\)/ })).toBeNull();

    // Hold for 399ms should NOT open; full 400ms opens
    const holdBtn = within(shield).getByRole('button', { name: 'Hold to cast your secret vote' });
    fireEvent.pointerDown(holdBtn, { button: 0 });
    vi.advanceTimersByTime(399);
    fireEvent.pointerUp(holdBtn, { button: 0 });
    expect(screen.queryByTestId('secret-ballot-card')).toBeNull();

    holdButton(holdBtn, 400);
    const card = screen.getByTestId('secret-ballot-card');
    expect(within(card).getByText(/Alex, who do you vote for\?/)).toBeInTheDocument();

    const lockBtn = within(card).getByRole('button', { name: /Lock In & Hide Vote/ });
    expect(lockBtn).toBeDisabled();

    const candidates = candidateButtons(card);
    // 3 other alive players + Skip = 4 buttons, never self (Alex)
    expect(candidates).toHaveLength(4);
    expect(candidates.some((b) => b.textContent?.includes('Alex'))).toBe(false);

    const samBtn = candidates.find((b) => b.textContent?.includes('Sam')) as HTMLButtonElement;
    expect(samBtn).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(samBtn);
    expect(samBtn).toHaveAttribute('aria-pressed', 'true');
    expect(lockBtn).toBeEnabled();

    fireEvent.click(lockBtn);
    expect(onCastVote).toHaveBeenCalledTimes(1);
    expect(onCastVote).toHaveBeenCalledWith('p1', 'p2');
    // Immediately hides ballot back to shield
    expect(screen.queryByTestId('secret-ballot-card')).toBeNull();
    expect(screen.getByTestId('ballot-pass-shield')).toBeInTheDocument();

    // Next voter's ballot: nothing preselected, nothing about p1's vote visible
    rerender(<BallotScreen {...props} currentVoterIndex={1} />);
    expect(screen.getByTestId('ballot-pass-shield')).toHaveTextContent('Pass to Sam');
    holdButton(screen.getByRole('button', { name: 'Hold to cast your secret vote' }), 400);
    const card2 = screen.getByTestId('secret-ballot-card');
    expect(within(card2).getByText(/Sam, who do you vote for\?/)).toBeInTheDocument();
    for (const b of candidateButtons(card2)) {
      expect(b).toHaveAttribute('aria-pressed', 'false');
    }
    // No vote tally or prior target highlighted for the next voter
    expect(within(card2).queryByText(/received the most votes/)).toBeNull();
    expect(screen.queryByTestId('vote-result-panel')).toBeNull();
  });

  it('supports Skip vote and excludes dead players from candidates', () => {
    const { onCastVote } = renderBallot({
      aliveIds: ['p1', 'p2', 'p4'], // Maya (p3) is dead
    });
    holdButton(screen.getByRole('button', { name: 'Hold to cast your secret vote' }), 400);
    const card = screen.getByTestId('secret-ballot-card');
    const candidates = candidateButtons(card);
    // Sam (p2), Leo (p4) + Skip = 3; no Alex (self), no Maya (dead)
    expect(candidates).toHaveLength(3);
    expect(candidates.some((b) => b.textContent?.includes('Maya'))).toBe(false);
    expect(candidates.some((b) => b.textContent?.includes('Alex'))).toBe(false);

    const skipBtn = candidates.find((b) => b.textContent?.includes('Skip Vote')) as HTMLButtonElement;
    fireEvent.click(skipBtn);
    expect(skipBtn).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(within(card).getByRole('button', { name: /Lock In & Hide Vote/ }));
    expect(onCastVote).toHaveBeenCalledWith('p1', 'skip');
  });

  it('enforces revote candidate restrictions in secret ballot while allowing Skip', () => {
    const { onCastVote } = renderBallot({
      isRevote: true,
      revoteCandidateIds: ['p2', 'p3'],
    });
    holdButton(screen.getByRole('button', { name: 'Hold to cast your secret vote' }), 400);
    const card = screen.getByTestId('secret-ballot-card');
    expect(card.textContent).toContain('Revote');
    const candidates = candidateButtons(card);
    // Only p2 (Sam) and p3 (Maya) plus Skip; Leo (p4) excluded
    expect(candidates).toHaveLength(3);
    expect(candidates.some((b) => b.textContent?.includes('Leo'))).toBe(false);

    // Only Sam (p2) and Maya (p3) are offered even when Sam (p2) is the voter
    expect(candidates.some((b) => b.textContent?.includes('Sam'))).toBe(true);
    expect(candidates.some((b) => b.textContent?.includes('Maya'))).toBe(true);
    expect(onCastVote).not.toHaveBeenCalled();
  });

  it('restricts candidates for a tied voter in revote to other tied candidates + skip', () => {
    // currentVoterIndex 1 -> voter p2 (Sam), who is themselves a tied candidate
    renderBallot({
      currentVoterIndex: 1,
      isRevote: true,
      revoteCandidateIds: ['p2', 'p3'],
    });
    holdButton(screen.getByRole('button', { name: 'Hold to cast your secret vote' }), 400);
    const candidates = candidateButtons(screen.getByTestId('secret-ballot-card'));
    // Only Maya (p3) + Skip = 2 (Sam self excluded, Leo not in revote list)
    expect(candidates).toHaveLength(2);
    expect(candidates.some((b) => b.textContent?.includes('Maya'))).toBe(true);
    expect(candidates.some((b) => b.textContent?.includes('Sam'))).toBe(false);
    expect(candidates.some((b) => b.textContent?.includes('Leo'))).toBe(false);
  });

  it('allows switching from secret ballot to open group vote', () => {
    const { onChangeVotingMode } = renderBallot();
    fireEvent.click(screen.getByRole('button', { name: 'Switch to Open Group Vote instead' }));
    expect(onChangeVotingMode).toHaveBeenCalledWith('open');
  });
});

describe('BallotScreen open group vote', () => {
  it('lists remaining living voters with selects, defaults to skip, submits all choices together', () => {
    const { onSubmitVotes, onChangeVotingMode } = renderBallot({ votingMode: 'open' });

    expect(screen.getByText('Open Group Vote')).toBeInTheDocument();
    expect(screen.queryByTestId('ballot-pass-shield')).toBeNull();

    const alexSelect = screen.getByLabelText('Vote choice for Alex') as HTMLSelectElement;
    const samSelect = screen.getByLabelText('Vote choice for Sam') as HTMLSelectElement;
    const mayaSelect = screen.getByLabelText('Vote choice for Maya') as HTMLSelectElement;
    expect(alexSelect.value).toBe('skip');
    expect(samSelect.value).toBe('skip');

    // Self is not an option in Alex's select
    const alexOptionValues = Array.from(alexSelect.options).map((o) => o.value);
    expect(alexOptionValues).toContain('skip');
    expect(alexOptionValues).not.toContain('p1');
    expect(alexOptionValues).toContain('p2');

    fireEvent.change(samSelect, { target: { value: 'p3' } });
    fireEvent.change(mayaSelect, { target: { value: 'p2' } });
    fireEvent.click(screen.getByRole('button', { name: /Submit Votes/ }));

    expect(onSubmitVotes).toHaveBeenCalledTimes(1);
    expect(onSubmitVotes).toHaveBeenCalledWith([
      { voterId: 'p1', targetId: 'skip' },
      { voterId: 'p2', targetId: 'p3' },
      { voterId: 'p3', targetId: 'p2' },
      { voterId: 'p4', targetId: 'skip' },
    ]);

    fireEvent.click(screen.getByRole('button', { name: 'Use Secret Ballot' }));
    expect(onChangeVotingMode).toHaveBeenCalledWith('secret');
  });

  it('only renders remaining voters from currentVoterIndex onward', () => {
    renderBallot({ votingMode: 'open', currentVoterIndex: 2 });
    expect(screen.queryByLabelText('Vote choice for Alex')).toBeNull();
    expect(screen.queryByLabelText('Vote choice for Sam')).toBeNull();
    expect(screen.getByLabelText('Vote choice for Maya')).toBeInTheDocument();
    expect(screen.getByLabelText('Vote choice for Leo')).toBeInTheDocument();
  });

  it('shows revote notice and lights-out notice in open vote mode', () => {
    renderBallot({
      votingMode: 'open',
      isRevote: true,
      revoteCandidateIds: ['p2', 'p3'],
      lightsOut: true,
    });
    expect(screen.getByText(/Revote round — only tied candidates/)).toBeInTheDocument();
    expect(screen.getByText(/Lights Out is active/)).toBeInTheDocument();
  });
});
