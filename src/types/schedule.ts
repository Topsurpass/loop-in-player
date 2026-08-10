import type { TrackId } from './track';

/** 0 is Sunday, matching `Date.prototype.getDay`. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export const WEEKDAY_LABELS: Record<Weekday, string> = {
  0: 'Sun',
  1: 'Mon',
  2: 'Tue',
  3: 'Wed',
  4: 'Thu',
  5: 'Fri',
  6: 'Sat',
};

export interface PlaybackSchedule {
  id: string;
  /** What the user called it, shown in the list and in the notification. */
  label: string;
  /** Tracks to play, in order. */
  trackIds: TrackId[];
  /** Local wall-clock hour, 0 to 23. */
  hour: number;
  /** Local wall-clock minute, 0 to 59. */
  minute: number;
  /**
   * Days it repeats on. Empty means it fires once at the next occurrence of the
   * time and then switches itself off.
   */
  weekdays: Weekday[];
  enabled: boolean;
  /** Arm the track's saved A-B loop when playback starts, if it has one. */
  startSavedLoop: boolean;
  createdAt: number;
  /** Epoch ms this schedule last started playback, so a fire is not repeated. */
  lastFiredAt: number | null;
}
