import type { LoopRegion, Track } from '../../types';

/**
 * Path separators, characters illegal on either platform, and control codes.
 * Spaces and hyphens survive, so the "Artist - Title" separator is kept.
 */
const UNSAFE = /[/\\:*?"<>|\u0000-\u001F]/g;

/** Seconds as `1m04s`, which sorts and reads better in a file listing than `1:04`. */
function stamp(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const minutes = Math.floor(safe / 60);
  const rest = safe - minutes * 60;
  const whole = Math.floor(rest);
  const tenths = Math.round((rest - whole) * 10);
  const secondsPart = `${String(whole).padStart(2, '0')}${tenths ? `.${tenths}` : ''}s`;
  return minutes > 0 ? `${minutes}m${secondsPart}` : secondsPart;
}

/**
 * Name for an exported loop clip.
 *
 * Carries the track and the exact region in the filename, because the clip
 * leaves the app: whoever receives it has no other way to know what it is or
 * where in the song it came from.
 */
export function loopClipFilename(track: Track, region: LoopRegion): string {
  const artist = track.artist.trim();
  const title = track.title.trim() || 'Loop';
  const source = artist && artist !== 'Unknown artist' ? `${artist} - ${title}` : title;

  const name = `${source} (loop ${stamp(region.start)}-${stamp(region.end)})`
    .replace(UNSAFE, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return `${name || 'Loop'}.wav`;
}
