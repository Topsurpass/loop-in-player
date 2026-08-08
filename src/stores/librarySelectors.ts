import { useMemo } from 'react';

import type { Track } from '../types';
import { collectAlbums, collectArtists, sortTracks, type Collection } from '../lib/library/collections';
import { resolveByIds } from '../lib/utils/array';
import { useLibraryStore } from './useLibraryStore';

/**
 * Derived views over the library.
 *
 * The transforms themselves live in `lib/library/collections.ts` and are pure;
 * this file only binds them to the store and memoises. Anything computable from
 * `tracks` is computed rather than stored, so there is never a second copy of
 * the truth to drift.
 */

export type { Collection } from '../lib/library/collections';
export { collectAlbums, collectArtists, sortTracks } from '../lib/library/collections';

export function useTrackIndex(): Map<string, Track> {
  const tracks = useLibraryStore((state) => state.tracks);
  return useMemo(() => new Map(tracks.map((track) => [track.id, track])), [tracks]);
}

export function useSortedTracks(): Track[] {
  const tracks = useLibraryStore((state) => state.tracks);
  const sort = useLibraryStore((state) => state.sort);
  return useMemo(() => sortTracks(tracks, sort), [tracks, sort]);
}

export function useAlbums(): Collection[] {
  const tracks = useLibraryStore((state) => state.tracks);
  return useMemo(() => collectAlbums(tracks), [tracks]);
}

export function useArtists(): Collection[] {
  const tracks = useLibraryStore((state) => state.tracks);
  return useMemo(() => collectArtists(tracks), [tracks]);
}

export function useFavouriteTracks(): Track[] {
  const favouriteIds = useLibraryStore((state) => state.favouriteIds);
  const index = useTrackIndex();
  return useMemo(() => resolveByIds(favouriteIds, index), [favouriteIds, index]);
}

export function useRecentlyPlayedTracks(): Track[] {
  const recentlyPlayedIds = useLibraryStore((state) => state.recentlyPlayedIds);
  const index = useTrackIndex();
  return useMemo(() => resolveByIds(recentlyPlayedIds, index), [recentlyPlayedIds, index]);
}
