/**
 * Measuring round-trip latency by hearing a click come back.
 *
 * Manual adjustment works, but it asks the user to find a number by ear, which
 * is slow and only as good as their patience. The honest way is to measure it:
 * play a click through the speaker with the microphone open, find where it
 * lands in the recording, and the delay is the answer. That covers output
 * latency, input latency and the driver buffers in between, all at once, on the
 * actual device, without any platform API needing to be truthful.
 *
 * This half is pure, so the detector can be proven against synthetic buffers
 * with known answers and known noise instead of being trusted on a phone.
 */

export interface OnsetOptions {
  /**
   * Fraction of the peak that counts as the attack having begun. The click is
   * an impulse, so its rise is near vertical and this is not sensitive.
   */
  attackFraction?: number;
  /** How far above the noise floor the peak must be to count as a click. */
  minSignalToNoise?: number;
  /** Absolute floor, so a silent recording is rejected rather than measured. */
  minPeak?: number;
}

export interface OnsetResult {
  /** Seconds from the start of the recording to the click's attack. */
  onsetSeconds: number;
  peak: number;
  noiseFloor: number;
}

const DEFAULT_ATTACK_FRACTION = 0.25;
const DEFAULT_MIN_SIGNAL_TO_NOISE = 6;
const DEFAULT_MIN_PEAK = 0.02;

/**
 * Median absolute amplitude, used as the noise floor.
 *
 * Median rather than mean because the click itself is in the buffer. A mean
 * would be dragged up by the very thing being measured against, and a loud
 * enough click would raise the floor above its own detection threshold.
 */
function medianAbsolute(samples: Float32Array): number {
  if (samples.length === 0) return 0;

  const magnitudes = new Float32Array(samples.length);
  for (let index = 0; index < samples.length; index += 1) {
    magnitudes[index] = Math.abs(samples[index] ?? 0);
  }
  magnitudes.sort();

  const middle = magnitudes.length >> 1;
  return magnitudes.length % 2 === 0
    ? ((magnitudes[middle - 1] ?? 0) + (magnitudes[middle] ?? 0)) / 2
    : (magnitudes[middle] ?? 0);
}

/**
 * Find where the click starts.
 *
 * Locating the peak and then walking *backwards* to the attack, rather than
 * scanning forward for the first threshold crossing. A forward scan triggers on
 * whatever noise happens to cross first, and gets the answer wrong by however
 * long before the click that noise occurred. Working back from the loudest
 * point is anchored to the click itself.
 *
 * Returns `null` when there is nothing convincing, which is the common failure:
 * the phone was muted, the click never played, or the room drowned it. A wrong
 * measurement silently applied to every future take is far worse than saying
 * the measurement did not work.
 */
export function detectOnset(
  samples: Float32Array,
  sampleRate: number,
  options: OnsetOptions = {},
): OnsetResult | null {
  if (sampleRate <= 0 || samples.length === 0) return null;

  const attackFraction = options.attackFraction ?? DEFAULT_ATTACK_FRACTION;
  const minSignalToNoise = options.minSignalToNoise ?? DEFAULT_MIN_SIGNAL_TO_NOISE;
  const minPeak = options.minPeak ?? DEFAULT_MIN_PEAK;

  let peak = 0;
  let peakIndex = 0;
  for (let index = 0; index < samples.length; index += 1) {
    const magnitude = Math.abs(samples[index] ?? 0);
    if (magnitude > peak) {
      peak = magnitude;
      peakIndex = index;
    }
  }

  if (peak < minPeak) return null;

  const noiseFloor = medianAbsolute(samples);
  // A floor of exactly zero means a synthetic or gated buffer; the ratio test
  // would divide by it, and silence around a clear peak is not a reason to
  // reject.
  if (noiseFloor > 0 && peak / noiseFloor < minSignalToNoise) return null;

  const threshold = peak * attackFraction;
  let onsetIndex = peakIndex;
  while (onsetIndex > 0 && Math.abs(samples[onsetIndex - 1] ?? 0) >= threshold) {
    onsetIndex -= 1;
  }

  return { onsetSeconds: onsetIndex / sampleRate, peak, noiseFloor };
}

export interface LatencyMeasurement {
  latencyMs: number;
  peak: number;
  noiseFloor: number;
}

/**
 * Turn a detected onset into a compensation value.
 *
 * `clickDelaySeconds` is the gap deliberately left between opening the
 * microphone and playing the click, so the recording has a moment of room tone
 * to establish a noise floor from. Subtracting it leaves the part that is
 * actually the hardware's fault.
 */
export function measureLatency(
  onset: OnsetResult,
  clickDelaySeconds: number,
): LatencyMeasurement | null {
  const latencyMs = Math.round((onset.onsetSeconds - clickDelaySeconds) * 1000);

  // A click that appears to arrive before it was played means the detector
  // locked onto something else. Negative round-trip latency is not physical.
  if (latencyMs < 0) return null;

  return { latencyMs, peak: onset.peak, noiseFloor: onset.noiseFloor };
}

/**
 * A short percussive burst to measure with.
 *
 * A single sample spike would be ideal in theory and useless in practice: it
 * has almost no energy, so a phone speaker barely reproduces it and the
 * microphone barely hears it. A few milliseconds of decaying tone is loud
 * enough to survive the trip while still rising fast enough that the attack is
 * unambiguous.
 */
export function generateClick(sampleRate: number, durationSeconds = 0.01): Float32Array {
  const frames = Math.max(1, Math.round(sampleRate * durationSeconds));
  const click = new Float32Array(frames);
  const frequency = 2000;

  for (let index = 0; index < frames; index += 1) {
    const t = index / sampleRate;
    // Exponential decay to a near-silent tail, so the burst does not end on a
    // step that would itself read as a transient.
    const envelope = Math.exp(-t * 400);
    click[index] = Math.sin(2 * Math.PI * frequency * t) * envelope * 0.9;
  }

  return click;
}
