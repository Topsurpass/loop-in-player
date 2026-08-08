import type { TrackId } from "./track";

/**
 * A validated A-B region, always with `start < end`, both inside the track.
 * Produced only by `normalizeRegion` in `services/loop-engine` so that every
 * consumer can assume the invariants hold.
 */
export interface LoopRegion {
	/** Loop-in point, "A", in seconds. */
	start: number;
	/** Loop-out point, "B", in seconds. */
	end: number;
}

/** A loop region the user chose to persist against a specific track. */
export interface LoopPoint extends LoopRegion {
	trackId: TrackId;
	/** Optional user label, for example "chorus" or "bar 32-40". */
	label?: string;
	/** Epoch milliseconds of the last edit, used to sort the Saved Loops list. */
	updatedAt: number;
}

/** Which end of the region an edit targets. */
export type LoopMarker = "start" | "end";
