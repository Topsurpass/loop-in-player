import type { AlignmentPlan } from './alignment';

/**
 * Summing the backing track and the recorded voice into one buffer.
 *
 * Pure float maths on plain arrays, deliberately kept away from anything that
 * decodes or writes a file. Mixing is where a take is quietly ruined, by a
 * sample rate mismatch or by clipping, and both are much easier to reason about
 * and test as arithmetic than as a file on a device.
 */

/** Anything above this would clip when written as 16-bit PCM. */
const FULL_SCALE = 1;

/**
 * Resample with linear interpolation.
 *
 * The recorder and the source file do not have to agree on a rate: a track
 * might be 48 kHz while the recording preset is 44.1 kHz. Mixing those without
 * conversion does not sound like a glitch, it sounds like the voice is in the
 * wrong key and drifts steadily out of time, which is easy to misread as a
 * latency problem and chase forever.
 *
 * Linear interpolation rather than a windowed sinc: the error sits in the very
 * top octave, the two rates in play differ by under ten percent, and the whole
 * thing has to run on a phone without a DSP library.
 */
export function resampleLinear(
  input: Float32Array,
  fromRate: number,
  toRate: number,
): Float32Array {
  if (fromRate <= 0 || toRate <= 0) {
    throw new Error(`resampleLinear needs positive rates, received ${fromRate} and ${toRate}`);
  }
  if (fromRate === toRate || input.length === 0) return input;

  const ratio = fromRate / toRate;
  const outputLength = Math.max(1, Math.round(input.length / ratio));
  const output = new Float32Array(outputLength);

  for (let index = 0; index < outputLength; index += 1) {
    const position = index * ratio;
    const left = Math.floor(position);
    const right = Math.min(input.length - 1, left + 1);
    const fraction = position - left;

    const a = input[left] ?? 0;
    const b = input[right] ?? 0;
    output[index] = a + (b - a) * fraction;
  }

  return output;
}

/** Average every channel down to one, which is what a voice track becomes. */
export function toMono(channels: readonly Float32Array[]): Float32Array {
  if (channels.length === 0) return new Float32Array(0);
  const first = channels[0];
  if (!first) return new Float32Array(0);
  if (channels.length === 1) return first;

  const length = channels.reduce(
    (shortest, channel) => Math.min(shortest, channel.length),
    Number.POSITIVE_INFINITY,
  );
  const frames = Number.isFinite(length) ? length : 0;
  const mono = new Float32Array(frames);

  for (let index = 0; index < frames; index += 1) {
    let sum = 0;
    for (const channel of channels) sum += channel[index] ?? 0;
    mono[index] = sum / channels.length;
  }

  return mono;
}

export interface MixGains {
  music: number;
  voice: number;
}

export interface MixResult {
  channels: Float32Array[];
  /**
   * Loudest sample before limiting. Above 1 means the take would have clipped.
   */
  peak: number;
  /**
   * Gain applied to bring the peak back to full scale, or 1 when none was
   * needed. Surfaced so the UI can say the levels were pulled down rather than
   * leaving the user wondering why the mix is quieter than the take.
   */
  limiterGain: number;
}

/**
 * Lay the voice over the music according to a plan.
 *
 * The music is the reference and never moves; only the voice is offset, padded
 * or trimmed. Where the mix runs past the end of the music, the music simply
 * contributes silence.
 *
 * Clipping is handled by measuring first and scaling once, rather than clamping
 * each sample as it is written. Clamping is what produces the harsh crunch on a
 * loud take: it flattens every peak independently and adds harmonics that were
 * never played. One gain change across the whole file is inaudible by
 * comparison, and it is reported so it can be explained.
 */
export function mixOverdub(
  musicChannels: readonly Float32Array[],
  voice: Float32Array,
  plan: AlignmentPlan,
  gains: MixGains,
): MixResult {
  const channelCount = Math.max(1, musicChannels.length);
  const frames = plan.outputSamples;

  const channels: Float32Array[] = [];
  for (let index = 0; index < channelCount; index += 1) {
    channels.push(new Float32Array(frames));
  }

  let peak = 0;

  for (let frame = 0; frame < frames; frame += 1) {
    // The voice is mono and goes to every channel at the same level, so it sits
    // in the centre of the image the way a lead vocal does.
    const voiceIndex = frame - plan.voiceStartSample + plan.voiceSkipSamples;
    const withinVoice =
      frame >= plan.voiceStartSample &&
      frame < plan.voiceStartSample + plan.voiceUsedSamples;
    const voiceSample = withinVoice ? (voice[voiceIndex] ?? 0) * gains.voice : 0;

    for (let channel = 0; channel < channelCount; channel += 1) {
      const source = musicChannels[channel];
      const musicSample = (source?.[frame] ?? 0) * gains.music;

      const value = musicSample + voiceSample;
      channels[channel]![frame] = value;

      const magnitude = Math.abs(value);
      if (magnitude > peak) peak = magnitude;
    }
  }

  const limiterGain = peak > FULL_SCALE ? FULL_SCALE / peak : 1;

  if (limiterGain !== 1) {
    for (const channel of channels) {
      for (let frame = 0; frame < frames; frame += 1) {
        channel[frame] = (channel[frame] ?? 0) * limiterGain;
      }
    }
  }

  return { channels, peak, limiterGain };
}
