import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import type { Track, TrackId, TrackSort } from '../types';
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

      beginScan: () => set({ status: 'scanning', scannedCount: 0, error: null }),
      reportScanProgress: (count) => set({ scannedCount: count }),
      completeScan: (tracks) =>
        set({
          tracks,
          status: 'ready',
          scannedCount: tracks.length,
          error: null,
          lastScanAt: Date.now(),
        }),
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
    }),
    persistConfig<
      LibraryState,
      Pick<LibraryState, 'tracks' | 'favouriteIds' | 'recentlyPlayedIds' | 'sort' | 'lastScanAt'>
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
      };
    }),
  ),
);
