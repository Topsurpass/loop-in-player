import { artworkGradients } from '../../theme/tokens';
import { hashString } from './hash';

/**
 * Pick a stand-in cover gradient for a track.
 *
 * Deterministic on the track id, so a song keeps the same colours between
 * launches and a library list does not shimmer as it re-renders.
 */
export function gradientForTrack(trackId: string): readonly [string, string] {
  const index = hashString(trackId) % artworkGradients.length;
  return artworkGradients[index];
}

/**
 * Up to two initials for the artwork placeholder, for example "Hey Jude" -> "HJ".
 * Falls back to a musical note when the title has no usable letters.
 */
export function initialsForTitle(title: string): string {
  const words = title
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);

  if (words.length === 0) return '♪';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}
