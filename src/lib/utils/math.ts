/** Constrain `value` to the inclusive range [min, max]. */
export function clamp(value: number, min: number, max: number): number {
	if (Number.isNaN(value)) return min;
	if (value < min) return min;
	if (value > max) return max;
	return value;
}

/** Map `value` from [inMin, inMax] onto [outMin, outMax], clamped at both ends. */
export function mapRange(
	value: number,
	inMin: number,
	inMax: number,
	outMin: number,
	outMax: number,
): number {
	if (inMax === inMin) return outMin;
	const ratio = (value - inMin) / (inMax - inMin);
	return clamp(
		outMin + ratio * (outMax - outMin),
		Math.min(outMin, outMax),
		Math.max(outMin, outMax),
	);
}

/** Round to a fixed number of decimals without float dust, for example 0.30000000000000004. */
export function roundTo(value: number, decimals: number): number {
	const factor = 10 ** decimals;
	return Math.round(value * factor) / factor;
}

/** True when two numbers are within `epsilon` of each other. */
export function approxEqual(a: number, b: number, epsilon: number): boolean {
	return Math.abs(a - b) <= epsilon;
}
