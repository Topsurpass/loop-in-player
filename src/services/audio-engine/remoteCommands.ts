/**
 * Routing for lock screen / headset / car head unit track buttons.
 *
 * Kept apart from the hook that installs it so the decision of what a press
 * means is testable without a renderer or a native module. The native side is
 * three different code paths on two platforms; this is the one place they all
 * arrive at.
 */

export type RemoteCommand = 'next' | 'previous';

/** Just the two methods this needs, rather than the whole AudioService. */
export interface RemoteCommandTarget {
  next(): Promise<void>;
  previous(): Promise<void>;
}

function isRemoteCommand(value: string): value is RemoteCommand {
  return value === 'next' || value === 'previous';
}

/**
 * Run one press.
 *
 * Deliberately does not serialise. `AudioService.next` moves the queue index
 * synchronously and only then awaits the load, and a stale load is discarded by
 * the generation counter, so two fast presses advance two tracks and the second
 * load wins. Queueing them behind each other would make a double-press on a
 * headset feel broken, and coalescing them would lose a skip.
 *
 * A rejection is swallowed on purpose. There is nowhere to show an error from a
 * locked screen, and the app must not take an unhandled rejection because a
 * track went missing while the phone was in a pocket.
 */
export async function runRemoteCommand(
  command: string,
  target: RemoteCommandTarget,
): Promise<void> {
  if (!isRemoteCommand(command)) return;

  try {
    await (command === 'next' ? target.next() : target.previous());
  } catch (error) {
    console.warn(`[loopwave] remote ${command} failed`, error);
  }
}
