import { File } from 'expo-file-system';

import type { Track } from '../../types';
import {
  getLibraryDirectory,
  toSandboxTrack,
  uniqueDestination,
} from '../media-library/importFiles';
import type { AudioLink } from './audioLink';

/**
 * Saving a link from the in-app browser into the library folder.
 *
 * The file lands in exactly the same place as one chosen through the document
 * picker, and becomes a track through the same `toSandboxTrack`. A downloaded
 * track is not a second kind of track: it gets an id hashed from its filename,
 * so it can be renamed, deleted, looped and scheduled like any other, and a
 * later rescan finds it again rather than duplicating it.
 */

export interface DownloadProgressSnapshot {
  bytesWritten: number;
  /** `-1` when the server did not send a Content-Length. */
  totalBytes: number;
}

export type DownloadOutcome =
  | { status: 'saved'; track: Track }
  | { status: 'cancelled' }
  /**
   * It downloaded, but it is not audio LoopWave can open. The file is deleted
   * rather than left in the library folder for the next scan to trip over.
   */
  | { status: 'unplayable' }
  | { status: 'failed'; message: string };

export interface DownloadHandle {
  /** Resolves once, whatever the ending. Never rejects. */
  readonly outcome: Promise<DownloadOutcome>;
  cancel(): void;
}

function messageFrom(error: unknown): string {
  if (error instanceof Error) return error.message;
  return 'The download failed.';
}

/** Remove a partial or unusable file so a later scan does not pick it up. */
function discard(file: File | null): void {
  if (!file) return;
  try {
    if (file.exists) file.delete();
  } catch (error) {
    console.warn('[loopwave] could not clean up a failed download', error);
  }
}

/**
 * Start downloading, reporting progress as it goes.
 *
 * Returns immediately with a handle. The caller needs the handle before the
 * download ends, because the only way to stop a large file is to cancel it, and
 * a promise alone gives nothing to cancel with.
 *
 * There is no size limit. A lossless album is legitimately hundreds of
 * megabytes and picking a cutoff would block real files; progress and a cancel
 * button are the honest alternative, since they let the user decide with the
 * actual number in front of them.
 */
export function downloadAudioLink(
  link: AudioLink,
  onProgress?: (snapshot: DownloadProgressSnapshot) => void,
): DownloadHandle {
  let cancelled = false;
  let destination: File | null = null;

  const task = (() => {
    try {
      // Resolved before the request so two downloads of the same name cannot
      // race onto one path: "Song.mp3" then "Song (2).mp3".
      destination = uniqueDestination(getLibraryDirectory(), link.filename);
      return File.createDownloadTask(link.url, destination, {
        onProgress: (progress) =>
          onProgress?.({
            bytesWritten: progress.bytesWritten,
            totalBytes: progress.totalBytes,
          }),
      });
    } catch (error) {
      return messageFrom(error);
    }
  })();

  if (typeof task === 'string') {
    return { outcome: Promise.resolve({ status: 'failed', message: task }), cancel: () => {} };
  }

  const outcome = (async (): Promise<DownloadOutcome> => {
    try {
      const file = await task.downloadAsync();

      // `null` means the task was paused. Nothing here pauses, so treat it the
      // same as a cancel rather than leaving the caller waiting forever.
      if (!file || cancelled) {
        discard(file ?? destination);
        return { status: 'cancelled' };
      }

      const track = await toSandboxTrack(file);
      if (!track) {
        // Reached when the bytes are not decodable audio: a login page served
        // with an audio content type, a truncated file, a DRM container. The
        // extension said otherwise, and only probing the duration finds out.
        discard(file);
        return { status: 'unplayable' };
      }

      return { status: 'saved', track };
    } catch (error) {
      discard(destination);
      if (cancelled) return { status: 'cancelled' };
      return { status: 'failed', message: messageFrom(error) };
    } finally {
      task.release();
    }
  })();

  return {
    outcome,
    cancel: () => {
      // Set before cancelling: `downloadAsync` rejects on cancel, and the catch
      // needs to already know that the rejection was asked for.
      cancelled = true;
      task.cancel();
    },
  };
}
