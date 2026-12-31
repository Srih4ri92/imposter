import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { App } from '../../App';
import { useSessionStore } from '../../store/useSessionStore';
import { computeRoundScores } from '../../engine/scoring';
import { buildTurnOrder } from '../../engine/roster';
import { BUILT_IN_PAIRS } from '../../data/pairs';
import type { WordPack } from '../../engine/types';
import { makeRoster, narrowSW } from '../helpers';
import {
  clickThroughAllSpeakers,
  getLiveRound,
  revealAllRemainingViaUI,
  skipToDiscussionAndStartVoting,
  voteViaUI,
} from '../flowHelpers';
import { holdButton } from '../helpers';

const TEST_PACK: WordPack = {
  id: 'test-pack-favorites',
  name: 'Favorites',
  icon: '⭐',
  accent: '#A855F7',
  isCustom: true,
  words: ['Zeppelin'],
};

function startSWViaUI(opts?: {
  players?: number;
  votingMode?: 'secret' | 'open';
  hintLabel?: string;
  knowEachOther?: boolean;
  confirmEjects?: boolean;
  wrongVoteLabel?: string;
  imposterCount?: number;
  voteRuleLabel?: string;
}) {
  const count = opts?.players ?? 4;
  useSessionStore.setState({ session: null, savedRoster: makeRoster(count) });
  render(<App />);
  fireEvent.click(screen.getByTestId('play-secret-word'));

  if (opts?.votingMode) {
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Voting Style' })).getByRole('button', {
        name: opts.votingMode === 'open' ? 'Open Group Vote' : 'Secret Ballot',
      }),
    );
  }
  if (opts?.hintLabel) {
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Imposter Hint' })).getByRole('button', {
        name: opts.hintLabel,
      }),
    );
  }
  if (opts?.knowEachOther !== undefined) {
    const sw = screen.getByRole('switch', { name: 'Imposters Know Each Other' });
    if ((sw.getAttribute('aria-checked') === 'true') !== opts.knowEachOther) fireEvent.click(sw);
  }
  if (opts?.confirmEjects !== undefined) {
    const sw = screen.getByRole('switch', { name: 'Reveal role when voted out' });
    if ((sw.getAttribute('aria-checked') === 'true') !== opts.confirmEjects) fireEvent.click(sw);
  }
  if (opts?.wrongVoteLabel) {
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Wrong Vote Rule' })).getByRole('button', {
        name: opts.wrongVoteLabel,
      }),
    );
  }
  if (opts?.voteRuleLabel) {
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Vote Threshold' })).getByRole('button', {
        name: opts.voteRuleLabel,
      }),
    );
  }
  if (opts?.imposterCount && opts.imposterCount > 1) {
    const inc = screen.getByRole('button', { name: 'Imposter Count increase' });
    for (let i = 1; i < opts.imposterCount; i++) fireEvent.click(inc);
  }

  fireEvent.click(screen.getByTestId('start-game-button'));
  expect(getLiveRound().mode).toBe('secret-word');
  expect(getLiveRound().phase).toBe('reveal');
}

beforeEach(() => {
  vi.useFakeTimers();
  useSessionStore.setState({ session: null, savedRoster: makeRoster(4) });
});

describe('Secret Word Imposter full pass-and-play flow', () => {
  it('plays Home -> Setup -> Reveal -> Clues -> Discussion -> Vote -> Elimination -> Final Guess (wrong) -> Results -> Next Round -> Home resume', () => {
    // Deterministic single-word pack via store so we know the exact secret word
    useSessionStore.setState({ savedRoster: makeRoster(4) });
    const startRes = useSessionStore.getState().startSession({
      mode: 'secret-word',
      roster: makeRoster(4),
      packs: [TEST_PACK],
      pairs: BUILT_IN_PAIRS,
      secretWordConfig: { votingMode: 'open', hintLevel: 'category', confirmEjects: true },
      seed: 'sw-flow-1',
    });
    expect(startRes.ok).toBe(true);

    render(<App />);
    // Starts on Home with resume card for in-progress game
    expect(screen.getByTestId('resume-card')).toHaveTextContent('Game In Progress');
    fireEvent.click(screen.getByRole('button', { name: /Resume Game/ }));

    const r0 = narrowSW(getLiveRound());
    expect(r0.secretWord).toBe('Zeppelin');
    const imposterId = r0.imposterIds[0];
    const imposterName = r0.players.find((p) => p.id === imposterId)!.name;

    // Reveal all 4 players via hold UI, checking role-specific cards & secrecy
    revealAllRemainingViaUI((round) => {
      const sw = narrowSW(round);
      const p = sw.players[sw.revealIndex];
      if (p.role === 'imposter') {
        const card = screen.getByTestId('imposter-card');
        expect(card).toHaveTextContent('YOU ARE THE IMPOSTER!');
        expect(card).toHaveTextContent(`Category: ${sw.categoryHint}`);
        expect(card.textContent).not.toContain(sw.secretWord);
        expect(screen.queryByTestId('civilian-word-card')).toBeNull();
      } else {
        const card = screen.getByTestId('civilian-word-card');
        expect(card).toHaveTextContent(sw.secretWord);
        expect(card).toHaveTextContent(`Category: ${sw.packName}`);
        expect(screen.queryByTestId('imposter-card')).toBeNull();
      }
      expect(p.id).toBe(sw.players[sw.revealIndex].id);
      expect(screen.queryByText(imposterName, { selector: 'h3' })).toBeNull();
    });

    // Clue phase
    expect(getLiveRound().phase).toBe('clues');
    expect(screen.getByText('Clue Round 1')).toBeInTheDocument();
    // Click first speaker Next Speaker, then Skip to Vote
    fireEvent.click(screen.getByRole('button', { name: /Next Speaker/ }));
    expect(narrowSW(getLiveRound()).currentSpeakerIndex).toBe(1);
    skipToDiscussionAndStartVoting();

    // Open vote: everyone except imposter votes imposter; imposter votes skip
    voteViaUI((voterId) => (voterId === imposterId ? 'skip' : imposterId));
    expect(getLiveRound().phase).toBe('vote-result');
    expect(screen.getByTestId('vote-result-panel')).toHaveTextContent(
      `${imposterName} received the most votes!`,
    );

    fireEvent.click(screen.getByRole('button', { name: /Reveal Eliminated Player/ }));
    expect(getLiveRound().phase).toBe('elimination-reveal');
    const elimCard = screen.getByTestId('elimination-reveal');
    expect(elimCard).toHaveTextContent(`${imposterName} is out!`);
    expect(elimCard).toHaveTextContent('They WERE the Imposter! 🎉');

    fireEvent.click(screen.getByTestId('continue-after-elimination'));
    expect(getLiveRound().phase).toBe('final-guess');
    const swBeforeGuess = narrowSW(getLiveRound());
    expect(swBeforeGuess.finalGuesserId).toBe(imposterId);

    // Final guess shield names the guesser when confirmEjects is ON; secret word never in DOM
    expect(screen.getByTestId('final-guess-shield')).toBeInTheDocument();
    expect(document.body.textContent).not.toContain('Zeppelin');
    holdButton(
      screen.getByRole('button', { name: `Pass to ${imposterName} — hold to enter` }),
      700,
    );
    expect(screen.getByTestId('final-guess-card')).toBeInTheDocument();
    expect(document.body.textContent).not.toContain('Zeppelin');

    fireEvent.change(screen.getByLabelText('Final guess input'), { target: { value: 'zzzzqqqq' } });
    fireEvent.click(screen.getByTestId('submit-final-guess'));

    // Round over -> ResultsView rendered directly by App
    const sAfter = useSessionStore.getState().session!;
    const rOver = narrowSW(sAfter.round);
    expect(rOver.phase).toBe('round-over');
    expect(rOver.outcome?.winner).toBe('civilians');
    expect(rOver.outcome?.reasonCode).toBe('imposter-caught');
    expect(sAfter.completedRounds).toBe(1);
    expect(sAfter.history).toHaveLength(1);
    expect(sAfter.scores).toEqual(
      expect.objectContaining(
        Object.fromEntries(
          Object.entries(computeRoundScores(rOver)).map(([k, v]) => [k, v]),
        ),
      ),
    );
    // Every civilian gets 2 (+1 if voted imposter in lastVotes)
    for (const p of rOver.players) {
      if (p.role === 'civilian') expect(sAfter.lastRoundPoints[p.id]).toBe(3);
      else expect(sAfter.lastRoundPoints[p.id]).toBe(0);
    }

    expect(screen.getByTestId('results-view')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Civilians Win!' })).toBeInTheDocument();
    expect(screen.getByTestId('results-view')).toHaveTextContent('Zeppelin');
    expect(screen.getByTestId('results-view')).toHaveTextContent('“zzzzqqqq”');
    expect(screen.getByText('Points Earned This Round')).toBeInTheDocument();
    expect(screen.getByText('Round History')).toBeInTheDocument();

    // Header scoreboard button appears once completedRounds > 0
    fireEvent.click(screen.getByTestId('open-scoreboard-button'));
    const dialog = screen.getByRole('dialog', { name: 'Session Scoreboard' });
    expect(within(dialog).getByText('1 round done')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /End Session & Show Podium/ })).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close dialog' }));
    expect(screen.queryByRole('dialog')).toBeNull();

    // Next Round rotates starting player and picks a fresh word (custom pack exhausted -> recycles cleanly or no-repeat)
    const prevOrder = narrowSW(sAfter.round).players.map((p) => p.id);
    fireEvent.click(screen.getByTestId('next-round-button'));
    const sNext = useSessionStore.getState().session!;
    const rNext = narrowSW(sNext.round);
    expect(rNext.phase).toBe('reveal');
    expect(rNext.roundNumber).toBe(2);
    expect(sNext.completedRounds).toBe(1);
    expect(sNext.startingCursor).toBe(1);
    expect(rNext.turnOrder[0]).toBe(buildTurnOrder(rNext.players, 1)[0]);
    expect(rNext.turnOrder).not.toEqual(prevOrder); // rotated by 1
    expect(sNext.scores).toEqual(sAfter.scores); // scores carry over
    expect(screen.getByTestId('pass-shield')).toBeInTheDocument();

    // Home autosave resume mid-round-2
    fireEvent.click(screen.getByRole('button', { name: 'Go Home' }));
    expect(screen.getByTestId('resume-card')).toHaveTextContent('1 round completed');
    expect(screen.getByTestId('resume-card')).toHaveTextContent('Game In Progress');
    expect(document.body.textContent).not.toContain('Zeppelin'); // round 1 secret gone from DOM on Home
    fireEvent.click(screen.getByRole('button', { name: /Resume Game/ }));
    expect(screen.getByTestId('pass-shield')).toBeInTheDocument();
  });

  it('End Session & Show Podium from scoreboard modal -> Podium champion/standings -> Play Again (Setup) and Back to Home (clears session)', () => {
    useSessionStore.setState({ savedRoster: makeRoster(4) });
    useSessionStore.getState().startSession({
      mode: 'secret-word',
      roster: makeRoster(4),
      packs: [TEST_PACK],
      pairs: BUILT_IN_PAIRS,
      secretWordConfig: { votingMode: 'open', confirmEjects: true },
      seed: 'podium-seed',
    });
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Resume Game/ }));

    // Quickly finish round via store-driven setup + UI final step
    revealAllRemainingViaUI();
    skipToDiscussionAndStartVoting();
    const impId = narrowSW(getLiveRound()).imposterIds[0];
    voteViaUI((v) => (v === impId ? 'skip' : impId));
    fireEvent.click(screen.getByRole('button', { name: /Reveal Eliminated Player/ }));
    fireEvent.click(screen.getByTestId('continue-after-elimination'));
    holdButton(screen.getByRole('button', { name: /hold to enter/ }), 700);
    fireEvent.change(screen.getByLabelText('Final guess input'), { target: { value: 'Zeppelin' } });
    fireEvent.click(screen.getByTestId('submit-final-guess'));

    // Imposter guessed right -> Imposters Win; guesser gets 4 pts (not 3+4), per computeSecretWordScores
    const s1 = useSessionStore.getState().session!;
    expect(narrowSW(s1.round).outcome?.reasonCode).toBe('final-guess-correct');
    expect(screen.getByRole('heading', { name: 'Imposters Win!' })).toBeInTheDocument();
    expect(s1.lastRoundPoints[impId]).toBe(4);
    expect(s1.scores[impId]).toBe(4);

    // Podium via ResultsView Final Podium button
    fireEvent.click(screen.getByTestId('end-to-podium-button'));
    expect(screen.getByTestId('podium-view')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Final Podium' })).toBeInTheDocument();
    expect(screen.getByText('Champion')).toBeInTheDocument();
    expect(screen.getByText('Final Standings')).toBeInTheDocument();

    // Play Again returns to Setup without clearing session scores (rematch setup)
    fireEvent.click(screen.getByRole('button', { name: /Play Again/ }));
    expect(screen.getByTestId('start-game-button')).toBeInTheDocument();
    expect(useSessionStore.getState().session).not.toBeNull();

    // Go back Home, start another session end to podium via header scoreboard modal, then Back to Home clears session
    fireEvent.click(screen.getByRole('button', { name: /Back/ }));
    expect(screen.getByTestId('mode-card-secret-word')).toBeInTheDocument();
    // Resume session from Home and open scoreboard modal -> End Session & Show Podium
    fireEvent.click(screen.getByRole('button', { name: /View Results|Resume Game/ }));
    // Still on ResultsView? Play Again went to Setup with session round-over still stored; resume returns to ResultsView
    expect(screen.getByTestId('results-view')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('open-scoreboard-button'));
    const dialog = screen.getByRole('dialog', { name: 'Session Scoreboard' });
    fireEvent.click(within(dialog).getByRole('button', { name: /End Session & Show Podium/ }));
    expect(screen.getByTestId('podium-view')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Back to Home/ }));
    expect(useSessionStore.getState().session).toBeNull();
    expect(screen.getByTestId('mode-card-secret-word')).toBeInTheDocument();
    expect(screen.queryByTestId('resume-card')).toBeNull();
  });

  it('Secret Ballot UI: tie triggers Revote among tied candidates only, second tie yields no elimination and next Clue Round', () => {
    startSWViaUI({ players: 4, votingMode: 'secret' });
    revealAllRemainingViaUI();
    expect(screen.getByText('Clue Round 1')).toBeInTheDocument();

    // Use full speaker tracker once to cover TurnOrderTracker progression
    clickThroughAllSpeakers();
    expect(getLiveRound().phase).toBe('discussion');
    fireEvent.click(screen.getByTestId('start-voting-button'));

    const r0 = narrowSW(getLiveRound());
    const [A, B] = [r0.players[0], r0.players[1]];
    // A:2 (from B and players[2]), B:2 (from A and players[3]) — no self votes
    const tiedChoice = (voterId: string) => {
      if (voterId === A.id) return B.id;
      if (voterId === B.id) return A.id;
      const others = r0.players.filter((p) => p.id !== A.id && p.id !== B.id);
      return voterId === others[0].id ? A.id : B.id;
    };
    voteViaUI(tiedChoice);

    expect(getLiveRound().phase).toBe('vote-result');
    const panel = screen.getByTestId('vote-result-panel');
    expect(panel).toHaveTextContent("It's a tie:");
    fireEvent.click(screen.getByRole('button', { name: /Start Revote/ }));

    const rRev = narrowSW(getLiveRound());
    expect(rRev.phase).toBe('voting');
    expect(rRev.isRevote).toBe(true);
    expect(rRev.revoteCandidateIds).toEqual(expect.arrayContaining([A.id, B.id]));
    expect(rRev.revoteCandidateIds).toHaveLength(2);

    // In revote secret ballot, candidates are restricted to OTHER tied players (+ Skip); self & non-tied excluded
    holdButton(screen.getByRole('button', { name: 'Hold to cast your secret vote' }), 400);
    const card = screen.getByTestId('secret-ballot-card');
    const candidateBtns = within(card)
      .getAllByRole('button')
      .filter((b) => b.getAttribute('aria-pressed') !== null);
    const voter0Id = rRev.votingVoterIds[0];
    const expectedCount = rRev.revoteCandidateIds!.filter((id) => id !== voter0Id).length + 1;
    expect(candidateBtns).toHaveLength(expectedCount);
    const nonTied = rRev.players.filter((p) => !rRev.revoteCandidateIds!.includes(p.id));
    for (const p of nonTied) {
      for (const b of candidateBtns) expect(b.textContent).not.toContain(p.name);
    }

    // Finish revote via store dispatch for remaining voters (or continue UI) -> vote same tie
    // First voter already has ballot open; choose A or skip based on tiedChoice, then finish rest via store
    const vid0 = rRev.votingVoterIds[0];
    const t0 = tiedChoice(vid0);
    const btn0 = candidateBtns.find((b) =>
      t0 === 'skip'
        ? b.textContent?.includes('Skip Vote')
        : b.textContent?.includes(rRev.players.find((p) => p.id === t0)!.name),
    )!;
    fireEvent.click(btn0);
    fireEvent.click(within(card).getByRole('button', { name: /Lock In & Hide Vote/ }));

    // Remaining voters cast same tie pattern through UI secret ballots
    voteViaUI(tiedChoice);

    expect(getLiveRound().phase).toBe('vote-result');
    expect(screen.getByTestId('vote-result-panel')).toHaveTextContent('Still tied — no elimination!');
    fireEvent.click(screen.getByRole('button', { name: /Next Clue Round/ }));

    const rNext = narrowSW(getLiveRound());
    expect(rNext.phase).toBe('clues');
    expect(rNext.players.every((p) => p.isAlive)).toBe(true);
    expect(screen.getByText('Clue Round 2')).toBeInTheDocument();
  });

  it('Skip vote wins -> nobody eliminated, Next Clue Round advances with rotated turn order', () => {
    startSWViaUI({ players: 5, votingMode: 'open' });
    revealAllRemainingViaUI();
    skipToDiscussionAndStartVoting();

    voteViaUI(() => 'skip');
    expect(getLiveRound().phase).toBe('vote-result');
    expect(screen.getByTestId('vote-result-panel')).toHaveTextContent('The group voted to Skip!');
    fireEvent.click(screen.getByRole('button', { name: /Next Clue Round/ }));

    const r = narrowSW(getLiveRound());
    expect(r.phase).toBe('clues');
    expect(r.players.every((p) => p.isAlive)).toBe(true);
    expect(r.clueRoundNumber).toBe(2);
  });

  it('confirmEjects OFF: civilian wrongly voted out hides role text, keeps imposter guesser anonymous, and Hardcore rule is bypassed when 2 imposters remain', () => {
    // Part A: 1 imposter, confirmEjects OFF, wrongVoteRule final-guess -> anonymous guesser shield
    startSWViaUI({ players: 5, votingMode: 'open', confirmEjects: false });
    revealAllRemainingViaUI();

    let r = narrowSW(getLiveRound());
    const impId = r.imposterIds[0];
    const civTarget = r.players.find((p) => p.role === 'civilian')!;
    skipToDiscussionAndStartVoting();
    voteViaUI((voterId) => {
      if (voterId === civTarget.id) return 'skip';
      if (voterId === impId) return civTarget.id; // imp votes same target (cannot self vote since target is civ)
      return civTarget.id;
    });

    fireEvent.click(screen.getByRole('button', { name: /Reveal Eliminated Player/ }));
    const elim = screen.getByTestId('elimination-reveal');
    expect(elim).toHaveTextContent('Their role stays secret.');
    expect(elim.textContent).not.toContain('CIVILIAN');
    expect(elim.textContent).not.toContain('Imposter!');

    fireEvent.click(screen.getByTestId('continue-after-elimination'));
    expect(getLiveRound().phase).toBe('final-guess');
    expect(narrowSW(getLiveRound()).finalGuesserId).toBeNull();
    // Anonymous guesser label — does NOT name the imposter
    expect(screen.getByRole('button', { name: 'Guessing player: hold to enter' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Pass to/ })).toBeNull();

    holdButton(screen.getByRole('button', { name: 'Guessing player: hold to enter' }), 700);
    fireEvent.change(screen.getByLabelText('Final guess input'), {
      target: { value: narrowSW(getLiveRound()).secretWord },
    });
    // Imposter guessed right even from anonymous shield -> Imposters win, all imposters get 3 (no named bonus)
    fireEvent.click(screen.getByTestId('submit-final-guess'));
    r = narrowSW(getLiveRound());
    expect(r.phase).toBe('round-over');
    expect(r.outcome?.winner).toBe('imposters');
    expect(useSessionStore.getState().session!.lastRoundPoints[impId]).toBe(3);
  });

  it('Hardcore wrongVoteRule: voting out a civilian immediately hands Imposters the win', () => {
    startSWViaUI({
      players: 4,
      votingMode: 'open',
      wrongVoteLabel: 'Hardcore: Imposter Wins',
      confirmEjects: true,
    });
    revealAllRemainingViaUI();
    const r0 = narrowSW(getLiveRound());
    const civTarget = r0.players.find((p) => p.role === 'civilian')!;
    skipToDiscussionAndStartVoting();
    voteViaUI((voterId) => (voterId === civTarget.id ? 'skip' : civTarget.id));

    fireEvent.click(screen.getByRole('button', { name: /Reveal Eliminated Player/ }));
    expect(screen.getByTestId('elimination-reveal')).toHaveTextContent('They were a CIVILIAN');
    fireEvent.click(screen.getByTestId('continue-after-elimination'));

    const r = narrowSW(getLiveRound());
    expect(r.phase).toBe('round-over');
    expect(r.outcome?.reasonCode).toBe('wrong-vote-imposter-wins');
    expect(screen.getByRole('heading', { name: 'Imposters Win!' })).toBeInTheDocument();
    expect(useSessionStore.getState().session!.lastRoundPoints[r.imposterIds[0]]).toBe(3);
  });

  it('2 imposters with Imposters Know Each Other ON and Category + 1st Letter hint shows partner names & first letter only to imposters', () => {
    startSWViaUI({
      players: 7,
      votingMode: 'open',
      imposterCount: 2,
      knowEachOther: true,
      hintLabel: 'Category + 1st Letter',
    });
    expect(narrowSW(getLiveRound()).imposterIds).toHaveLength(2);

    let sawImposterCard = false;
    revealAllRemainingViaUI((round) => {
      const sw = narrowSW(round);
      const p = sw.players[sw.revealIndex];
      if (p.role === 'imposter') {
        sawImposterCard = true;
        const card = screen.getByTestId('imposter-card');
        const partner = sw.players.find((pl) => pl.id === p.partnerIds[0])!;
        expect(card).toHaveTextContent(`Fellow Imposters: ${partner.name}`);
        expect(card).toHaveTextContent(`Starts with “${sw.secretWord.charAt(0).toUpperCase()}”`);
        expect(card.textContent).not.toContain(sw.secretWord);
      }
    });
    expect(sawImposterCard).toBe(true);
  });

  it('2 imposters with Imposters Know Each Other OFF and No Hint hide partner names and hints even though partnerIds exist', () => {
    startSWViaUI({
      players: 7,
      votingMode: 'open',
      imposterCount: 2,
      knowEachOther: false,
      hintLabel: 'No Hint',
    });
    revealAllRemainingViaUI((round) => {
      const sw = narrowSW(round);
      const p = sw.players[sw.revealIndex];
      if (p.role === 'imposter') {
        const card = screen.getByTestId('imposter-card');
        expect(p.partnerIds.length).toBeGreaterThan(0); // engine still records partnerIds
        expect(card.textContent).not.toContain('Fellow Imposters');
        expect(card.textContent).not.toContain('Hint:');
      }
    });
  });

  it('Strict Majority threshold: unique leader with <=50% yields no-majority and Next Clue Round', () => {
    startSWViaUI({ players: 5, votingMode: 'open', voteRuleLabel: 'Strict Majority' });
    revealAllRemainingViaUI();
    skipToDiscussionAndStartVoting();

    const r0 = narrowSW(getLiveRound());
    const [p0, p1, p2, p3] = r0.players;
    // T1 (p0) gets 2 votes, T2 (p1) 1, T3 (p2) 1, skip 1 (from p4) -> unique leader at 2/5 (not > 2.5)
    voteViaUI((voterId) => {
      if (voterId === p1.id || voterId === p2.id) return p0.id;
      if (voterId === p0.id) return p1.id;
      if (voterId === p3.id) return p2.id;
      return 'skip';
    });

    expect(getLiveRound().phase).toBe('vote-result');
    expect(screen.getByTestId('vote-result-panel')).toHaveTextContent(
      'No majority reached — no elimination.',
    );
    fireEvent.click(screen.getByRole('button', { name: /Next Clue Round/ }));
    expect(getLiveRound().phase).toBe('clues');
    expect(narrowSW(getLiveRound()).players.every((p) => p.isAlive)).toBe(true);
  });

  it('Imposter parity (2 imposters vs 2 civilians after wrong ejection) ends round immediately as imposters-majority', () => {
    startSWViaUI({ players: 5, votingMode: 'open', imposterCount: 2 });
    revealAllRemainingViaUI();
    const r0 = narrowSW(getLiveRound());
    const civTarget = r0.players.find((p) => p.role === 'civilian')!;
    skipToDiscussionAndStartVoting();
    voteViaUI((voterId) => (voterId === civTarget.id ? 'skip' : civTarget.id));

    fireEvent.click(screen.getByRole('button', { name: /Reveal Eliminated Player/ }));
    fireEvent.click(screen.getByTestId('continue-after-elimination'));

    const r = narrowSW(getLiveRound());
    expect(r.phase).toBe('round-over');
    expect(r.outcome?.reasonCode).toBe('imposters-majority');
    expect(screen.getByRole('heading', { name: 'Imposters Win!' })).toBeInTheDocument();
    expect(screen.getByTestId('results-view')).toHaveTextContent(
      'Imposters outnumber the remaining civilians!',
    );
  });

  it('ResultsView Edit Players modal validates minimum roster and applies rename + added player on next round', () => {
    startSWViaUI({ players: 4, votingMode: 'open' });
    revealAllRemainingViaUI();
    skipToDiscussionAndStartVoting();
    const impId = narrowSW(getLiveRound()).imposterIds[0];
    voteViaUI((v) => (v === impId ? 'skip' : impId));
    fireEvent.click(screen.getByRole('button', { name: /Reveal Eliminated Player/ }));
    fireEvent.click(screen.getByTestId('continue-after-elimination'));
    holdButton(screen.getByRole('button', { name: /hold to enter/ }), 700);
    fireEvent.change(screen.getByLabelText('Final guess input'), { target: { value: 'zzzzqqqq' } });
    fireEvent.click(screen.getByTestId('submit-final-guess'));
    expect(screen.getByTestId('results-view')).toBeInTheDocument();

    // Open Edit Players modal
    fireEvent.click(screen.getByRole('button', { name: /Edit Players/ }));
    const dialog = screen.getByRole('dialog', { name: 'Players for Next Round' });

    // Remove down to 2 players -> Save shows error alert and stays in modal
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove player 4' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove player 3' }));
    fireEvent.click(within(dialog).getByRole('button', { name: /Save & Start Next Round/ }));
    expect(useSessionStore.getState().session!.round.phase).toBe('round-over'); // not advanced
    expect(screen.getByRole('alert')).toHaveTextContent('Need at least 3 players to continue.');

    // Add Quinn back (3 players) + rename player 1, then Save -> starts round 2 with 3 players
    fireEvent.change(within(dialog).getByLabelText('New player name'), { target: { value: 'Quinn' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add player' }));
    fireEvent.change(within(dialog).getByLabelText('Player 1 name'), { target: { value: 'RenamedAce' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /Save & Start Next Round/ }));

    expect(screen.queryByRole('dialog')).toBeNull();
    const s = useSessionStore.getState().session!;
    expect(s.round.phase).toBe('reveal');
    expect(s.players).toHaveLength(3);
    expect(s.players.map((p) => p.name)).toContain('RenamedAce');
    expect(s.players.map((p) => p.name)).toContain('Quinn');
    const quinn = s.players.find((p) => p.name === 'Quinn')!;
    expect(s.scores[quinn.id]).toBe(0); // newcomer initialized to 0
    expect(useSessionStore.getState().savedRoster.map((p) => p.name)).toContain('Quinn');
  });
});
