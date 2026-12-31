import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';
import { usePacksStore } from '../store/usePacksStore';
import { useSessionStore } from '../store/useSessionStore';
import { useSettingsStore, applySettingsSideEffects } from '../store/useSettingsStore';

// Deterministic mock for canvas-confetti (jsdom has no canvas implementation)
vi.mock('canvas-confetti', () => ({
  default: vi.fn(() => Promise.resolve()),
}));

// Polyfill PointerEvent if jsdom version lacks it
if (typeof window !== 'undefined' && !window.PointerEvent) {
  (window as unknown as { PointerEvent: typeof MouseEvent }).PointerEvent = window.MouseEvent;
}

// Mock AudioContext for Web Audio sound synthesis tests
class FakeOscillator {
  type = 'sine';
  frequency = { setValueAtTime: vi.fn() };
  connect = vi.fn();
  start = vi.fn();
  stop = vi.fn();
}

class FakeGain {
  gain = {
    setValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
  };
  connect = vi.fn();
}

class FakeAudioContext {
  currentTime = 0;
  state = 'running';
  destination = {};
  resume = vi.fn(() => Promise.resolve());
  createOscillator() {
    return new FakeOscillator();
  }
  createGain() {
    return new FakeGain();
  }
}

(globalThis as unknown as { AudioContext: typeof FakeAudioContext }).AudioContext = FakeAudioContext;

Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});

Object.defineProperty(navigator, 'vibrate', {
  configurable: true,
  value: vi.fn(() => true),
});

window.confirm = vi.fn(() => true);

beforeEach(() => {
  window.localStorage.clear();
  useSessionStore.setState({ session: null, savedRoster: useSessionStore.getState().savedRoster });
  usePacksStore.setState({
    customPacks: [],
    customPairs: [],
    disabledPackIds: [],
    disabledPairCategories: [],
  });
  useSettingsStore.setState({
    soundEnabled: true,
    hapticsEnabled: true,
    keepScreenAwake: true,
    reduceMotion: false,
    theme: 'dark',
    holdSeconds: 0.7,
  });
  applySettingsSideEffects(useSettingsStore.getState());
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});
