export type ThemePreference = "dark" | "light" | "system";

export type RepeatMode = "off" | "track" | "queue";

export interface Settings {
	themePreference: ThemePreference;
	/** Seconds a single nudge moves an A or B marker. */
	loopNudgeSeconds: number;
	/** Fade between consecutive queue tracks. Does not apply inside an A-B loop. */
	crossfadeEnabled: boolean;
	crossfadeSeconds: number;
	/** Keep the screen awake while the player screen is open. */
	keepAwakeOnPlayer: boolean;
	/** Play haptics when A or B is set. */
	hapticsEnabled: boolean;
}
