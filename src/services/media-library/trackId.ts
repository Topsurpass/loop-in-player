import { hashToId } from '../../lib/utils/hash';

/**
 * Where a track's file lives, which is what decides what may be done to it.
 *
 * Encoded in the track id prefix rather than stored as a separate field, so a
 * library cached by an older build still classifies correctly with no migration.
 */
export type TrackOrigin = 'sandbox' | 'media-store' | 'ephemeral' | 'unknown';

/**
 * Id prefixes, in one place.
 *
 * Both the media library strategies (which mint ids) and `services/track-files`
 * (which reads them back to work out capabilities) depend on these, so they
 * cannot be allowed to drift apart.
 */
export const TRACK_ID_PREFIX = {
  /** A file the app owns, inside its own document directory. */
  sandbox: 'local:',
  /** An entry in Android's MediaStore, owned by the system. */
  mediaStore: 'android:',
  /** A browser object URL, valid only for this session. */
  ephemeral: 'web:',
} as const;

export function trackOrigin(trackId: string): TrackOrigin {
  if (trackId.startsWith(TRACK_ID_PREFIX.sandbox)) return 'sandbox';
  if (trackId.startsWith(TRACK_ID_PREFIX.mediaStore)) return 'media-store';
  if (trackId.startsWith(TRACK_ID_PREFIX.ephemeral)) return 'ephemeral';
  return 'unknown';
}

/**
 * Id for a file in the app sandbox.
 *
 * Derived from the filename, which is the only handle that survives a rescan.
 * The consequence is that renaming the file changes the id, so every reference
 * to it (saved loops, playlists, favourites, the queue) has to be migrated in
 * the same operation. `hooks/useTrackActions` is what does that.
 */
export function makeSandboxTrackId(filename: string): string {
  return `${TRACK_ID_PREFIX.sandbox}${hashToId(filename)}`;
}

export function makeMediaStoreTrackId(assetId: string): string {
  return `${TRACK_ID_PREFIX.mediaStore}${assetId}`;
}

export function makeEphemeralTrackId(filename: string, size: number): string {
  return `${TRACK_ID_PREFIX.ephemeral}${hashToId(`${filename}:${size}`)}`;
}
