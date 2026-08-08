import { Directory, File, Paths } from 'expo-file-system';

import type { Track } from '../../types';
import type { MediaLibraryStrategy, PermissionState, ScanProgress } from './contract';
import { isSupportedAudioFile } from './metadata';
import { getLibraryDirectory, importPickedFiles, toSandboxTrack } from './importFiles';

/** Stop descending rather than following a pathological directory tree. */
const MAX_SCAN_DEPTH = 6;

/**
 * Sandbox backed scanning for iOS.
 *
 * There is no permission to ask for and nothing to enumerate outside the app's
 * own container, because iOS keeps the Music app's library behind
 * `MPMediaLibrary`, which no Expo module exposes. What this can see is
 * everything the user has put into LoopWave: files shared to the app, dropped
 * into its folder in the Files app, or copied over with iTunes file sharing.
 *
 * The scan walks both the app's own library folder and the top level of the
 * Documents directory, so a file dropped straight into LoopWave's folder in the
 * Files app is found without the user having to import it again.
 */
export class IosMediaLibraryStrategy implements MediaLibraryStrategy {
  readonly canEnumerateSystemLibrary = false;

  readonly accessSummary =
    'iOS keeps the Music app library sealed off from other apps, so LoopWave plays audio files you add to it. Add them from the Files app, AirDrop, or by importing below.';

  /**
   * No system permission exists for this path. Reporting "unsupported" lets the
   * permission screen show the import flow instead of a prompt that would never
   * appear.
   */
  async getPermission(): Promise<PermissionState> {
    return 'unsupported';
  }

  async requestPermission(): Promise<PermissionState> {
    return 'unsupported';
  }

  async scan(onProgress?: (progress: ScanProgress) => void): Promise<Track[]> {
    const tracks: Track[] = [];
    const seenUris = new Set<string>();

    const files: File[] = [];
    collectAudioFiles(getLibraryDirectory(), files, 0);
    collectAudioFiles(new Directory(Paths.document), files, 0);

    for (const file of files) {
      if (seenUris.has(file.uri)) continue;
      seenUris.add(file.uri);

      // Duration comes from decoding the file, so the count climbs steadily
      // rather than all at once. That is what the scan screen reports.
      const track = await toSandboxTrack(file);
      if (track) {
        tracks.push(track);
        onProgress?.({ found: tracks.length });
      }
    }

    return tracks;
  }

  async importFiles(): Promise<Track[]> {
    return importPickedFiles();
  }
}

/** Depth limited recursive walk, collecting playable files. */
function collectAudioFiles(directory: Directory, into: File[], depth: number): void {
  if (depth > MAX_SCAN_DEPTH) return;
  if (!directory.exists) return;

  let entries: (Directory | File)[];
  try {
    entries = directory.list();
  } catch (error) {
    // An unreadable directory is skipped rather than failing the whole scan.
    console.warn('[loopwave] could not list', directory.uri, error);
    return;
  }

  for (const entry of entries) {
    if (entry instanceof Directory) {
      collectAudioFiles(entry, into, depth + 1);
      continue;
    }
    if (isSupportedAudioFile(entry.name)) into.push(entry);
  }
}
