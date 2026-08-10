import { useEffect } from "react";

import {
	addRemoteCommandListener,
	setRemoteCommandsEnabled,
} from "../../modules/remote-commands";
import { audioService } from "../services/audio-engine";
import { runRemoteCommand } from "../services/audio-engine/remoteCommands";
import { usePlaybackStore } from "../stores/usePlaybackStore";

/**
 * Show next / previous on the lock screen and wire them to the queue.
 *
 * The buttons only appear once something is loaded. Offering them over an empty
 * player would put controls on the lock screen that do nothing, and on iOS a
 * command with a target but no now-playing item is shown anyway, so the check
 * has to happen here rather than being left to the system.
 *
 * The listener stays attached for the life of the app. Re-subscribing whenever
 * the track changes would drop a press that landed mid-swap.
 */
export function useRemoteCommands(): void {
	const hasTrack = usePlaybackStore((state) => state.currentTrackId != null);

	useEffect(() => {
		const subscription = addRemoteCommandListener((command) => {
			void runRemoteCommand(command, audioService);
		});
		return () => subscription.remove();
	}, []);

	useEffect(() => {
		setRemoteCommandsEnabled(hasTrack);
		return () => setRemoteCommandsEnabled(false);
	}, [hasTrack]);
}
