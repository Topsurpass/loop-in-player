/**
 * Pure library transforms: ordering and grouping.
 *
 * Deliberately free of store imports so this stays gate-testable in a plain
 * node environment. The hooks that wrap these live in
 * `stores/librarySelectors.ts`.
 */
import type { Track, TrackSort } from '../../types';
import { groupBy } from '../utils/array';

export interface Collection {
  /** Album or artist name. */
  name: string;
  tracks: Track[];
}

/** Order a track list. Never mutates the input. */
export function sortTracks(tracks: readonly Track[], sort: TrackSort): Track[] {
  const direction = sort.direction === 'asc' ? 1 : -1;

  return [...tracks].sort((left, right) => {
    switch (sort.key) {
      case 'duration':
        return (left.duration - right.duration) * direction;
      case 'dateAdded':
        return (left.dateAdded - right.dateAdded) * direction;
      case 'artist':
        // Ties fall back to title, so an artist's songs are not in arbitrary order.
        return (
          (left.artist.localeCompare(right.artist) || left.title.localeCompare(right.title)) *
          direction
        );
      case 'album':
        return (
          (left.album.localeCompare(right.album) || left.title.localeCompare(right.title)) *
          direction
        );
      case 'title':
      default:
        return left.title.localeCompare(right.title) * direction;
    }
  });
}

/** Group tracks into albums, ordered by name. */
export function collectAlbums(tracks: readonly Track[]): Collection[] {
  return [...groupBy(tracks, (track) => track.album)]
    .map(([name, grouped]) => ({ name, tracks: grouped }))
    .sort((left, right) => left.name.localeCompare(right.name));
}

/** Group tracks into artists, ordered by name. */
export function collectArtists(tracks: readonly Track[]): Collection[] {
  return [...groupBy(tracks, (track) => track.artist)]
    .map(([name, grouped]) => ({ name, tracks: grouped }))
    .sort((left, right) => left.name.localeCompare(right.name));
}
