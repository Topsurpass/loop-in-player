import * as Notifications from 'expo-notifications';

import type { PlaybackSchedule } from '../../types';
import { nextOccurrence } from './recurrence';

/** Attached to every notification so the tap handler knows which schedule fired. */
export const SCHEDULE_NOTIFICATION_KEY = 'loopwaveScheduleId';

/**
 * Marks the notification as an alarm for the Android side.
 *
 * Read by the patch in `patches/expo-notifications+57.0.9.patch`, which turns
 * it into a full screen intent so a locked phone starts playing without a tap.
 * Both sides must agree on this string; nothing else connects them.
 */
export const ALARM_NOTIFICATION_KEY = 'loopwaveAlarm';

/**
 * Notifications for scheduled playback.
 *
 * A notification is the only cross-platform way to reach the user at a chosen
 * time. It cannot start audio by itself: iOS will not launch an app into the
 * background to play something, and no Expo API can either. Tapping the
 * notification opens LoopWave, which then starts the schedule.
 *
 * On Android the tap is avoidable. `ALARM_NOTIFICATION_KEY` turns this into a
 * full screen intent, which the system launches by itself on a locked screen,
 * so the music starts with nothing to press. Same PendingIntent as the tap, so
 * both arrive at the same handler. On an unlocked screen a full screen intent
 * degrades to a heads up notification by definition, and the tap comes back.
 *
 * Repeating schedules become one weekly notification per selected day, because
 * `WEEKLY` matches a single weekday. Seven separate notifications is a little
 * inelegant and completely reliable, which is the right way round for something
 * a user is depending on to wake them up.
 */

export function configureNotificationHandler(): void {
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
  } catch (error) {
    // expo-notifications is only partly implemented on web. Scheduling is a
    // convenience there, never a reason for the app to fail to start.
    console.warn('[loopwave] notification handler unavailable', error);
  }
}

export async function requestNotificationPermission(): Promise<boolean> {
  const existing = await Notifications.getPermissionsAsync();
  if (existing.granted) return true;
  if (!existing.canAskAgain) return false;
  const requested = await Notifications.requestPermissionsAsync();
  return requested.granted;
}

/** Cancel everything LoopWave scheduled, ignoring notifications from elsewhere. */
async function cancelOurs(): Promise<void> {
  const pending = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    pending
      .filter((item) => item.content.data?.[SCHEDULE_NOTIFICATION_KEY] != null)
      .map((item) => Notifications.cancelScheduledNotificationAsync(item.identifier)),
  );
}

function contentFor(schedule: PlaybackSchedule): Notifications.NotificationContentInput {
  const count = schedule.trackIds.length;
  return {
    title: schedule.label,
    body:
      count === 1
        ? 'Tap to start playing.'
        : `Tap to start playing ${count} tracks.`,
    data: {
      [SCHEDULE_NOTIFICATION_KEY]: schedule.id,
      [ALARM_NOTIFICATION_KEY]: true,
    },
    sound: true,
  };
}

/**
 * Re-register every notification from the current schedules.
 *
 * Cancel-then-recreate rather than diffing: the set is small, the operation is
 * idempotent, and a diff would be one more thing that can leave a stale alarm
 * behind. Called whenever the schedules change.
 */
export async function syncScheduledNotifications(schedules: PlaybackSchedule[]): Promise<void> {
  try {
    await syncOrThrow(schedules);
  } catch (error) {
    console.warn('[loopwave] could not schedule notifications', error);
  }
}

async function syncOrThrow(schedules: PlaybackSchedule[]): Promise<void> {
  await cancelOurs();

  for (const schedule of schedules) {
    if (!schedule.enabled || schedule.trackIds.length === 0) continue;

    if (schedule.weekdays.length === 0) {
      const when = nextOccurrence(schedule);
      if (!when) continue;
      await Notifications.scheduleNotificationAsync({
        content: contentFor(schedule),
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: when },
      });
      continue;
    }

    for (const weekday of schedule.weekdays) {
      await Notifications.scheduleNotificationAsync({
        content: contentFor(schedule),
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
          // expo-notifications counts weekdays from 1 for Sunday; `Date.getDay`
          // counts from 0. Getting this wrong shifts every alarm by a day.
          weekday: weekday + 1,
          hour: schedule.hour,
          minute: schedule.minute,
        },
      });
    }
  }
}

/** Read a schedule id back off a notification the user tapped. */
export function scheduleIdFromNotification(
  response: Notifications.NotificationResponse,
): string | null {
  const value = response.notification.request.content.data?.[SCHEDULE_NOTIFICATION_KEY];
  return typeof value === 'string' ? value : null;
}
