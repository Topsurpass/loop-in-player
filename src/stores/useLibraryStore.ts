import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import type { Track, TrackId, TrackSort } from '../types';
import {
  applyOverrides,
  mergeOverride,
  moveOverride,
  type TrackOverride,
  type TrackOverrides,
} from '../lib/library/overrides';
import { initialHydration, persistConfig, StorageKeys, type HydrationSlice } from '../services/storage/persist';

/**
 * Above this many tracks the cached index is dropped rather than written.
 *
 * AsyncStorage is backed by SQLite on Android with a per-value size ceiling,
 * and a very large library serialises to something close to it. Losing the
 * cache only costs a rescan on next launch, whereas exceeding the ceiling
 * throws on write and would lose the whole slice.
 */
export const LIBRARY_CACHE_LIMIT = 3000;

/** How many entries the Recently Played carousel remembers. */
export const RECENTLY_PLAYED_LIMIT = 25;

export type LibraryStatus = 'idle' | 'requesting-permission' | 'scanning' | 'ready' | 'error';

interface LibraryState extends HydrationSlice {
  tracks: Track[];
  status: LibraryStatus;
  /** Live count while scanning, so the scan screen can say "Found 128 songs". */
  scannedCount: number;
  error: string | null;
  lastScanAt: number | null;

  favouriteIds: TrackId[];
  recentlyPlayedIds: TrackId[];
  sort: TrackSort;
  /**
   * User-chosen names, keyed by track id and re-applied after every scan.
   * See `lib/library/overrides.ts` for why these have to outlive a rescan.
   */
  nameOverrides: TrackOverrides;

  beginScan: () => void;
  reportScanProgress: (count: number) => void;
  completeScan: (tracks: Track[]) => void;
  failScan: (message: string) => void;
  setStatus: (status: LibraryStatus) => void;

  toggleFavourite: (trackId: TrackId) => void;
  isFavourite: (trackId: TrackId) => boolean;
  pushRecentlyPlayed: (trackId: TrackId) => void;
  setSort: (sort: TrackSort) => void;
  clearLibrary: () => void;

  /**
   * Add tracks that arrived outside a scan, such as a download.
   *
   * Merges on id rather than appending, so re-downloading a file that is
   * already in the library refreshes the row instead of showing it twice.
   * Overrides are re-applied for the same reason `completeScan` does it: the
   * incoming track's title comes from its filename and would otherwise undo a
   * rename.
   */
  addTracks: (tracks: Track[]) => void;

  /** Record a user-chosen title and/or artist for a track. */
  renameTrack: (trackId: TrackId, patch: TrackOverride) => void;
  /** Drop a track and every reference this store holds to it. */
  removeTrack: (trackId: TrackId) => void;
  /**
   * Re-key a track after its file was renamed.
   *
   * Sandbox ids are derived from the filename, so renaming the file mints a new
   * id. Everything pointing at the old one has to follow, here and in the loop,
   * playlist and playback stores.
   */
  migrateTrackId: (fromId: TrackId, toId: TrackId, replacement: Track) => void;
}

export const DEFAULT_SORT: TrackSort = { key: 'title', direction: 'asc' };

export const useLibraryStore = create<LibraryState>()(
  persist(
    (set, get) => ({
      ...initialHydration,
      tracks: [],
      status: 'idle',
      scannedCount: 0,
      error: null,
      lastScanAt: null,
      favouriteIds: [],
      recentlyPlayedIds: [],
      sort: DEFAULT_SORT,
      nameOverrides: {},

      beginScan: () => set({ status: 'scanning', scannedCount: 0, error: null }),
      reportScanProgress: (count) => set({ scannedCount: count }),
      completeScan: (tracks) =>
        // Overrides are re-applied here, because a scan rebuilds every title
        // from its filename and would otherwise undo the user's corrections.
        set((state) => ({
          tracks: applyOverrides(tracks, state.nameOverrides),
          status: 'ready',
          scannedCount: tracks.length,
          error: null,
          lastScanAt: Date.now(),
        })),
      failScan: (message) => set({ status: 'error', error: message }),
      setStatus: (status) => set({ status }),

      toggleFavourite: (trackId) =>
        set((state) => ({
          favouriteIds: state.favouriteIds.includes(trackId)
            ? state.favouriteIds.filter((id) => id !== trackId)
            : [trackId, ...state.favouriteIds],
        })),

      isFavourite: (trackId) => get().favouriteIds.includes(trackId),

      pushRecentlyPlayed: (trackId) =>
        set((state) => ({
          // Most recent first, no duplicates, bounded length.
          recentlyPlayedIds: [
            trackId,
            ...state.recentlyPlayedIds.filter((id) => id !== trackId),
          ].slice(0, RECENTLY_PLAYED_LIMIT),
        })),

      setSort: (sort) => set({ sort }),

      clearLibrary: () =>
        set({ tracks: [], status: 'idle', scannedCount: 0, lastScanAt: null, error: null }),

      addTracks: (incoming) =>
        set((state) => {
          if (incoming.length === 0) return {};

          const replacing = new Set(incoming.map((track) => track.id));
          const merged = [
            ...state.tracks.filter((track) => !replacing.has(track.id)),
            ...incoming,
          ];

          return {
            tracks: applyOverrides(merged, state.nameOverrides),
            // A library that was empty is now ready. Leaving it 'idle' would
            // keep the "no music found" empty state up with tracks behind it.
            status: 'ready',
            scannedCount: merged.length,
          };
        }),

      renameTrack: (trackId, patch) =>
        set((state) => {
          const nameOverrides = mergeOverride(state.nameOverrides, trackId, patch);
          // Re-derive from the stored tracks so clearing a field falls back to
          // the parsed value rather than keeping the old override on screen.
          return { nameOverrides, tracks: applyOverrides(state.tracks, nameOverrides) };
        }),

      removeTrack: (trackId) =>
        set((state) => {
          const { [trackId]: _dropped, ...nameOverrides } = state.nameOverrides;
          return {
            tracks: state.tracks.filter((track) => track.id !== trackId),
            favouriteIds: state.favouriteIds.filter((id) => id !== trackId),
            recentlyPlayedIds: state.recentlyPlayedIds.filter((id) => id !== trackId),
            nameOverrides,
          };
        }),

      migrateTrackId: (fromId, toId, replacement) =>
        set((state) => {
          const nameOverrides = moveOverride(state.nameOverrides, fromId, toId);
          const swap = (id: TrackId) => (id === fromId ? toId : id);
          return {
            tracks: applyOverrides(
              state.tracks.map((track) => (track.id === fromId ? replacement : track)),
              nameOverrides,
            ),
            favouriteIds: state.favouriteIds.map(swap),
            recentlyPlayedIds: state.recentlyPlayedIds.map(swap),
            nameOverrides,
          };
        }),
    }),
    persistConfig<
      LibraryState,
      Pick<
        LibraryState,
        'tracks' | 'favouriteIds' | 'recentlyPlayedIds' | 'sort' | 'lastScanAt' | 'nameOverrides'
      >
    >(StorageKeys.library, (state) => {
      // Session-scoped tracks (web `blob:` URLs) are dropped: on reload their
      // URI resolves to nothing, so a cached row would look playable and fail.
      const durable = state.tracks.filter((track) => !track.ephemeral);
      const cacheable = durable.length <= LIBRARY_CACHE_LIMIT;

      return {
        // Favourites and history are keyed by track id and must survive even
        // when the track index itself is too big to cache.
        tracks: cacheable ? durable : [],
        favouriteIds: state.favouriteIds,
        recentlyPlayedIds: state.recentlyPlayedIds,
        sort: state.sort,
        lastScanAt: cacheable ? state.lastScanAt : null,
        // Always persisted, even when the track index is too big to cache: a
        // rename must survive a rescan, which is exactly the case where the
        // cache was dropped.
        nameOverrides: state.nameOverrides,
      };
    }),
  ),
);
