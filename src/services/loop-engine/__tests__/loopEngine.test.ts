import {
  DEFAULT_SEEK_GUARD_MS,
  DEFAULT_TRIGGER_LEAD_SECONDS,
  MAX_TIMER_MS,
  MIN_LOOP_DURATION_SECONDS,
  MIN_TIMER_MS,
  evaluateLoop,
  isInsideRegion,
  loopProgressRatio,
  normalizeRegion,
  nudgeMarker,
  secondsUntilLoopEnd,
  validateRegion,
  type LoopEvaluationInput,
} from '../loopEngine';
import type { LoopRegion } from '../../../types';

const region: LoopRegion = { start: 30, end: 40 };

/** Baseline input: loop armed, playing at 1x, nothing in flight. */
function input(overrides: Partial<LoopEvaluationInput> = {}): LoopEvaluationInput {
  return {
    position: 32,
    region,
    enabled: true,
    isPlaying: true,
    rate: 1,
    now: 10_000,
    seekIssuedAt: null,
    ...overrides,
  };
}

describe('validateRegion', () => {
  it('accepts a well formed pair', () => {
    expect(validateRegion(10, 20, 100)).toEqual({ ok: true, region: { start: 10, end: 20 } });
  });

  it('swaps the points when B was set before A', () => {
    expect(validateRegion(20, 10, 100)).toEqual({ ok: true, region: { start: 10, end: 20 } });
  });

  it('clamps both points into the track', () => {
    expect(validateRegion(-5, 500, 100)).toEqual({ ok: true, region: { start: 0, end: 100 } });
  });

  it('rejects a half set loop', () => {
    expect(validateRegion(null, 20, 100)).toEqual({ ok: false, reason: 'missing-point' });
    expect(validateRegion(10, undefined, 100)).toEqual({ ok: false, reason: 'missing-point' });
  });

  it('rejects non finite points', () => {
    expect(validateRegion(NaN, 20, 100)).toEqual({ ok: false, reason: 'missing-point' });
    expect(validateRegion(10, Infinity, 100)).toEqual({ ok: false, reason: 'missing-point' });
  });

  it('rejects a track with no usable duration', () => {
    expect(validateRegion(10, 20, 0)).toEqual({ ok: false, reason: 'invalid-duration' });
    expect(validateRegion(10, 20, NaN)).toEqual({ ok: false, reason: 'invalid-duration' });
  });

  it('rejects a region below the minimum length', () => {
    const tooShort = MIN_LOOP_DURATION_SECONDS / 2;
    expect(validateRegion(10, 10 + tooShort, 100)).toEqual({ ok: false, reason: 'too-short' });
  });

  it('accepts a region exactly at the minimum length', () => {
    const result = validateRegion(10, 10 + MIN_LOOP_DURATION_SECONDS, 100);
    expect(result.ok).toBe(true);
  });

  it('rounds away float dust so persisted loops compare cleanly', () => {
    const result = validateRegion(0.1 + 0.2, 5, 100);
    expect(result).toEqual({ ok: true, region: { start: 0.3, end: 5 } });
  });

  it('normalizeRegion returns null wherever validateRegion fails', () => {
    expect(normalizeRegion(null, 20, 100)).toBeNull();
    expect(normalizeRegion(10, 20, 100)).toEqual({ start: 10, end: 20 });
  });
});

describe('nudgeMarker', () => {
  it('moves A forward and backward', () => {
    expect(nudgeMarker(region, 'start', 0.5, 100)).toEqual({ start: 30.5, end: 40 });
    expect(nudgeMarker(region, 'start', -0.5, 100)).toEqual({ start: 29.5, end: 40 });
  });

  it('moves B forward and backward', () => {
    expect(nudgeMarker(region, 'end', 0.5, 100)).toEqual({ start: 30, end: 40.5 });
    expect(nudgeMarker(region, 'end', -0.5, 100)).toEqual({ start: 30, end: 39.5 });
  });

  it('parks A at the start of the track instead of going negative', () => {
    expect(nudgeMarker({ start: 0.2, end: 10 }, 'start', -5, 100)).toEqual({ start: 0, end: 10 });
  });

  it('parks B at the end of the track', () => {
    expect(nudgeMarker({ start: 90, end: 99.8 }, 'end', 5, 100)).toEqual({ start: 90, end: 100 });
  });

  it('never lets A cross B, keeping the minimum length', () => {
    const result = nudgeMarker(region, 'start', 100, 100);
    expect(result.start).toBeCloseTo(region.end - MIN_LOOP_DURATION_SECONDS, 5);
    expect(result.end).toBe(region.end);
  });

  it('never lets B cross A, keeping the minimum length', () => {
    const result = nudgeMarker(region, 'end', -100, 100);
    expect(result.end).toBeCloseTo(region.start + MIN_LOOP_DURATION_SECONDS, 5);
    expect(result.start).toBe(region.start);
  });

  it('ignores a non finite delta rather than corrupting the region', () => {
    expect(nudgeMarker(region, 'start', NaN, 100)).toEqual(region);
  });

  it('falls back to the region end when the track duration is unknown', () => {
    expect(nudgeMarker(region, 'end', 5, 0)).toEqual({ start: 30, end: 40 });
  });
});

describe('region helpers', () => {
  it('reports time left before the loop fires', () => {
    expect(secondsUntilLoopEnd(35, region, 0)).toBe(5);
    expect(secondsUntilLoopEnd(35, region, 0.5)).toBe(4.5);
  });

  it('never reports negative time left', () => {
    expect(secondsUntilLoopEnd(45, region, 0)).toBe(0);
  });

  it('detects membership with tolerance at the edges', () => {
    expect(isInsideRegion(35, region)).toBe(true);
    expect(isInsideRegion(29.995, region)).toBe(true);
    expect(isInsideRegion(29.5, region)).toBe(false);
    expect(isInsideRegion(41, region)).toBe(false);
  });

  it('reports loop local progress clamped to [0, 1]', () => {
    expect(loopProgressRatio(30, region)).toBe(0);
    expect(loopProgressRatio(35, region)).toBe(0.5);
    expect(loopProgressRatio(40, region)).toBe(1);
    expect(loopProgressRatio(10, region)).toBe(0);
    expect(loopProgressRatio(90, region)).toBe(1);
    expect(loopProgressRatio(5, { start: 5, end: 5 })).toBe(0);
  });
});

describe('evaluateLoop: cases where nothing should happen', () => {
  it('stays idle when the loop toggle is off', () => {
    expect(evaluateLoop(input({ enabled: false, position: 39.99 }))).toEqual({
      kind: 'idle',
      reason: 'disabled',
    });
  });

  it('stays idle when no region is armed', () => {
    expect(evaluateLoop(input({ region: null }))).toEqual({ kind: 'idle', reason: 'no-region' });
  });

  it('never drags a paused playhead backwards', () => {
    expect(evaluateLoop(input({ isPlaying: false, position: 55 }))).toEqual({
      kind: 'idle',
      reason: 'paused',
    });
  });
});

describe('evaluateLoop: the loop boundary', () => {
  it('loops back once the playhead reaches the trigger point', () => {
    const at = region.end - DEFAULT_TRIGGER_LEAD_SECONDS;
    expect(evaluateLoop(input({ position: at }))).toEqual({
      kind: 'seek',
      to: region.start,
      cause: 'reached-end',
    });
  });

  it('does not fire one tick before the trigger point', () => {
    const justBefore = region.end - DEFAULT_TRIGGER_LEAD_SECONDS - 0.01;
    expect(evaluateLoop(input({ position: justBefore })).kind).toBe('wait');
  });

  it('pulls the playhead back when the user scrubs past B with the loop armed', () => {
    expect(evaluateLoop(input({ position: 80 }))).toEqual({
      kind: 'seek',
      to: region.start,
      cause: 'reached-end',
    });
  });

  it('lets the playhead run into the loop when the user scrubs before A', () => {
    const action = evaluateLoop(input({ position: 5 }));
    expect(action.kind).toBe('wait');
  });

  it('shrinks the trigger lead on a very short loop so it still advances', () => {
    // A 0.2s region with the default 0.06s lead would otherwise trigger at
    // 0.03s into a 0.2s window on every evaluation.
    const short: LoopRegion = { start: 10, end: 10.2 };
    // Lead collapses from 0.06 to span/2 = 0.1, so the trigger sits at 10.14.
    expect(evaluateLoop(input({ region: short, position: 10 })).kind).toBe('wait');
    expect(evaluateLoop(input({ region: short, position: 10.02 })).kind).toBe('wait');
    expect(evaluateLoop(input({ region: short, position: 10.15 }))).toEqual({
      kind: 'seek',
      to: 10,
      cause: 'reached-end',
    });
  });
});

describe('evaluateLoop: in flight seeks', () => {
  it('suppresses a duplicate seek while the first one is still landing', () => {
    const action = evaluateLoop(
      input({ position: 39.99, now: 10_000, seekIssuedAt: 10_000 - (DEFAULT_SEEK_GUARD_MS - 50) }),
    );
    expect(action).toEqual({ kind: 'idle', reason: 'seek-in-flight' });
  });

  it('reissues the seek once the guard window expires', () => {
    const action = evaluateLoop(
      input({ position: 39.99, now: 10_000, seekIssuedAt: 10_000 - DEFAULT_SEEK_GUARD_MS }),
    );
    expect(action).toEqual({ kind: 'seek', to: region.start, cause: 'retry' });
  });

  it('honours a caller supplied guard window', () => {
    const base = { position: 39.99, now: 10_000, seekIssuedAt: 9_900 };
    expect(evaluateLoop(input({ ...base, seekGuardMs: 50 })).kind).toBe('seek');
    expect(evaluateLoop(input({ ...base, seekGuardMs: 200 })).kind).toBe('idle');
  });

  it('ignores an in flight seek once the position has moved back inside the region', () => {
    const action = evaluateLoop(input({ position: 30.1, seekIssuedAt: 9_990 }));
    expect(action.kind).toBe('wait');
  });
});

describe('evaluateLoop: schedule timing', () => {
  const lead = DEFAULT_TRIGGER_LEAD_SECONDS;

  function delayFor(position: number, rate: number): number {
    const action = evaluateLoop(input({ position, rate }));
    if (action.kind !== 'wait') throw new Error(`expected wait, received ${action.kind}`);
    return action.delayMs;
  }

  it('waits exactly the remaining audio at 1x', () => {
    // 0.4s of audio left before the trigger point.
    expect(delayFor(region.end - lead - 0.4, 1)).toBeCloseTo(400, 5);
  });

  it('waits twice as long at half speed', () => {
    expect(delayFor(region.end - lead - 0.2, 0.5)).toBeCloseTo(400, 5);
  });

  it('waits half as long at double speed', () => {
    expect(delayFor(region.end - lead - 0.8, 2)).toBeCloseTo(400, 5);
  });

  it('caps long waits so rate changes are picked up promptly', () => {
    expect(delayFor(region.start, 1)).toBe(MAX_TIMER_MS);
  });

  it('floors short waits at roughly half a frame', () => {
    expect(delayFor(region.end - lead - 0.0001, 1)).toBe(MIN_TIMER_MS);
  });

  it('treats a nonsense rate as 1x rather than dividing by zero', () => {
    expect(delayFor(region.end - lead - 0.4, 0)).toBeCloseTo(400, 5);
    expect(delayFor(region.end - lead - 0.4, -2)).toBeCloseTo(400, 5);
    expect(delayFor(region.end - lead - 0.4, NaN)).toBeCloseTo(400, 5);
  });

  it('treats a non finite position as the start of the track', () => {
    expect(evaluateLoop(input({ position: NaN })).kind).toBe('wait');
  });
});

/**
 * End to end timing proof.
 *
 * Models a player as an event driven clock: the controller arms a timer for the
 * delay the engine asks for, audio keeps advancing while a seek crosses the
 * bridge, and the seek only lands after `seekLatencyMs`. This is the property
 * that actually matters to a user, and it cannot be checked by asserting on a
 * single call.
 */
interface SimulationResult {
  loops: number;
  /** Furthest the playhead ever got, i.e. how much audio leaked past B. */
  maxPosition: number;
  /** Furthest the playhead ever got below A after a loop back. */
  minPositionAfterFirstLoop: number;
}

function simulate(options: {
  region: LoopRegion;
  rate: number;
  seekLatencyMs: number;
  startPosition: number;
  runForMs: number;
}): SimulationResult {
  const { region: r, rate, seekLatencyMs, startPosition, runForMs } = options;

  let now = 0;
  let position = startPosition;
  let seekIssuedAt: number | null = null;
  let loops = 0;
  let maxPosition = startPosition;
  let minPositionAfterFirstLoop = Number.POSITIVE_INFINITY;

  const advance = (ms: number) => {
    now += ms;
    position += (ms / 1000) * rate;
    maxPosition = Math.max(maxPosition, position);
  };

  // Hard iteration cap so a regression that wedges the engine fails the test
  // instead of hanging the suite.
  for (let step = 0; step < 100_000 && now < runForMs; step += 1) {
    const action = evaluateLoop({
      position,
      region: r,
      enabled: true,
      isPlaying: true,
      rate,
      now,
      seekIssuedAt,
    });

    if (action.kind === 'wait') {
      advance(action.delayMs);
      continue;
    }

    if (action.kind === 'seek') {
      seekIssuedAt = now;
      // Audio keeps playing while the seek is in flight, which is exactly the
      // window where a naive implementation leaks audio past B.
      advance(seekLatencyMs);
      position = action.to;
      seekIssuedAt = null;
      loops += 1;
      minPositionAfterFirstLoop = Math.min(minPositionAfterFirstLoop, position);
      continue;
    }

    advance(MIN_TIMER_MS);
  }

  return { loops, maxPosition, minPositionAfterFirstLoop };
}

/**
 * Analytic cycle time for one pass of the loop: the audio between A and the
 * trigger point, played at `rate`, plus the seek round trip. Derived rather
 * than hardcoded so the assertions state the intended physics instead of
 * pinning whatever the implementation happens to produce.
 */
function expectedCycleMs(r: LoopRegion, rate: number, seekLatencyMs: number): number {
  const lead = Math.min(DEFAULT_TRIGGER_LEAD_SECONDS, (r.end - r.start) / 2);
  return ((r.end - lead - r.start) / rate) * 1000 + seekLatencyMs;
}

describe('evaluateLoop: simulated playback', () => {
  it('loops once per pass of the region', () => {
    const r: LoopRegion = { start: 30, end: 40 };
    const runForMs = 61_000;
    const result = simulate({
      region: r,
      rate: 1,
      seekLatencyMs: 40,
      startPosition: r.start,
      runForMs,
    });
    const expected = Math.floor(runForMs / expectedCycleMs(r, 1, 40));
    expect(expected).toBe(6);
    expect(result.loops).toBe(expected);
  });

  it('never leaks audio past B when the seek lands inside the trigger lead', () => {
    const r: LoopRegion = { start: 30, end: 40 };
    const result = simulate({
      region: r,
      rate: 1,
      seekLatencyMs: DEFAULT_TRIGGER_LEAD_SECONDS * 1000 - 10,
      startPosition: 30,
      runForMs: 60_000,
    });
    expect(result.maxPosition).toBeLessThanOrEqual(r.end);
  });

  it('bounds the overshoot by the seek latency when the seek is slower than the lead', () => {
    const r: LoopRegion = { start: 30, end: 40 };
    const seekLatencyMs = 200;
    const result = simulate({
      region: r,
      rate: 1,
      seekLatencyMs,
      startPosition: 30,
      runForMs: 60_000,
    });
    const worstCase = r.end - DEFAULT_TRIGGER_LEAD_SECONDS + seekLatencyMs / 1000;
    expect(result.maxPosition).toBeLessThanOrEqual(worstCase + 1e-6);
  });

  it('always lands back exactly on A', () => {
    const r: LoopRegion = { start: 12.5, end: 18.25 };
    const result = simulate({
      region: r,
      rate: 1,
      seekLatencyMs: 30,
      startPosition: 12.5,
      runForMs: 40_000,
    });
    expect(result.minPositionAfterFirstLoop).toBe(r.start);
  });

  it('scales the loop rate with the playback rate', () => {
    const r: LoopRegion = { start: 0, end: 4 };
    const runForMs = 40_000;
    const slow = simulate({ region: r, rate: 0.5, seekLatencyMs: 30, startPosition: 0, runForMs });
    const fast = simulate({ region: r, rate: 2, seekLatencyMs: 30, startPosition: 0, runForMs });

    // Half speed covers half the audio in the same wall clock time, double
    // speed covers twice as much, so the loop counts move the same way.
    expect(slow.loops).toBe(Math.floor(runForMs / expectedCycleMs(r, 0.5, 30)));
    expect(fast.loops).toBe(Math.floor(runForMs / expectedCycleMs(r, 2, 30)));
    expect(fast.loops).toBeGreaterThan(slow.loops * 3);
    expect(slow.maxPosition).toBeLessThanOrEqual(r.end);
    expect(fast.maxPosition).toBeLessThanOrEqual(r.end);
  });

  it('recovers when playback starts from outside the region', () => {
    const r: LoopRegion = { start: 30, end: 40 };
    const result = simulate({
      region: r,
      rate: 1,
      seekLatencyMs: 30,
      startPosition: 0,
      runForMs: 60_000,
    });
    expect(result.loops).toBeGreaterThan(0);
    expect(result.minPositionAfterFirstLoop).toBe(r.start);
  });

  it('does not wedge on the shortest legal loop', () => {
    const r: LoopRegion = { start: 5, end: 5 + MIN_LOOP_DURATION_SECONDS };
    const result = simulate({
      region: r,
      rate: 1,
      seekLatencyMs: 20,
      startPosition: 5,
      runForMs: 5_000,
    });
    expect(result.loops).toBe(Math.floor(5_000 / expectedCycleMs(r, 1, 20)));
    expect(result.loops).toBeGreaterThan(10);
    expect(result.minPositionAfterFirstLoop).toBe(r.start);
  });
});
