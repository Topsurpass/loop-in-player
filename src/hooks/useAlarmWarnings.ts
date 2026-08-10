import { useCallback, useEffect, useMemo, useState } from "react";
import { AppState } from "react-native";

import {
	getAlarmReadiness,
	openExactAlarmSettings,
	openFullScreenIntentSettings,
	type AlarmReadiness,
} from "../../modules/alarm-permissions";
import {
	alarmWarningsFor,
	type AlarmWarning,
	type AlarmWarningKind,
} from "../services/scheduler/alarmWarnings";

export interface AlarmWarningsApi {
	warnings: AlarmWarning[];
	openSettingsFor: (kind: AlarmWarningKind) => void;
}

/**
 * Android alarm settings, re-read whenever the app comes back to the front.
 *
 * Re-reading matters more than it looks. Both settings are revocable at any
 * time, and the one moment the answer is most likely to have changed is the
 * moment the user returns from the settings page this hook just sent them to.
 * Reading once on mount would leave the banner up after they had fixed it.
 */
export function useAlarmWarnings(hasEnabledSchedules: boolean): AlarmWarningsApi {
	const [readiness, setReadiness] = useState<AlarmReadiness>(getAlarmReadiness);

	useEffect(() => {
		const subscription = AppState.addEventListener("change", (state) => {
			if (state === "active") setReadiness(getAlarmReadiness());
		});
		return () => subscription.remove();
	}, []);

	const openSettingsFor = useCallback((kind: AlarmWarningKind) => {
		if (kind === "inexact") {
			openExactAlarmSettings();
		} else {
			openFullScreenIntentSettings();
		}
	}, []);

	const warnings = useMemo(
		() => alarmWarningsFor(readiness, hasEnabledSchedules),
		[hasEnabledSchedules, readiness],
	);

	return { warnings, openSettingsFor };
}
