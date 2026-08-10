import {
	NativeModule,
	requireOptionalNativeModule,
	type EventSubscription,
} from "expo-modules-core";

/**
 * Next / previous buttons on the lock screen, notification shade, car head unit
 * and Bluetooth headset.
 *
 * expo-audio deliberately does not offer these. It strips
 * `COMMAND_SEEK_TO_NEXT_MEDIA_ITEM` on Android and never registers
 * `nextTrackCommand` on iOS, because one `AudioPlayer` holds one item and it has
 * no queue to move through. LoopWave does have a queue, it just lives in JS, so
 * the buttons need a way to reach it.
 *
 * The two platforms need different amounts of help:
 *
 * iOS needs none. `MPRemoteCommandCenter.shared()` is a process-wide singleton
 * and expo-audio never touches the two track commands, so this module adds its
 * own targets alongside and nothing has to be patched.
 *
 * Android has one `MediaSession` per app and expo-audio owns it, so a second
 * session would mean a second notification. That side is a patch to
 * expo-audio's session (see `patches/`), which broadcasts an intent this module
 * listens for.
 *
 * Either way JS sees one event and does not care which path produced it.
 */

export type RemoteCommand = "next" | "previous";

interface RemoteCommandPayload {
	command: RemoteCommand;
}

// A type alias rather than an interface on purpose: expo's `EventsMap`
// constraint is a `Record<string, ...>`, and an interface has no implicit index
// signature to satisfy it with.
type RemoteCommandsEvents = {
	onRemoteCommand: (event: RemoteCommandPayload) => void;
};

declare class RemoteCommandsNativeModule extends NativeModule<RemoteCommandsEvents> {
	/**
	 * Attach or detach the platform handlers.
	 *
	 * Attaching is what makes the buttons appear, so this is called once the app
	 * has a queue worth stepping through and never before.
	 */
	setEnabled(enabled: boolean): void;
}

/**
 * Null on web, in Expo Go, and in any build made before this module existed.
 *
 * Every export below degrades to a no-op in that case rather than throwing. A
 * missing lock screen button is a small loss; a crash on launch is not.
 */
const nativeModule =
	requireOptionalNativeModule<RemoteCommandsNativeModule>("RemoteCommands");

const NOOP_SUBSCRIPTION: EventSubscription = { remove: () => undefined };

/** True when this build can show the buttons at all. */
export function isRemoteCommandsAvailable(): boolean {
	return nativeModule != null;
}

export function setRemoteCommandsEnabled(enabled: boolean): void {
	nativeModule?.setEnabled(enabled);
}

export function addRemoteCommandListener(
	listener: (command: RemoteCommand) => void,
): EventSubscription {
	if (!nativeModule) return NOOP_SUBSCRIPTION;

	return nativeModule.addListener("onRemoteCommand", (event) => {
		listener(event.command);
	});
}
