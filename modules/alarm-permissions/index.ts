import { requireOptionalNativeModule } from "expo-modules-core";

/**
 * Whether Android will let a scheduled track fire on time, and how to fix it.
 *
 * Two Android settings decide whether scheduled playback behaves like an alarm
 * or like a suggestion:
 *
 * - **Exact alarms.** From Android 12 this is user-grantable and revocable.
 *   Without it expo-notifications quietly downgrades to an inexact alarm, which
 *   the system is free to delay by minutes to batch it with others. Nothing
 *   surfaces that, so a schedule looks armed and simply arrives late.
 * - **Full screen intent.** What lets the track start on a locked screen with no
 *   tap. Granted on install below Android 14; from 14 the system reserves that
 *   for calling and alarm clock apps and a music player has to ask.
 *
 * Neither can be requested from a dialog, so the only move available is to open
 * the right settings page.
 *
 * The module is Android-only. Everywhere else both answers are `true`, which is
 * accurate rather than a fallback: iOS has no exact-alarm permission and its
 * scheduled notifications already fire on time, and on web scheduling only runs
 * while the tab is open.
 */

interface AlarmPermissionsNativeModule {
	canScheduleExactAlarms(): boolean;
	canUseFullScreenIntent(): boolean;
	openExactAlarmSettings(): void;
	openFullScreenIntentSettings(): void;
}

const nativeModule =
	requireOptionalNativeModule<AlarmPermissionsNativeModule>(
		"AlarmPermissions",
	);

export interface AlarmReadiness {
	/** False when schedules will be delivered late and silently. */
	exactAlarms: boolean;
	/** False when a schedule can only start after the user taps it. */
	fullScreenIntent: boolean;
}

const UNRESTRICTED: AlarmReadiness = {
	exactAlarms: true,
	fullScreenIntent: true,
};

/** True where these restrictions exist at all, which is Android only. */
export const alarmPermissionsSupported = nativeModule != null;

/**
 * Read both settings.
 *
 * Cheap, synchronous, and worth re-reading whenever the app comes back to the
 * foreground: the user can revoke either one at any time, and coming back from
 * the settings page is the moment the answer most often changes.
 */
export function getAlarmReadiness(): AlarmReadiness {
	if (!nativeModule) return UNRESTRICTED;

	return {
		exactAlarms: nativeModule.canScheduleExactAlarms(),
		fullScreenIntent: nativeModule.canUseFullScreenIntent(),
	};
}

export function openExactAlarmSettings(): void {
	nativeModule?.openExactAlarmSettings();
}

export function openFullScreenIntentSettings(): void {
	nativeModule?.openFullScreenIntentSettings();
}
