import { useEffect } from "react";
import * as Notifications from "expo-notifications";

import {
	configureNotificationHandler,
	scheduleIdFromNotification,
	scheduleRunner,
	syncScheduledNotifications,
} from "../services/scheduler";
import { useScheduleStore } from "../stores/useScheduleStore";

configureNotificationHandler();

/**
 * Keeps scheduled playback running.
 *
 * Three routes reach the same place, because no single one covers every case:
 *
 * - The in-app ticker fires exactly on time whenever the app is running.
 * - A tapped notification starts the schedule when it is not. This is the only
 *   route that works on iOS with the app closed, because iOS will not launch an
 *   app in the background to play audio and no API can make it.
 * - On Android the native alarm starts playback without the tap.
 *
 * All three call `scheduleRunner.startSchedule`, so behaviour is identical
 * however the schedule was triggered.
 */
export function useScheduler(enabled: boolean): void {
	const schedules = useScheduleStore((state) => state.schedules);

	useEffect(() => {
		if (!enabled) return;
		scheduleRunner.start();
		return () => scheduleRunner.stop();
	}, [enabled]);

	// Re-register notifications whenever the schedules change. Cheap, and it
	// means a stale alarm can never outlive the row that created it.
	useEffect(() => {
		if (!enabled) return;
		void syncScheduledNotifications(schedules);
	}, [enabled, schedules]);

	useEffect(() => {
		if (!enabled) return;

		let subscription: { remove: () => void } | undefined;
		try {
			subscription =
				Notifications.addNotificationResponseReceivedListener(
					(response) => {
						const scheduleId = scheduleIdFromNotification(response);
						if (scheduleId)
							void scheduleRunner.startSchedule(scheduleId);
					},
				);

			// A notification tapped while the app was closed is waiting here rather
			// than arriving through the listener.
			void Notifications.getLastNotificationResponseAsync()
				.then((response) => {
					if (!response) return;
					const scheduleId = scheduleIdFromNotification(response);
					if (scheduleId)
						void scheduleRunner.startSchedule(scheduleId);
				})
				.catch(() => undefined);
		} catch (error) {
			// Partly implemented on web; the in-app ticker still covers that case.
			console.warn(
				"[loopwave] notification responses unavailable",
				error,
			);
		}

		return () => subscription?.remove();
	}, [enabled]);
}
