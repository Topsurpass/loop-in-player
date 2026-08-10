import { useCallback, useMemo } from 'react';

import type { Track } from '../types';
import { audioService } from '../services/audio-engine';
import { UNKNOWN_ARTIST } from '../services/media-library';
import { makeSandboxTrackId } from '../services/media-library/trackId';
import {
  buildRenamedFilename,
  capabilitiesFor,
  trackFileOperations,
  type TrackFileCapabilities,
} from '../services/track-files';
import { useLibraryStore } from '../stores/useLibraryStore';
import { useLoopStore } from '../stores/useLoopStore';
import { usePlaylistStore } from '../stores/usePlaylistStore';
import { useScheduleStore } from '../stores/useScheduleStore';

export interface RenameInput {
  title: string;
  artist: string;
}

export type RenameOutcome =
  /** The file on disk was renamed and every reference followed it. */
  | { status: 'renamed-file' }
  /** The name is stored in LoopWave only; the file was left alone. */
  | { status: 'renamed-in-library'; reason: string }
  | { status: 'invalid'; message: string }
  | { status: 'failed'; message: string };

export type DeleteOutcome =
  | { status: 'deleted' }
  /** The user declined the system confirmation. Nothing changed. */
  | { status: 'cancelled' }
  /** No file to delete, so the track was only dropped from the library. */
  | { status: 'removed-from-library' }
  | { status: 'failed'; message: string };

export interface TrackActionsApi {
  capabilitiesFor: (track: Track) => TrackFileCapabilities;
  rename: (track: Track, input: RenameInput) => Promise<RenameOutcome>;
  remove: (track: Track) => Promise<DeleteOutcome>;
}

/** Compose the filename a track should get, keeping the "Artist - Title" convention. */
function composeName(input: RenameInput): string {
  const title = input.title.trim();
  const artist = input.artist.trim();
  if (!artist || artist === UNKNOWN_ARTIST) return title;
  return `${artist} - ${title}`;
}

/**
 * Renaming and deleting tracks, with the reference cascade that has to go with it.
 *
 * The cascade is the whole difficulty. A track id appears in saved loops,
 * playlists, favourites, recently played and the playback queue, and a sandbox
 * id is derived from the filename, so renaming a file *changes the id*. Miss one
 * of those and a user loses the loop they spent time setting, which for this app
 * is the worst outcome there is. Every mutation below therefore updates all of
 * them in one go.
 */
export function useTrackActions(): TrackActionsApi {
  const rename = useCallback(async (track: Track, input: RenameInput): Promise<RenameOutcome> => {
    const title = input.title.trim();
    if (title.length === 0) {
      return { status: 'invalid', message: 'A track needs a title.' };
    }

    const capabilities = capabilitiesFor(track);
    const patch = { title, artist: input.artist.trim() };

    // Platforms that cannot touch the file get a library-only rename. This is
    // the common case on Android, where the shared music collection is
    // read-only to apps.
    if (!capabilities.canRenameFile) {
      useLibraryStore.getState().renameTrack(track.id, patch);
      return {
        status: 'renamed-in-library',
        reason: capabilities.renameLimitation ?? 'The file could not be renamed.',
      };
    }

    const newFilename = buildRenamedFilename(track.filename, composeName(input));
    if (!newFilename) {
      return { status: 'invalid', message: 'That name cannot be used as a filename.' };
    }

    // Nothing to do on disk, but the display name may still have changed.
    if (newFilename === track.filename) {
      useLibraryStore.getState().renameTrack(track.id, patch);
      return { status: 'renamed-file' };
    }

    const result = await trackFileOperations.renameFile(track, newFilename);
    if (!result.ok) {
      if (result.reason === 'cancelled') {
        return { status: 'failed', message: 'The rename was cancelled.' };
      }
      return { status: 'failed', message: result.message };
    }

    const file = result.file;
    if (!file) return { status: 'failed', message: 'The file was renamed but could not be located.' };

    // The id is a hash of the filename, so it has just changed. Move every
    // reference across before anything reads the old one.
    const toId = makeSandboxTrackId(file.filename);
    const replacement: Track = { ...track, id: toId, uri: file.uri, filename: file.filename };

    useLibraryStore.getState().migrateTrackId(track.id, toId, replacement);
    useLoopStore.getState().migrateSaved(track.id, toId);
    usePlaylistStore.getState().migrateTrackId(track.id, toId);
    useScheduleStore.getState().migrateTrackId(track.id, toId);
    audioService.replaceTrackId(track.id, toId);

    // Applied against the new id, so the displayed name is exactly what was
    // typed rather than whatever re-parsing the filename produces.
    useLibraryStore.getState().renameTrack(toId, patch);

    return { status: 'renamed-file' };
  }, []);

  const remove = useCallback(async (track: Track): Promise<DeleteOutcome> => {
    const capabilities = capabilitiesFor(track);

    const purge = async () => {
      // Transport first: it has to stop pointing at the track before the
      // library forgets what the track was.
      await audioService.forgetTrack(track.id);
      useLibraryStore.getState().removeTrack(track.id);
      useLoopStore.getState().removeSaved(track.id);
      usePlaylistStore.getState().purgeTrack(track.id);
      useScheduleStore.getState().purgeTrack(track.id);
    };

    if (!capabilities.canDeleteFile) {
      // Web has no file to remove, but the user still asked for the track to go.
      await purge();
      return { status: 'removed-from-library' };
    }

    const result = await trackFileOperations.deleteFile(track);
    if (!result.ok) {
      if (result.reason === 'cancelled') return { status: 'cancelled' };
      return { status: 'failed', message: result.message };
    }

    await purge();
    return { status: 'deleted' };
  }, []);

  return useMemo(() => ({ capabilitiesFor, rename, remove }), [rename, remove]);
}
