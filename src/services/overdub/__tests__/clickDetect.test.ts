import {
  detectOnset,
  generateClick,
  measureLatency,
  type OnsetResult,
} from '../clickDetect';

const SR = 44_100;

/** A buffer of quiet noise with a click dropped in at a known position. */
function bufferWithClick(
  onsetSeconds: number,
  options: { noise?: number; level?: number; lengthSeconds?: number } = {},
): Float32Array {
  const { noise = 0.001, level = 0.8, lengthSeconds = 2 } = options;
  const samples = new Float32Array(Math.round(SR * lengthSeconds));

  // Deterministic pseudo-noise: a test that fails one run in fifty is worse
  // than no test.
  for (let index = 0; index < samples.length; index += 1) {
    samples[index] = Math.sin(index * 12.9898) * noise;
  }

  const click = generateClick(SR);
  const start = Math.round(onsetSeconds * SR);
  for (let index = 0; index < click.length; index += 1) {
    const target = start + index;
    if (target >= samples.length) break;
    samples[target] = (samples[target] ?? 0) + (click[index] ?? 0) * level;
  }

  return samples;
}

describe('generateClick', () => {
  it('produces a burst of the requested length', () => {
    expect(generateClick(SR, 0.01)).toHaveLength(441);
  });

  it('starts loud and decays to near silence', () => {
    const click = generateClick(SR, 0.02);
    let firstQuarterPeak = 0;
    let lastQuarterPeak = 0;
    const quarter = Math.floor(click.length / 4);

    for (let index = 0; index < quarter; index += 1) {
      firstQuarterPeak = Math.max(firstQuarterPeak, Math.abs(click[index] ?? 0));
    }
    for (let index = click.length - quarter; index < click.length; index += 1) {
      lastQuarterPeak = Math.max(lastQuarterPeak, Math.abs(click[index] ?? 0));
    }

    expect(firstQuarterPeak).toBeGreaterThan(0.3);
    expect(lastQuarterPeak).toBeLessThan(firstQuarterPeak / 4);
  });

  it('stays inside full scale', () => {
    for (const value of generateClick(SR)) {
      expect(Math.abs(value)).toBeLessThanOrEqual(1);
    }
  });
});

describe('detectOnset', () => {
  it.each([0.05, 0.12, 0.4, 1.0])(
    'finds a click placed at %p seconds',
    (onsetSeconds) => {
      const result = detectOnset(bufferWithClick(onsetSeconds), SR);
      expect(result).not.toBeNull();
      // Within a millisecond, which is far tighter than the thing being
      // measured needs.
      expect(result!.onsetSeconds).toBeCloseTo(onsetSeconds, 2);
    },
  );

  it('still finds the click in a noisy room', () => {
    const result = detectOnset(bufferWithClick(0.3, { noise: 0.02 }), SR);
    expect(result).not.toBeNull();
    expect(result!.onsetSeconds).toBeCloseTo(0.3, 2);
  });

  it('finds a quiet click when the room is quiet', () => {
    const result = detectOnset(
      bufferWithClick(0.25, { level: 0.12, noise: 0.001 }),
      SR,
    );
    expect(result).not.toBeNull();
    expect(result!.onsetSeconds).toBeCloseTo(0.25, 2);
  });

  // The common failures: muted phone, click never played, room too loud. A
  // wrong number applied to every future take is worse than admitting failure.
  it('returns null for silence', () => {
    expect(detectOnset(new Float32Array(SR), SR)).toBeNull();
  });

  it('returns null when nothing rises above the noise', () => {
    const noise = new Float32Array(SR);
    for (let index = 0; index < noise.length; index += 1) {
      noise[index] = Math.sin(index * 12.9898) * 0.3;
    }
    expect(detectOnset(noise, SR)).toBeNull();
  });

  it('returns null for an empty buffer', () => {
    expect(detectOnset(new Float32Array(0), SR)).toBeNull();
  });

  it.each([0, -1])('returns null for the sample rate %p', (sampleRate) => {
    expect(detectOnset(bufferWithClick(0.2), sampleRate)).toBeNull();
  });

  // Working back from the loudest point rather than scanning forward is the
  // point of the detector: an early noise spike must not become the answer.
  it('is not fooled by a quieter transient before the click', () => {
    const samples = bufferWithClick(0.5, { noise: 0.001 });
    const early = Math.round(0.1 * SR);
    for (let index = 0; index < 40; index += 1) {
      samples[early + index] = 0.1;
    }

    const result = detectOnset(samples, SR);
    expect(result).not.toBeNull();
    expect(result!.onsetSeconds).toBeCloseTo(0.5, 2);
  });

  it('reports the peak and the noise floor it measured', () => {
    const result = detectOnset(bufferWithClick(0.2, { noise: 0.005 }), SR);
    expect(result!.peak).toBeGreaterThan(0.1);
    expect(result!.noiseFloor).toBeGreaterThan(0);
    expect(result!.noiseFloor).toBeLessThan(result!.peak);
  });

  it('honours a stricter signal-to-noise requirement', () => {
    const samples = bufferWithClick(0.3, { level: 0.05, noise: 0.02 });
    expect(detectOnset(samples, SR, { minSignalToNoise: 500 })).toBeNull();
  });
});

describe('measureLatency', () => {
  function onset(onsetSeconds: number): OnsetResult {
    return { onsetSeconds, peak: 0.8, noiseFloor: 0.001 };
  }

  it('subtracts the deliberate delay before the click', () => {
    expect(measureLatency(onset(0.62), 0.5)?.latencyMs).toBe(120);
  });

  it('reports zero when the click came back instantly', () => {
    expect(measureLatency(onset(0.5), 0.5)?.latencyMs).toBe(0);
  });

  // Sound cannot arrive before it was played, so this means the detector locked
  // onto something else and the measurement must be thrown away.
  it('refuses a negative round trip', () => {
    expect(measureLatency(onset(0.4), 0.5)).toBeNull();
  });

  it('passes the peak and noise floor through', () => {
    const measurement = measureLatency(onset(0.7), 0.5);
    expect(measurement?.peak).toBeCloseTo(0.8, 6);
    expect(measurement?.noiseFloor).toBeCloseTo(0.001, 6);
  });
});
