import { useCallback, useEffect, useRef, useState } from "react";
import {
	RecordingPresets,
	requestRecordingPermissionsAsync,
	setAudioModeAsync,
	useAudioPlayer,
	useAudioRecorder,
} from "expo-audio";

import type { Track } from "../types";
import { audioService } from "../services/audio-engine";
import { mixdownOverdub, type MixdownResult } from "../services/overdub/mixdown";
import { useLibraryStore } from "../stores/useLibraryStore";
import { useOverdubStore } from "../stores/useOverdubStore";

export type OverdubPhase =
	| "idle"
	| "counting-in"
	| "recording"
	| "mixing"
	| "done"
	| "error";

export interface OverdubResult {
	track: Track;
	/** True when levels had to be pulled down to stop the mix clipping. */
	limited: boolean;
	durationSeconds: number;
}

export interface OverdubSessionApi {
	phase: OverdubPhase;
	/** Whole seconds left of the count-in, or 0 when not counting in. */
	countdown: number;
	/** Position in the backing track, for the progress readout. */
	positionSeconds: number;
	elapsedSeconds: number;
	error: string | null;
	result: OverdubResult | null;
	start: () => void;
	stop: () => void;
	reset: () => void;
}

/**
 * The audio mode LoopWave normally runs in, restored when a take ends.
 *
 * Recording is not left enabled: on iOS it puts the session in `playAndRecord`
 * for as long as it is set, which keeps the microphone indicator lit and
 * changes routing for ordinary playback afterwards.
 */
const PLAYBACK_MODE = {
	playsInSilentMode: true,
	shouldPlayInBackground: true,
	interruptionMode: "doNotMix",
	shouldRouteThroughEarpiece: false,
	allowsRecording: false,
} as const;

const RECORDING_MODE = {
	...PLAYBACK_MODE,
	allowsRecording: true,
	// Background recording is deliberately off. A take needs the screen anyway,
	// and a microphone that keeps running after the app is dismissed is not
	// something to enable quietly.
	shouldPlayInBackground: false,
} as const;

const TICK_MS = 100;

/**
 * Runs one overdub take: play the backing track, record over it, mix the two.
 *
 * The backing track gets its own player rather than borrowing the app's. Using
 * the shared one would drag the queue, the repeat mode and the A-B loop
 * controller into a take, and would leave the lock screen advertising a track
 * that is really a rehearsal.
 */
export function useOverdubSession(
	track: Track | null,
	startSeconds = 0,
): OverdubSessionApi {
	const settings = useOverdubStore((state) => state.settings);

	const player = useAudioPlayer(track ? { uri: track.uri } : null);
	const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);

	const [phase, setPhase] = useState<OverdubPhase>("idle");
	const [countdown, setCountdown] = useState(0);
	const [positionSeconds, setPositionSeconds] = useState(startSeconds);
	const [elapsedSeconds, setElapsedSeconds] = useState(0);
	const [error, setError] = useState<string | null>(null);
	const [result, setResult] = useState<OverdubResult | null>(null);

	/** Playback position at the instant recording began. The sync anchor. */
	const anchorRef = useRef(0);
	const countInTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	/** Wall clock the count-in ends at, so the tick can show it counting down. */
	const countInEndsAtRef = useRef(0);
	const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);
	const mountedRef = useRef(true);
	// Read inside async callbacks that must not capture a stale phase.
	const phaseRef = useRef<OverdubPhase>("idle");

	const setPhaseSafe = useCallback((next: OverdubPhase) => {
		phaseRef.current = next;
		setPhase(next);
	}, []);

	const clearTimers = useCallback(() => {
		if (countInTimerRef.current) clearTimeout(countInTimerRef.current);
		if (tickRef.current) clearInterval(tickRef.current);
		countInTimerRef.current = null;
		tickRef.current = null;
	}, []);

	useEffect(() => {
		mountedRef.current = true;
		return () => {
			mountedRef.current = false;
			clearTimers();
			// Tearing down mid-take must not leave the microphone open or the
			// session stuck in playAndRecord.
			try {
				if (recorder.isRecording) void recorder.stop();
			} catch {
				// The recorder may already be invalid; nothing useful to do.
			}
			try {
				player.pause();
			} catch {
				// Same.
			}
			void setAudioModeAsync(PLAYBACK_MODE);
		};
	}, [clearTimers, player, recorder]);

	/** Begin recording and take the anchor in the same breath. */
	const punchIn = useCallback(() => {
		// The anchor is bracketed rather than read once. `record()` is a
		// synchronous native call that takes a few milliseconds, and the position
		// drifts across it; the midpoint halves that error for free. Both reads
		// are cheap because `currentTime` is a JSI property, not a round trip.
		const before = player.currentTime;
		recorder.record();
		const after = player.currentTime;
		anchorRef.current = (before + after) / 2;

		setPhaseSafe("recording");
		setCountdown(0);
	}, [player, recorder, setPhaseSafe]);

	const start = useCallback(() => {
		if (!track) return;
		if (phaseRef.current === "recording" || phaseRef.current === "counting-in") {
			return;
		}

		setError(null);
		setResult(null);
		setElapsedSeconds(0);

		void (async () => {
			const permission = await requestRecordingPermissionsAsync();
			if (!permission.granted) {
				setError(
					"LoopWave needs microphone access to record over a track. Enable it in Settings.",
				);
				setPhaseSafe("error");
				return;
			}

			// The app's own player has to stop first: two players sharing the
			// session would both be captured by the microphone.
			audioService.pause();

			await setAudioModeAsync(RECORDING_MODE);
			if (!mountedRef.current) return;

			// Without this the recorder has no output file, so `record()` appears to
			// work, `stop()` returns, and `uri` is null: the take is simply gone. It
			// has to be redone for every take, because stopping finalises the file
			// the preparation set up.
			//
			// Done here, well before the punch-in, so `record()` at the anchor stays a
			// bare synchronous call. Preparing at the punch-in would put file setup
			// between the two position reads the anchor is derived from.
			try {
				await recorder.prepareToRecordAsync();
			} catch (cause) {
				setError(
					cause instanceof Error
						? `The recorder could not be started. ${cause.message}`
						: "The recorder could not be started.",
				);
				setPhaseSafe("error");
				await setAudioModeAsync(PLAYBACK_MODE);
				return;
			}
			if (!mountedRef.current) return;

			// Awaited, not fired and forgotten. `seekTo` is asynchronous, and with
			// the count-in off the anchor is read a moment later; a seek still in
			// flight at that point would have the anchor record the old position
			// and put the whole take out by however far the seek moved.
			await player.seekTo(startSeconds);
			if (!mountedRef.current) return;
			player.play();

			tickRef.current = setInterval(() => {
				if (!mountedRef.current) return;
				setPositionSeconds(player.currentTime);
				if (phaseRef.current === "recording") {
					setElapsedSeconds(recorder.currentTime);
				} else if (phaseRef.current === "counting-in") {
					// Derived from a wall-clock deadline rather than decremented,
					// so a dropped tick cannot leave the countdown stuck a second
					// behind the punch-in it is announcing.
					const remaining = (countInEndsAtRef.current - Date.now()) / 1000;
					setCountdown(Math.max(0, Math.ceil(remaining)));
				}
			}, TICK_MS);

			if (settings.countInSeconds > 0) {
				setPhaseSafe("counting-in");
				setCountdown(settings.countInSeconds);
				countInEndsAtRef.current = Date.now() + settings.countInSeconds * 1000;
				countInTimerRef.current = setTimeout(() => {
					if (!mountedRef.current) return;
					punchIn();
				}, settings.countInSeconds * 1000);
				return;
			}

			punchIn();
		})();
	}, [
		player,
		punchIn,
		recorder,
		settings.countInSeconds,
		setPhaseSafe,
		startSeconds,
		track,
	]);

	const stop = useCallback(() => {
		if (!track) return;
		const wasRecording = phaseRef.current === "recording";
		clearTimers();

		void (async () => {
			try {
				await recorder.stop();
			} catch {
				// Stopping an already-stopped recorder is not an error worth
				// surfacing; the uri check below is what decides.
			}
			player.pause();
			await setAudioModeAsync(PLAYBACK_MODE);

			if (!mountedRef.current) return;

			// Cancelled during the count-in, so there is nothing to mix.
			if (!wasRecording) {
				setPhaseSafe("idle");
				return;
			}

			const voiceUri = recorder.uri;
			if (!voiceUri) {
				setError("The recording could not be saved.");
				setPhaseSafe("error");
				return;
			}

			setPhaseSafe("mixing");

			const mixed: MixdownResult = await mixdownOverdub({
				track,
				voiceUri,
				anchorSeconds: anchorRef.current,
				latencyMs: settings.latencyMs,
				gains: { music: settings.musicGain, voice: settings.voiceGain },
				startSeconds,
			});

			if (!mountedRef.current) return;

			if (!mixed.ok) {
				setError(mixed.message);
				setPhaseSafe("error");
				return;
			}

			useLibraryStore.getState().addTracks([mixed.track]);
			setResult({
				track: mixed.track,
				limited: mixed.limited,
				durationSeconds: mixed.durationSeconds,
			});
			setPhaseSafe("done");
		})();
	}, [
		clearTimers,
		player,
		recorder,
		settings.latencyMs,
		settings.musicGain,
		settings.voiceGain,
		setPhaseSafe,
		startSeconds,
		track,
	]);

	const reset = useCallback(() => {
		clearTimers();
		setPhaseSafe("idle");
		setError(null);
		setResult(null);
		setElapsedSeconds(0);
		setCountdown(0);
		setPositionSeconds(startSeconds);
	}, [clearTimers, setPhaseSafe, startSeconds]);

	return {
		phase,
		countdown,
		positionSeconds,
		elapsedSeconds,
		error,
		result,
		start,
		stop,
		reset,
	};
}
