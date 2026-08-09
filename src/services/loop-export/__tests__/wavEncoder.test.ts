import { encodeWav, wavByteLength } from '../wavEncoder';
import { sampleBoundsFor } from '../regionBounds';

/** Read the little-endian header fields back out, the way a decoder would. */
function header(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const ascii = (offset: number, length: number) =>
    String.fromCharCode(...bytes.slice(offset, offset + length));
  return {
    riff: ascii(0, 4),
    riffSize: view.getUint32(4, true),
    wave: ascii(8, 4),
    fmt: ascii(12, 4),
    fmtSize: view.getUint32(16, true),
    format: view.getUint16(20, true),
    channels: view.getUint16(22, true),
    sampleRate: view.getUint32(24, true),
    byteRate: view.getUint32(28, true),
    blockAlign: view.getUint16(32, true),
    bitsPerSample: view.getUint16(34, true),
    data: ascii(36, 4),
    dataSize: view.getUint32(40, true),
  };
}

function samples(bytes: Uint8Array): number[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out: number[] = [];
  for (let offset = 44; offset < bytes.length; offset += 2) out.push(view.getInt16(offset, true));
  return out;
}

describe('encodeWav', () => {
  it('writes a header a decoder can read', () => {
    const wav = encodeWav([new Float32Array([0, 0, 0, 0])], 44100);
    expect(header(wav)).toMatchObject({
      riff: 'RIFF',
      wave: 'WAVE',
      fmt: 'fmt ',
      fmtSize: 16,
      format: 1,
      channels: 1,
      sampleRate: 44100,
      bitsPerSample: 16,
      data: 'data',
      dataSize: 8,
    });
  });

  it('computes byte rate and block align from the channel count', () => {
    const stereo = header(encodeWav([new Float32Array(2), new Float32Array(2)], 48000));
    expect(stereo.channels).toBe(2);
    expect(stereo.blockAlign).toBe(4);
    expect(stereo.byteRate).toBe(48000 * 4);
  });

  it('sets the RIFF size to everything after the first eight bytes', () => {
    const wav = encodeWav([new Float32Array(10)], 8000);
    expect(header(wav).riffSize).toBe(wav.length - 8);
  });

  it('interleaves channels frame by frame', () => {
    const left = new Float32Array([1, 0, 0]);
    const right = new Float32Array([0, 1, 0]);
    expect(samples(encodeWav([left, right], 8000))).toEqual([32767, 0, 0, 32767, 0, 0]);
  });

  it('scales full scale to the 16 bit peak', () => {
    expect(samples(encodeWav([new Float32Array([1, -1, 0])], 8000))).toEqual([32767, -32767, 0]);
  });

  it('clamps values a decoder pushed outside the nominal range', () => {
    expect(samples(encodeWav([new Float32Array([2, -2])], 8000))).toEqual([32767, -32767]);
  });

  it('treats non finite samples as silence rather than emitting garbage', () => {
    expect(samples(encodeWav([new Float32Array([NaN, Infinity, -Infinity])], 8000))).toEqual([
      0, 0, 0,
    ]);
  });

  it('truncates to the shortest channel instead of reading past a buffer', () => {
    const wav = encodeWav([new Float32Array([1, 1, 1]), new Float32Array([1])], 8000);
    expect(header(wav).dataSize).toBe(4);
    expect(samples(wav)).toHaveLength(2);
  });

  it('produces the length it advertises', () => {
    const wav = encodeWav([new Float32Array(100), new Float32Array(100)], 44100);
    expect(wav.length).toBe(wavByteLength(100, 2));
    expect(header(wav).dataSize).toBe(wav.length - 44);
  });

  it('handles an empty region without producing a malformed file', () => {
    const wav = encodeWav([new Float32Array(0)], 44100);
    expect(wav.length).toBe(44);
    expect(header(wav).dataSize).toBe(0);
  });

  it('rejects nonsense input rather than writing a broken file', () => {
    expect(() => encodeWav([], 44100)).toThrow(/at least one channel/);
    expect(() => encodeWav([new Float32Array(1)], 0)).toThrow(/positive sample rate/);
    expect(() => encodeWav([new Float32Array(1)], NaN)).toThrow(/positive sample rate/);
  });
});

describe('sampleBoundsFor', () => {
  it('converts seconds to sample indices', () => {
    expect(sampleBoundsFor({ start: 1, end: 2 }, 1000, 10_000)).toEqual({
      start: 1000,
      end: 2000,
      frames: 1000,
    });
  });

  it('rounds outwards so the whole region is included', () => {
    const bounds = sampleBoundsFor({ start: 0.0005, end: 1.0005 }, 1000, 10_000);
    expect(bounds).toEqual({ start: 0, end: 1001, frames: 1001 });
  });

  it('clamps a region that runs past the end of the decoded audio', () => {
    expect(sampleBoundsFor({ start: 8, end: 20 }, 1000, 10_000)).toEqual({
      start: 8000,
      end: 10_000,
      frames: 2000,
    });
  });

  it('clamps a negative start', () => {
    expect(sampleBoundsFor({ start: -5, end: 1 }, 1000, 10_000)?.start).toBe(0);
  });

  it('returns null when nothing is left inside the audio', () => {
    expect(sampleBoundsFor({ start: 20, end: 30 }, 1000, 10_000)).toBeNull();
  });

  it('returns null for a zero length region', () => {
    expect(sampleBoundsFor({ start: 1, end: 1 }, 1000, 10_000)).toBeNull();
  });

  it('returns null for unusable inputs rather than guessing', () => {
    expect(sampleBoundsFor({ start: 0, end: 1 }, 0, 10_000)).toBeNull();
    expect(sampleBoundsFor({ start: 0, end: 1 }, 1000, 0)).toBeNull();
    expect(sampleBoundsFor({ start: 0, end: 1 }, NaN, 10_000)).toBeNull();
  });
});
