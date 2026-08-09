import type { Track } from '../../types';
import type { FileOperationResult, RenamedFile, TrackFileOperations } from './contract';

const NO_FILESYSTEM =
  'A browser tab has no access to the file on your disk, so LoopWave can only change what it shows.';

/**
 * Web has no filesystem to act on.
 *
 * Tracks here are `blob:` object URLs handed over by a file input; the app can
 * read them but cannot rename or delete the underlying file. Both operations
 * report `unsupported`, and the caller falls back to a library-only rename or
 * to simply dropping the track from the list.
 *
 * Metro resolves this in place of `operations.ts`, which keeps
 * `expo-media-library` and the `expo-file-system` sandbox walker out of the
 * browser bundle entirely.
 */
class WebTrackFileOperations implements TrackFileOperations {
  async renameFile(
    _track: Track,
    _newFilename: string,
  ): Promise<FileOperationResult & { file?: RenamedFile }> {
    return { ok: false, reason: 'unsupported', message: NO_FILESYSTEM };
  }

  async deleteFile(_track: Track): Promise<FileOperationResult> {
    return { ok: false, reason: 'unsupported', message: NO_FILESYSTEM };
  }
}

export const trackFileOperations: TrackFileOperations = new WebTrackFileOperations();
