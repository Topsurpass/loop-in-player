import type { LoopRegion } from '../../../types';
import { DEFAULT_SEEK_GUARD_MS, DEFAULT_TRIGGER_LEAD_SECONDS } from '../../loop-engine';
import type { AudioEngine, EngineStatus, NowPlayingMetadata, SeekOptions } from '../contract';
import { LoopController } from '../LoopController';

const REGION: LoopRegion = { start: 30, end: 40 };
const TRIGGER = REGION.end - DEFAULT_TRIGGER_LEAD_SECONDS;

/**
 * Engine stub whose reported position does not move when it is seeked.
 *
 * That is the situation that matters: a real player accepts a seek and resolves
 * the promise well before `getPosition()` reflects the new value. The
 * controller has to survive that window without issuing the seek again.
 */
class LaggingEngine implements AudioEngine {
  position = TRIGGER;
  playing = true;
  readonly seeks: number[] = [];

  async initialize(): Promise<void> {}
  async load(_uri: string, _metadata: NowPlayingMetadata): Promise<void> {}
  play(): void {
    this.playing = true;
  }
  pause(): void {
    this.playing = false;
  }
  async seekTo(seconds: number, _options?: SeekOptions): Promise<void> {
    // Accepted immediately; `position` deliberately left stale.
    this.seeks.push(seconds);
  }
  getPosition(): number {
    return this.position;
  }
  getDuration(): number {
    return 120;
  }
  isPlaying(): boolean {
    return this.playing;
  }
  setRate(_rate: number): void {}
  setVolume(_volume: number): void {}
  updateNowPlaying(_metadata: NowPlayingMetadata): void {}
  clearNowPlaying(): void {}
  onStatus(_listener: (status: EngineStatus) => void): () => void {
    return () => {};
  }
  release(): void {}
}

function createController(engine: AudioEngine, enabled = true, triggerLeadSeconds?: number) {
  return new LoopController(engine, () => ({
    region: REGION,
    enabled,
    rate: 1,
    triggerLeadSeconds,
  }));
}

describe('LoopController', () => {
  let engine: LaggingEngine;
  let controller: LoopController;

  beforeEach(() => {
    jest.useFakeTimers();
    engine = new LaggingEngine();
    controller = createController(engine);
  });

  afterEach(() => {
    // Order matters: stop the controller first so it cannot schedule anything
    // else, then drop any timer it left armed. Handing a pending fake timer
    // back to the real clock leaks a worker and makes the suite flaky.
    controller.stop();
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  it('issues exactly one seek when the playhead reaches B', async () => {
    controller.sync();
    await jest.advanceTimersByTimeAsync(0);
    expect(engine.seeks).toEqual([REGION.start]);
  });

  /**
   * The regression this class was missing. Clearing the in-flight marker when
   * the seek promise settled, rather than letting the guard expire on time,
   * produced a fresh seek every few milliseconds for as long as the reported
   * position lagged. Dozens of exact seeks a second stall the audio pipeline
   * and freeze the app, which is exactly what looping felt like.
   */
  it('does not re-seek while the position is still catching up', async () => {
    controller.sync();
    await jest.advanceTimersByTimeAsync(DEFAULT_SEEK_GUARD_MS - 50);
    expect(engine.seeks).toHaveLength(1);
  });

  it('retries once the guard window expires, and no faster', async () => {
    controller.sync();
    await jest.advanceTimersByTimeAsync(DEFAULT_SEEK_GUARD_MS + 40);
    expect(engine.seeks).toHaveLength(2);

    await jest.advanceTimersByTimeAsync(DEFAULT_SEEK_GUARD_MS + 40);
    expect(engine.seeks).toHaveLength(3);
  });

  it('stops seeking once the playhead lands back inside the region', async () => {
    controller.sync();
    await jest.advanceTimersByTimeAsync(0);
    expect(engine.seeks).toHaveLength(1);

    // The seek lands.
    engine.position = REGION.start;
    await jest.advanceTimersByTimeAsync(2000);

    // Only the scheduled wait remains; no further seeks until B comes round again.
    expect(engine.seeks).toHaveLength(1);
  });

  it('loops again on the next pass rather than going quiet', async () => {
    controller.sync();
    await jest.advanceTimersByTimeAsync(0);
    engine.position = REGION.start;
    await jest.advanceTimersByTimeAsync(600);

    engine.position = TRIGGER;
    await jest.advanceTimersByTimeAsync(600);
    expect(engine.seeks.length).toBeGreaterThanOrEqual(2);
  });

  it('does nothing while the transport is paused', async () => {
    engine.playing = false;
    controller.sync();
    await jest.advanceTimersByTimeAsync(2000);
    expect(engine.seeks).toHaveLength(0);
  });

  it('does nothing while looping is switched off', async () => {
    controller.stop();
    controller = createController(engine, false);
    controller.sync();
    await jest.advanceTimersByTimeAsync(2000);
    expect(engine.seeks).toHaveLength(0);
  });

  it('stops scheduling work after stop()', async () => {
    controller.sync();
    await jest.advanceTimersByTimeAsync(0);
    const seeksAtStop = engine.seeks.length;

    controller.stop();
    await jest.advanceTimersByTimeAsync(5000);
    expect(engine.seeks).toHaveLength(seeksAtStop);
  });

  /**
   * The backgrounded case.
   *
   * React Native stops dispatching JS timers once the app leaves the foreground,
   * so a loop that only ever fires from `setTimeout` silently stops looping and
   * playback runs past B with the screen off. The audio service therefore also
   * calls `sync()` from the engine's native status events, which keep arriving.
   *
   * No timer is advanced anywhere in this test: every loop-back below is driven
   * purely by external `sync()` calls, exactly as a status event would.
   */
  it('still loops when driven only by status events, with no timer ever firing', () => {
    engine.position = TRIGGER;
    controller.sync();
    expect(engine.seeks).toEqual([REGION.start]);

    // The seek lands, reported by the next status event.
    engine.position = REGION.start;
    controller.sync();
    expect(engine.seeks).toHaveLength(1);

    // Audio plays back round to B; the next event has to loop it again.
    engine.position = TRIGGER;
    controller.sync();
    expect(engine.seeks).toEqual([REGION.start, REGION.start]);
  });

  it('uses a widened trigger lead when one is supplied', () => {
    // 0.1s short of B: inside the default 0.06 lead, so it must not fire yet.
    const justBeforeDefaultTrigger = REGION.end - 0.1;

    engine.position = justBeforeDefaultTrigger;
    controller.sync();
    expect(engine.seeks).toHaveLength(0);

    // The same position with the background lead is past the trigger.
    controller.stop();
    const widened = new LaggingEngine();
    widened.position = justBeforeDefaultTrigger;
    controller = createController(widened, true, 0.18);
    controller.sync();
    expect(widened.seeks).toEqual([REGION.start]);
  });

  it('keeps the wakeup rate sane while a seek is landing', async () => {
    // A busy-wait would show up here as a very large number of position reads.
    let reads = 0;
    const counting = new Proxy(engine, {
      get(target, property, receiver) {
        if (property === 'getPosition') {
          return () => {
            reads += 1;
            return target.position;
          };
        }
        return Reflect.get(target, property, receiver);
      },
    }) as AudioEngine;

    controller.stop();
    controller = createController(counting);
    controller.sync();
    await jest.advanceTimersByTimeAsync(DEFAULT_SEEK_GUARD_MS);

    // At a 32ms recheck this is ~13. The 8ms version was ~50.
    expect(reads).toBeLessThan(20);
  });
});
