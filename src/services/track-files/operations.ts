import { File } from 'expo-file-system';
import * as MediaLibrary from 'expo-media-library/legacy';

import type { Track } from '../../types';
import { trackOrigin } from '../media-library/trackId';
import { capabilitiesFor } from './capabilities';
import type { FileOperationResult, RenamedFile, TrackFileOperations } from './contract';

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Native file operations.
 *
 * Two very different mechanisms behind one contract:
 *
 * - Files in the app sandbox are ours, so `expo-file-system` renames and
 *   deletes them outright.
 * - Android MediaStore entries belong to the system. `deleteAssetsAsync` wraps
 *   `MediaStore.createDeleteRequest`, which shows a confirmation the app does
 *   not control and returns false if the user declines. There is no rename
 *   equivalent at all, which is why `capabilitiesFor` reports it as impossible.
 */
class NativeTrackFileOperations implements TrackFileOperations {
  async renameFile(
    track: Track,
    newFilename: string,
  ): Promise<FileOperationResult & { file?: RenamedFile }> {
    const capabilities = capabilitiesFor(track);
    if (!capabilities.canRenameFile) {
      return {
        ok: false,
        reason: 'unsupported',
        message: capabilities.renameLimitation ?? 'This file cannot be renamed.',
      };
    }

    try {
      const file = new File(track.uri);
      if (!file.exists) {
        return { ok: false, reason: 'failed', message: 'The file is no longer on this device.' };
      }

      // Refuse rather than silently clobber a different track.
      const sibling = new File(file.parentDirectory, newFilename);
      if (sibling.exists && sibling.uri !== file.uri) {
        return {
          ok: false,
          reason: 'failed',
          message: 'Another file in this folder already has that name.',
        };
      }

      file.rename(newFilename);
      // `rename` mutates in place, so read the new location back off the object
      // rather than rebuilding the path by hand.
      return { ok: true, file: { uri: file.uri, filename: file.name } };
    } catch (error) {
      return { ok: false, reason: 'failed', message: describe(error) };
    }
  }

  async deleteFile(track: Track): Promise<FileOperationResult> {
    const origin = trackOrigin(track.id);

    if (origin === 'media-store') {
      try {
        // Strip the prefix back off: MediaStore wants its own asset id.
        const assetId = track.id.slice(track.id.indexOf(':') + 1);
        const deleted = await MediaLibrary.deleteAssetsAsync([assetId]);
        // False here means the user said no in the system dialog.
        return deleted ? { ok: true } : { ok: false, reason: 'cancelled' };
      } catch (error) {
        return { ok: false, reason: 'failed', message: describe(error) };
      }
    }

    if (origin === 'sandbox') {
      try {
        const file = new File(track.uri);
        // Already gone is the outcome the caller wanted.
        if (file.exists) file.delete();
        return { ok: true };
      } catch (error) {
        return { ok: false, reason: 'failed', message: describe(error) };
      }
    }

    return {
      ok: false,
      reason: 'unsupported',
      message: 'This track has no file on this device to delete.',
    };
  }
}

export const trackFileOperations: TrackFileOperations = new NativeTrackFileOperations();
