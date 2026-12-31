import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { App } from '../../App';
import { useSessionStore } from '../../store/useSessionStore';
import { computeRoundScores } from '../../engine/scoring';
import { BUILT_IN_PAIRS } from '../../data/pairs';
import type { WordPair } from '../../engine/types';
import { makeRoster, narrowUC } from '../helpers';
import { holdButton } from '../helpers';
import {
  clickThroughAllSpeakers,
  getLiveRound,
  revealAllRemainingViaUI,
  skipToDiscussionAndStartVoting,
  voteViaUI,
} from '../flowHelpers';

const CIV_WORD = 'Espresso';
const UC_WORD = 'Cappuccino';
const FIXED_PAIR: WordPair = {
  id: 'pair-test-coffee',
  category: 'Test Drinks',
  difficulty: 'medium',
  civilianWord: CIV_WORD,
  undercoverWord: UC_WORD,
};

function startUCViaUI(opts?: {
  players?: number;
  votingMode?: 'secret' | 'open';
  lastGuess?: boolean;
  knowEachOther?: boolean;
  tieRuleLabel?: string;
  undercoverCount?: number;
}) {
  const count = opts?.players ?? 4;
  useSessionStore.setState({ session: null, savedRoster: makeRoster(count) });
  render(<App />);
  fireEvent.click(screen.getByTestId('play-undercover'));

  if (opts?.votingMode) {
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Voting Style' })).getByRole('button', {
        name: opts.votingMode === 'open' ? 'Open Group Vote' : 'Secret Ballot',
      }),
    );
  }
  if (opts?.lastGuess !== undefined) {
    const sw = screen.getByRole('switch', { name: 'Undercover Last Guess' });
    if ((sw.getAttribute('aria-checked') === 'true') !== opts.lastGuess) fireEvent.click(sw);
  }
  if (opts?.knowEachOther !== undefined) {
    const sw = screen.getByRole('switch', { name: 'Imposters Know Each Other' });
    if ((sw.getAttribute('aria-checked') === 'true') !== opts.knowEachOther) fireEvent.click(sw);
  }
  if (opts?.tieRuleLabel) {
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Tie Rule' })).getByRole('button', {
        name: opts.tieRuleLabel,
      }),
    );
  }
  if (opts?.undercoverCount && opts.undercoverCount > 1) {
    const inc = screen.getByRole('button', { name: 'Undercover Agents increase' });
    for (let i = 1; i < opts.undercoverCount; i++) fireEvent.click(inc);
  }

  fireEvent.click(screen.getByTestId('start-game-button'));
  expect(getLiveRound().mode).toBe('undercover');
  expect(getLiveRound().phase).toBe('reveal');
}

beforeEach(() => {
  vi.useFakeTimers();
  useSessionStore.setState({ session: null, savedRoster: makeRoster(4) });
});

describe('Undercover full pass-and-play flow', () => {
  it('Reveal is strictly word-only for EVERY player (no role label, no partner names even with Imposters Know Each Other ON), and words vanish when hidden', () => {
    startUCViaUI({ players: 4, knowEachOther: true });
    const r0 = narrowUC(getLiveRound());
    // Undercover config never even carries impostersKnowEachOther — words only by construction
    expect('impostersKnowEachOther' in r0.config).toBe(false);

    const ucId = r0.undercoverIds[0];

    // Words are hidden behind shield initially
    expect(document.body.textContent).not.toContain(r0.civilianWord);
    expect(document.body.textContent).not.toContain(r0.undercoverWord);

    revealAllRemainingViaUI((round) => {
      const uc = narrowUC(round);
      const p = uc.players[uc.revealIndex];
      const card = screen.getByTestId('undercover-word-card');
      expect(p.assignedWord).toBe(p.id === ucId ? uc.undercoverWord : uc.civilianWord);
      expect(card).toHaveTextContent(p.assignedWord!);

      // Strip the word itself; nothing role-revealing or partner-revealing remains
      const stripped = card.textContent!.split(p.assignedWord!).join('');
      expect(stripped).not.toMatch(/undercover|imposter|fellow|partner|role/i);
      expect(stripped).not.toContain('Civilian');

      // Never shows other players' names on the secret card
      for (const other of uc.players) {
        if (other.id !== p.id) expect(card.textContent).not.toContain(other.name);
      }

      if (p.id === ucId) {
        expect(p.assignedWord).toBe(uc.undercoverWord);
        expect(p.role).toBe('undercover');
      } else {
        expect(p.assignedWord).toBe(uc.civilianWord);
      }
    });

    expect(getLiveRound().phase).toBe('describe');
    expect(screen.getByText('Describe Round 1')).toBeInTheDocument();
    expect(screen.getByText('Describe YOUR word out loud — never say the word itself!')).toBeInTheDocument();

    clickThroughAllSpeakers();
    expect(getLiveRound().phase).toBe('discussion');
    expect(screen.getByTestId('discussion-panel')).toBeInTheDocument();
  });

  it('Pair category None alert blocks start; Pair Difficulty Tricky draws a tricky pair', () => {
    useSessionStore.setState({ session: null, savedRoster: makeRoster(4) });
    render(<App />);
    fireEvent.click(screen.getByTestId('play-undercover'));

    const catHeading = screen.getByRole('heading', { name: 'Word Pair Categories' });
    const catCard = catHeading.closest('.surface') as HTMLElement;
    fireEvent.click(within(catCard).getByRole('button', { name: 'None' }));

    expect(screen.getByText('No pairs match your selected categories/difficulty.')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('start-game-button'));
    expect(useSessionStore.getState().session).toBeNull();
    expect(screen.getAllByRole('alert').length).toBeGreaterThanOrEqual(1);

    // Category header "All" is the first All button in the card (second is Pair Difficulty's "All" option)
    fireEvent.click(within(catCard).getAllByRole('button', { name: 'All' })[0]);
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Pair Difficulty' })).getByRole('button', { name: 'Tricky' }),
    );
    expect(screen.queryByText('No pairs match your selected categories/difficulty.')).toBeNull();

    fireEvent.click(screen.getByTestId('start-game-button'));
    const s = useSessionStore.getState().session!;
    const r = narrowUC(s.round);
    expect(s.pairDifficulty).toBe('tricky');
    expect(r.config.difficultyFilter).toBe('tricky');
    expect(BUILT_IN_PAIRS.find((p) => p.id === r.pairId)?.difficulty).toBe('tricky');
  });

  it('Eliminating civilians then catching Undercover: elimination reveal shows only their word; wrong last guess -> Civilians Win with living-civilian scoring', () => {
    // Use fixed pair via store start + App resume so we know exact words CIV_WORD / UC_WORD
    useSessionStore.getState().startSession({
      mode: 'undercover',
      roster: makeRoster(5),
      packs: [],
      pairs: [FIXED_PAIR],
      undercoverConfig: { votingMode: 'open', lastGuessEnabled: true },
      seed: 'uc-fixed-1',
    });
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Resume Game/ }));
    revealAllRemainingViaUI();

    const r0 = narrowUC(getLiveRound());
    expect(r0.civilianWord).toBe(CIV_WORD);
    expect(r0.undercoverWord).toBe(UC_WORD);
    const ucId = r0.undercoverIds[0];
    const civ1 = r0.players.find((p) => p.role === 'civilian')!;

    // Vote 1: eliminate a civilian (4 others vote civ1, civ1 votes skip)
    skipToDiscussionAndStartVoting();
    voteViaUI((v) => (v === civ1.id ? 'skip' : civ1.id));
    fireEvent.click(screen.getByRole('button', { name: /Reveal Their Word/ }));

    const elim1 = screen.getByTestId('elimination-reveal');
    expect(elim1).toHaveTextContent(`${civ1.name} is voted out`);
    expect(elim1).toHaveTextContent(CIV_WORD);
    expect(elim1.textContent).not.toContain(UC_WORD);
    fireEvent.click(screen.getByTestId('continue-after-elimination'));

    // 1 UC vs 3 Civs -> continue describing, eliminated civ removed from turnOrder
    expect(getLiveRound().phase).toBe('describe');
    expect(screen.getByText('Describe Round 2')).toBeInTheDocument();
    expect(narrowUC(getLiveRound()).turnOrder).not.toContain(civ1.id);

    // Vote 2: eliminate UC
    skipToDiscussionAndStartVoting();
    voteViaUI((v) => (v === ucId ? 'skip' : ucId));
    fireEvent.click(screen.getByRole('button', { name: /Reveal Their Word/ }));
    expect(screen.getByTestId('elimination-reveal')).toHaveTextContent(UC_WORD);
    fireEvent.click(screen.getByTestId('continue-after-elimination'));

    // Last guess phase: UC name shown on pass button, civilian word absent from DOM
    expect(getLiveRound().phase).toBe('last-guess');
    expect(screen.getByText('Undercover Last Guess!')).toBeInTheDocument();
    expect(document.body.textContent).not.toContain(CIV_WORD);

    const ucName = narrowUC(getLiveRound()).players.find((p) => p.id === ucId)!.name;
    holdButton(screen.getByRole('button', { name: `Pass to ${ucName} — hold to enter` }), 700);
    expect(document.body.textContent).not.toContain(CIV_WORD);

    fireEvent.change(screen.getByLabelText('Final guess input'), { target: { value: 'zzzzqqqq' } });
    fireEvent.click(screen.getByTestId('submit-final-guess'));

    const s = useSessionStore.getState().session!;
    const rOver = narrowUC(s.round);
    expect(rOver.phase).toBe('round-over');
    expect(rOver.outcome?.winner).toBe('civilians');
    expect(rOver.outcome?.reasonCode).toBe('undercover-caught');
    expect(s.lastRoundPoints[ucId]).toBe(0);
    expect(s.lastRoundPoints[civ1.id]).toBe(0); // dead civilian earns nothing on UC win/loss check
    for (const p of rOver.players) {
      if (p.role === 'civilian' && p.isAlive) expect(s.lastRoundPoints[p.id]).toBe(3); // 2 + 1 vote bonus
    }
    expect(s.lastRoundPoints).toEqual(computeRoundScores(rOver));

    expect(screen.getByRole('heading', { name: 'Civilians Win!' })).toBeInTheDocument();
    expect(screen.getByTestId('results-view')).toHaveTextContent(CIV_WORD);
    expect(screen.getByTestId('results-view')).toHaveTextContent(UC_WORD);
  });

  it('Last Undercover last-guess CORRECT steals the win (5 pts to guesser, 4 to fellow UC with 2 UCs)', () => {
    useSessionStore.getState().startSession({
      mode: 'undercover',
      roster: makeRoster(5),
      packs: [],
      pairs: [FIXED_PAIR],
      undercoverConfig: { votingMode: 'open', undercoverCount: 2, lastGuessEnabled: true },
      seed: 'uc-steal-seed',
    });
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Resume Game/ }));
    revealAllRemainingViaUI();

    const r0 = narrowUC(getLiveRound());
    expect(r0.undercoverIds).toHaveLength(2);
    const [uc1, uc2] = r0.undercoverIds;

    // Eliminate UC #1
    skipToDiscussionAndStartVoting();
    voteViaUI((v) => (v === uc1 ? 'skip' : uc1));
    fireEvent.click(screen.getByRole('button', { name: /Reveal Their Word/ }));
    fireEvent.click(screen.getByTestId('continue-after-elimination'));
    expect(getLiveRound().phase).toBe('describe'); // 1 UC still alive vs 3 civs

    // Eliminate UC #2 -> last UC caught -> last-guess
    skipToDiscussionAndStartVoting();
    voteViaUI((v) => (v === uc2 ? 'skip' : uc2));
    fireEvent.click(screen.getByRole('button', { name: /Reveal Their Word/ }));
    fireEvent.click(screen.getByTestId('continue-after-elimination'));
    expect(getLiveRound().phase).toBe('last-guess');

    const uc2Name = narrowUC(getLiveRound()).players.find((p) => p.id === uc2)!.name;
    holdButton(screen.getByRole('button', { name: `Pass to ${uc2Name} — hold to enter` }), 700);
    fireEvent.change(screen.getByLabelText('Final guess input'), {
      target: { value: CIV_WORD.toUpperCase() }, // case-insensitive exact match
    });
    fireEvent.click(screen.getByTestId('submit-final-guess'));

    const s = useSessionStore.getState().session!;
    const rOver = narrowUC(s.round);
    expect(rOver.phase).toBe('round-over');
    expect(rOver.outcome?.winner).toBe('undercover');
    expect(rOver.outcome?.reasonCode).toBe('undercover-last-guess-correct');
    expect(s.lastRoundPoints[uc2]).toBe(5);
    expect(s.lastRoundPoints[uc1]).toBe(4);
    expect(screen.getByRole('heading', { name: 'Undercover Wins!' })).toBeInTheDocument();
    expect(screen.getByText(/stole the game!/)).toBeInTheDocument();
  });

  it('Undercover Last Guess OFF goes straight from elimination-reveal Continue to Civilians Win (undercover-caught)', () => {
    startUCViaUI({ players: 4, votingMode: 'open', lastGuess: false });
    expect(screen.queryByRole('switch', { name: 'Undercover Last Guess' })).toBeNull(); // already in game
    revealAllRemainingViaUI();

    const ucId = narrowUC(getLiveRound()).undercoverIds[0];
    skipToDiscussionAndStartVoting();
    voteViaUI((v) => (v === ucId ? 'skip' : ucId));
    fireEvent.click(screen.getByRole('button', { name: /Reveal Their Word/ }));
    fireEvent.click(screen.getByTestId('continue-after-elimination'));

    const r = narrowUC(getLiveRound());
    expect(r.phase).toBe('round-over');
    expect(r.outcome?.winner).toBe('civilians');
    expect(r.outcome?.reasonCode).toBe('undercover-caught');
    expect(screen.getByRole('heading', { name: 'Civilians Win!' })).toBeInTheDocument();
  });

  it('Undercover parity (1 UC vs 1 remaining civilian) ends round immediately on Continue with Undercover Wins (+4)', () => {
    startUCViaUI({ players: 5, votingMode: 'open', undercoverCount: 1 });
    revealAllRemainingViaUI();

    for (let roundIdx = 0; roundIdx < 3; roundIdx++) {
      const r = narrowUC(getLiveRound());
      const civTarget = r.players.find((p) => p.role === 'civilian' && p.isAlive)!;
      skipToDiscussionAndStartVoting();
      voteViaUI((v) => (v === civTarget.id ? 'skip' : civTarget.id));
      fireEvent.click(screen.getByRole('button', { name: /Reveal Their Word/ }));
      fireEvent.click(screen.getByTestId('continue-after-elimination'));
      if (roundIdx < 2) {
        expect(getLiveRound().phase).toBe('describe');
      }
    }

    const s = useSessionStore.getState().session!;
    const rOver = narrowUC(s.round);
    expect(rOver.phase).toBe('round-over');
    expect(rOver.outcome?.winner).toBe('undercover');
    expect(rOver.outcome?.reasonCode).toBe('undercover-parity');
    expect(s.lastRoundPoints[rOver.undercoverIds[0]]).toBe(4);
    expect(screen.getByRole('heading', { name: 'Undercover Wins!' })).toBeInTheDocument();
  });

  it('Tie Rule No Elimination -> tied ballot produces no elimination and advances Describe Round', () => {
    startUCViaUI({ players: 4, votingMode: 'open', tieRuleLabel: 'No Elimination' });
    revealAllRemainingViaUI();
    skipToDiscussionAndStartVoting();

    const r0 = narrowUC(getLiveRound());
    const [A, B, C] = r0.players;
    // A gets 2 (from B, C) and B gets 2 (from A, players[3]) — zero self votes
    voteViaUI((voterId) => {
      if (voterId === A.id) return B.id;
      if (voterId === B.id) return A.id;
      if (voterId === C.id) return A.id;
      return B.id;
    });

    expect(getLiveRound().phase).toBe('vote-result');
    expect(screen.getByTestId('vote-result-panel')).toHaveTextContent('Still tied — no elimination!');
    fireEvent.click(screen.getByRole('button', { name: /Next Describe Round/ }));
    expect(getLiveRound().phase).toBe('describe');
    expect(narrowUC(getLiveRound()).players.every((p) => p.isAlive)).toBe(true);
  });
});
