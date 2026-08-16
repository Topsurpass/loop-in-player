import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { initialHydration, persistConfig, StorageKeys, type HydrationSlice } from '../services/storage/persist';
import { DEFAULT_LATENCY_MS, clampLatencyMs } from '../services/overdub/alignment';

/** Levels are linear gain, not decibels; 1 is unity. */
export const MIN_GAIN = 0;
export const MAX_GAIN = 1.5;

export const MAX_COUNT_IN_SECONDS = 8;

export interface OverdubSettings {
  /**
   * Latency compensation for this device, in milliseconds.
   *
   * Persisted because it is a property of the hardware rather than of a take.
   * Measuring it once and having every future recording land in time is the
   * difference between a usable feature and a fiddly one.
   */
  latencyMs: number;
  /** How loud the backing track sits under the voice. */
  musicGain: number;
  voiceGain: number;
  /** Music-only lead-in before recording punches in. 0 disables it. */
  countInSeconds: number;
  /** True once the user has actually measured, rather than taken the default. */
  calibrated: boolean;
}

export const DEFAULT_OVERDUB_SETTINGS: OverdubSettings = {
  latencyMs: DEFAULT_LATENCY_MS,
  // The backing track sits back a little by default, because the point of an
  // overdub is the part being recorded over it.
  musicGain: 0.8,
  voiceGain: 1,
  countInSeconds: 3,
  calibrated: false,
};

interface OverdubState extends HydrationSlice {
  settings: OverdubSettings;
  update: (patch: Partial<OverdubSettings>) => void;
  /** Record a measured latency, which also marks the device as calibrated. */
  applyMeasuredLatency: (latencyMs: number) => void;
  reset: () => void;
}

function clampGain(value: number): number {
  if (!Number.isFinite(value)) return 1;
  // Rounded to a hundredth because the stepper moves in 0.05s and repeated
  // float addition otherwise persists values like 0.8500000000000001.
  const rounded = Math.round(value * 100) / 100;
  return Math.min(MAX_GAIN, Math.max(MIN_GAIN, rounded));
}

function clampCountIn(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(MAX_COUNT_IN_SECONDS, Math.max(0, Math.round(value)));
}

/** Every field is clamped on the way in, so a corrupt slice cannot poison a mix. */
function sanitise(patch: Partial<OverdubSettings>, current: OverdubSettings): OverdubSettings {
  return {
    latencyMs: patch.latencyMs === undefined ? current.latencyMs : clampLatencyMs(patch.latencyMs),
    musicGain: patch.musicGain === undefined ? current.musicGain : clampGain(patch.musicGain),
    voiceGain: patch.voiceGain === undefined ? current.voiceGain : clampGain(patch.voiceGain),
    countInSeconds:
      patch.countInSeconds === undefined
        ? current.countInSeconds
        : clampCountIn(patch.countInSeconds),
    calibrated: patch.calibrated ?? current.calibrated,
  };
}

export const useOverdubStore = create<OverdubState>()(
  persist(
    (set, get) => ({
      ...initialHydration,
      settings: DEFAULT_OVERDUB_SETTINGS,

      update: (patch) => set({ settings: sanitise(patch, get().settings) }),

      applyMeasuredLatency: (latencyMs) =>
        set({ settings: sanitise({ latencyMs, calibrated: true }, get().settings) }),

      reset: () => set({ settings: DEFAULT_OVERDUB_SETTINGS }),
    }),
    persistConfig<OverdubState, { settings: OverdubSettings }>(
      StorageKeys.overdub,
      (state) => ({ settings: state.settings }),
    ),
  ),
);
