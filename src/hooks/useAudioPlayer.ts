import { useCallback, useMemo } from "react";

import type { RepeatMode, Track, TrackId } from "../types";
import { audioService } from "../services/audio-engine";
import { nextRepeatMode } from "../services/playback-queue";
import { useLibraryStore } from "../stores/useLibraryStore";
import { usePlaybackStore } from "../stores/usePlaybackStore";

export interface AudioPlayerApi {
	currentTrack: Track | null;
	currentTrackId: TrackId | null;
	isPlaying: boolean;
	isBuffering: boolean;
	duration: number;
	rate: number;
	volume: number;
	repeatMode: RepeatMode;
	shuffle: boolean;
	hasQueue: boolean;

	playFrom: (
		sourceIds: readonly TrackId[],
		startTrackId: TrackId,
	) => Promise<void>;
	playTrack: (trackId: TrackId) => Promise<void>;
	toggle: () => Promise<void>;
	next: () => Promise<void>;
	previous: () => Promise<void>;
	seekTo: (seconds: number) => Promise<void>;
	setRate: (rate: number) => void;
	setVolume: (volume: number) => void;
	cycleRepeatMode: () => void;
	toggleShuffle: () => void;
}

/**
 * The transport surface every screen uses.
 *
 * Components depend on this hook rather than on `audioService` or expo-audio,
 * so the engine can change without touching a single screen.
 */
export function useAudioPlayer(): AudioPlayerApi {
	const currentTrackId = usePlaybackStore((state) => state.currentTrackId);
	const isPlaying = usePlaybackStore((state) => state.isPlaying);
	const isBuffering = usePlaybackStore((state) => state.isBuffering);
	const duration = usePlaybackStore((state) => state.duration);
	const rate = usePlaybackStore((state) => state.rate);
	const volume = usePlaybackStore((state) => state.volume);
	const repeatMode = usePlaybackStore((state) => state.repeatMode);
	const shuffle = usePlaybackStore((state) => state.shuffle);
	const queueLength = usePlaybackStore((state) => state.queue.order.length);
	const tracks = useLibraryStore((state) => state.tracks);

	const currentTrack = useMemo(
		() =>
			currentTrackId
				? (tracks.find((track) => track.id === currentTrackId) ?? null)
				: null,
		[tracks, currentTrackId],
	);

	const cycleRepeatMode = useCallback(() => {
		audioService.setRepeatMode(
			nextRepeatMode(usePlaybackStore.getState().repeatMode),
		);
	}, []);

	return useMemo(
		() => ({
			currentTrack,
			currentTrackId,
			isPlaying,
			isBuffering,
			duration,
			rate,
			volume,
			repeatMode,
			shuffle,
			hasQueue: queueLength > 0,

			playFrom: (sourceIds, startTrackId) =>
				audioService.playFrom(sourceIds, startTrackId),
			playTrack: (trackId) => audioService.playTrack(trackId),
			toggle: () => audioService.togglePlayPause(),
			next: () => audioService.next(),
			previous: () => audioService.previous(),
			seekTo: (seconds) => audioService.seekTo(seconds),
			setRate: (value) => audioService.setRate(value),
			setVolume: (value) => audioService.setVolume(value),
			cycleRepeatMode,
			toggleShuffle: () => audioService.toggleShuffle(),
		}),
		[
			currentTrack,
			currentTrackId,
			isPlaying,
			isBuffering,
			duration,
			rate,
			volume,
			repeatMode,
			shuffle,
			queueLength,
			cycleRepeatMode,
		],
	);
}
