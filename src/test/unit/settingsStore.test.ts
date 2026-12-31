import { beforeEach, describe, expect, it } from 'vitest';
import { applySettingsSideEffects, useSettingsStore } from '../../store/useSettingsStore';

const STORAGE_KEY = 'imposter.settings.v1';

describe('settingsStore', () => {
  beforeEach(() => {
    // setup.ts resets state/localStorage, but be explicit for isolation in this file too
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

  it('has the expected defaults', () => {
    const s = useSettingsStore.getState();
    expect(s.soundEnabled).toBe(true);
    expect(s.hapticsEnabled).toBe(true);
    expect(s.keepScreenAwake).toBe(true);
    expect(s.reduceMotion).toBe(false);
    expect(s.theme).toBe('dark');
    expect(s.holdSeconds).toBe(0.7);
  });

  it('updateSettings updates state, applies theme side effects, and persists only settings fields', () => {
    useSettingsStore.getState().updateSettings({ theme: 'light', soundEnabled: false });

    const s = useSettingsStore.getState();
    expect(s.theme).toBe('light');
    expect(s.soundEnabled).toBe(false);
    // untouched fields remain
    expect(s.hapticsEnabled).toBe(true);
    expect(s.keepScreenAwake).toBe(true);
    expect(s.reduceMotion).toBe(false);
    expect(s.holdSeconds).toBe(0.7);

    // side effects on document
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(document.documentElement.classList.contains('light')).toBe(true);
    expect(document.documentElement.classList.contains('dark')).toBe(false);

    // persistence shape
    const raw = window.localStorage.getItem(STORAGE_KEY);
    expect(raw).not.toBeNull();
    const parsed = JSON.parse(raw!) as { state: Record<string, unknown>; version: number };
    expect(parsed.version).toBe(1);
    expect(parsed.state).toEqual({
      soundEnabled: false,
      hapticsEnabled: true,
      keepScreenAwake: true,
      reduceMotion: false,
      theme: 'light',
      holdSeconds: 0.7,
    });
    // no action functions persisted
    expect('updateSettings' in parsed.state).toBe(false);
    expect('resetSettings' in parsed.state).toBe(false);
  });

  it('resetSettings restores defaults and resets document theme', () => {
    useSettingsStore.getState().updateSettings({
      theme: 'light',
      soundEnabled: false,
      hapticsEnabled: false,
      keepScreenAwake: false,
      reduceMotion: true,
      holdSeconds: 1.5,
    });
    expect(document.documentElement.dataset.theme).toBe('light');

    useSettingsStore.getState().resetSettings();
    const s = useSettingsStore.getState();
    expect(s.soundEnabled).toBe(true);
    expect(s.hapticsEnabled).toBe(true);
    expect(s.keepScreenAwake).toBe(true);
    expect(s.reduceMotion).toBe(false);
    expect(s.theme).toBe('dark');
    expect(s.holdSeconds).toBe(0.7);

    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.documentElement.classList.contains('light')).toBe(false);
  });

  it('rehydrates persisted values and reapplies side effects', async () => {
    useSettingsStore.getState().updateSettings({
      theme: 'light',
      soundEnabled: false,
      hapticsEnabled: false,
      keepScreenAwake: false,
      reduceMotion: true,
      holdSeconds: 1.2,
    });

    const snapshot = window.localStorage.getItem(STORAGE_KEY);
    expect(snapshot).not.toBeNull();

    // Mutate in-memory state away from persisted values
    useSettingsStore.setState({
      theme: 'dark',
      soundEnabled: true,
      hapticsEnabled: true,
      keepScreenAwake: true,
      reduceMotion: false,
      holdSeconds: 0.4,
    });
    applySettingsSideEffects(useSettingsStore.getState());
    expect(useSettingsStore.getState().theme).toBe('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');

    // Restore the persisted snapshot and rehydrate
    window.localStorage.setItem(STORAGE_KEY, snapshot!);
    await useSettingsStore.persist.rehydrate();

    const s = useSettingsStore.getState();
    expect(s.theme).toBe('light');
    expect(s.soundEnabled).toBe(false);
    expect(s.hapticsEnabled).toBe(false);
    expect(s.keepScreenAwake).toBe(false);
    expect(s.reduceMotion).toBe(true);
    expect(s.holdSeconds).toBe(1.2);

    // onRehydrateStorage should reapply side effects
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(document.documentElement.classList.contains('light')).toBe(true);
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });
});
