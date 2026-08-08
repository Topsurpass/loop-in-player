import { useEffect, useState } from 'react';

import { audioService } from '../services/audio-engine';
import { usePlaybackStore } from '../stores/usePlaybackStore';

export const SLEEP_TIMER_PRESETS = [5, 10, 15, 30, 45, 60] as const;

export interface SleepTimerApi {
  /** Minutes left, rounded up, or null when no timer is armed. */
  minutesRemaining: number | null;
  isArmed: boolean;
  start: (minutes: number) => void;
  cancel: () => void;
}

/**
 * Sleep timer state and countdown.
 *
 * The countdown ticks once a minute rather than once a second: the UI only
 * shows whole minutes, so a per-second interval would re-render the player
 * sixty times to change nothing.
 */
export function useSleepTimer(): SleepTimerApi {
  const endsAt = usePlaybackStore((state) => state.sleepTimerEndsAt);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (endsAt == null) return;
    const interval = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(interval);
  }, [endsAt]);

  const minutesRemaining =
    endsAt == null ? null : Math.max(0, Math.ceil((endsAt - now) / 60_000));

  return {
    minutesRemaining,
    isArmed: endsAt != null,
    start: (minutes) => audioService.startSleepTimer(minutes),
    cancel: () => audioService.clearSleepTimer(),
  };
}
