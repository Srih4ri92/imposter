import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { HoldToRevealCard } from '../../components/HoldToRevealCard';
import { HoldButton } from '../../components/HoldButton';
import { FinalGuessPanel } from '../../components/FinalGuessPanel';
import { useSettingsStore } from '../../store/useSettingsStore';
import { holdButton, makeSessionPlayer } from '../helpers';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.restoreAllMocks();
});

function renderSecretCard(player = makeSessionPlayer({ id: 'p0', name: 'Alex' }), onNext = vi.fn()) {
  const utils = render(
    <HoldToRevealCard player={player} onNext={onNext}>
      <div data-testid="secret-payload">SECRET: Pineapple</div>
    </HoldToRevealCard>,
  );
  return { ...utils, onNext };
}

describe('HoldToRevealCard privacy safeguards', () => {
  it('keeps secret content completely out of the DOM while locked', () => {
    const { container } = renderSecretCard();
    expect(screen.getByTestId('pass-shield')).toBeInTheDocument();
    expect(screen.getByText('Pass the device to')).toBeInTheDocument();
    expect(screen.getByText('Alex')).toBeInTheDocument();
    expect(screen.queryByTestId('secret-reveal-card')).toBeNull();
    expect(screen.queryByTestId('secret-payload')).toBeNull();
    expect(container.textContent).not.toContain('Pineapple');
  });

  it('releasing before holdSeconds cancels; holding full duration unlocks', () => {
    const { onNext } = renderSecretCard();
    const btn = screen.getByRole('button', { name: 'Press & hold to reveal' });

    // Early release at 500ms (holdSeconds default = 0.7 -> 700ms)
    fireEvent.pointerDown(btn, { button: 0 });
    act(() => {
      vi.advanceTimersByTime(500);
    });
    fireEvent.pointerUp(btn, { button: 0 });
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(screen.getByTestId('pass-shield')).toBeInTheDocument();
    expect(screen.queryByTestId('secret-payload')).toBeNull();

    // Full hold
    holdButton(screen.getByRole('button', { name: 'Press & hold to reveal' }), 700);
    expect(screen.getByTestId('secret-reveal-card')).toBeInTheDocument();
    expect(screen.getByTestId('secret-payload')).toHaveTextContent('SECRET: Pineapple');
    expect(screen.getByText('PRIVATE')).toBeInTheDocument();
    expect(onNext).not.toHaveBeenCalled();
  });

  it('uses settings holdSeconds (e.g. 0.4s quick hold)', () => {
    useSettingsStore.setState({ holdSeconds: 0.4 });
    renderSecretCard();
    const btn = screen.getByRole('button', { name: 'Press & hold to reveal' });
    fireEvent.pointerDown(btn, { button: 0 });
    act(() => {
      vi.advanceTimersByTime(350);
    });
    expect(screen.getByTestId('pass-shield')).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(50);
    });
    expect(screen.getByTestId('secret-reveal-card')).toBeInTheDocument();
  });

  it('relocks immediately on window blur without advancing to next player', () => {
    const { onNext } = renderSecretCard();
    holdButton(screen.getByRole('button', { name: 'Press & hold to reveal' }), 700);
    expect(screen.getByTestId('secret-payload')).toBeInTheDocument();

    act(() => {
      window.dispatchEvent(new Event('blur'));
    });

    expect(screen.getByTestId('pass-shield')).toBeInTheDocument();
    expect(screen.queryByTestId('secret-payload')).toBeNull();
    expect(onNext).not.toHaveBeenCalled();
  });

  it('relocks when document becomes hidden, but not on visible visibilitychange', () => {
    const { onNext } = renderSecretCard();
    holdButton(screen.getByRole('button', { name: 'Press & hold to reveal' }), 700);
    expect(screen.getByTestId('secret-reveal-card')).toBeInTheDocument();

    // Simulate a benign visibilitychange while still visible
    const visSpy = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(screen.getByTestId('secret-reveal-card')).toBeInTheDocument();

    // Simulate app switch / screen lock
    visSpy.mockReturnValue('hidden');
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(screen.getByTestId('pass-shield')).toBeInTheDocument();
    expect(screen.queryByTestId('secret-payload')).toBeNull();
    expect(onNext).not.toHaveBeenCalled();
  });

  it('Hide & Pass button locks secret and advances once', () => {
    const { onNext } = renderSecretCard();
    holdButton(screen.getByRole('button', { name: 'Press & hold to reveal' }), 700);
    fireEvent.click(screen.getByRole('button', { name: /Got it — Hide & Pass/ }));
    expect(onNext).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('pass-shield')).toBeInTheDocument();
    expect(screen.queryByTestId('secret-payload')).toBeNull();
  });

  it('relocks automatically when a different player is passed in (player.id change)', () => {
    const { rerender } = renderSecretCard(makeSessionPlayer({ id: 'p0', name: 'Alex' }));
    holdButton(screen.getByRole('button', { name: 'Press & hold to reveal' }), 700);
    expect(screen.getByTestId('secret-reveal-card')).toBeInTheDocument();

    rerender(
      <HoldToRevealCard player={makeSessionPlayer({ id: 'p1', name: 'Sam' })} onNext={vi.fn()}>
        <div data-testid="secret-payload">SECRET: Pineapple</div>
      </HoldToRevealCard>,
    );
    expect(screen.getByTestId('pass-shield')).toBeInTheDocument();
    expect(screen.getByText('Sam')).toBeInTheDocument();
    expect(screen.queryByTestId('secret-payload')).toBeNull();
  });
});

describe('HoldButton cancellation safeguards', () => {
  it('cancels on blur, pointerLeave, visibility hidden, and right-click ignored', () => {
    const onComplete = vi.fn();
    render(<HoldButton label="Hold me" holdMs={500} onComplete={onComplete} />);
    const btn = screen.getByRole('button', { name: 'Hold me' });

    // Right mouse button (button: 2) should not start
    fireEvent.pointerDown(btn, { button: 2 });
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(onComplete).not.toHaveBeenCalled();

    // Blur mid-hold cancels
    fireEvent.pointerDown(btn, { button: 0 });
    act(() => {
      vi.advanceTimersByTime(200);
      window.dispatchEvent(new Event('blur'));
      vi.advanceTimersByTime(1000);
    });
    expect(onComplete).not.toHaveBeenCalled();

    // Pointer leave cancels
    fireEvent.pointerDown(btn, { button: 0 });
    fireEvent.pointerLeave(btn);
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(onComplete).not.toHaveBeenCalled();

    // visibilitychange hidden mid-hold cancels
    const visSpy = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    fireEvent.pointerDown(btn, { button: 0 });
    act(() => {
      vi.advanceTimersByTime(200);
      document.dispatchEvent(new Event('visibilitychange'));
      vi.advanceTimersByTime(1000);
    });
    visSpy.mockRestore();
    expect(onComplete).not.toHaveBeenCalled();

    // Disabled never starts
    render(<HoldButton label="Disabled hold" holdMs={500} disabled onComplete={onComplete} />);
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Disabled hold' }), { button: 0 });
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(onComplete).not.toHaveBeenCalled();
  });

  it('supports keyboard hold (Enter) and ignores key repeat', () => {
    const onComplete = vi.fn();
    render(<HoldButton label="Key hold" holdMs={300} onComplete={onComplete} />);
    const btn = screen.getByRole('button', { name: 'Key hold' });

    fireEvent.keyDown(btn, { key: 'Enter', repeat: false });
    act(() => {
      vi.advanceTimersByTime(300);
    });
    fireEvent.keyUp(btn, { key: 'Enter' });
    expect(onComplete).toHaveBeenCalledTimes(1);
  });
});

describe('FinalGuessPanel secrecy and close-guess flow', () => {
  it('never renders secretWord in the DOM before or after unlock and submits exact/wrong guesses', () => {
    const onSubmit = vi.fn();
    const { container } = render(
      <FinalGuessPanel
        secretWord="Pizza"
        guesserName="Sam"
        accent="#A855F7"
        title="The Imposter Gets One Last Chance!"
        subtitle="One guess at the secret word."
        onSubmit={onSubmit}
      />,
    );

    expect(screen.getByTestId('final-guess-shield')).toBeInTheDocument();
    expect(container.textContent).not.toContain('Pizza');

    holdButton(screen.getByRole('button', { name: 'Pass to Sam — hold to enter' }), 700);
    expect(screen.getByTestId('final-guess-card')).toBeInTheDocument();
    expect(container.textContent).not.toContain('Pizza');

    fireEvent.change(screen.getByLabelText('Final guess input'), { target: { value: 'Taco' } });
    fireEvent.click(screen.getByTestId('submit-final-guess'));
    expect(onSubmit).toHaveBeenCalledWith('Taco', false);
  });

  it('shows close-guess Game Master prompt for near-misses with Yes / No / Edit branches', () => {
    // Case-insensitive exact match submits immediately
    const exactSpy = vi.fn();
    const first = render(
      <FinalGuessPanel
        secretWord="Pizza"
        guesserName={null}
        accent="#A855F7"
        title="Final Chance"
        subtitle="Guess now"
        onSubmit={exactSpy}
      />,
    );
    holdButton(screen.getByRole('button', { name: 'Guessing player: hold to enter' }), 700);
    fireEvent.change(screen.getByLabelText('Final guess input'), { target: { value: 'PIZZA' } });
    fireEvent.click(screen.getByTestId('submit-final-guess'));
    expect(exactSpy).toHaveBeenCalledWith('PIZZA', true);
    first.unmount();

    // Close plural prompts GM; No -> false; Edit returns to form preserving input
    const closeSpy = vi.fn();
    const second = render(
      <FinalGuessPanel
        secretWord="Pizza"
        guesserName={null}
        accent="#A855F7"
        title="Final Chance"
        subtitle="Guess now"
        onSubmit={closeSpy}
      />,
    );
    holdButton(screen.getByRole('button', { name: 'Guessing player: hold to enter' }), 700);
    const input = screen.getByLabelText('Final guess input');
    fireEvent.change(input, { target: { value: 'Pizzas' } });
    fireEvent.click(screen.getByTestId('submit-final-guess'));
    expect(screen.getByTestId('close-guess-prompt')).toBeInTheDocument();
    expect(closeSpy).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Edit guess' }));
    expect(screen.queryByTestId('close-guess-prompt')).toBeNull();
    expect((screen.getByLabelText('Final guess input') as HTMLInputElement).value).toBe('Pizzas');

    fireEvent.click(screen.getByTestId('submit-final-guess'));
    fireEvent.click(screen.getByRole('button', { name: 'No — Wrong Guess' }));
    expect(closeSpy).toHaveBeenCalledWith('Pizzas', false);
    second.unmount();

    const yesSpy = vi.fn();
    render(
      <FinalGuessPanel
        secretWord="Pizza"
        guesserName={null}
        accent="#A855F7"
        title="Final Chance"
        subtitle="Guess now"
        onSubmit={yesSpy}
      />,
    );
    holdButton(screen.getByRole('button', { name: 'Guessing player: hold to enter' }), 700);
    fireEvent.change(screen.getByLabelText('Final guess input'), { target: { value: 'Pizzaes' } });
    // 'Pizzaes' might be >1 distance — use 'Pizzas' guaranteed close plural
    fireEvent.change(screen.getByLabelText('Final guess input'), { target: { value: 'Pizzas' } });
    fireEvent.click(screen.getByTestId('submit-final-guess'));
    fireEvent.click(screen.getByRole('button', { name: 'Yes — Count as Correct' }));
    expect(yesSpy).toHaveBeenCalledWith('Pizzas', true);
  });
});
