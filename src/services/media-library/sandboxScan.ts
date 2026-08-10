import { Directory, File, Paths } from 'expo-file-system';

import type { Track } from '../../types';
import type { ScanProgress } from './contract';
import { isSupportedAudioFile } from './metadata';
import { getLibraryDirectory, toSandboxTrack } from './importFiles';

/** Stop descending rather than following a pathological directory tree. */
const MAX_SCAN_DEPTH = 6;

/**
 * Scanning the app's own folder.
 *
 * Shared by both platforms, which is the point. iOS has nothing else to scan.
 * Android has MediaStore, but MediaStore does not index an app's private
 * directory, so files that arrived through the document picker or the in-app
 * browser live only here. An Android scan that read MediaStore alone would
 * rebuild the library without them, and since a scan replaces the track list
 * outright, every imported and downloaded track would disappear on the next
 * rescan with its file still sitting on disk and its saved loops orphaned.
 */

/** Depth limited recursive walk, collecting playable files. */
export function collectAudioFiles(
  directory: Directory,
  into: File[],
  depth = 0,
): void {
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

/**
 * Every playable file in the app's own storage, as tracks.
 *
 * Walks the LoopWave folder and the top level of Documents, so a file dropped
 * straight into the folder from the Files app is found without being imported
 * again.
 *
 * `alreadyFound` seeds the deduplication, letting a caller that has already
 * scanned elsewhere pass in what it has. Progress is reported cumulatively
 * against that same count so the scan screen's number only ever climbs.
 */
export async function scanSandboxTracks(
  onProgress?: (progress: ScanProgress) => void,
  alreadyFound = 0,
): Promise<Track[]> {
  const files: File[] = [];
  collectAudioFiles(getLibraryDirectory(), files);
  collectAudioFiles(new Directory(Paths.document), files);

  const tracks: Track[] = [];
  const seenUris = new Set<string>();

  for (const file of files) {
    if (seenUris.has(file.uri)) continue;
    seenUris.add(file.uri);

    // Duration comes from decoding the file, so the count climbs steadily
    // rather than all at once. That is what the scan screen reports.
    const track = await toSandboxTrack(file);
    if (track) {
      tracks.push(track);
      onProgress?.({ found: alreadyFound + tracks.length });
    }
  }

  return tracks;
}
