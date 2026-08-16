import {
  DEFAULT_LATENCY_MS,
  MAX_LATENCY_MS,
  MIN_LATENCY_MS,
  clampLatencyMs,
  describeLatency,
  planAlignment,
} from '../alignment';

const SR = 1000; // 1 sample per millisecond keeps the arithmetic readable.

function plan(overrides: Partial<Parameters<typeof planAlignment>[0]> = {}) {
  return planAlignment({
    anchorSeconds: 0,
    latencyMs: 0,
    startSeconds: 0,
    regionSeconds: 10,
    voiceSeconds: 10,
    sampleRate: SR,
    ...overrides,
  });
}

describe('clampLatencyMs', () => {
  it('keeps a value in range', () => {
    expect(clampLatencyMs(120)).toBe(120);
  });

  it('rounds to whole milliseconds', () => {
    expect(clampLatencyMs(119.6)).toBe(120);
  });

  it.each([
    [MAX_LATENCY_MS + 200, MAX_LATENCY_MS],
    [MIN_LATENCY_MS - 200, MIN_LATENCY_MS],
  ])('clamps %p to %p', (input, expected) => {
    expect(clampLatencyMs(input)).toBe(expected);
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY])(
    'falls back to the default for %p',
    (input) => {
      expect(clampLatencyMs(input)).toBe(DEFAULT_LATENCY_MS);
    },
  );
});

describe('planAlignment', () => {
  it('lines the voice up with the anchor when there is no latency', () => {
    const result = plan({ anchorSeconds: 2, startSeconds: 2 });
    expect(result.voiceStartSample).toBe(0);
    expect(result.voiceSkipSamples).toBe(0);
  });

  // The microphone hears everything late, so positive compensation moves the
  // voice earlier. This is the direction the whole feature depends on, and
  // getting the sign backwards would double the error instead of removing it.
  it('moves the voice earlier for positive compensation', () => {
    const result = plan({ anchorSeconds: 2, startSeconds: 0, latencyMs: 200 });
    // 2s anchor minus 200ms = 1.8s, at 1000 samples per second.
    expect(result.voiceStartSample).toBe(1800);
    expect(result.voiceStartSeconds).toBeCloseTo(1.8, 6);
  });

  it('moves the voice later for negative compensation', () => {
    const result = plan({ anchorSeconds: 2, startSeconds: 0, latencyMs: -100 });
    expect(result.voiceStartSample).toBe(2100);
  });

  it('pads with silence when recording started after the output does', () => {
    const result = plan({ anchorSeconds: 3, startSeconds: 1 });
    expect(result.voiceStartSample).toBe(2000);
    expect(result.voiceSkipSamples).toBe(0);
  });

  // The music is the reference and does not move. Anything the compensation
  // pulls in front of the output's first sample is dropped.
  it('trims the front of the voice rather than shifting the music', () => {
    const result = plan({
      anchorSeconds: 0.05,
      startSeconds: 0,
      latencyMs: 200,
      voiceSeconds: 5,
    });
    expect(result.voiceStartSample).toBe(0);
    expect(result.voiceSkipSamples).toBe(150);
    expect(result.voiceUsedSamples).toBe(5000 - 150);
  });

  it('handles the whole voice falling before the output', () => {
    const result = plan({
      anchorSeconds: 0,
      startSeconds: 5,
      voiceSeconds: 1,
      latencyMs: 0,
    });
    expect(result.voiceUsedSamples).toBe(0);
    expect(result.voiceSkipSamples).toBe(1000);
  });

  it('never reports more skipped samples than the voice has', () => {
    const result = plan({ anchorSeconds: 0, startSeconds: 100, voiceSeconds: 2 });
    expect(result.voiceSkipSamples).toBeLessThanOrEqual(2000);
    expect(result.voiceUsedSamples).toBe(0);
  });

  it('covers the whole region when the voice is shorter', () => {
    const result = plan({ regionSeconds: 10, voiceSeconds: 3 });
    expect(result.outputSamples).toBe(10_000);
  });

  // Someone who kept singing past the end meant to. Truncating to the music's
  // length would quietly cut the take.
  it('grows the mix when the voice runs past the music', () => {
    const result = plan({ regionSeconds: 4, voiceSeconds: 9 });
    expect(result.outputSamples).toBe(9000);
  });

  it('accounts for the offset when sizing the output', () => {
    const result = plan({
      regionSeconds: 4,
      voiceSeconds: 4,
      anchorSeconds: 3,
      startSeconds: 0,
    });
    expect(result.outputSamples).toBe(7000);
  });

  it('handles an empty recording', () => {
    const result = plan({ voiceSeconds: 0 });
    expect(result.voiceUsedSamples).toBe(0);
    expect(result.outputSamples).toBe(10_000);
  });

  it('applies the latency clamp', () => {
    const result = plan({ anchorSeconds: 5, startSeconds: 0, latencyMs: 99_999 });
    expect(result.voiceStartSeconds).toBeCloseTo(5 - MAX_LATENCY_MS / 1000, 6);
  });

  it.each([0, -1, Number.NaN])('rejects the sample rate %p', (sampleRate) => {
    expect(() => plan({ sampleRate })).toThrow(/sample rate/);
  });
});

describe('describeLatency', () => {
  it('says which way the voice moves', () => {
    expect(describeLatency(120)).toBe('Voice 120 ms earlier');
    expect(describeLatency(-40)).toBe('Voice 40 ms later');
    expect(describeLatency(0)).toBe('No shift');
  });
});
