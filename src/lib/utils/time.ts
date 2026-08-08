import { clamp } from './math';

/**
 * Format seconds as `m:ss`, or `h:mm:ss` once the value passes an hour.
 * Negative and non-finite input clamps to zero so the UI never shows "NaN:aN".
 */
export function formatDuration(seconds: number): string {
  const safe = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
  const total = Math.floor(safe);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${minutes}:${String(secs).padStart(2, '0')}`;
}

/**
 * Format with tenths, for example `1:04.3`. Used on the loop markers where a
 * user nudging by 0.5s needs to see the change land.
 */
export function formatPreciseDuration(seconds: number): string {
  const safe = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
  const minutes = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${minutes}:${secs.toFixed(1).padStart(4, '0')}`;
}

/** Human summary of a library size, for example "128 songs - 7 hr 12 min". */
export function formatLibrarySummary(trackCount: number, totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.round((totalSeconds % 3600) / 60);
  const songs = `${trackCount} ${trackCount === 1 ? 'song' : 'songs'}`;
  if (hours > 0) return `${songs} · ${hours} hr ${minutes} min`;
  return `${songs} · ${minutes} min`;
}

/** Fraction of the way through a track, in [0, 1]. Safe on zero-length tracks. */
export function progressRatio(position: number, duration: number): number {
  if (!Number.isFinite(duration) || duration <= 0) return 0;
  return clamp(position / duration, 0, 1);
}
