import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { App } from '../../App';
import { SetupView } from '../../views/SetupView';
import { MODES_CONTENT } from '../../data/modesContent';
import type { GameMode } from '../../engine/types';
import { useSessionStore } from '../../store/useSessionStore';
import { BUILT_IN_PACKS } from '../../data/packs';
import { BUILT_IN_PAIRS } from '../../data/pairs';
import { makeRoster, narrowSW } from '../helpers';

const MODES: GameMode[] = ['secret-word', 'undercover', 'space-sabotage'];

beforeEach(() => {
  useSessionStore.setState({ session: null, savedRoster: makeRoster(4) });
});

describe('Home mode cards and How to Play modals', () => {
  it('shows all 3 modes with descriptions, player ranges, Play and How to Play buttons', () => {
    render(<App />);

    expect(screen.getByRole('heading', { name: /Imposter Party/i })).toBeInTheDocument();
    for (const id of MODES) {
      const m = MODES_CONTENT[id];
      const card = screen.getByTestId(`mode-card-${id}`);
      expect(within(card).getByRole('heading', { name: m.name })).toBeInTheDocument();
      expect(within(card).getByText(m.description)).toBeInTheDocument();
      expect(within(card).getByText(m.tagline)).toBeInTheDocument();
      expect(within(card).getByText(m.playerRange)).toBeInTheDocument();
      expect(screen.getByTestId(`play-${id}`)).toBeInTheDocument();
      expect(screen.getByTestId(`rules-${id}`)).toBeInTheDocument();
    }
    // No active session -> no resume card
    expect(screen.queryByTestId('resume-card')).toBeNull();
  });

  it.each(MODES)('opens a complete How to Play modal for %s with rules, example, win conditions, scoring, tips', (id) => {
    render(<App />);
    const m = MODES_CONTENT[id];

    fireEvent.click(screen.getByTestId(`rules-${id}`));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAttribute('aria-label', `${m.icon} ${m.name} — Rules`);

    expect(within(dialog).getByRole('heading', { name: 'How to Play' })).toBeInTheDocument();
    for (const rule of m.rules) {
      expect(within(dialog).getByText(rule)).toBeInTheDocument();
    }
    // Ordered rules list with exact rule count
    expect(dialog.querySelectorAll('ol > li').length).toBe(m.rules.length);

    expect(within(dialog).getByText(m.exampleRound.title)).toBeInTheDocument();
    expect(within(dialog).getByText(m.exampleRound.text)).toBeInTheDocument();

    expect(within(dialog).getByRole('heading', { name: 'Win Conditions' })).toBeInTheDocument();
    for (const w of m.winConditions) {
      expect(within(dialog).getByText(w)).toBeInTheDocument();
    }

    expect(within(dialog).getByRole('heading', { name: 'Scoring' })).toBeInTheDocument();
    for (const row of m.scoringTable) {
      expect(within(dialog).getByText(row.outcome)).toBeInTheDocument();
      expect(within(dialog).getByText(row.points)).toBeInTheDocument();
    }

    expect(within(dialog).getByText('Pro Tips')).toBeInTheDocument();
    for (const tip of m.tips) {
      expect(within(dialog).getByText(tip)).toBeInTheDocument();
    }

    fireEvent.click(within(dialog).getByRole('button', { name: 'Close dialog' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('opens rules modal via Rules & Scoring button, closes on Escape or backdrop click', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Rules & Scoring/ }));
    expect(screen.getByRole('dialog')).toHaveAttribute(
      'aria-label',
      expect.stringContaining(MODES_CONTENT['secret-word'].name),
    );

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(screen.getByTestId('rules-undercover'));
    const dialog = screen.getByRole('dialog');
    fireEvent.click(dialog.parentElement as HTMLElement);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('Setup navigation, mode-specific settings and validation', () => {
  it('Secret Word Setup: word pack None/All alerts, hint levels, imposters-know toggle default OFF', () => {
    render(<App />);
    fireEvent.click(screen.getByTestId('play-secret-word'));

    expect(screen.getByRole('heading', { name: 'Secret Word Imposter' })).toBeInTheDocument();
    const knowSwitch = screen.getByRole('switch', { name: 'Imposters Know Each Other' });
    expect(knowSwitch).toHaveAttribute('aria-checked', 'false');

    // Confirm ejects toggle IS rendered for Secret Word (default ON)
    const confirmSwitch = screen.getByRole('switch', { name: 'Reveal role when voted out' });
    expect(confirmSwitch).toHaveAttribute('aria-checked', 'true');

    // Hint level segment buttons
    const hintGroup = screen.getByRole('group', { name: 'Imposter Hint' });
    const noHint = within(hintGroup).getByRole('button', { name: 'No Hint' });
    fireEvent.click(noHint);
    expect(noHint).toHaveAttribute('aria-pressed', 'true');

    // Disable all built-in packs via "None"
    const wordPacksHeading = screen.getByRole('heading', { name: 'Word Packs' });
    const wordPacksCard = wordPacksHeading.closest('.surface') as HTMLElement;
    fireEvent.click(within(wordPacksCard).getByRole('button', { name: 'None' }));

    expect(screen.getByText('Select at least one active word pack.')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('start-game-button'));
    // Start must fail: session not created, still on Setup with alert(s)
    expect(useSessionStore.getState().session).toBeNull();
    expect(screen.getByTestId('start-game-button')).toBeInTheDocument();
    expect(screen.getAllByRole('alert').length).toBeGreaterThanOrEqual(1);

    fireEvent.click(within(wordPacksCard).getByRole('button', { name: 'All' }));
    expect(screen.queryByText('Select at least one active word pack.')).toBeNull();

    fireEvent.click(screen.getByTestId('start-game-button'));
    const session = useSessionStore.getState().session;
    expect(session?.mode).toBe('secret-word');
    expect(narrowSW(session!.round).config.hintLevel).toBe('none');
    // Now in game view
    expect(screen.getByTestId('pass-shield')).toBeInTheDocument();

    // In-game header Rules button opens current mode's rules modal
    fireEvent.click(screen.getByRole('button', { name: /Rules/ }));
    expect(screen.getByRole('dialog')).toHaveAttribute(
      'aria-label',
      expect.stringContaining('Secret Word Imposter'),
    );
  });

  it('Undercover Setup: last-guess toggle present, confirm-ejects toggle hidden, starts session', () => {
    render(<App />);
    fireEvent.click(screen.getByTestId('play-undercover'));

    expect(screen.getByRole('heading', { name: 'Undercover' })).toBeInTheDocument();
    const lastGuess = screen.getByRole('switch', { name: 'Undercover Last Guess' });
    expect(lastGuess).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(lastGuess);
    expect(lastGuess).toHaveAttribute('aria-checked', 'false');

    expect(screen.queryByRole('switch', { name: 'Reveal role when voted out' })).toBeNull();
    expect(screen.queryByRole('switch', { name: /Confirm Ejects/ })).toBeNull();
    expect(screen.getByRole('group', { name: 'Pair Difficulty' })).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('start-game-button'));
    const session = useSessionStore.getState().session;
    expect(session?.mode).toBe('undercover');
    if (session && session.round.mode === 'undercover') {
      expect(session.round.config.lastGuessEnabled).toBe(false);
    }
  });

  it('Space Sabotage Setup: imposters know each other default ON, Confirm Ejects default OFF, tasks stepper', () => {
    render(<App />);
    fireEvent.click(screen.getByTestId('play-space-sabotage'));

    expect(screen.getByRole('heading', { name: 'Space Sabotage' })).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'Imposters Know Each Other' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('switch', { name: 'Confirm Ejects (reveal role on ejection)' })).toHaveAttribute(
      'aria-checked',
      'false',
    );
    expect(screen.getByText('Mini-game Tasks per Turn')).toBeInTheDocument();

    // Increase imposter count up to max (4 players -> max 1; add a player to allow 2? at 4 max is 1)
    const inc = screen.getByRole('button', { name: 'Imposters on Ship increase' });
    expect(inc).toBeDisabled();

    // Add an 8-player roster so max imposters becomes 2
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByTestId('mode-card-space-sabotage')).toBeInTheDocument();
  });

  it('SetupView with explicit seed prop produces deterministic roles and secret word across runs', () => {
    const roster = makeRoster(5);
    useSessionStore.setState({ savedRoster: roster });
    const props = {
      mode: 'secret-word' as const,
      onBack: vi.fn(),
      onStarted: vi.fn(),
      onOpenPacks: vi.fn(),
      seed: 'integration-seed-42',
    };

    const first = render(<SetupView {...props} />);
    fireEvent.click(screen.getByTestId('start-game-button'));
    expect(props.onStarted).toHaveBeenCalledTimes(1);
    const s1 = narrowSW(useSessionStore.getState().session!.round);
    first.unmount();

    const second = render(<SetupView {...props} />);
    fireEvent.click(screen.getByTestId('start-game-button'));
    expect(props.onStarted).toHaveBeenCalledTimes(2);
    const s2 = narrowSW(useSessionStore.getState().session!.round);
    second.unmount();

    expect(s2.imposterIds).toEqual(s1.imposterIds);
    expect(s2.secretWord).toBe(s1.secretWord);
    expect(roster.map((r) => r.id)).toEqual(s1.players.map((p) => p.id));
    expect(useSessionStore.getState().startSession).toBeDefined();
  });

  it('SetupView fails gracefully with too few non-blank player names', () => {
    useSessionStore.setState({
      savedRoster: [
        { id: 'p0', name: '   ', avatar: '🦊', color: '#fff' },
        { id: 'p1', name: '   ', avatar: '🐼', color: '#fff' },
      ],
    });
    render(<App />);
    fireEvent.click(screen.getByTestId('play-undercover'));
    fireEvent.click(screen.getByTestId('start-game-button'));

    const alerts = screen.getAllByRole('alert');
    expect(alerts.length).toBeGreaterThanOrEqual(1);
    expect(useSessionStore.getState().session).toBeNull();
  });

  it('built-in pack and pair datasets are loaded for setup rotation', () => {
    expect(BUILT_IN_PACKS).toHaveLength(8);
    expect(BUILT_IN_PAIRS.length).toBeGreaterThanOrEqual(200);
  });
});
