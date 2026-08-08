import type { Track } from '../../types';
import type { WaveformProvider } from './contract';
import { generatePeaks, seedForTrack } from './syntheticPeaks';

export * from './contract';
export { generatePeaks, seedForTrack } from './syntheticPeaks';

/** Bars drawn across the width of the player's waveform. */
export const DEFAULT_WAVEFORM_SAMPLES = 96;

/**
 * The shipped provider.
 *
 * Synchronous under the hood, but async in the contract so a real decoder can
 * take its place without any caller changing.
 */
class SyntheticWaveformProvider implements WaveformProvider {
  readonly isRealAnalysis = false;

  private readonly cache = new Map<string, number[]>();

  async getPeaks(track: Track, sampleCount: number): Promise<number[]> {
    const key = `${track.id}:${sampleCount}`;
    const cached = this.cache.get(key);
    if (cached) return cached;

    const peaks = generatePeaks(seedForTrack(track.id), sampleCount, track.duration);
    this.cache.set(key, peaks);
    return peaks;
  }
}

export const waveformProvider: WaveformProvider = new SyntheticWaveformProvider();
