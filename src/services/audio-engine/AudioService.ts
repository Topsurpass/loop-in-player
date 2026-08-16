import { AppState, type AppStateStatus } from 'react-native';

import type { RepeatMode, Track, TrackId } from '../../types';
import { useLibraryStore } from '../../stores/useLibraryStore';
import { useLoopStore } from '../../stores/useLoopStore';
import { usePlaybackStore } from '../../stores/usePlaybackStore';
import { normalizeRegion } from '../loop-engine';
import {
  buildQueue,
  currentTrackId as queueCurrentTrackId,
  reshuffle,
  resolveNextIndex,
  resolvePreviousAction,
  removeTrackFromQueue,
  replaceTrackIdInQueue,
  resolveTrackEndedAction,
} from '../playback-queue';
import type { AudioEngine, EngineStatus, NowPlayingMetadata } from './contract';
import { ExpoAudioEngine } from './ExpoAudioEngine';
import { LoopController } from './LoopController';

/** How often the resume point is written to storage while playing. */
const RESUME_COMMIT_INTERVAL_MS = 5000;

/**
 * Trigger lead used while the app is backgrounded.
 *
 * In the foreground the loop-back is scheduled by a timer aimed at the
 * boundary, so 60ms of lead is plenty. Backgrounded, React Native stops
 * dispatching JS timers and the loop is driven by the engine's 100ms status
 * events instead, so the lead has to cover a whole event interval or the
 * playhead sails past B before anything notices.
 */
const BACKGROUND_TRIGGER_LEAD_SECONDS = 0.18;

export interface ProgressSnapshot {
  position: number;
  duration: number;
}

const ZERO_PROGRESS: ProgressSnapshot = { position: 0, duration: 0 };

/**
 * The single owner of playback.
 *
 * Screens never talk to expo-audio, and they never sequence a queue by hand.
 * They call this service through `hooks/useAudioPlayer`, which keeps transport
 * logic in one testable place and lets playback outlive any screen that started
 * it.
 *
 * Position deliberately does not live in a Zustand store. At ten updates a
 * second it would re-render every subscriber in the app; instead it is
 * published through a tiny external store that only the components which draw a
 * playhead subscribe to.
 */
class AudioService {
  private engine: AudioEngine = new ExpoAudioEngine();
  private loopController: LoopController;

  private progressSnapshot: ProgressSnapshot = ZERO_PROGRESS;
  private readonly progressListeners = new Set<() => void>();

  private initializePromise: Promise<void> | null = null;
  /**
   * Incremented on every load. A load that finishes after a newer one started
   * is stale and must not call `play()`, otherwise tapping two tracks quickly
   * leaves the first one playing over the second.
   */
  private loadGeneration = 0;
  private lastResumeCommitAt = 0;
  private sleepTimer: ReturnType<typeof setTimeout> | null = null;
  private unsubscribeStatus: (() => void) | null = null;
  private appStateSubscription: { remove: () => void } | null = null;
  /** False while the app is backgrounded, which widens the loop trigger lead. */
  private appIsActive = true;

  constructor() {
    this.loopController = new LoopController(this.engine, () => this.readLoopInput());
  }

  // ---------------------------------------------------------------- lifecycle

  /** Idempotent. Concurrent callers share the same in-flight promise. */
  initialize(): Promise<void> {
    if (!this.initializePromise) {
      this.initializePromise = this.doInitialize();
    }
    return this.initializePromise;
  }

  private async doInitialize(): Promise<void> {
    await this.engine.initialize();
    this.unsubscribeStatus = this.engine.onStatus(this.handleStatus);

    this.appIsActive = AppState.currentState === 'active';
    this.appStateSubscription = AppState.addEventListener('change', this.handleAppStateChange);

    const playback = usePlaybackStore.getState();
    this.engine.setVolume(playback.volume);
    this.engine.setRate(playback.rate);

    // Restore the last track paused at its saved position. Auto-playing on
    // launch would be hostile, so the transport is armed but left stopped.
    const trackId = playback.currentTrackId;
    if (trackId) {
      const track = this.findTrack(trackId);
      if (track) {
        const generation = ++this.loadGeneration;
        await this.engine.load(track.uri, toNowPlaying(track));
        // The user may have tapped a track before the restore finished; if so,
        // leave their choice alone rather than seeking it back.
        if (generation === this.loadGeneration) {
          if (playback.resumePosition > 0) {
            await this.engine.seekTo(playback.resumePosition);
          }
          useLoopStore.getState().hydrateForTrack(trackId);
        }
      }
    }
  }

  /**
   * Track foreground state so the loop can widen its margin in the background,
   * and re-arm the precise timer the moment the app comes back.
   */
  private handleAppStateChange = (state: AppStateStatus): void => {
    this.appIsActive = state === 'active';
    this.loopController.sync();
  };

  release(): void {
    this.appStateSubscription?.remove();
    this.appStateSubscription = null;
    this.loopController.stop();
    this.clearSleepTimer();
    this.unsubscribeStatus?.();
    this.unsubscribeStatus = null;
    this.engine.release();
    this.initializePromise = null;
  }

  // ------------------------------------------------------------------ helpers

  private findTrack(trackId: TrackId): Track | undefined {
    return useLibraryStore.getState().tracks.find((track) => track.id === trackId);
  }

  /**
   * Inputs the loop controller needs, read fresh on every evaluation.
   *
   * The `activeTrackId` check is what stops a loop set on one song from being
   * applied to the next one: if the working pair belongs to a different track,
   * there is no region.
   */
  private readLoopInput() {
    const loop = useLoopStore.getState();
    const playback = usePlaybackStore.getState();
    const duration = this.engine.getDuration();

    const belongsToCurrentTrack =
      loop.activeTrackId != null && loop.activeTrackId === playback.currentTrackId;

    return {
      region: belongsToCurrentTrack ? normalizeRegion(loop.a, loop.b, duration) : null,
      enabled: loop.enabled && belongsToCurrentTrack,
      rate: playback.rate,
      triggerLeadSeconds: this.appIsActive ? undefined : BACKGROUND_TRIGGER_LEAD_SECONDS,
    };
  }

  // ------------------------------------------------------------------- status

  private handleStatus = (status: EngineStatus): void => {
    const store = usePlaybackStore.getState();

    if (store.isPlaying !== status.isPlaying) store.setIsPlaying(status.isPlaying);
    if (store.isBuffering !== status.isBuffering) store.setIsBuffering(status.isBuffering);
    if (status.duration > 0 && store.duration !== status.duration) {
      store.setDuration(status.duration);
    }

    this.publishProgress(status.position, status.duration);
    this.maybeCommitResumePosition(status.position, status.isPlaying);

    /*
     * Drive the loop from these events, not only from the controller's timer.
     *
     * React Native stops dispatching JS timers once the app is backgrounded, so
     * a loop scheduled with setTimeout simply never fires and playback runs
     * straight past B with the screen off. These status updates come from the
     * native player, so they keep arriving for as long as audio is playing, and
     * re-evaluating here is what makes the loop survive backgrounding.
     *
     * In the foreground both paths are live: the timer still lands the seek at
     * the boundary, and this is a cheap safety net that only reads a few values.
     */
    if (status.isPlaying) this.loopController.sync();

    if (status.didJustFinish) this.handleTrackEnded();
  };

  private publishProgress(position: number, duration: number): void {
    if (position === this.progressSnapshot.position && duration === this.progressSnapshot.duration) {
      return;
    }
    // A fresh object each time is required: `useSyncExternalStore` compares
    // snapshots by reference, and mutating in place would never re-render.
    this.progressSnapshot = { position, duration };
    for (const listener of this.progressListeners) listener();
  }

  private maybeCommitResumePosition(position: number, isPlaying: boolean): void {
    if (!isPlaying) return;
    const now = Date.now();
    if (now - this.lastResumeCommitAt < RESUME_COMMIT_INTERVAL_MS) return;
    this.lastResumeCommitAt = now;
    usePlaybackStore.getState().commitResumePosition(position);
  }

  private handleTrackEnded(): void {
    // With a live loop the playhead should never have reached the end. If it
    // did (a very late seek, or B sitting on the final sample) honour the loop
    // rather than advancing off the track the user is working on.
    const { region, enabled } = this.readLoopInput();
    if (enabled && region) {
      this.loopController.sync();
      return;
    }

    const playback = usePlaybackStore.getState();
    const action = resolveTrackEndedAction(playback.queue, playback.repeatMode);

    if (action.kind === 'repeat-track') {
      void this.engine.seekTo(0).then(() => this.engine.play());
      return;
    }
    if (action.kind === 'advance') {
      void this.playQueueIndex(action.index);
      return;
    }

    this.engine.pause();
    void this.engine.seekTo(0);
    playback.commitResumePosition(0);
  }

  // ---------------------------------------------------------------- transport

  /**
   * Start a list of tracks at one of them.
   *
   * `sourceIds` is the list as the user sees it (a filtered library, an album,
   * a playlist), so shuffling and un-shuffling stay faithful to that order.
   */
  async playFrom(sourceIds: readonly TrackId[], startTrackId: TrackId): Promise<void> {
    await this.initialize();

    const playback = usePlaybackStore.getState();
    const queue = buildQueue(sourceIds, startTrackId, playback.shuffle, Date.now());
    playback.setQueue(queue, [...sourceIds]);

    await this.loadCurrentAndPlay();
  }

  /** Play a single track without disturbing the existing queue. */
  async playTrack(trackId: TrackId): Promise<void> {
    await this.playFrom([trackId], trackId);
  }

  private async playQueueIndex(index: number): Promise<void> {
    usePlaybackStore.getState().setQueueIndex(index);
    await this.loadCurrentAndPlay();
  }

  private async loadCurrentAndPlay(): Promise<void> {
    const playback = usePlaybackStore.getState();
    const trackId = queueCurrentTrackId(playback.queue);
    if (!trackId) return;

    const track = this.findTrack(trackId);
    if (!track) {
      console.warn(`[loopwave] queued track ${trackId} is no longer in the library`);
      return;
    }

    // Points from the previous track must not survive into this one.
    useLoopStore.getState().hydrateForTrack(trackId);
    useLibraryStore.getState().pushRecentlyPlayed(trackId);

    playback.setDuration(0);
    playback.commitResumePosition(0);
    this.publishProgress(0, 0);

    const generation = ++this.loadGeneration;
    await this.engine.load(track.uri, toNowPlaying(track));
    // Another track was requested while this one was loading; that load owns
    // the transport now.
    if (generation !== this.loadGeneration) return;

    this.engine.play();
    this.loopController.sync();
  }

  /**
   * Stop playing, keeping the queue and position.
   *
   * Separate from `togglePlayPause` because a caller that needs silence needs it
   * unconditionally: toggling when already paused would start playback, which
   * is the opposite of the intent. Used when another screen takes over the
   * audio session, such as recording an overdub.
   */
  pause(): void {
    if (!this.engine.isPlaying()) return;
    this.engine.pause();
    usePlaybackStore.getState().commitResumePosition(this.engine.getPosition());
    this.loopController.sync();
  }

  async togglePlayPause(): Promise<void> {
    await this.initialize();

    if (this.engine.isPlaying()) {
      this.engine.pause();
      usePlaybackStore.getState().commitResumePosition(this.engine.getPosition());
      this.loopController.sync();
      return;
    }

    const playback = usePlaybackStore.getState();
    // Nothing loaded yet but a queue survived from the last session: pick it up
    // where it left off rather than doing nothing.
    if (!playback.currentTrackId) return;

    this.engine.play();
    this.loopController.sync();
  }

  async next(): Promise<void> {
    const playback = usePlaybackStore.getState();
    const index = resolveNextIndex(playback.queue, playback.repeatMode);
    if (index == null) {
      this.engine.pause();
      return;
    }
    await this.playQueueIndex(index);
  }

  async previous(): Promise<void> {
    const playback = usePlaybackStore.getState();
    const action = resolvePreviousAction(
      playback.queue,
      this.engine.getPosition(),
      playback.repeatMode,
    );

    if (action.kind === 'restart') {
      await this.engine.seekTo(0);
      this.publishProgress(0, this.engine.getDuration());
      this.loopController.sync();
      return;
    }
    await this.playQueueIndex(action.index);
  }

  /** Scrub. Always exact, because the user is aiming at a specific moment. */
  async seekTo(seconds: number): Promise<void> {
    await this.engine.seekTo(seconds, { exact: true });
    this.publishProgress(seconds, this.engine.getDuration());
    usePlaybackStore.getState().commitResumePosition(seconds);
    this.loopController.sync();
  }

  // ------------------------------------------------------------------ options

  setRate(rate: number): void {
    usePlaybackStore.getState().setRate(rate);
    this.engine.setRate(usePlaybackStore.getState().rate);
    // The remaining audio before B just changed length, so the loop timer has
    // to be recomputed or the boundary lands in the wrong place.
    this.loopController.sync();
  }

  setVolume(volume: number): void {
    usePlaybackStore.getState().setVolume(volume);
    this.engine.setVolume(usePlaybackStore.getState().volume);
  }

  setRepeatMode(mode: RepeatMode): void {
    usePlaybackStore.getState().setRepeatMode(mode);
  }

  toggleShuffle(): void {
    const playback = usePlaybackStore.getState();
    const shuffle = !playback.shuffle;
    playback.setShuffle(shuffle);
    playback.setQueue(
      reshuffle(playback.queue, playback.sourceIds, shuffle, Date.now()),
      playback.sourceIds,
    );
  }

  /** Called by the loop UI whenever A, B, or the toggle changes. */
  syncLoop(): void {
    this.loopController.sync();
  }

  /** Jump to A and start playing the region. Backs the Saved Loops screen. */
  async playLoopRegion(start: number): Promise<void> {
    await this.engine.seekTo(start, { exact: true });
    this.publishProgress(start, this.engine.getDuration());
    this.engine.play();
    this.loopController.sync();
  }

  // ------------------------------------------------------------ library edits

  /**
   * Drop a deleted track from the transport.
   *
   * If it was the one playing, whatever slid into its place starts instead, or
   * playback stops when the queue is now empty. Leaving a deleted track loaded
   * would give the user a player pointing at a file that no longer exists.
   */
  async forgetTrack(trackId: TrackId): Promise<void> {
    const playback = usePlaybackStore.getState();
    const { queue, removedCurrent } = removeTrackFromQueue(playback.queue, trackId);
    const sourceIds = playback.sourceIds.filter((id) => id !== trackId);

    playback.setQueue(queue, sourceIds);

    if (!removedCurrent) return;

    if (queue.order.length === 0) {
      this.engine.pause();
      this.loopController.stop();
      useLoopStore.getState().hydrateForTrack(null);
      playback.setCurrentTrackId(null);
      playback.resetTransport();
      this.publishProgress(0, 0);
      return;
    }

    await this.loadCurrentAndPlay();
  }

  /** Follow a track whose id changed because its file was renamed. */
  replaceTrackId(fromId: TrackId, toId: TrackId): void {
    const playback = usePlaybackStore.getState();
    playback.setQueue(
      replaceTrackIdInQueue(playback.queue, fromId, toId),
      playback.sourceIds.map((id) => (id === fromId ? toId : id)),
    );
    this.loopController.sync();
  }

  // -------------------------------------------------------------- sleep timer

  startSleepTimer(minutes: number): void {
    this.clearSleepTimer();
    const endsAt = Date.now() + minutes * 60_000;
    usePlaybackStore.getState().setSleepTimerEndsAt(endsAt);
    this.sleepTimer = setTimeout(() => {
      this.engine.pause();
      usePlaybackStore.getState().setSleepTimerEndsAt(null);
      this.sleepTimer = null;
    }, minutes * 60_000);
  }

  clearSleepTimer(): void {
    if (this.sleepTimer) clearTimeout(this.sleepTimer);
    this.sleepTimer = null;
    usePlaybackStore.getState().setSleepTimerEndsAt(null);
  }

  // ----------------------------------------------------------------- progress

  subscribeProgress = (listener: () => void): (() => void) => {
    this.progressListeners.add(listener);
    return () => {
      this.progressListeners.delete(listener);
    };
  };

  getProgressSnapshot = (): ProgressSnapshot => this.progressSnapshot;

  /** Synchronous playhead read, for gesture handlers that cannot wait a frame. */
  getPosition(): number {
    return this.engine.getPosition();
  }
}

function toNowPlaying(track: Track): NowPlayingMetadata {
  return {
    title: track.title,
    artist: track.artist,
    albumTitle: track.album,
    artworkUrl: track.artworkUri,
  };
}

/** Process wide singleton. Playback must outlive any individual screen. */
export const audioService = new AudioService();
