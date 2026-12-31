import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { setSoundEnabled } from '../utils/sound';
import { setHapticsEnabled } from '../utils/haptics';

export interface AppSettings {
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  keepScreenAwake: boolean;
  reduceMotion: boolean;
  theme: 'dark' | 'light';
  holdSeconds: number;
}

const DEFAULT_SETTINGS: AppSettings = {
  soundEnabled: true,
  hapticsEnabled: true,
  keepScreenAwake: true,
  reduceMotion: false,
  theme: 'dark',
  holdSeconds: 0.7,
};

export function applySettingsSideEffects(settings: AppSettings) {
  setSoundEnabled(settings.soundEnabled);
  setHapticsEnabled(settings.hapticsEnabled);
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = settings.theme;
    document.documentElement.classList.toggle('dark', settings.theme === 'dark');
    document.documentElement.classList.toggle('light', settings.theme === 'light');
  }
}

interface SettingsStore extends AppSettings {
  updateSettings: (patch: Partial<AppSettings>) => void;
  resetSettings: () => void;
}

export const useSettingsStore = create<SettingsStore>()(
  persist(
    (set, get) => ({
      ...DEFAULT_SETTINGS,
      updateSettings: (patch) => {
        set(patch);
        const { soundEnabled, hapticsEnabled, keepScreenAwake, reduceMotion, theme, holdSeconds } = get();
        applySettingsSideEffects({ soundEnabled, hapticsEnabled, keepScreenAwake, reduceMotion, theme, holdSeconds });
      },
      resetSettings: () => {
        set({ ...DEFAULT_SETTINGS });
        applySettingsSideEffects({ ...DEFAULT_SETTINGS });
      },
    }),
    {
      name: 'imposter.settings.v1',
      version: 1,
      partialize: (state) => ({
        soundEnabled: state.soundEnabled,
        hapticsEnabled: state.hapticsEnabled,
        keepScreenAwake: state.keepScreenAwake,
        reduceMotion: state.reduceMotion,
        theme: state.theme,
        holdSeconds: state.holdSeconds,
      }),
      onRehydrateStorage: () => (state) => {
        if (state) applySettingsSideEffects(state);
      },
    },
  ),
);
