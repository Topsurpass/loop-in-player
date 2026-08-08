/**
 * Deterministic, dependency free hashing.
 *
 * Used for two things that must be stable across app restarts and across
 * devices: iOS track ids derived from file paths, and the seeded generators
 * that produce a track's placeholder artwork gradient and waveform shape.
 * Stability is the whole point, so this must never be swapped for something
 * randomised.
 */

/** FNV-1a, 32 bit. Fast, good enough spread for our key space, no dependencies. */
export function hashString(value: string): number {
	let hash = 0x811c9dc5;
	for (let index = 0; index < value.length; index += 1) {
		hash ^= value.charCodeAt(index);
		// 32 bit FNV prime multiply, expressed so it stays inside a JS number.
		hash = Math.imul(hash, 0x01000193);
	}
	return hash >>> 0;
}

/** Hex form of {@link hashString}, padded so ids sort predictably. */
export function hashToId(value: string): string {
	return hashString(value).toString(16).padStart(8, "0");
}

/**
 * Mulberry32 PRNG. Seeded, so the same track always draws the same waveform
 * and the same gradient rather than flickering between renders.
 */
export function createSeededRandom(seed: number): () => number {
	let state = seed >>> 0;
	return () => {
		state = (state + 0x6d2b79f5) >>> 0;
		let t = state;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}
