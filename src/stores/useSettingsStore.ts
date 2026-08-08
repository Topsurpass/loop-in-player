import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import type { Settings } from '../types';
import { initialHydration, persistConfig, StorageKeys, type HydrationSlice } from '../services/storage/persist';

export const DEFAULT_SETTINGS: Settings = {
  // Dark first is a product decision, not a device one, so a fresh install
  // opens dark even on a light phone until the user says otherwise.
  themePreference: 'dark',
  loopNudgeSeconds: 0.5,
  crossfadeEnabled: false,
  crossfadeSeconds: 2,
  keepAwakeOnPlayer: false,
  hapticsEnabled: true,
};

/** Nudge increments offered in Settings, in seconds. */
export const LOOP_NUDGE_OPTIONS = [0.1, 0.25, 0.5, 1] as const;

interface SettingsState extends HydrationSlice {
  settings: Settings;
  update: (patch: Partial<Settings>) => void;
  reset: () => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      ...initialHydration,
      settings: DEFAULT_SETTINGS,
      update: (patch) => set((state) => ({ settings: { ...state.settings, ...patch } })),
      reset: () => set({ settings: DEFAULT_SETTINGS }),
    }),
    persistConfig<SettingsState, Pick<SettingsState, 'settings'>>(
      StorageKeys.settings,
      (state) => ({ settings: state.settings }),
      {
        // Merge rather than replace, so a settings field added in a later
        // release picks up its default instead of arriving undefined.
        merge: (persisted, current) => ({
          ...current,
          ...(persisted as Partial<SettingsState>),
          settings: {
            ...DEFAULT_SETTINGS,
            ...((persisted as Partial<SettingsState>)?.settings ?? {}),
          },
        }),
      },
    ),
  ),
);
