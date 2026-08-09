import type { LoopRegion } from '../../types';

export interface SampleBounds {
  /** First sample of the region, inclusive. */
  start: number;
  /** One past the last sample, so `end - start` is the frame count. */
  end: number;
  frames: number;
}

/**
 * Turn a loop region in seconds into sample indices inside a decoded buffer.
 *
 * Clamped at both ends, because a region can outlive the thing it was measured
 * against: a saved loop is stored in seconds, and the duration the app knew
 * when the user set it may differ slightly from what the decoder reports.
 * Reading past the end of a channel would hand out uninitialised memory.
 *
 * Returns null when nothing usable is left, so the caller reports a clear error
 * rather than exporting a zero length file.
 */
export function sampleBoundsFor(
  region: LoopRegion,
  sampleRate: number,
  totalSamples: number,
): SampleBounds | null {
  if (!Number.isFinite(sampleRate) || sampleRate <= 0) return null;
  if (!Number.isFinite(totalSamples) || totalSamples <= 0) return null;

  const start = clampIndex(Math.floor(region.start * sampleRate), totalSamples);
  const end = clampIndex(Math.ceil(region.end * sampleRate), totalSamples);

  if (end <= start) return null;
  return { start, end, frames: end - start };
}

function clampIndex(value: number, totalSamples: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  if (value > totalSamples) return totalSamples;
  return value;
}
