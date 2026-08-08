import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import type { RepeatMode, TrackId } from '../types';
import { initialHydration, persistConfig, StorageKeys, type HydrationSlice } from '../services/storage/persist';
import { EMPTY_QUEUE, type QueueState } from '../services/playback-queue';

export const MIN_PLAYBACK_RATE = 0.5;
export const MAX_PLAYBACK_RATE = 2;
/** Rates offered as chips on the player screen. */
export const PLAYBACK_RATE_PRESETS = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;

interface PlaybackState extends HydrationSlice {
  /** Order the transport walks. Built by `services/playback-queue`. */
  queue: QueueState;
  /**
   * The unshuffled list the queue was built from. Kept so toggling shuffle off
   * can restore the original order instead of freezing the shuffled one.
   */
  sourceIds: TrackId[];
  currentTrackId: TrackId | null;

  isPlaying: boolean;
  isBuffering: boolean;
  /** Duration of the loaded track in seconds, 0 until the player reports it. */
  duration: number;

  volume: number;
  rate: number;
  repeatMode: RepeatMode;
  shuffle: boolean;

  /**
   * Position to resume from on next launch.
   *
   * Written on a throttle by the audio service, never on every progress tick.
   * Live position is not kept in this store at all: at ten updates a second it
   * would re-render every subscriber and thrash the persisted slice. Read live
   * position through `hooks/useProgress` instead.
   */
  resumePosition: number;

  /** Epoch ms the sleep timer fires, or null when no timer is armed. */
  sleepTimerEndsAt: number | null;

  setQueue: (queue: QueueState, sourceIds: TrackId[]) => void;
  setQueueIndex: (index: number) => void;
  setCurrentTrackId: (trackId: TrackId | null) => void;
  setIsPlaying: (isPlaying: boolean) => void;
  setIsBuffering: (isBuffering: boolean) => void;
  setDuration: (duration: number) => void;
  setVolume: (volume: number) => void;
  setRate: (rate: number) => void;
  setRepeatMode: (mode: RepeatMode) => void;
  setShuffle: (shuffle: boolean) => void;
  commitResumePosition: (position: number) => void;
  setSleepTimerEndsAt: (endsAt: number | null) => void;
  resetTransport: () => void;
}

export const usePlaybackStore = create<PlaybackState>()(
  persist(
    (set) => ({
      ...initialHydration,
      queue: EMPTY_QUEUE,
      sourceIds: [],
      currentTrackId: null,
      isPlaying: false,
      isBuffering: false,
      duration: 0,
      volume: 1,
      rate: 1,
      repeatMode: 'off',
      shuffle: false,
      resumePosition: 0,
      sleepTimerEndsAt: null,

      setQueue: (queue, sourceIds) =>
        set({ queue, sourceIds, currentTrackId: queue.order[queue.index] ?? null }),
      setQueueIndex: (index) =>
        set((state) => ({
          queue: { ...state.queue, index },
          currentTrackId: state.queue.order[index] ?? null,
        })),
      setCurrentTrackId: (trackId) => set({ currentTrackId: trackId }),
      setIsPlaying: (isPlaying) => set({ isPlaying }),
      setIsBuffering: (isBuffering) => set({ isBuffering }),
      setDuration: (duration) => set({ duration }),
      setVolume: (volume) => set({ volume: Math.min(1, Math.max(0, volume)) }),
      setRate: (rate) =>
        set({ rate: Math.min(MAX_PLAYBACK_RATE, Math.max(MIN_PLAYBACK_RATE, rate)) }),
      setRepeatMode: (repeatMode) => set({ repeatMode }),
      setShuffle: (shuffle) => set({ shuffle }),
      commitResumePosition: (resumePosition) => set({ resumePosition }),
      setSleepTimerEndsAt: (sleepTimerEndsAt) => set({ sleepTimerEndsAt }),
      resetTransport: () =>
        set({ isPlaying: false, isBuffering: false, duration: 0, resumePosition: 0 }),
    }),
    persistConfig<
      PlaybackState,
      Pick<
        PlaybackState,
        | 'queue'
        | 'sourceIds'
        | 'currentTrackId'
        | 'volume'
        | 'rate'
        | 'repeatMode'
        | 'shuffle'
        | 'resumePosition'
      >
    >(StorageKeys.playback, (state) => ({
      queue: state.queue,
      sourceIds: state.sourceIds,
      currentTrackId: state.currentTrackId,
      volume: state.volume,
      rate: state.rate,
      repeatMode: state.repeatMode,
      shuffle: state.shuffle,
      resumePosition: state.resumePosition,
    })),
  ),
);
