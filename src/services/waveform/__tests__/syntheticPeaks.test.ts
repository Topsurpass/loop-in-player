import { generatePeaks, seedForTrack } from '../syntheticPeaks';

describe('generatePeaks', () => {
  it('returns exactly the requested number of bars', () => {
    expect(generatePeaks(1, 96, 200)).toHaveLength(96);
    expect(generatePeaks(1, 1, 200)).toHaveLength(1);
  });

  it('returns nothing for a non positive sample count', () => {
    expect(generatePeaks(1, 0, 200)).toEqual([]);
    expect(generatePeaks(1, -5, 200)).toEqual([]);
  });

  it('keeps every value inside [0, 1]', () => {
    for (const value of generatePeaks(42, 512, 300)) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(1);
    }
  });

  it('is deterministic, so a track never redraws itself differently', () => {
    expect(generatePeaks(7, 128, 240)).toEqual(generatePeaks(7, 128, 240));
  });

  it('gives different tracks different shapes', () => {
    expect(generatePeaks(7, 128, 240)).not.toEqual(generatePeaks(8, 128, 240));
  });

  it('tapers to near silence at both ends', () => {
    const peaks = generatePeaks(3, 256, 240);
    expect(peaks[0]).toBeLessThan(0.05);
    expect(peaks[peaks.length - 1]).toBeLessThan(0.05);
  });

  it('has real signal in the middle', () => {
    const peaks = generatePeaks(3, 256, 240);
    const middle = peaks.slice(64, 192);
    const average = middle.reduce((sum, value) => sum + value, 0) / middle.length;
    expect(average).toBeGreaterThan(0.2);
  });

  it('survives a track with no known duration', () => {
    const peaks = generatePeaks(9, 64, 0);
    expect(peaks).toHaveLength(64);
    expect(peaks.every((value) => Number.isFinite(value))).toBe(true);
  });
});

describe('seedForTrack', () => {
  it('is stable for the same id', () => {
    expect(seedForTrack('android:123')).toBe(seedForTrack('android:123'));
  });

  it('differs between ids', () => {
    expect(seedForTrack('android:123')).not.toBe(seedForTrack('android:124'));
  });
});
