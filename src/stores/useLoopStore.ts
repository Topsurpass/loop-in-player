import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import type { LoopMarker, LoopPoint, LoopRegion, TrackId } from '../types';
import { initialHydration, persistConfig, StorageKeys, type HydrationSlice } from '../services/storage/persist';
import { normalizeRegion, nudgeMarker, validateRegion, type RegionValidation } from '../services/loop-engine';

interface LoopState extends HydrationSlice {
  /** Loop points the user chose to keep, keyed by track. */
  savedLoops: Record<TrackId, LoopPoint>;

  /** Track the working A/B pair belongs to. Guards against stale points. */
  activeTrackId: TrackId | null;
  /** Working "A", in seconds. Null until the user taps Set A. */
  a: number | null;
  /** Working "B", in seconds. */
  b: number | null;
  /** The loop toggle. Off by default on every launch. */
  enabled: boolean;

  setA: (seconds: number) => void;
  setB: (seconds: number) => void;
  setRegion: (region: LoopRegion) => void;
  nudge: (marker: LoopMarker, deltaSeconds: number, duration: number) => void;
  clear: () => void;
  setEnabled: (enabled: boolean) => void;
  toggleEnabled: () => void;

  /** Point the working pair at a track, restoring its saved loop if it has one. */
  hydrateForTrack: (trackId: TrackId | null) => void;
  saveCurrent: (trackId: TrackId, duration: number, label?: string) => boolean;
  removeSaved: (trackId: TrackId) => void;
  clearAllSaved: () => void;
  /**
   * Re-key a saved loop after its track's file was renamed.
   *
   * Losing a saved loop because the user tidied up a filename would be the
   * worst possible bug in this app, so the rename carries it across.
   */
  migrateSaved: (fromId: TrackId, toId: TrackId) => void;
}

/**
 * Owns both the working A/B pair and the saved library of loops.
 *
 * All validation is delegated to `services/loop-engine`; this store never
 * decides on its own whether a region is legal, so the rules live in exactly
 * one tested place.
 */
export const useLoopStore = create<LoopState>()(
  persist(
    (set, get) => ({
      ...initialHydration,
      savedLoops: {},
      activeTrackId: null,
      a: null,
      b: null,
      enabled: false,

      setA: (seconds) => set({ a: seconds }),
      setB: (seconds) => set({ b: seconds }),
      setRegion: (region) => set({ a: region.start, b: region.end }),

      nudge: (marker, deltaSeconds, duration) => {
        const { a, b } = get();
        const region = normalizeRegion(a, b, duration);
        // Nudging is only meaningful once both points exist. With a single
        // point set, move that point directly.
        if (!region) {
          if (marker === 'start' && a != null) set({ a: Math.max(0, a + deltaSeconds) });
          if (marker === 'end' && b != null) set({ b: Math.max(0, b + deltaSeconds) });
          return;
        }
        const next = nudgeMarker(region, marker, deltaSeconds, duration);
        set({ a: next.start, b: next.end });
      },

      clear: () => set({ a: null, b: null, enabled: false }),

      setEnabled: (enabled) => set({ enabled }),
      toggleEnabled: () => set((state) => ({ enabled: !state.enabled })),

      hydrateForTrack: (trackId) => {
        if (trackId == null) {
          set({ activeTrackId: null, a: null, b: null, enabled: false });
          return;
        }
        const saved = get().savedLoops[trackId];
        set({
          activeTrackId: trackId,
          a: saved?.start ?? null,
          b: saved?.end ?? null,
          // Restoring points does not switch looping on. Arriving at a track
          // and immediately being trapped in a loop is hostile; the user opts in.
          enabled: false,
        });
      },

      saveCurrent: (trackId, duration, label) => {
        const { a, b } = get();
        const result: RegionValidation = validateRegion(a, b, duration);
        if (!result.ok) return false;

        set((state) => ({
          savedLoops: {
            ...state.savedLoops,
            [trackId]: {
              trackId,
              start: result.region.start,
              end: result.region.end,
              label,
              updatedAt: Date.now(),
            },
          },
        }));
        return true;
      },

      removeSaved: (trackId) =>
        set((state) => {
          const { [trackId]: _removed, ...rest } = state.savedLoops;
          return { savedLoops: rest };
        }),

      clearAllSaved: () => set({ savedLoops: {} }),

      migrateSaved: (fromId, toId) =>
        set((state) => {
          const existing = state.savedLoops[fromId];
          if (!existing) return {};
          const { [fromId]: _moved, ...rest } = state.savedLoops;
          return {
            savedLoops: { ...rest, [toId]: { ...existing, trackId: toId } },
            activeTrackId: state.activeTrackId === fromId ? toId : state.activeTrackId,
          };
        }),
    }),
    persistConfig<LoopState, Pick<LoopState, 'savedLoops'>>(StorageKeys.loops, (state) => ({
      // Only the saved library persists. The working pair and the toggle are
      // per-session, so a restart never drops the user into a surprise loop.
      savedLoops: state.savedLoops,
    })),
  ),
);

/** Saved loops as a list, newest edit first. Backs the Saved Loops screen. */
export function selectSavedLoopList(state: LoopState): LoopPoint[] {
  return Object.values(state.savedLoops).sort((left, right) => right.updatedAt - left.updatedAt);
}
