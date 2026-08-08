import type { Track } from '../../types';

/**
 * Source of the peak values the waveform view draws.
 *
 * Peaks are normalised amplitudes in [0, 1], one per bar, ordered from the
 * start of the track to its end. The view knows nothing about where they came
 * from, which is the seam a real decoder drops into.
 */
export interface WaveformProvider {
  /**
   * Whether these peaks come from decoding the audio.
   *
   * False for the shipped provider. The UI does not currently branch on this,
   * but anything that would claim to show real audio analysis must check it
   * first rather than assume.
   */
  readonly isRealAnalysis: boolean;

  getPeaks(track: Track, sampleCount: number): Promise<number[]>;
}
