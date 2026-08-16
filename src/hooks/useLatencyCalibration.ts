import { useCallback, useEffect, useRef, useState } from "react";
import {
	RecordingPresets,
	createAudioPlayer,
	requestRecordingPermissionsAsync,
	setAudioModeAsync,
	useAudioRecorder,
} from "expo-audio";

import {
	CALIBRATION_RECORD_SECONDS,
	CLICK_DELAY_SECONDS,
	analyseCalibrationRecording,
	prepareClickFile,
} from "../services/overdub/calibration";
import { useOverdubStore } from "../stores/useOverdubStore";

export type CalibrationPhase = "idle" | "listening" | "analysing" | "done" | "error";

export interface LatencyCalibrationApi {
	phase: CalibrationPhase;
	/** The value just measured, so the result can be shown before it is kept. */
	measuredMs: number | null;
	error: string | null;
	run: () => void;
	reset: () => void;
}

const RECORDING_MODE = {
	playsInSilentMode: true,
	shouldPlayInBackground: false,
	interruptionMode: "doNotMix",
	// Explicitly the speaker: on iOS `playAndRecord` otherwise routes to the
	// earpiece, which the microphone barely hears, and every measurement fails.
	shouldRouteThroughEarpiece: false,
	allowsRecording: true,
} as const;

const PLAYBACK_MODE = { ...RECORDING_MODE, allowsRecording: false } as const;

/**
 * Measure this device's round-trip latency by playing a click into its own
 * microphone.
 *
 * Needs the speaker, not headphones, which is the one thing a user has to be
 * told: the microphone has to physically hear the click for there to be
 * anything to measure. The number it produces then applies to headphone takes
 * too, because it is the hardware and driver path being measured, not the room.
 */
export function useLatencyCalibration(): LatencyCalibrationApi {
	const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);

	const [phase, setPhase] = useState<CalibrationPhase>("idle");
	const [measuredMs, setMeasuredMs] = useState<number | null>(null);
	const [error, setError] = useState<string | null>(null);

	const mountedRef = useRef(true);
	const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

	const clearTimers = useCallback(() => {
		for (const timer of timersRef.current) clearTimeout(timer);
		timersRef.current = [];
	}, []);

	useEffect(() => {
		mountedRef.current = true;
		return () => {
			mountedRef.current = false;
			clearTimers();
			try {
				if (recorder.isRecording) void recorder.stop();
			} catch {
				// Already stopped or invalid; nothing useful to do.
			}
			void setAudioModeAsync(PLAYBACK_MODE);
		};
	}, [clearTimers, recorder]);

	const run = useCallback(() => {
		if (phase === "listening" || phase === "analysing") return;

		setError(null);
		setMeasuredMs(null);

		void (async () => {
			const permission = await requestRecordingPermissionsAsync();
			if (!permission.granted) {
				setError("Measuring needs microphone access.");
				setPhase("error");
				return;
			}

			let clickUri: string;
			try {
				clickUri = prepareClickFile();
			} catch (cause) {
				setError(
					cause instanceof Error ? cause.message : "The test tone could not be created.",
				);
				setPhase("error");
				return;
			}

			await setAudioModeAsync(RECORDING_MODE);
			if (!mountedRef.current) return;

			// Same requirement as a take: without preparing, `record()` writes
			// nowhere and `uri` comes back null.
			try {
				await recorder.prepareToRecordAsync();
			} catch (cause) {
				setError(
					cause instanceof Error
						? `The recorder could not be started. ${cause.message}`
						: "The recorder could not be started.",
				);
				setPhase("error");
				await setAudioModeAsync(PLAYBACK_MODE);
				return;
			}
			if (!mountedRef.current) return;

			// Created rather than hooked, because this player exists for about two
			// seconds and must not be tied to a render.
			const clickPlayer = createAudioPlayer({ uri: clickUri });

			setPhase("listening");
			recorder.record();

			timersRef.current.push(
				setTimeout(() => {
					try {
						clickPlayer.seekTo(0);
						clickPlayer.play();
					} catch {
						// If the click will not play the analysis reports "not heard",
						// which is the right message either way.
					}
				}, CLICK_DELAY_SECONDS * 1000),
			);

			timersRef.current.push(
				setTimeout(() => {
					void (async () => {
						try {
							await recorder.stop();
						} catch {
							// The uri check below decides whether this mattered.
						}
						await setAudioModeAsync(PLAYBACK_MODE);
						try {
							clickPlayer.release();
						} catch {
							// Already released.
						}

						if (!mountedRef.current) return;

						const uri = recorder.uri;
						if (!uri) {
							setError("The test recording could not be saved.");
							setPhase("error");
							return;
						}

						setPhase("analysing");
						const outcome = await analyseCalibrationRecording(uri);
						if (!mountedRef.current) return;

						if (!outcome.ok) {
							setError(outcome.message);
							setPhase("error");
							return;
						}

						setMeasuredMs(outcome.measurement.latencyMs);
						useOverdubStore
							.getState()
							.applyMeasuredLatency(outcome.measurement.latencyMs);
						setPhase("done");
					})();
				}, CALIBRATION_RECORD_SECONDS * 1000),
			);
		})();
	}, [phase, recorder]);

	const reset = useCallback(() => {
		clearTimers();
		setPhase("idle");
		setError(null);
		setMeasuredMs(null);
	}, [clearTimers]);

	return { phase, measuredMs, error, run, reset };
}
