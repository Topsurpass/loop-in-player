import {
  EMPTY_QUEUE,
  PREVIOUS_RESTART_THRESHOLD_SECONDS,
  buildQueue,
  currentTrackId,
  nextRepeatMode,
  reshuffle,
  resolveNextIndex,
  resolvePreviousAction,
  removeTrackFromQueue,
  replaceTrackIdInQueue,
  resolveTrackEndedAction,
  shuffleOrder,
  type QueueState,
} from '../queue';

const ids = ['a', 'b', 'c', 'd', 'e'];
const SEED = 1234;

describe('shuffleOrder', () => {
  it('keeps every element exactly once', () => {
    expect([...shuffleOrder(ids, SEED)].sort()).toEqual([...ids].sort());
  });

  it('is deterministic for a given seed', () => {
    expect(shuffleOrder(ids, SEED)).toEqual(shuffleOrder(ids, SEED));
  });

  it('produces a different order for a different seed', () => {
    expect(shuffleOrder(ids, 1)).not.toEqual(shuffleOrder(ids, 999));
  });

  it('handles empty and single element lists', () => {
    expect(shuffleOrder([], SEED)).toEqual([]);
    expect(shuffleOrder(['a'], SEED)).toEqual(['a']);
  });
});

describe('buildQueue', () => {
  it('returns an empty queue for an empty source', () => {
    expect(buildQueue([], 'a', false, SEED)).toEqual(EMPTY_QUEUE);
  });

  it('preserves source order and starts on the tapped track', () => {
    expect(buildQueue(ids, 'c', false, SEED)).toEqual({ order: ids, index: 2 });
  });

  it('falls back to the first track when the tapped track is missing', () => {
    expect(buildQueue(ids, 'zz', false, SEED)).toEqual({ order: ids, index: 0 });
  });

  it('pins the tapped track first when shuffling', () => {
    const queue = buildQueue(ids, 'd', true, SEED);
    expect(queue.index).toBe(0);
    expect(queue.order[0]).toBe('d');
    expect([...queue.order].sort()).toEqual([...ids].sort());
  });

  it('shuffles everything when no start track is given', () => {
    const queue = buildQueue(ids, null, true, SEED);
    expect(queue.index).toBe(0);
    expect([...queue.order].sort()).toEqual([...ids].sort());
  });
});

describe('reshuffle', () => {
  it('keeps the current track playing when shuffle turns on', () => {
    const ordered: QueueState = { order: ids, index: 3 };
    const shuffled = reshuffle(ordered, ids, true, SEED);
    expect(currentTrackId(shuffled)).toBe('d');
  });

  it('restores source order and finds the current track when shuffle turns off', () => {
    const shuffled = buildQueue(ids, 'd', true, SEED);
    const ordered = reshuffle(shuffled, ids, false, SEED);
    expect(ordered.order).toEqual(ids);
    expect(currentTrackId(ordered)).toBe('d');
  });
});

describe('resolveNextIndex', () => {
  const middle: QueueState = { order: ids, index: 2 };
  const last: QueueState = { order: ids, index: 4 };

  it('advances in the middle of the queue', () => {
    expect(resolveNextIndex(middle, 'off')).toBe(3);
  });

  it('stops at the end when repeat is off', () => {
    expect(resolveNextIndex(last, 'off')).toBeNull();
  });

  it('wraps at the end when repeating the queue', () => {
    expect(resolveNextIndex(last, 'queue')).toBe(0);
  });

  it('honours an explicit press over repeat-one', () => {
    expect(resolveNextIndex(middle, 'track')).toBe(3);
    expect(resolveNextIndex(last, 'track')).toBe(0);
  });

  it('returns null on an empty queue', () => {
    expect(resolveNextIndex(EMPTY_QUEUE, 'queue')).toBeNull();
  });
});

describe('resolvePreviousAction', () => {
  const middle: QueueState = { order: ids, index: 2 };
  const first: QueueState = { order: ids, index: 0 };

  it('restarts the track when past the threshold', () => {
    expect(
      resolvePreviousAction(middle, PREVIOUS_RESTART_THRESHOLD_SECONDS + 0.1, 'off'),
    ).toEqual({ kind: 'restart' });
  });

  it('skips back when near the start of the track', () => {
    expect(resolvePreviousAction(middle, 1, 'off')).toEqual({ kind: 'index', index: 1 });
  });

  it('treats the threshold itself as a skip', () => {
    expect(resolvePreviousAction(middle, PREVIOUS_RESTART_THRESHOLD_SECONDS, 'off')).toEqual({
      kind: 'index',
      index: 1,
    });
  });

  it('restarts at the head of the queue when not repeating', () => {
    expect(resolvePreviousAction(first, 0.5, 'off')).toEqual({ kind: 'restart' });
  });

  it('wraps to the end at the head of the queue when repeating', () => {
    expect(resolvePreviousAction(first, 0.5, 'queue')).toEqual({ kind: 'index', index: 4 });
  });

  it('restarts on an empty queue rather than throwing', () => {
    expect(resolvePreviousAction(EMPTY_QUEUE, 0, 'queue')).toEqual({ kind: 'restart' });
  });
});

describe('resolveTrackEndedAction', () => {
  const middle: QueueState = { order: ids, index: 2 };
  const last: QueueState = { order: ids, index: 4 };

  it('repeats the same track when repeat-one is on', () => {
    expect(resolveTrackEndedAction(middle, 'track')).toEqual({ kind: 'repeat-track' });
    expect(resolveTrackEndedAction(last, 'track')).toEqual({ kind: 'repeat-track' });
  });

  it('advances through the queue', () => {
    expect(resolveTrackEndedAction(middle, 'off')).toEqual({ kind: 'advance', index: 3 });
  });

  it('stops at the end of the queue when repeat is off', () => {
    expect(resolveTrackEndedAction(last, 'off')).toEqual({ kind: 'stop' });
  });

  it('wraps at the end of the queue when repeating', () => {
    expect(resolveTrackEndedAction(last, 'queue')).toEqual({ kind: 'advance', index: 0 });
  });

  it('stops on an empty queue', () => {
    expect(resolveTrackEndedAction(EMPTY_QUEUE, 'queue')).toEqual({ kind: 'stop' });
  });
});

describe('currentTrackId', () => {
  it('reads the track at the cursor', () => {
    expect(currentTrackId({ order: ids, index: 1 })).toBe('b');
  });

  it('returns null when the queue is empty or the cursor is out of range', () => {
    expect(currentTrackId(EMPTY_QUEUE)).toBeNull();
    expect(currentTrackId({ order: ids, index: 99 })).toBeNull();
  });
});

describe('nextRepeatMode', () => {
  it('cycles off to queue to track and back', () => {
    expect(nextRepeatMode('off')).toBe('queue');
    expect(nextRepeatMode('queue')).toBe('track');
    expect(nextRepeatMode('track')).toBe('off');
  });
});

describe('removeTrackFromQueue', () => {
  it('keeps the cursor on the same track when an earlier one is removed', () => {
    const { queue, removedCurrent } = removeTrackFromQueue({ order: ids, index: 3 }, 'b');
    expect(queue.order).toEqual(['a', 'c', 'd', 'e']);
    expect(currentTrackId(queue)).toBe('d');
    expect(removedCurrent).toBe(false);
  });

  it('leaves the cursor alone when a later track is removed', () => {
    const { queue } = removeTrackFromQueue({ order: ids, index: 1 }, 'e');
    expect(currentTrackId(queue)).toBe('b');
  });

  it('reports when the removed track was the one playing', () => {
    const { queue, removedCurrent } = removeTrackFromQueue({ order: ids, index: 2 }, 'c');
    expect(removedCurrent).toBe(true);
    // Whatever followed slides into the cursor.
    expect(currentTrackId(queue)).toBe('d');
  });

  it('steps back when the last track in the queue is the one removed', () => {
    const { queue, removedCurrent } = removeTrackFromQueue({ order: ids, index: 4 }, 'e');
    expect(removedCurrent).toBe(true);
    expect(currentTrackId(queue)).toBe('d');
  });

  it('empties the queue when the only track goes', () => {
    const { queue, removedCurrent } = removeTrackFromQueue({ order: ['a'], index: 0 }, 'a');
    expect(queue).toEqual(EMPTY_QUEUE);
    expect(removedCurrent).toBe(true);
  });

  it('removes every occurrence and shifts the cursor by all of them', () => {
    const repeated: QueueState = { order: ['x', 'a', 'x', 'b'], index: 3 };
    const { queue } = removeTrackFromQueue(repeated, 'x');
    expect(queue.order).toEqual(['a', 'b']);
    expect(currentTrackId(queue)).toBe('b');
  });

  it('is a no-op for a track that is not queued', () => {
    const { queue, removedCurrent } = removeTrackFromQueue({ order: ids, index: 2 }, 'zz');
    expect(queue.order).toEqual(ids);
    expect(queue.index).toBe(2);
    expect(removedCurrent).toBe(false);
  });

  it('handles an empty queue', () => {
    expect(removeTrackFromQueue(EMPTY_QUEUE, 'a').queue).toEqual(EMPTY_QUEUE);
  });
});

describe('replaceTrackIdInQueue', () => {
  it('rewrites the id and keeps the cursor', () => {
    const next = replaceTrackIdInQueue({ order: ids, index: 2 }, 'c', 'c2');
    expect(next.order).toEqual(['a', 'b', 'c2', 'd', 'e']);
    expect(currentTrackId(next)).toBe('c2');
  });

  it('returns the queue untouched when the id is absent', () => {
    const original: QueueState = { order: ids, index: 1 };
    expect(replaceTrackIdInQueue(original, 'zz', 'yy')).toBe(original);
  });
});
