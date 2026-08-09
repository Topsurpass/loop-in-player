import type { Track, TrackId } from '../../types';

/** A user-supplied name for a track, replacing what was parsed from the filename. */
export interface TrackOverride {
  title?: string;
  artist?: string;
}

export type TrackOverrides = Record<TrackId, TrackOverride>;

/**
 * Overlay user-chosen names onto scanned tracks.
 *
 * Two jobs at once. It carries a rename that could not touch the file (Android
 * shared music, browser tabs), and it survives a rescan for every track,
 * including ones whose file *was* renamed: a rescan re-derives titles from
 * filenames, and without this a user's correction would silently revert.
 *
 * Empty strings are ignored rather than applied, so a cleared field falls back
 * to the parsed value instead of blanking the row.
 */
export function applyOverrides(tracks: readonly Track[], overrides: TrackOverrides): Track[] {
  if (Object.keys(overrides).length === 0) return [...tracks];

  return tracks.map((track) => {
    const override = overrides[track.id];
    if (!override) return track;

    const title = override.title?.trim();
    const artist = override.artist?.trim();
    if (!title && !artist) return track;

    return {
      ...track,
      title: title || track.title,
      artist: artist || track.artist,
    };
  });
}

/**
 * Merge an override in, dropping it entirely when nothing meaningful is left.
 *
 * Keeping empty records around would grow the persisted map forever and make
 * "has this track been renamed?" answer yes for tracks that have not.
 */
export function mergeOverride(
  overrides: TrackOverrides,
  trackId: TrackId,
  patch: TrackOverride,
): TrackOverrides {
  const next: TrackOverride = {
    title: (patch.title ?? overrides[trackId]?.title)?.trim() || undefined,
    artist: (patch.artist ?? overrides[trackId]?.artist)?.trim() || undefined,
  };

  const { [trackId]: _existing, ...rest } = overrides;
  if (!next.title && !next.artist) return rest;
  return { ...rest, [trackId]: next };
}

/** Move an override to a new id, used when renaming a file changes the track id. */
export function moveOverride(
  overrides: TrackOverrides,
  fromId: TrackId,
  toId: TrackId,
): TrackOverrides {
  const existing = overrides[fromId];
  const { [fromId]: _removed, ...rest } = overrides;
  return existing ? { ...rest, [toId]: existing } : rest;
}
