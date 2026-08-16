import type { AlignmentPlan } from '../alignment';
import { mixOverdub, resampleLinear, toMono } from '../mixer';

function makePlan(overrides: Partial<AlignmentPlan> = {}): AlignmentPlan {
  return {
    voiceStartSample: 0,
    voiceSkipSamples: 0,
    voiceUsedSamples: 0,
    outputSamples: 0,
    voiceStartSeconds: 0,
    ...overrides,
  };
}

const UNITY = { music: 1, voice: 1 };

describe('resampleLinear', () => {
  it('returns the input untouched when the rates match', () => {
    const input = new Float32Array([0.1, 0.2, 0.3]);
    expect(resampleLinear(input, 44_100, 44_100)).toBe(input);
  });

  it('lengthens when upsampling', () => {
    const output = resampleLinear(new Float32Array(100), 22_050, 44_100);
    expect(output.length).toBe(200);
  });

  it('shortens when downsampling', () => {
    const output = resampleLinear(new Float32Array(200), 48_000, 24_000);
    expect(output.length).toBe(100);
  });

  // A ramp is linear, so linear interpolation should reproduce it exactly.
  // Anything off here is an indexing bug rather than interpolation error.
  it('reproduces a ramp exactly', () => {
    const input = new Float32Array(10);
    for (let index = 0; index < input.length; index += 1) input[index] = index / 10;

    const output = resampleLinear(input, 10, 20);
    expect(output[0]).toBeCloseTo(0, 6);
    expect(output[10]).toBeCloseTo(0.5, 6);
  });

  it('holds the last sample rather than reading past the end', () => {
    const output = resampleLinear(new Float32Array([0, 1]), 10, 40);
    expect(output[output.length - 1]).toBeLessThanOrEqual(1);
    expect(Number.isNaN(output[output.length - 1] ?? Number.NaN)).toBe(false);
  });

  it('handles an empty buffer', () => {
    expect(resampleLinear(new Float32Array(0), 44_100, 48_000)).toHaveLength(0);
  });

  it.each([
    [0, 44_100],
    [44_100, 0],
    [-1, 44_100],
  ])('rejects the rate pair %p and %p', (from, to) => {
    expect(() => resampleLinear(new Float32Array(4), from, to)).toThrow(/positive rates/);
  });
});

describe('toMono', () => {
  it('returns a single channel unchanged', () => {
    const channel = new Float32Array([0.5, -0.5]);
    expect(toMono([channel])).toBe(channel);
  });

  it('averages two channels', () => {
    const mono = toMono([
      new Float32Array([1, 0]),
      new Float32Array([0, 1]),
    ]);
    expect(Array.from(mono)).toEqual([0.5, 0.5]);
  });

  it('truncates to the shortest channel rather than reading past the end', () => {
    const mono = toMono([new Float32Array([1, 1, 1]), new Float32Array([1])]);
    expect(mono).toHaveLength(1);
  });

  it('handles no channels', () => {
    expect(toMono([])).toHaveLength(0);
  });
});

describe('mixOverdub', () => {
  it('sums the voice onto the music', () => {
    const music = [new Float32Array([0.1, 0.1, 0.1, 0.1])];
    const voice = new Float32Array([0.2, 0.2, 0.2, 0.2]);
    const plan = makePlan({ voiceUsedSamples: 4, outputSamples: 4 });

    const result = mixOverdub(music, voice, plan, UNITY);
    expect(Array.from(result.channels[0]!)).toEqual([
      expect.closeTo(0.3, 6),
      expect.closeTo(0.3, 6),
      expect.closeTo(0.3, 6),
      expect.closeTo(0.3, 6),
    ]);
  });

  it('applies each gain independently', () => {
    const music = [new Float32Array([0.4])];
    const voice = new Float32Array([0.4]);
    const plan = makePlan({ voiceUsedSamples: 1, outputSamples: 1 });

    const result = mixOverdub(music, voice, plan, { music: 0.5, voice: 0.25 });
    expect(result.channels[0]![0]).toBeCloseTo(0.4 * 0.5 + 0.4 * 0.25, 6);
  });

  it('offsets the voice, leaving music alone before it starts', () => {
    const music = [new Float32Array([0.1, 0.1, 0.1, 0.1])];
    const voice = new Float32Array([1, 1]);
    const plan = makePlan({
      voiceStartSample: 2,
      voiceUsedSamples: 2,
      outputSamples: 4,
    });

    const result = mixOverdub(music, voice, plan, UNITY);
    const channel = result.channels[0]!;

    // The peak here is 1.1, so the limiter pulls the *whole* file down by the
    // same factor. The music-only frames scale with it, which is the point:
    // uniform gain preserves the shape where per-sample clamping would not.
    expect(channel[0]).toBeCloseTo(0.1 * result.limiterGain, 6);
    expect(channel[1]).toBeCloseTo(0.1 * result.limiterGain, 6);
    expect(channel[2]).toBeCloseTo(1.1 * result.limiterGain, 6);
  });

  // The skip is how a front-trimmed voice stays anchored: sample `skip` of the
  // recording has to land on output frame 0, not sample 0.
  it('starts from the skipped position in the voice', () => {
    const music = [new Float32Array([0, 0, 0])];
    const voice = new Float32Array([0.1, 0.2, 0.3, 0.4, 0.5]);
    const plan = makePlan({
      voiceStartSample: 0,
      voiceSkipSamples: 2,
      voiceUsedSamples: 3,
      outputSamples: 3,
    });

    const result = mixOverdub(music, voice, plan, UNITY);
    expect(Array.from(result.channels[0]!)).toEqual([
      expect.closeTo(0.3, 6),
      expect.closeTo(0.4, 6),
      expect.closeTo(0.5, 6),
    ]);
  });

  it('writes the voice to every channel, centred', () => {
    const music = [new Float32Array([0, 0]), new Float32Array([0, 0])];
    const voice = new Float32Array([0.5, 0.5]);
    const plan = makePlan({ voiceUsedSamples: 2, outputSamples: 2 });

    const result = mixOverdub(music, voice, plan, UNITY);
    expect(result.channels).toHaveLength(2);
    expect(result.channels[0]![0]).toBeCloseTo(0.5, 6);
    expect(result.channels[1]![0]).toBeCloseTo(0.5, 6);
  });

  it('treats music as silence past its end', () => {
    const music = [new Float32Array([0.2])];
    const voice = new Float32Array([0.3, 0.3, 0.3]);
    const plan = makePlan({ voiceUsedSamples: 3, outputSamples: 3 });

    const result = mixOverdub(music, voice, plan, UNITY);
    expect(result.channels[0]![2]).toBeCloseTo(0.3, 6);
  });

  it('reports a peak below full scale without touching the audio', () => {
    const music = [new Float32Array([0.2, 0.2])];
    const voice = new Float32Array([0.3, 0.3]);
    const plan = makePlan({ voiceUsedSamples: 2, outputSamples: 2 });

    const result = mixOverdub(music, voice, plan, UNITY);
    expect(result.peak).toBeCloseTo(0.5, 6);
    expect(result.limiterGain).toBe(1);
  });

  // Clamping each sample independently is what makes a loud take crunch. One
  // gain change across the file is inaudible by comparison.
  it('scales the whole mix down instead of clipping it', () => {
    const music = [new Float32Array([0.8, 0.1])];
    const voice = new Float32Array([0.8, 0.1]);
    const plan = makePlan({ voiceUsedSamples: 2, outputSamples: 2 });

    const result = mixOverdub(music, voice, plan, UNITY);
    expect(result.peak).toBeCloseTo(1.6, 6);
    expect(result.limiterGain).toBeCloseTo(1 / 1.6, 6);

    const channel = result.channels[0]!;
    expect(channel[0]).toBeCloseTo(1, 6);
    // The quiet part scales by the same amount, so the shape is preserved.
    expect(channel[1]).toBeCloseTo(0.2 / 1.6, 6);
  });

  it('never leaves a sample above full scale', () => {
    const music = [new Float32Array([0.9, -0.9])];
    const voice = new Float32Array([0.9, -0.9]);
    const plan = makePlan({ voiceUsedSamples: 2, outputSamples: 2 });

    for (const value of mixOverdub(music, voice, plan, UNITY).channels[0]!) {
      expect(Math.abs(value)).toBeLessThanOrEqual(1.000001);
    }
  });

  it('produces a music-only mix when there is no voice', () => {
    const music = [new Float32Array([0.5, 0.5])];
    const plan = makePlan({ voiceUsedSamples: 0, outputSamples: 2 });

    const result = mixOverdub(music, new Float32Array(0), plan, UNITY);
    expect(Array.from(result.channels[0]!)).toEqual([
      expect.closeTo(0.5, 6),
      expect.closeTo(0.5, 6),
    ]);
  });

  it('still produces a channel when the music has none', () => {
    const voice = new Float32Array([0.4, 0.4]);
    const plan = makePlan({ voiceUsedSamples: 2, outputSamples: 2 });

    const result = mixOverdub([], voice, plan, UNITY);
    expect(result.channels).toHaveLength(1);
    expect(result.channels[0]![0]).toBeCloseTo(0.4, 6);
  });
});
