import type { Track } from '../../types';
import { trackOrigin, type TrackOrigin } from '../media-library/trackId';

export interface TrackFileCapabilities {
  /** The file on disk can be renamed. */
  canRenameFile: boolean;
  /** The file can be removed from the device. */
  canDeleteFile: boolean;
  /**
   * Deleting shows a system confirmation the app does not control, so LoopWave
   * should not put its own confirmation in front of it as well.
   */
  deleteAsksSystemPermission: boolean;
  /**
   * Why the file cannot be renamed, for the UI to explain rather than just
   * greying a button out. Null when it can.
   */
  renameLimitation: string | null;
}

/**
 * What may be done to a track's file.
 *
 * Pure, and driven entirely by where the file lives:
 *
 * - **sandbox**: files the app owns. Full control through `expo-file-system`.
 * - **media-store**: Android's shared music collection. No Expo API can rename
 *   or move these; only `MediaStore.createDeleteRequest`, which
 *   `expo-media-library` wraps and which prompts the user. Renaming would need
 *   `MANAGE_EXTERNAL_STORAGE`, which the Play Store restricts to file managers.
 * - **ephemeral**: browser object URLs. There is no file to act on at all.
 *
 * Rename is never actually blocked in the UI: where the file cannot be renamed,
 * the app stores a library-only title instead. These flags only decide whether
 * the rename reaches the filesystem, and what the UI tells the user about it.
 */
export function capabilitiesFor(track: Track): TrackFileCapabilities {
  return capabilitiesForOrigin(trackOrigin(track.id));
}

export function capabilitiesForOrigin(origin: TrackOrigin): TrackFileCapabilities {
  switch (origin) {
    case 'sandbox':
      return {
        canRenameFile: true,
        canDeleteFile: true,
        deleteAsksSystemPermission: false,
        renameLimitation: null,
      };

    case 'media-store':
      return {
        canRenameFile: false,
        canDeleteFile: true,
        deleteAsksSystemPermission: true,
        renameLimitation:
          'Android does not let apps rename music in your shared library, so this name is saved in LoopWave only. The file itself keeps its current name.',
      };

    case 'ephemeral':
      return {
        canRenameFile: false,
        canDeleteFile: false,
        deleteAsksSystemPermission: false,
        renameLimitation:
          'Files opened in a browser tab cannot be changed on disk, so this name is saved in LoopWave only.',
      };

    case 'unknown':
    default:
      return {
        canRenameFile: false,
        canDeleteFile: false,
        deleteAsksSystemPermission: false,
        renameLimitation: 'This name is saved in LoopWave only.',
      };
  }
}

/**
 * Characters a filename may not contain: path separators, the set Windows
 * and macOS reject, and control characters. Spaces and hyphens are
 * deliberately allowed, since both are ordinary in track names.
 */
const UNSAFE_FILENAME_CHARACTERS = /[/\\:*?"<>|\u0000-\u001F]/g;

/**
 * Build the filename a renamed track should get.
 *
 * Keeps the original extension, because the extension is what tells the decoder
 * what the file is; letting a user rename "song.mp3" to "song" would produce a
 * file the player can no longer identify.
 *
 * Returns null when the requested name has nothing usable in it, so the caller
 * can reject rather than write out a file called ".mp3".
 */
export function buildRenamedFilename(currentFilename: string, newTitle: string): string | null {
  const lastDot = currentFilename.lastIndexOf('.');
  const extension = lastDot > 0 ? currentFilename.slice(lastDot) : '';

  const stem = newTitle
    .replace(UNSAFE_FILENAME_CHARACTERS, ' ')
    // Collapse runs of whitespace and trim, so " a  b " becomes "a b".
    .replace(/\s+/g, ' ')
    .trim()
    // A leading dot would make the file hidden on both platforms.
    .replace(/^\.+/, '')
    .trim();

  if (stem.length === 0) return null;
  return `${stem}${extension}`;
}
