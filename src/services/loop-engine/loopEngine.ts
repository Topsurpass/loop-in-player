/**
 * Pure A-B loop timing logic.
 *
 * This module deliberately imports nothing from React Native, the audio
 * engine, or any store. Every function is a deterministic transform of its
 * arguments, which is what makes the loop behaviour unit testable without a
 * device, a player, or fake timers.
 *
 * The stateful side (timers, seeks, progress subscriptions) lives in
 * `hooks/useLoopController.ts`, which does nothing except feed inputs in here
 * and carry out the returned action.
 */
import type { LoopMarker, LoopRegion } from "../../types";
import { clamp, roundTo } from "../../lib/utils/math";

/**
 * Shortest usable loop. Below this the seek round trip dominates the region and
 * playback degrades into a stutter rather than a loop.
 */
export const MIN_LOOP_DURATION_SECONDS = 0.2;

/**
 * How early, in seconds, the loop-back is allowed to fire before B.
 *
 * The seek is issued from JS and has to cross the bridge, so aiming exactly at
 * B reliably overshoots and lets a sliver of post-B audio through. Aiming
 * slightly early trades an inaudible amount of the loop tail for a clean
 * boundary, which is the correct trade for practice looping.
 */
export const DEFAULT_TRIGGER_LEAD_SECONDS = 0.06;

/**
 * How long a loop-back seek is given to show up in reported position before the
 * engine assumes it was dropped and reissues it. Guards against a silently
 * failed seek wedging the loop.
 */
export const DEFAULT_SEEK_GUARD_MS = 400;

/** Floor on the scheduled timer, roughly half a frame at 60fps. */
export const MIN_TIMER_MS = 8;

/**
 * Ceiling on the scheduled timer. Re-evaluating at least twice a second keeps
 * the schedule honest when the rate changes or the JS thread stalls.
 */
export const MAX_TIMER_MS = 500;

/** Tolerance for position comparisons, absorbing player position quantization. */
export const POSITION_EPSILON_SECONDS = 0.01;

/**
 * Slack for length comparisons against {@link MIN_LOOP_DURATION_SECONDS}.
 *
 * Binary floating point cannot represent a 0.2s span exactly: a user who taps A
 * at 10.0 and B at 10.2 produces a measured length of 0.19999999999999929,
 * which a naive `< minDuration` check rejects as too short. This is small
 * enough to never admit a genuinely undersized loop.
 */
const LENGTH_TOLERANCE_SECONDS = 1e-6;

export interface LoopEvaluationInput {
	/** Current playhead in seconds, as last reported by the audio engine. */
	position: number;
	/** Active region, or null when no valid A-B pair is armed. */
	region: LoopRegion | null;
	/** Whether the user has the loop toggle on. */
	enabled: boolean;
	/** Whether the transport is actually advancing. */
	isPlaying: boolean;
	/** Playback rate multiplier. Values <= 0 are treated as 1. */
	rate: number;
	/** Monotonic clock reading in milliseconds. */
	now: number;
	/** When the outstanding loop-back seek was issued, or null if none. */
	seekIssuedAt: number | null;
	/** Override for {@link DEFAULT_SEEK_GUARD_MS}. */
	seekGuardMs?: number;
	/** Override for {@link DEFAULT_TRIGGER_LEAD_SECONDS}. */
	triggerLeadSeconds?: number;
}

export type LoopAction =
	/** Nothing to do. `reason` explains why, which the tests assert on. */
	| {
			kind: "idle";
			reason: "disabled" | "no-region" | "paused" | "seek-in-flight";
	  }
	/** Jump the playhead. The controller issues this and records `seekIssuedAt`. */
	| { kind: "seek"; to: number; cause: "reached-end" | "retry" }
	/** Re-evaluate after `delayMs`. The controller arms a timer for exactly this. */
	| { kind: "wait"; delayMs: number };

export type RegionValidation =
	| { ok: true; region: LoopRegion }
	| { ok: false; reason: "missing-point" | "invalid-duration" | "too-short" };

/**
 * Turn a raw A/B pair into a validated region.
 *
 * Handles the three things a user can do wrong: set only one point, set B
 * before A (silently swapped, because the intent is unambiguous), and set the
 * two points effectively on top of each other.
 */
export function validateRegion(
	a: number | null | undefined,
	b: number | null | undefined,
	duration: number,
	minDuration: number = MIN_LOOP_DURATION_SECONDS,
): RegionValidation {
	if (a == null || b == null || !Number.isFinite(a) || !Number.isFinite(b)) {
		return { ok: false, reason: "missing-point" };
	}
	if (!Number.isFinite(duration) || duration <= 0) {
		return { ok: false, reason: "invalid-duration" };
	}

	const first = clamp(a, 0, duration);
	const second = clamp(b, 0, duration);
	const start = Math.min(first, second);
	const end = Math.max(first, second);

	if (end - start + LENGTH_TOLERANCE_SECONDS < minDuration) {
		return { ok: false, reason: "too-short" };
	}

	return {
		ok: true,
		region: { start: roundTo(start, 3), end: roundTo(end, 3) },
	};
}

/** Convenience wrapper around {@link validateRegion} for callers that only need the region. */
export function normalizeRegion(
	a: number | null | undefined,
	b: number | null | undefined,
	duration: number,
	minDuration: number = MIN_LOOP_DURATION_SECONDS,
): LoopRegion | null {
	const result = validateRegion(a, b, duration, minDuration);
	return result.ok ? result.region : null;
}

/**
 * Move one marker by `deltaSeconds`, keeping the region legal.
 *
 * Clamping rather than rejecting means holding the nudge button never throws
 * the user into an error state, it just parks the marker against the boundary.
 */
export function nudgeMarker(
	region: LoopRegion,
	marker: LoopMarker,
	deltaSeconds: number,
	duration: number,
	minDuration: number = MIN_LOOP_DURATION_SECONDS,
): LoopRegion {
	if (!Number.isFinite(deltaSeconds)) return region;
	const safeDuration =
		Number.isFinite(duration) && duration > 0 ? duration : region.end;

	if (marker === "start") {
		const upperBound = Math.max(
			0,
			Math.min(region.end - minDuration, safeDuration),
		);
		const nextStart = clamp(region.start + deltaSeconds, 0, upperBound);
		return { start: roundTo(nextStart, 3), end: region.end };
	}

	const lowerBound = Math.min(region.start + minDuration, safeDuration);
	const nextEnd = clamp(region.end + deltaSeconds, lowerBound, safeDuration);
	return { start: region.start, end: roundTo(nextEnd, 3) };
}

/** Seconds of audio left before the loop-back fires. Never negative. */
export function secondsUntilLoopEnd(
	position: number,
	region: LoopRegion,
	triggerLeadSeconds: number = DEFAULT_TRIGGER_LEAD_SECONDS,
): number {
	const target = region.end - triggerLeadSeconds;
	return Math.max(0, target - position);
}

/** True when the playhead sits inside the region, within measurement tolerance. */
export function isInsideRegion(
	position: number,
	region: LoopRegion,
	epsilon: number = POSITION_EPSILON_SECONDS,
): boolean {
	return (
		position >= region.start - epsilon && position <= region.end + epsilon
	);
}

/** Progress through the region in [0, 1], for the loop-local progress indicator. */
export function loopProgressRatio(
	position: number,
	region: LoopRegion,
): number {
	const span = region.end - region.start;
	if (span <= 0) return 0;
	return clamp((position - region.start) / span, 0, 1);
}

/**
 * Decide what the loop controller should do right now.
 *
 * Evaluation order matters and encodes the failure modes this had to survive:
 *
 * 1. Loop off, no region, or transport stopped -> do nothing. A paused player
 *    must never be yanked backwards, otherwise scrubbing while paused fights
 *    the user.
 * 2. Playhead at or past `end - lead` -> loop back to `start`. This single
 *    branch covers both the natural case (playback reached B) and the scrub
 *    case (user dragged past B while the loop was armed).
 * 3. A loop-back already issued and not yet reflected in `position` -> stay
 *    idle, so a slow seek does not produce a seek storm. Once `seekGuardMs`
 *    elapses the seek is presumed lost and reissued as `cause: 'retry'`.
 * 4. Otherwise wait exactly as long as the remaining audio lasts at the
 *    current rate, so the boundary is hit by a timer rather than by polling.
 *
 * Deliberately not handled here: a playhead sitting *before* `start`. Playing
 * into the loop is what a musician expects after scrubbing back, so the engine
 * lets it run in rather than snapping forward. Jumping straight into a saved
 * loop is an explicit one-shot seek by the caller, not a rule in here.
 */
export function evaluateLoop(input: LoopEvaluationInput): LoopAction {
	const {
		position,
		region,
		enabled,
		isPlaying,
		now,
		seekIssuedAt,
		seekGuardMs = DEFAULT_SEEK_GUARD_MS,
		triggerLeadSeconds = DEFAULT_TRIGGER_LEAD_SECONDS,
	} = input;

	if (!enabled) return { kind: "idle", reason: "disabled" };
	if (!region) return { kind: "idle", reason: "no-region" };
	if (!isPlaying) return { kind: "idle", reason: "paused" };

	const rate = Number.isFinite(input.rate) && input.rate > 0 ? input.rate : 1;
	const safePosition = Number.isFinite(position) ? position : 0;

	// Keep the lead below the region itself, otherwise a very short loop would
	// trigger the instant it starts and never advance.
	const span = region.end - region.start;
	const lead = Math.min(triggerLeadSeconds, span / 2);
	const triggerAt = region.end - lead;

	if (safePosition >= triggerAt) {
		const seekPending = seekIssuedAt != null;
		if (seekPending && now - seekIssuedAt < seekGuardMs) {
			return { kind: "idle", reason: "seek-in-flight" };
		}
		return {
			kind: "seek",
			to: region.start,
			cause: seekPending ? "retry" : "reached-end",
		};
	}

	const remainingSeconds = triggerAt - safePosition;
	const delayMs = (remainingSeconds / rate) * 1000;
	return {
		kind: "wait",
		delayMs: clamp(delayMs, MIN_TIMER_MS, MAX_TIMER_MS),
	};
}
