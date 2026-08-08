import type { LoopRegion } from '../../types';
import { MIN_TIMER_MS, evaluateLoop } from '../loop-engine';
import type { AudioEngine } from './contract';

/**
 * Reading of a monotonic clock.
 *
 * `Date.now()` can jump backwards when the system clock is corrected, which
 * would make the seek guard window either expire instantly or never expire.
 * `performance.now()` is monotonic; the fallback only matters on a runtime that
 * lacks it.
 */
function monotonicNow(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

export interface LoopControllerInput {
  region: LoopRegion | null;
  enabled: boolean;
  rate: number;
}

/**
 * Drives the A-B loop by repeatedly asking the pure engine what to do.
 *
 * This class holds only the things a pure function cannot: the timer handle,
 * the in-flight seek timestamp, and the engine reference. Every decision is
 * made by `evaluateLoop`, which is why the loop's behaviour is covered by unit
 * tests rather than only by listening to it.
 *
 * The timer, rather than a fixed poll, is what makes the boundary tight. The
 * engine returns exactly how long the remaining audio lasts at the current
 * rate, so the controller wakes up at the boundary instead of discovering it up
 * to a poll interval late.
 */
export class LoopController {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private seekIssuedAt: number | null = null;
  private running = false;

  constructor(
    private readonly engine: AudioEngine,
    private readonly readInput: () => LoopControllerInput,
  ) {}

  /**
   * Re-evaluate now.
   *
   * Called by the audio service on every state change that could affect the
   * loop: play, pause, seek, rate change, loop toggle, marker edit, and track
   * change. Cheap to call, and calling it too often is always safe.
   */
  sync(): void {
    this.running = true;
    this.clearTimer();
    this.evaluate();
  }

  /** Stop evaluating and forget any in-flight seek. */
  stop(): void {
    this.running = false;
    this.clearTimer();
    this.seekIssuedAt = null;
  }

  private clearTimer(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  private schedule(delayMs: number): void {
    this.clearTimer();
    if (!this.running) return;
    this.timer = setTimeout(this.evaluate, delayMs);
  }

  private evaluate = (): void => {
    if (!this.running) return;

    const { region, enabled, rate } = this.readInput();

    const action = evaluateLoop({
      position: this.engine.getPosition(),
      region,
      enabled,
      isPlaying: this.engine.isPlaying(),
      rate,
      now: monotonicNow(),
      seekIssuedAt: this.seekIssuedAt,
    });

    switch (action.kind) {
      case 'seek': {
        this.seekIssuedAt = monotonicNow();
        // Exact seek: an approximate one would snap to the nearest keyframe and
        // let A drift a little further every pass through the loop.
        void this.engine
          .seekTo(action.to, { exact: true })
          .catch((error) => {
            console.warn('[loopwave] loop seek failed', error);
          })
          .finally(() => {
            this.seekIssuedAt = null;
          });
        // Come straight back so the guard branch can suppress a duplicate seek
        // until this one is reflected in the reported position.
        this.schedule(MIN_TIMER_MS);
        return;
      }

      case 'wait': {
        this.schedule(action.delayMs);
        return;
      }

      case 'idle': {
        if (action.reason === 'seek-in-flight') {
          this.schedule(MIN_TIMER_MS);
          return;
        }
        // Loop off, no region, or transport stopped. Nothing will change
        // without a state change, and every state change calls `sync()`, so
        // there is no reason to keep a timer alive burning wakeups.
        this.clearTimer();
        return;
      }
    }
  };
}
