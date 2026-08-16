import AsyncStorage from '@react-native-async-storage/async-storage';
import { createJSONStorage, type PersistOptions } from 'zustand/middleware';

/**
 * Shared persistence wiring for every store that survives an app restart.
 *
 * AsyncStorage rather than MMKV: the whole persisted footprint is saved loops,
 * playlists, settings, and a cached library index, which is kilobytes written
 * at human speed. MMKV's JSI speed would buy nothing here and would add a
 * native module with its own Nitro dependency.
 *
 * The one thing this must never be used for is playback position, which
 * changes ten times a second. That is why position is kept out of every
 * persisted slice and committed explicitly on a throttle. See
 * `stores/usePlaybackStore.ts`.
 */

export const STORAGE_PREFIX = 'loopwave';

/** Every persisted store's key, in one place, so nothing collides. */
export const StorageKeys = {
  settings: `${STORAGE_PREFIX}:settings`,
  onboarding: `${STORAGE_PREFIX}:onboarding`,
  library: `${STORAGE_PREFIX}:library`,
  loops: `${STORAGE_PREFIX}:loops`,
  playlists: `${STORAGE_PREFIX}:playlists`,
  playback: `${STORAGE_PREFIX}:playback`,
  search: `${STORAGE_PREFIX}:search`,
  schedules: `${STORAGE_PREFIX}:schedules`,
  overdub: `${STORAGE_PREFIX}:overdub`,
} as const;

export type StorageKey = (typeof StorageKeys)[keyof typeof StorageKeys];

/**
 * Slice mixed into every persisted store so the UI can tell "no saved loops"
 * apart from "saved loops have not loaded yet". Without it the app flashes an
 * empty state on every cold start.
 */
export interface HydrationSlice {
  hasHydrated: boolean;
}

export const initialHydration: HydrationSlice = { hasHydrated: false };

/**
 * Build the `persist` options for a store.
 *
 * `partialize` decides what is written; anything derived or high frequency
 * should be excluded there rather than filtered afterwards.
 */
export function persistConfig<State extends HydrationSlice, Persisted>(
  name: StorageKey,
  partialize: (state: State) => Persisted,
  options: Partial<PersistOptions<State, Persisted>> = {},
): PersistOptions<State, Persisted> {
  return {
    name,
    storage: createJSONStorage(() => AsyncStorage),
    partialize,
    onRehydrateStorage: () => (state, error) => {
      if (error) {
        // A corrupt or unreadable slice must not wedge the app. The store keeps
        // its defaults and the user simply sees a fresh state for that slice.
        console.warn(`[loopwave] failed to rehydrate ${name}`, error);
      }
      if (state) state.hasHydrated = true;
    },
    ...options,
  };
}

/** Wipes every LoopWave key. Backs the "clear cache" action in Settings. */
export async function clearAllPersistedState(): Promise<void> {
  await AsyncStorage.multiRemove(Object.values(StorageKeys));
}

/** Rough byte size of everything LoopWave has stored, for the Settings screen. */
export async function getPersistedStorageSize(): Promise<number> {
  const entries = await AsyncStorage.multiGet(Object.values(StorageKeys));
  return entries.reduce((total, [key, value]) => total + key.length + (value?.length ?? 0), 0);
}
