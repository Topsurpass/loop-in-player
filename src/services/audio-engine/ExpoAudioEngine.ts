import { Platform } from 'react-native';
import {
  createAudioPlayer,
  requestNotificationPermissionsAsync,
  setAudioModeAsync,
  type AudioPlayer,
  type AudioStatus,
} from 'expo-audio';

import type { AudioEngine, EngineStatus, NowPlayingMetadata, SeekOptions } from './contract';

/** Status event cadence. Drives UI only; the loop reads position synchronously. */
const STATUS_UPDATE_INTERVAL_MS = 100;

/**
 * Seconds of audio kept buffered ahead of the playhead.
 *
 * Sized so that a loop-in point is already buffered by the time the loop-back
 * seek lands. Seeking to a point that has fallen out of the buffer forces a
 * refill and produces exactly the gap at the loop boundary this app exists to
 * avoid.
 */
const PREFERRED_FORWARD_BUFFER_SECONDS = 30;

let abortSuppressionInstalled = false;

/**
 * Swallow the `AbortError` a browser raises when a pending `play()` is cut short.
 *
 * `HTMLMediaElement.play()` returns a promise, and expo-audio's web player calls
 * it without handling that promise (`AudioPlayer.web.js`: `this.media.play()`).
 * Any pause, or the `remove()` that `replace()` performs on a track change,
 * rejects it. Nothing is actually wrong, but it surfaces as an unhandled
 * rejection and Expo's overlay reports it as an application error.
 *
 * Scoped as tightly as the situation allows: web only, `AbortError` only,
 * everything else is left alone to fail loudly. Remove this once expo-audio
 * handles its own play promise.
 */
function suppressMediaAbortRejections(): void {
  if (Platform.OS !== 'web' || abortSuppressionInstalled) return;
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;

  abortSuppressionInstalled = true;
  window.addEventListener('unhandledrejection', (event: PromiseRejectionEvent) => {
    const reason = event.reason as { name?: string } | undefined;
    if (reason?.name === 'AbortError') event.preventDefault();
  });
}

/** expo-audio implementation of {@link AudioEngine}. */
export class ExpoAudioEngine implements AudioEngine {
  private player: AudioPlayer | null = null;
  private statusSubscription: { remove: () => void } | null = null;
  private readonly listeners = new Set<(status: EngineStatus) => void>();
  private initialized = false;
  private pendingVolume = 1;
  private pendingRate = 1;

  async initialize(): Promise<void> {
    if (this.initialized) return;

    suppressMediaAbortRejections();

    await setAudioModeAsync({
      // Practising with the ringer off is the normal case for this app.
      playsInSilentMode: true,
      shouldPlayInBackground: true,
      // Ducking or mixing would corrupt what the user is hearing while they
      // work on a passage, so LoopWave takes the session outright.
      interruptionMode: 'doNotMix',
      shouldRouteThroughEarpiece: false,
      allowsRecording: false,
    });

    if (Platform.OS === 'android') {
      // Android needs notification permission to show the media controls, and
      // without those controls it kills background playback after a few
      // minutes. A refusal is survivable, so the result is not awaited on.
      try {
        await requestNotificationPermissionsAsync();
      } catch (error) {
        console.warn('[loopwave] notification permission request failed', error);
      }
    }

    this.player = createAudioPlayer(null, {
      updateInterval: STATUS_UPDATE_INTERVAL_MS,
      // Keeps the audio session alive across track changes so the lock screen
      // controls do not flicker out between songs.
      keepAudioSessionActive: true,
      preferredForwardBufferDuration: PREFERRED_FORWARD_BUFFER_SECONDS,
    });

    this.statusSubscription = this.player.addListener(
      'playbackStatusUpdate',
      this.handleStatusUpdate,
    );

    this.initialized = true;
  }

  private handleStatusUpdate = (status: AudioStatus): void => {
    const mapped: EngineStatus = {
      position: Number.isFinite(status.currentTime) ? status.currentTime : 0,
      duration: Number.isFinite(status.duration) ? status.duration : 0,
      isPlaying: status.playing,
      isBuffering: status.isBuffering,
      isLoaded: status.isLoaded,
      didJustFinish: status.didJustFinish,
      error: status.error,
    };
    for (const listener of this.listeners) listener(mapped);
  };

  private requirePlayer(): AudioPlayer {
    if (!this.player) {
      throw new Error('ExpoAudioEngine used before initialize() resolved');
    }
    return this.player;
  }

  async load(uri: string, metadata: NowPlayingMetadata): Promise<void> {
    const player = this.requirePlayer();
    player.replace({ uri });

    // `replace` resets rate and volume on some platforms, so both are reapplied
    // rather than assumed to carry over.
    player.volume = this.pendingVolume;
    player.setPlaybackRate(this.pendingRate, 'high');

    this.updateNowPlaying(metadata);
  }

  play(): void {
    this.requirePlayer().play();
  }

  pause(): void {
    this.requirePlayer().pause();
  }

  async seekTo(seconds: number, options: SeekOptions = {}): Promise<void> {
    const player = this.requirePlayer();
    const target = Math.max(0, seconds);

    if (options.exact) {
      // Zero tolerance either side asks AVPlayer for a sample accurate seek
      // instead of snapping to the nearest keyframe.
      await player.seekTo(target, 0, 0);
      return;
    }
    await player.seekTo(target);
  }

  getPosition(): number {
    if (!this.player) return 0;
    const value = this.player.currentTime;
    return Number.isFinite(value) ? value : 0;
  }

  getDuration(): number {
    if (!this.player) return 0;
    const value = this.player.duration;
    return Number.isFinite(value) ? value : 0;
  }

  isPlaying(): boolean {
    return this.player?.playing ?? false;
  }

  setRate(rate: number): void {
    this.pendingRate = rate;
    // Pitch correction matters here: practising a passage at 0.75x is useless
    // if the pitch drops with it.
    this.player?.setPlaybackRate(rate, 'high');
  }

  setVolume(volume: number): void {
    this.pendingVolume = volume;
    if (this.player) this.player.volume = volume;
  }

  updateNowPlaying(metadata: NowPlayingMetadata): void {
    const player = this.player;
    if (!player) return;

    player.setActiveForLockScreen(true, metadata, {
      // Seek buttons rather than track skip buttons: nudging within a passage
      // is the common action in this app.
      showSeekForward: true,
      showSeekBackward: true,
      isLiveStream: false,
    });
  }

  clearNowPlaying(): void {
    this.player?.clearLockScreenControls();
  }

  onStatus(listener: (status: EngineStatus) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  release(): void {
    this.statusSubscription?.remove();
    this.statusSubscription = null;
    this.listeners.clear();
    this.player?.remove();
    this.player = null;
    this.initialized = false;
  }
}
