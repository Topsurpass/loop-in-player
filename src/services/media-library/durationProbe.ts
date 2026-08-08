import { createAudioPlayer } from 'expo-audio';

/** Give up on a file that will not report a duration. */
const PROBE_TIMEOUT_MS = 4000;

/**
 * Read a file's duration by loading it into a throwaway player.
 *
 * Needed because the filesystem knows a file's size but not how long it plays,
 * and on iOS there is no media database to ask. Android gets duration straight
 * from MediaStore and never calls this.
 *
 * Returns 0 rather than throwing on a file that cannot be decoded, so one bad
 * file cannot fail a whole scan.
 */
export async function probeDuration(uri: string): Promise<number> {
  let player: ReturnType<typeof createAudioPlayer> | null = null;

  try {
    player = createAudioPlayer({ uri }, { updateInterval: 100 });
    const probe = player;

    return await new Promise<number>((resolve) => {
      let settled = false;

      const finish = (duration: number) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        subscription.remove();
        resolve(duration);
      };

      const timer = setTimeout(() => finish(0), PROBE_TIMEOUT_MS);

      const subscription = probe.addListener('playbackStatusUpdate', (status) => {
        if (status.error) {
          finish(0);
          return;
        }
        if (status.isLoaded && Number.isFinite(status.duration) && status.duration > 0) {
          finish(status.duration);
        }
      });
    });
  } catch (error) {
    console.warn('[loopwave] duration probe failed', uri, error);
    return 0;
  } finally {
    // Every probe must release its native player, or a large import leaks one
    // decoder per file.
    player?.remove();
  }
}

/**
 * Fill in durations one file at a time, reporting each result as it lands.
 *
 * Sequential on purpose: each probe spins up a native decoder, and running a
 * few hundred of them at once is a reliable way to exhaust decoders on a real
 * device. The caller can stop early by returning false from `onResolved`.
 */
export async function backfillDurations(
  items: readonly { id: string; uri: string }[],
  onResolved: (id: string, duration: number) => boolean | void,
): Promise<void> {
  for (const item of items) {
    const duration = await probeDuration(item.uri);
    if (duration > 0) {
      const keepGoing = onResolved(item.id, duration);
      if (keepGoing === false) return;
    }
  }
}
