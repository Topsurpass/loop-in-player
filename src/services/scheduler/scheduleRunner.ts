import type { PlaybackSchedule } from '../../types';
import { audioService } from '../audio-engine';
import { useLibraryStore } from '../../stores/useLibraryStore';
import { useLoopStore } from '../../stores/useLoopStore';
import { useScheduleStore } from '../../stores/useScheduleStore';
import { isDue } from './recurrence';

/**
 * How often the in-app scheduler checks the clock.
 *
 * Fifteen seconds is well inside `isDue`'s one minute window, so a fire is
 * never missed, and it is cheap enough to leave running: the check is a handful
 * of comparisons against schedules the user created by hand.
 */
export const SCHEDULE_TICK_MS = 15_000;

/**
 * Starts schedules while the app is running.
 *
 * This is the path that fires exactly on time. The notification is the fallback
 * for when the app is not running, and on Android the native alarm covers the
 * same gap without needing a tap. All three end up here, in `startSchedule`.
 */
class ScheduleRunner {
  private timer: ReturnType<typeof setInterval> | null = null;

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => this.tick(), SCHEDULE_TICK_MS);
    // Check immediately as well, so launching the app at the right moment does
    // not wait up to a full tick.
    this.tick();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private tick(): void {
    const now = new Date();
    for (const schedule of useScheduleStore.getState().schedules) {
      if (isDue(schedule, now)) void this.startSchedule(schedule.id);
    }
  }

  /**
   * Begin playback for a schedule.
   *
   * Also the entry point for a tapped notification and for the Android alarm,
   * so every route into scheduled playback behaves identically.
   */
  async startSchedule(scheduleId: string): Promise<boolean> {
    const schedule = useScheduleStore.getState().schedules.find((s) => s.id === scheduleId);
    if (!schedule) return false;

    const library = useLibraryStore.getState().tracks;
    // Tracks can be deleted between setting a schedule and it firing.
    const available = schedule.trackIds.filter((id) => library.some((track) => track.id === id));
    if (available.length === 0) return false;

    useScheduleStore.getState().markFired(schedule.id, Date.now());
    await audioService.playFrom(available, available[0]);

    if (schedule.startSavedLoop) armSavedLoop(available[0]);

    // A one-off has done its job; switching it off leaves the row visible so
    // the user can see what ran and re-arm it, rather than it vanishing.
    if (schedule.weekdays.length === 0) {
      useScheduleStore.getState().setEnabled(schedule.id, false);
    }

    return true;
  }
}

/** Turn the loop on if this track has one saved, otherwise leave it alone. */
function armSavedLoop(trackId: string): void {
  const loops = useLoopStore.getState();
  const saved = loops.savedLoops[trackId];
  if (!saved) return;
  loops.setRegion({ start: saved.start, end: saved.end });
  loops.setEnabled(true);
  audioService.syncLoop();
}

export const scheduleRunner = new ScheduleRunner();

/** Schedules ordered by when they next fire, for the list screen. */
export function byNextOccurrence(
  schedules: PlaybackSchedule[],
  nextFor: (schedule: PlaybackSchedule) => Date | null,
): PlaybackSchedule[] {
  return [...schedules].sort((left, right) => {
    const a = nextFor(left)?.getTime() ?? Number.POSITIVE_INFINITY;
    const b = nextFor(right)?.getTime() ?? Number.POSITIVE_INFINITY;
    return a - b;
  });
}
