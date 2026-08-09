/**
 * Helpers that are safe to call from the UI runtime.
 *
 * Reanimated runs gesture callbacks and `useAnimatedStyle` on a separate
 * JavaScript runtime. A plain function imported from another module does not
 * exist on that runtime: calling it throws
 *
 *   [Worklets] Tried to synchronously call a Remote Function
 *
 * The `'worklet'` directive tells the Babel plugin to compile a copy onto the
 * UI runtime, which is what makes these callable from inside a gesture handler.
 *
 * Deliberately kept separate from `lib/utils/math.ts`. That module backs the
 * loop engine and its tests and should stay plain, testable JavaScript with no
 * build-tool coupling. This one exists purely for the animation boundary, and
 * keeping the two apart makes it obvious which side of that boundary a helper
 * belongs to.
 */

/** Constrain `value` to [min, max]. Worklet twin of `lib/utils/math.ts#clamp`. */
export function clampWorklet(value: number, min: number, max: number): number {
  'worklet';
  if (Number.isNaN(value)) return min;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

/**
 * Convert a horizontal touch offset into a position in seconds.
 *
 * Used by both the scrubber and the waveform, which is why it lives here rather
 * than as a `useCallback` in either. A `useCallback` closure is a remote
 * function and cannot be called from a gesture handler at all.
 */
export function secondsFromX(x: number, width: number, duration: number): number {
  'worklet';
  if (width <= 0 || duration <= 0) return 0;
  return clampWorklet(x / width, 0, 1) * duration;
}
