/**
 * Deterministic placeholder waveform data.
 *
 * IMPORTANT: these peaks are generated from the track's id, not from its audio.
 * They are a stable visual scaffold for the scrubber and the A-B region, not an
 * analysis of the file. See `README.md` in this directory for why, and for what
 * replacing them would take.
 *
 * Two properties matter and are covered by tests:
 *
 * - Deterministic. The same track always draws the same shape, so the waveform
 *   does not reshuffle itself every time the player screen mounts, which would
 *   make the A and B markers look like they had moved.
 * - Bounded. Every value is in [0, 1] so the view can scale without clamping.
 */
import { clamp } from '../../lib/utils/math';
import { createSeededRandom, hashString } from '../../lib/utils/hash';

/** Floor on a bar's height, so quiet passages still render as a visible line. */
const MIN_PEAK = 0.06;

/** Roughly how many seconds of audio one generated "section" covers. */
const SECONDS_PER_SECTION = 25;

/**
 * Build `sampleCount` peaks for a track.
 *
 * The shape is layered to read as music rather than as noise: slow section
 * envelopes give it verse and chorus structure, a fast oscillation gives it
 * beat texture, and a smoothed random walk keeps neighbouring bars related
 * instead of spiky.
 */
export function generatePeaks(seed: number, sampleCount: number, durationSeconds: number): number[] {
  if (sampleCount <= 0) return [];

  const random = createSeededRandom(seed);
  const safeDuration = Number.isFinite(durationSeconds) && durationSeconds > 0 ? durationSeconds : 180;

  // One loudness level per section, interpolated between, which is what gives
  // the waveform its large scale structure.
  const sectionCount = Math.max(3, Math.round(safeDuration / SECONDS_PER_SECTION));
  const sections = Array.from({ length: sectionCount }, () => 0.45 + random() * 0.55);

  const peaks: number[] = new Array(sampleCount);
  let smoothed = 0.35;

  for (let index = 0; index < sampleCount; index += 1) {
    const position = sampleCount === 1 ? 0 : index / (sampleCount - 1);

    // Interpolate between the two sections this bar falls between.
    const sectionPosition = position * (sectionCount - 1);
    const lower = Math.floor(sectionPosition);
    const upper = Math.min(sectionCount - 1, lower + 1);
    const blend = sectionPosition - lower;
    const sectionLevel = sections[lower] * (1 - blend) + sections[upper] * blend;

    // Fast oscillation standing in for beat emphasis.
    const beat = 0.88 + 0.12 * Math.abs(Math.sin(index * 0.7));

    // Random walk, weighted towards the previous value so bars stay related.
    smoothed = smoothed * 0.62 + random() * 0.38;

    // Taper the first and last two percent so the waveform does not start and
    // stop on a hard edge.
    const fade = Math.min(1, position / 0.02) * Math.min(1, (1 - position) / 0.02);

    const value = sectionLevel * beat * (0.35 + smoothed * 0.65) * fade;
    peaks[index] = clamp(Math.max(value, MIN_PEAK * fade), 0, 1);
  }

  return peaks;
}

/** Stable seed for a track. Same track, same waveform, on every device. */
export function seedForTrack(trackId: string): number {
  return hashString(trackId);
}
