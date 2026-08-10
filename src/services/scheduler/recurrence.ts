import type { PlaybackSchedule, Weekday } from '../../types';

/**
 * When a schedule should next fire.
 *
 * Deliberately built on local wall-clock fields rather than arithmetic over
 * epoch milliseconds. "Every weekday at 07:00" means seven in the morning
 * whatever the calendar does in between, so adding 24 hours repeatedly is wrong
 * across a daylight-saving boundary: it would drift the alarm to six or eight.
 * Constructing a fresh `Date` per candidate day lets the platform apply the
 * offset that actually applies on that day.
 *
 * All pure, so the awkward cases (a time earlier today, a schedule that only
 * repeats on the day it was created, the clocks changing) are covered by tests
 * rather than discovered at seven in the morning.
 */

/** How far ahead to look. Eight days guarantees every weekday is considered. */
const SEARCH_DAYS = 8;

export function isValidTime(hour: number, minute: number): boolean {
  return (
    Number.isInteger(hour) &&
    Number.isInteger(minute) &&
    hour >= 0 &&
    hour <= 23 &&
    minute >= 0 &&
    minute <= 59
  );
}

/** Build a local `Date` for a given day offset at the schedule's time. */
function candidate(from: Date, dayOffset: number, hour: number, minute: number): Date {
  return new Date(
    from.getFullYear(),
    from.getMonth(),
    from.getDate() + dayOffset,
    hour,
    minute,
    0,
    0,
  );
}

/**
 * The next moment this schedule fires, or null if it never will.
 *
 * Null means the schedule is off, has no tracks, or has an unusable time. A
 * one-off that has already fired also returns null, which is what takes it out
 * of the upcoming list without deleting the user's row.
 */
export function nextOccurrence(schedule: PlaybackSchedule, from: Date = new Date()): Date | null {
  if (!schedule.enabled) return null;
  if (schedule.trackIds.length === 0) return null;
  if (!isValidTime(schedule.hour, schedule.minute)) return null;

  const repeats = schedule.weekdays.length > 0;

  for (let offset = 0; offset < SEARCH_DAYS; offset += 1) {
    const when = candidate(from, offset, schedule.hour, schedule.minute);

    // Strictly in the future: a schedule set for the current minute should fire
    // next week, not fire again immediately.
    if (when.getTime() <= from.getTime()) continue;
    if (repeats && !schedule.weekdays.includes(when.getDay() as Weekday)) continue;

    if (!repeats && schedule.lastFiredAt != null) return null;
    return when;
  }

  return null;
}

/**
 * Whether a schedule is due right now.
 *
 * `toleranceMs` absorbs the gap between a timer firing and this being asked:
 * the in-app scheduler ticks on an interval, so an exact equality check would
 * miss almost every fire.
 */
export function isDue(
  schedule: PlaybackSchedule,
  now: Date = new Date(),
  toleranceMs = 60_000,
): boolean {
  if (!schedule.enabled) return false;
  if (schedule.trackIds.length === 0) return false;
  if (!isValidTime(schedule.hour, schedule.minute)) return false;

  const target = candidate(now, 0, schedule.hour, schedule.minute).getTime();
  const elapsed = now.getTime() - target;
  if (elapsed < 0 || elapsed > toleranceMs) return false;

  if (schedule.weekdays.length > 0 && !schedule.weekdays.includes(now.getDay() as Weekday)) {
    return false;
  }

  // Never fire the same occurrence twice, which is what stops a tick every few
  // seconds from restarting playback for a whole minute.
  if (schedule.lastFiredAt != null && schedule.lastFiredAt >= target) return false;

  return true;
}

/** Milliseconds until the next fire, or null when there is none. */
export function millisecondsUntilNext(
  schedule: PlaybackSchedule,
  from: Date = new Date(),
): number | null {
  const next = nextOccurrence(schedule, from);
  return next ? next.getTime() - from.getTime() : null;
}

/** Human summary of when a schedule runs, for the list row. */
export function describeRecurrence(schedule: PlaybackSchedule): string {
  const time = `${String(schedule.hour).padStart(2, '0')}:${String(schedule.minute).padStart(2, '0')}`;
  const days = schedule.weekdays;

  if (days.length === 0) return `Once at ${time}`;
  if (days.length === 7) return `Every day at ${time}`;

  const sorted = [...days].sort((a, b) => a - b);
  const isWeekdays = sorted.join() === '1,2,3,4,5';
  const isWeekends = sorted.join() === '0,6';
  if (isWeekdays) return `Weekdays at ${time}`;
  if (isWeekends) return `Weekends at ${time}`;

  const labels = sorted.map((day) => (['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const)[day]);
  return `${labels.join(', ')} at ${time}`;
}
