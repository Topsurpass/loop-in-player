import { useSyncExternalStore } from 'react';

import { audioService, type ProgressSnapshot } from '../services/audio-engine';

/**
 * Live playhead, updated roughly ten times a second.
 *
 * Backed by an external store rather than Zustand on purpose: only the handful
 * of components that draw a playhead subscribe, so a progress tick never
 * re-renders the library list or the tab bar.
 */
export function useProgress(): ProgressSnapshot {
  return useSyncExternalStore(
    audioService.subscribeProgress,
    audioService.getProgressSnapshot,
    audioService.getProgressSnapshot,
  );
}
