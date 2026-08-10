import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';

import type { Track } from '../../types';
import { makeSandboxTrackId } from './trackId';
import { albumFromPath, getExtension, isSupportedAudioFile, parseFilename } from './metadata';
import { probeDuration } from './durationProbe';

/** Folder inside the app sandbox that holds imported audio. */
export const LIBRARY_FOLDER_NAME = 'LoopWave';

/** The app's own music folder, created on first use. */
export function getLibraryDirectory(): Directory {
  const directory = new Directory(Paths.document, LIBRARY_FOLDER_NAME);
  if (!directory.exists) directory.create({ intermediates: true });
  return directory;
}

/** Strip path separators and characters that break on either filesystem. */
function sanitizeFilename(name: string): string {
  return name.replace(/[/\\:*?"<>|]/g, '_').trim() || 'track';
}

/**
 * Pick a name that does not collide with a file already imported.
 * "Song.mp3" becomes "Song (2).mp3" rather than overwriting.
 */
export function uniqueDestination(directory: Directory, filename: string): File {
  const safe = sanitizeFilename(filename);
  const extension = getExtension(safe);
  const suffix = extension ? `.${extension}` : '';
  const stem = extension ? safe.slice(0, -suffix.length) : safe;

  let candidate = new File(directory, safe);
  let counter = 2;
  while (candidate.exists) {
    candidate = new File(directory, `${stem} (${counter})${suffix}`);
    counter += 1;
  }
  return candidate;
}

/**
 * Build a Track from a file inside the app sandbox.
 *
 * The id is a hash of the filename rather than the absolute path: iOS rewrites
 * the sandbox container UUID on some restores and reinstalls, and keying on the
 * full path would orphan every saved loop when that happens.
 */
export async function toSandboxTrack(file: File): Promise<Track | null> {
  if (!isSupportedAudioFile(file.name)) return null;

  const parsed = parseFilename(file.name);
  const duration = await probeDuration(file.uri);
  if (duration <= 0) return null;

  return {
    id: makeSandboxTrackId(file.name),
    uri: file.uri,
    title: parsed.title,
    artist: parsed.artist,
    album: albumFromPath(file.uri),
    duration,
    dateAdded: file.creationTime ?? file.modificationTime ?? Date.now(),
    filename: file.name,
    size: file.size ?? undefined,
  };
}

/**
 * Let the user choose audio files and copy them into the app's library folder.
 *
 * Copying rather than referencing in place is deliberate: a picked URI is a
 * temporary, security scoped handle on iOS and a revocable content URI on
 * Android. Either one stops resolving later, which would break saved loops
 * pointing at it. Owning the file makes the library durable.
 */
export async function importPickedFiles(): Promise<Track[]> {
  const result = await DocumentPicker.getDocumentAsync({
    type: 'audio/*',
    multiple: true,
    // Gives a readable local copy to work from, sidestepping scoped URI access.
    copyToCacheDirectory: true,
  });

  if (result.canceled) return [];

  const directory = getLibraryDirectory();
  const imported: Track[] = [];

  for (const asset of result.assets) {
    try {
      if (!isSupportedAudioFile(asset.name)) continue;

      const source = new File(asset.uri);
      if (!source.exists) continue;

      const destination = uniqueDestination(directory, asset.name);
      await source.copy(destination);

      const track = await toSandboxTrack(new File(destination.uri));
      if (track) imported.push(track);
    } catch (error) {
      // One unreadable file must not abandon the rest of the selection.
      console.warn('[loopwave] failed to import', asset.name, error);
    }
  }

  return imported;
}
