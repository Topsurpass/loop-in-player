/**
 * Filename derived track metadata.
 *
 * Neither platform hands back embedded ID3 tags through an Expo module:
 * `expo-media-library` reports filename, duration, and album membership but no
 * artist, and on iOS there is no media library access at all (see
 * `./contract.ts`). Filenames are what is actually available, and music files
 * on a device follow a small number of well known naming conventions.
 *
 * Every function here is pure so the conventions are covered by unit tests
 * rather than discovered on a user's phone.
 */

export const UNKNOWN_ARTIST = 'Unknown artist';
export const UNKNOWN_ALBUM = 'Unknown album';

/** Audio containers worth scanning for. Anything else is skipped. */
export const SUPPORTED_AUDIO_EXTENSIONS = [
  'mp3',
  'm4a',
  'aac',
  'wav',
  'flac',
  'ogg',
  'opus',
  'aiff',
  'aif',
  'caf',
  'mp4',
  'wma',
] as const;

export interface ParsedMetadata {
  title: string;
  artist: string;
  /** Leading track number when the filename carries one. */
  trackNumber: number | null;
}

/** Strip the extension, returning the bare name. */
export function stripExtension(filename: string): string {
  const lastDot = filename.lastIndexOf('.');
  if (lastDot <= 0) return filename;
  return filename.slice(0, lastDot);
}

/** Lowercase extension without the dot, or empty string when there is none. */
export function getExtension(filename: string): string {
  const lastDot = filename.lastIndexOf('.');
  if (lastDot <= 0 || lastDot === filename.length - 1) return '';
  return filename.slice(lastDot + 1).toLowerCase();
}

export function isSupportedAudioFile(filename: string): boolean {
  return (SUPPORTED_AUDIO_EXTENSIONS as readonly string[]).includes(getExtension(filename));
}

/**
 * Separators used between artist and title. The unicode dashes matter because
 * a lot of downloaded files use them instead of a hyphen.
 */
const SEPARATOR = /\s+[-–—]\s+/;

/** Leading "01 ", "01. ", "01 - ", "1) " and similar. */
const LEADING_TRACK_NUMBER = /^(\d{1,3})\s*[-.)]?\s+/;

/**
 * Parse "Artist - Title" style filenames.
 *
 * Conventions handled, in the order they are tried:
 *
 *   "05 - Radiohead - Let Down.mp3" -> track 5, Radiohead, Let Down
 *   "Radiohead - Let Down.mp3"      -> Radiohead, Let Down
 *   "05. Let Down.mp3"              -> track 5, unknown artist, Let Down
 *   "Let Down.mp3"                  -> unknown artist, Let Down
 *
 * A filename that separates into more than two parts keeps the first as the
 * artist and rejoins the rest, so "Bill Evans - Waltz - Take 2" does not lose
 * half its title.
 */
export function parseFilename(filename: string): ParsedMetadata {
  const base = stripExtension(filename).trim();

  const numberMatch = base.match(LEADING_TRACK_NUMBER);
  const trackNumber = numberMatch ? Number.parseInt(numberMatch[1], 10) : null;
  const withoutNumber = numberMatch ? base.slice(numberMatch[0].length) : base;

  const parts = withoutNumber.split(SEPARATOR).map((part) => part.trim()).filter(Boolean);

  if (parts.length >= 2) {
    return {
      artist: parts[0],
      title: parts.slice(1).join(' - '),
      trackNumber,
    };
  }

  return {
    artist: UNKNOWN_ARTIST,
    title: parts[0] ?? withoutNumber.trim() ?? base,
    trackNumber,
  };
}

/**
 * Derive an album name from the folder a file sits in.
 *
 * Music copied onto a device is nearly always foldered by album, so the parent
 * directory is a better guess than nothing. Generic container folders are
 * rejected so a loose file does not end up in an album called "Music".
 */
const GENERIC_FOLDER_NAMES = new Set([
  'music',
  'audio',
  'downloads',
  'download',
  'documents',
  'media',
  'files',
  'imports',
  'loopwave',
  '',
]);

export function albumFromPath(uri: string): string {
  // Drop the scheme, any query string, and the filename itself.
  const path = uri.replace(/^[a-z]+:\/\//i, '').split('?')[0];
  const segments = path.split('/').filter(Boolean);
  if (segments.length < 2) return UNKNOWN_ALBUM;

  const parent = decodeURIComponent(segments[segments.length - 2]);
  if (GENERIC_FOLDER_NAMES.has(parent.toLowerCase())) return UNKNOWN_ALBUM;
  return parent;
}
