/**
 * Pure queue arithmetic: shuffle, skip, wrap, and end-of-track behaviour.
 *
 * Like the loop engine, this imports nothing from React Native or the audio
 * player, so every skip rule is unit testable. The store and the audio service
 * only carry out the decisions made here.
 */
import type { RepeatMode, TrackId } from '../../types';
import { createSeededRandom } from '../../lib/utils/hash';

export interface QueueState {
  /** Playback order. Already shuffled when shuffle is on. */
  order: TrackId[];
  /** Current position within `order`. -1 when the queue is empty. */
  index: number;
}

export const EMPTY_QUEUE: QueueState = { order: [], index: -1 };

/**
 * Pressing previous within this many seconds of a track starting skips to the
 * previous track; after it, previous restarts the current track. Matches what
 * every other player does, so the muscle memory transfers.
 */
export const PREVIOUS_RESTART_THRESHOLD_SECONDS = 3;

/** Deterministic Fisher-Yates. Seeded so a given shuffle can be reproduced in tests. */
export function shuffleOrder(ids: readonly TrackId[], seed: number): TrackId[] {
  const random = createSeededRandom(seed);
  const result = [...ids];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    const temporary = result[index];
    result[index] = result[swap];
    result[swap] = temporary;
  }
  return result;
}

/**
 * Build a queue from a source list.
 *
 * With shuffle on, the track the user actually tapped is pinned to the front so
 * that tapping a song plays that song rather than a random one.
 */
export function buildQueue(
  sourceIds: readonly TrackId[],
  startTrackId: TrackId | null,
  shuffle: boolean,
  seed: number,
): QueueState {
  if (sourceIds.length === 0) return EMPTY_QUEUE;

  if (!shuffle) {
    const index = startTrackId ? sourceIds.indexOf(startTrackId) : 0;
    return { order: [...sourceIds], index: index >= 0 ? index : 0 };
  }

  if (startTrackId && sourceIds.includes(startTrackId)) {
    const rest = sourceIds.filter((id) => id !== startTrackId);
    return { order: [startTrackId, ...shuffleOrder(rest, seed)], index: 0 };
  }

  return { order: shuffleOrder(sourceIds, seed), index: 0 };
}

/**
 * Rebuild the order when shuffle is toggled mid playback, keeping the currently
 * playing track playing. Turning shuffle off restores the original order and
 * finds the current track inside it, rather than jumping to a different song.
 */
export function reshuffle(
  state: QueueState,
  sourceIds: readonly TrackId[],
  shuffle: boolean,
  seed: number,
): QueueState {
  const currentId = state.order[state.index] ?? null;
  return buildQueue(sourceIds, currentId, shuffle, seed);
}

/**
 * Index after a manual "next" press.
 *
 * Returns null only when the queue has run out and repeat is off. Repeat track
 * is treated like repeat queue here on purpose: the user explicitly asked to
 * move on, so honouring repeat-one would ignore the press.
 */
export function resolveNextIndex(state: QueueState, repeatMode: RepeatMode): number | null {
  if (state.order.length === 0) return null;
  if (state.index + 1 < state.order.length) return state.index + 1;
  return repeatMode === 'off' ? null : 0;
}

export type PreviousAction =
  /** Seek to zero and keep playing the same track. */
  | { kind: 'restart' }
  | { kind: 'index'; index: number };

/**
 * What a manual "previous" press should do, given how far into the track the
 * playhead is.
 */
export function resolvePreviousAction(
  state: QueueState,
  positionSeconds: number,
  repeatMode: RepeatMode,
  restartThresholdSeconds: number = PREVIOUS_RESTART_THRESHOLD_SECONDS,
): PreviousAction {
  if (state.order.length === 0) return { kind: 'restart' };
  if (positionSeconds > restartThresholdSeconds) return { kind: 'restart' };
  if (state.index - 1 >= 0) return { kind: 'index', index: state.index - 1 };
  // At the head of the queue: wrap when repeating, otherwise restart in place.
  if (repeatMode === 'queue') return { kind: 'index', index: state.order.length - 1 };
  return { kind: 'restart' };
}

export type TrackEndedAction =
  /** Play the same track from the top. */
  | { kind: 'repeat-track' }
  | { kind: 'advance'; index: number }
  /** Queue exhausted; stop the transport. */
  | { kind: 'stop' };

/**
 * What to do when a track plays out naturally.
 *
 * This is the one place repeat-one is honoured, which is what makes it differ
 * from a manual next press.
 */
export function resolveTrackEndedAction(
  state: QueueState,
  repeatMode: RepeatMode,
): TrackEndedAction {
  if (state.order.length === 0) return { kind: 'stop' };
  if (repeatMode === 'track') return { kind: 'repeat-track' };
  if (state.index + 1 < state.order.length) return { kind: 'advance', index: state.index + 1 };
  if (repeatMode === 'queue') return { kind: 'advance', index: 0 };
  return { kind: 'stop' };
}

/** Track id at the current index, or null on an empty or out of range queue. */
export function currentTrackId(state: QueueState): TrackId | null {
  return state.order[state.index] ?? null;
}

/** Cycles the repeat button through its three states. */
export function nextRepeatMode(mode: RepeatMode): RepeatMode {
  if (mode === 'off') return 'queue';
  if (mode === 'queue') return 'track';
  return 'off';
}

/**
 * Drop every occurrence of a track from the queue.
 *
 * Deleting a track has to leave the transport in a sane state, and the awkward
 * part is the cursor: removing something before the current track shifts it,
 * removing the current track itself means whatever followed slides into its
 * place, and removing the last remaining track empties the queue.
 *
 * `removedCurrent` tells the caller whether the track being played is the one
 * that just disappeared, which is the signal to load whatever is now at the
 * cursor rather than carrying on with a track that no longer exists.
 */
export function removeTrackFromQueue(
  state: QueueState,
  trackId: TrackId,
): { queue: QueueState; removedCurrent: boolean } {
  const removedCurrent = state.order[state.index] === trackId;
  const order = state.order.filter((id) => id !== trackId);

  if (order.length === 0) {
    return { queue: EMPTY_QUEUE, removedCurrent };
  }

  // Count how many removed entries sat before the cursor and shift it back by
  // that much, so a track earlier in the queue vanishing does not skip a song.
  const removedBefore = state.order
    .slice(0, state.index)
    .filter((id) => id === trackId).length;

  const index = clampIndex(state.index - removedBefore, order.length);
  return { queue: { order, index }, removedCurrent };
}

/** Rewrite one track id to another, keeping the cursor where it is. */
export function replaceTrackIdInQueue(
  state: QueueState,
  fromId: TrackId,
  toId: TrackId,
): QueueState {
  if (!state.order.includes(fromId)) return state;
  return { order: state.order.map((id) => (id === fromId ? toId : id)), index: state.index };
}

function clampIndex(index: number, length: number): number {
  if (index < 0) return 0;
  if (index > length - 1) return length - 1;
  return index;
}
