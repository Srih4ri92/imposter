import { act, fireEvent } from '@testing-library/react';
import type {
  RosterPlayer,
  SabotageRoundState,
  SecretWordRoundState,
  SessionPlayer,
  UndercoverRoundState,
} from '../engine/types';

export function makeRoster(count: number): RosterPlayer[] {
  const names = ['Alex', 'Sam', 'Maya', 'Leo', 'Priya', 'Noah', 'Zoe', 'Kai', 'Iris', 'Owen'];
  const avatars = ['🦊', '🐼', '🦄', '🐸', '🦉', '🐙', '🦋', '🐯', '🐧', '🦁'];
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i}`,
    name: names[i % names.length] ?? `Player ${i + 1}`,
    avatar: avatars[i % avatars.length] ?? '🎭',
    color: '#A855F7',
  }));
}

export function makeSessionPlayer(overrides: Partial<SessionPlayer> = {}): SessionPlayer {
  return {
    id: 'p0',
    name: 'Alex',
    avatar: '🦊',
    color: '#A855F7',
    role: 'civilian',
    isAlive: true,
    partnerIds: [],
    tasksCompleted: 0,
    emergencyUsed: false,
    ...overrides,
  };
}

/**
 * Presses and holds a HoldButton for `ms` using fake timers (Vitest fake timers must be active),
 * then releases the pointer. `HoldButton` cancels on pointerUp, so release only AFTER advancing.
 */
export function holdButton(button: HTMLElement, ms: number) {
  fireEvent.pointerDown(button, { button: 0 });
  act(() => {
    vi.advanceTimersByTime(ms);
  });
  fireEvent.pointerUp(button, { button: 0 });
}

export function narrowSW(round: { mode: string }): SecretWordRoundState {
  if (round.mode !== 'secret-word') throw new Error(`Expected secret-word round, got ${round.mode}`);
  return round as SecretWordRoundState;
}

export function narrowUC(round: { mode: string }): UndercoverRoundState {
  if (round.mode !== 'undercover') throw new Error(`Expected undercover round, got ${round.mode}`);
  return round as UndercoverRoundState;
}

export function narrowSS(round: { mode: string }): SabotageRoundState {
  if (round.mode !== 'space-sabotage') throw new Error(`Expected space-sabotage round, got ${round.mode}`);
  return round as SabotageRoundState;
}
