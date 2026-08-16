/**
 * Where the recorded voice sits on the music's timeline.
 *
 * This is the whole difficulty of overdubbing on a phone, and it is worth being
 * precise about why. Two clocks are involved and neither starts when you ask it
 * to. Between the app writing a sample and the speaker moving air there is
 * output latency; between a sound reaching the microphone and the app receiving
 * that sample there is input latency; and the two `start` calls do not land on
 * the same instant either. Sum those and a take can be a fifth of a second out,
 * which is the difference between "in the pocket" and "obviously wrong".
 *
 * The fix is in two halves.
 *
 * The start skew, which is the largest and least predictable part, is removed
 * structurally: the moment recording begins, the player's position is read and
 * kept as `anchorSeconds`. Because `currentTime` on expo-audio is a synchronous
 * JSI read rather than a round trip, that anchor is taken within the same tick
 * and does not drift.
 *
 * What is left is round-trip hardware latency, which no cross-platform API
 * reports honestly. That becomes a single number the user can measure once (see
 * `clickDetect.ts`) or nudge by hand, stored per device.
 *
 * Everything here is pure so both halves can be tested without a microphone.
 */

/** Compensation is stored in milliseconds; a sample count would not survive a rate change. */
export const MIN_LATENCY_MS = -250;
export const MAX_LATENCY_MS = 500;

/**
 * Typical round-trip latency, used until the user measures or adjusts.
 *
 * Android's audio stack is the reason this is not zero. A value that is roughly
 * right beats a value that is exactly zero and always wrong.
 */
export const DEFAULT_LATENCY_MS = 120;

export interface AlignmentInput {
  /** Player position, in seconds, at the instant recording started. */
  anchorSeconds: number;
  /**
   * Latency compensation in milliseconds. Positive moves the voice *earlier*,
   * which is the normal direction: the microphone hears everything late.
   */
  latencyMs: number;
  /** Where the mixed output begins on the music timeline. */
  startSeconds: number;
  /** How much music the output covers, from `startSeconds`. */
  regionSeconds: number;
  /** Length of the recording. */
  voiceSeconds: number;
  sampleRate: number;
}

export interface AlignmentPlan {
  /** Output sample index where the voice begins. Never negative. */
  voiceStartSample: number;
  /** Leading voice samples dropped because they land before the output starts. */
  voiceSkipSamples: number;
  /** Voice samples actually used. */
  voiceUsedSamples: number;
  /** Total length of the mix. */
  outputSamples: number;
  /** Where voice sample 0 falls on the music timeline, for display. */
  voiceStartSeconds: number;
}

export function clampLatencyMs(latencyMs: number): number {
  if (!Number.isFinite(latencyMs)) return DEFAULT_LATENCY_MS;
  return Math.min(MAX_LATENCY_MS, Math.max(MIN_LATENCY_MS, Math.round(latencyMs)));
}

/**
 * Work out the trim, the padding, and the length of the mix.
 *
 * Two things can happen at the front. If compensation pulls the voice back
 * before the output starts, the overhanging samples are dropped rather than
 * shifting the music to accommodate them: the music is the reference and does
 * not move. If the recording started after the output does, the voice is padded
 * with silence instead.
 *
 * At the back the mix grows to hold whatever is longer. Someone who kept
 * singing past the end of the region meant to, and truncating that to the
 * music's length would quietly cut the take.
 */
export function planAlignment(input: AlignmentInput): AlignmentPlan {
  const sampleRate = input.sampleRate;
  if (!Number.isFinite(sampleRate) || sampleRate <= 0) {
    throw new Error(`planAlignment needs a positive sample rate, received ${sampleRate}`);
  }

  const latencySeconds = clampLatencyMs(input.latencyMs) / 1000;
  const voiceStartSeconds = input.anchorSeconds - latencySeconds;

  const regionSamples = Math.max(0, Math.round(Math.max(0, input.regionSeconds) * sampleRate));
  const voiceTotalSamples = Math.max(0, Math.round(Math.max(0, input.voiceSeconds) * sampleRate));

  // Where voice sample 0 lands relative to the start of the output. Negative
  // means the compensation pulled it in front of the output's first sample.
  const rawOffset = Math.round((voiceStartSeconds - input.startSeconds) * sampleRate);

  const voiceSkipSamples = Math.min(voiceTotalSamples, Math.max(0, -rawOffset));
  const voiceStartSample = Math.max(0, rawOffset);
  const voiceUsedSamples = Math.max(0, voiceTotalSamples - voiceSkipSamples);

  const outputSamples = Math.max(regionSamples, voiceStartSample + voiceUsedSamples);

  return {
    voiceStartSample,
    voiceSkipSamples,
    voiceUsedSamples,
    outputSamples,
    voiceStartSeconds,
  };
}

/**
 * Plain-language description of a compensation value, for the adjustment slider.
 *
 * Says what the control does rather than naming the quantity, because "voice
 * moved 120 ms earlier" is actionable while "latency: 120 ms" is trivia.
 */
export function describeLatency(latencyMs: number): string {
  const value = clampLatencyMs(latencyMs);
  if (value === 0) return 'No shift';
  if (value > 0) return `Voice ${value} ms earlier`;
  return `Voice ${Math.abs(value)} ms later`;
}
