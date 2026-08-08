import { useEffect, useState } from 'react';

import type { Track } from '../types';
import { DEFAULT_WAVEFORM_SAMPLES, waveformProvider } from '../services/waveform';

/**
 * Peaks for a track's waveform.
 *
 * Returns an empty array until they arrive, which the view renders as no bars
 * rather than as a flat line, so a slow provider degrades to blank space rather
 * than to something that looks like silence.
 */
export function useWaveform(track: Track | null, sampleCount = DEFAULT_WAVEFORM_SAMPLES): number[] {
  const [peaks, setPeaks] = useState<number[]>([]);

  useEffect(() => {
    if (!track) {
      setPeaks([]);
      return;
    }

    let cancelled = false;
    void waveformProvider.getPeaks(track, sampleCount).then((next) => {
      // A fast track switch can resolve out of order; the stale result is dropped.
      if (!cancelled) setPeaks(next);
    });

    return () => {
      cancelled = true;
    };
  }, [track, sampleCount]);

  return peaks;
}
