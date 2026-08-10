import * as MediaLibrary from 'expo-media-library/legacy';

import type { Track } from '../../types';
import type { MediaLibraryStrategy, PermissionState, ScanProgress } from './contract';
import { UNKNOWN_ALBUM, albumFromPath, isSupportedAudioFile, parseFilename } from './metadata';
import { makeMediaStoreTrackId } from './trackId';
import { importPickedFiles } from './importFiles';
import { scanSandboxTracks } from './sandboxScan';

/**
 * Assets fetched per page.
 *
 * Large enough that a few thousand track library is a handful of round trips,
 * small enough that the scan screen's count moves while it works instead of
 * jumping from zero to done.
 */
const PAGE_SIZE = 200;

/**
 * MediaStore backed scanning.
 *
 * Uses `expo-media-library/legacy` rather than the current `Query` API on
 * purpose: the newer `exeForMetadata()` does not return an asset's `uri`, so
 * building a playable track from it costs one extra async native call per
 * asset. The legacy call returns filename, uri, duration, and creation time in
 * a single page, which is what a library scan needs.
 */
export class AndroidMediaLibraryStrategy implements MediaLibraryStrategy {
  readonly canEnumerateSystemLibrary = true;

  readonly accessSummary =
    'LoopWave reads the music already stored on your device. Nothing is uploaded, and it never touches your photos.';

  async getPermission(): Promise<PermissionState> {
    // Android 13+ splits storage into granular permissions; asking only for
    // audio means the system prompt never mentions photos or video.
    const response = await MediaLibrary.getPermissionsAsync(false, ['audio']);
    return toPermissionState(response);
  }

  async requestPermission(): Promise<PermissionState> {
    const response = await MediaLibrary.requestPermissionsAsync(false, ['audio']);
    return toPermissionState(response);
  }

  async scan(onProgress?: (progress: ScanProgress) => void): Promise<Track[]> {
    const tracks: Track[] = [];
    let after: string | undefined;
    let hasNextPage = true;

    while (hasNextPage) {
      const page = await MediaLibrary.getAssetsAsync({
        mediaType: 'audio',
        first: PAGE_SIZE,
        after,
        sortBy: ['creationTime'],
      });

      for (const asset of page.assets) {
        const track = toTrack(asset);
        if (track) tracks.push(track);
      }

      onProgress?.({ found: tracks.length });
      after = page.endCursor;
      hasNextPage = page.hasNextPage;
    }

    // MediaStore does not index the app's private directory, so files that
    // arrived through the document picker or the in-app browser are invisible
    // to the loop above. Leaving them out would be silently destructive: a scan
    // replaces the track list outright, so every imported and downloaded track
    // would vanish on the next rescan, with the file still on disk and its
    // saved loops orphaned.
    const sandboxTracks = await scanSandboxTracks(onProgress, tracks.length);

    // A sandbox file should never also be in MediaStore, but the two sources
    // mint ids differently and a duplicate row would be worse than the check.
    const seen = new Set(tracks.map((track) => track.id));
    for (const track of sandboxTracks) {
      if (seen.has(track.id)) continue;
      seen.add(track.id);
      tracks.push(track);
    }

    return tracks;
  }

  async importFiles(): Promise<Track[]> {
    return importPickedFiles();
  }
}

function toPermissionState(response: {
  granted: boolean;
  canAskAgain: boolean;
  status: string;
}): PermissionState {
  if (response.granted) return 'granted';
  if (response.status === 'undetermined' || response.canAskAgain) return 'undetermined';
  return 'denied';
}

/**
 * Map a MediaStore asset onto a Track.
 *
 * Returns null for anything that is not really a music file. MediaStore
 * classifies ringtones, notification sounds, and voice memos as audio too, and
 * a library full of notification blips is worse than a slightly short one.
 */
function toTrack(asset: MediaLibrary.Asset): Track | null {
  if (!isSupportedAudioFile(asset.filename)) return null;
  if (asset.duration <= 0) return null;

  const parsed = parseFilename(asset.filename);
  const album = albumFromPath(asset.uri);

  return {
    // MediaStore ids are stable for as long as the file exists, which is what
    // saved loops and playlists key off.
    id: makeMediaStoreTrackId(asset.id),
    uri: asset.uri,
    title: parsed.title,
    artist: parsed.artist,
    album: album === UNKNOWN_ALBUM ? UNKNOWN_ALBUM : album,
    duration: asset.duration,
    dateAdded: asset.creationTime || asset.modificationTime || Date.now(),
    filename: asset.filename,
  };
}
