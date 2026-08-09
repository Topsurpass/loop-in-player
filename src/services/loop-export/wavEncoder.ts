/**
 * Minimal 16-bit PCM WAV encoder.
 *
 * WAV rather than a compressed format because nothing in the Expo module set
 * can encode mp3 or aac, and the one library that could (ffmpeg-kit) was retired
 * in early 2025 with its binaries pulled. WAV needs no encoder at all: it is a
 * 44 byte header in front of raw samples, which is a few lines of pure code and
 * plays everywhere a shared file might land.
 *
 * The cost is size, roughly 10MB per minute of stereo CD-quality audio. Loops
 * are practice passages of a few seconds, so that is the right trade here.
 */

const HEADER_BYTES = 44;
const BITS_PER_SAMPLE = 16;
const PCM_FORMAT = 1;

/** Largest magnitude a signed 16 bit sample can hold. */
const INT16_PEAK = 0x7fff;

/**
 * Interleave float channels and wrap them in a WAV container.
 *
 * Channels must be the same length; the shortest wins if they are not, so a
 * malformed input truncates rather than reading past the end of a buffer.
 */
export function encodeWav(channels: readonly Float32Array[], sampleRate: number): Uint8Array {
  if (channels.length === 0) throw new Error('encodeWav needs at least one channel');
  if (!Number.isFinite(sampleRate) || sampleRate <= 0) {
    throw new Error(`encodeWav needs a positive sample rate, received ${sampleRate}`);
  }

  const channelCount = channels.length;
  const frameCount = channels.reduce((shortest, channel) => Math.min(shortest, channel.length), Infinity);
  const frames = Number.isFinite(frameCount) ? frameCount : 0;

  const bytesPerFrame = channelCount * (BITS_PER_SAMPLE / 8);
  const dataBytes = frames * bytesPerFrame;
  const buffer = new ArrayBuffer(HEADER_BYTES + dataBytes);
  const view = new DataView(buffer);

  const writeAscii = (offset: number, text: string) => {
    for (let index = 0; index < text.length; index += 1) {
      view.setUint8(offset + index, text.charCodeAt(index));
    }
  };

  // RIFF container.
  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeAscii(8, 'WAVE');

  // Format chunk.
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true); // chunk size for PCM
  view.setUint16(20, PCM_FORMAT, true);
  view.setUint16(22, channelCount, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * bytesPerFrame, true); // byte rate
  view.setUint16(32, bytesPerFrame, true); // block align
  view.setUint16(34, BITS_PER_SAMPLE, true);

  // Data chunk.
  writeAscii(36, 'data');
  view.setUint32(40, dataBytes, true);

  let offset = HEADER_BYTES;
  for (let frame = 0; frame < frames; frame += 1) {
    for (let channel = 0; channel < channelCount; channel += 1) {
      // Clamp before scaling: a decoder can hand back values slightly outside
      // [-1, 1], and letting those wrap around turns a loud passage into noise.
      const sample = clampSample(channels[channel][frame]);
      view.setInt16(offset, Math.round(sample * INT16_PEAK), true);
      offset += 2;
    }
  }

  return new Uint8Array(buffer);
}

function clampSample(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value > 1) return 1;
  if (value < -1) return -1;
  return value;
}

/** Byte length `encodeWav` will produce, without allocating it. */
export function wavByteLength(frames: number, channelCount: number): number {
  return HEADER_BYTES + frames * channelCount * (BITS_PER_SAMPLE / 8);
}
