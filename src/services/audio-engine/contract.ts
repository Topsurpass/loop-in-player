/**
 * The boundary between LoopWave and whatever plays audio.
 *
 * Everything above this line (stores, hooks, screens, the loop controller)
 * depends only on this interface. Swapping expo-audio for another engine means
 * writing one new implementation, not touching the app.
 *
 * Two requirements here are not negotiable, because the A-B loop depends on
 * them:
 *
 * - `getPosition()` must be a synchronous read of the live playhead, not the
 *   last value delivered by a status event. A loop boundary decided from a
 *   100ms-stale position is a 100ms-sloppy loop.
 * - `seekTo(..., { exact: true })` must ask the platform for the tightest seek
 *   it can do. Approximate seeking snaps to the nearest keyframe, which on a
 *   compressed file can be hundreds of milliseconds from the requested point
 *   and makes A drift audibly every pass.
 */

export interface NowPlayingMetadata {
  title: string;
  artist?: string;
  albumTitle?: string;
  artworkUrl?: string;
}

export interface EngineStatus {
  position: number;
  duration: number;
  isPlaying: boolean;
  isBuffering: boolean;
  isLoaded: boolean;
  /** True on the single status update where the track played out to its end. */
  didJustFinish: boolean;
  error: string | null;
}

export interface SeekOptions {
  /**
   * Ask for a sample accurate seek rather than the nearest keyframe. Costs a
   * little latency, which the loop engine's trigger lead already accounts for.
   */
  exact?: boolean;
}

export interface AudioEngine {
  /** Configure the audio session. Safe to call more than once. */
  initialize(): Promise<void>;

  /** Point the engine at a file and publish its lock screen metadata. */
  load(uri: string, metadata: NowPlayingMetadata): Promise<void>;

  play(): void;
  pause(): void;

  seekTo(seconds: number, options?: SeekOptions): Promise<void>;

  /** Live playhead in seconds, read synchronously. */
  getPosition(): number;
  getDuration(): number;
  isPlaying(): boolean;

  setRate(rate: number): void;
  setVolume(volume: number): void;

  updateNowPlaying(metadata: NowPlayingMetadata): void;
  clearNowPlaying(): void;

  /** Subscribe to status updates. Returns an unsubscribe function. */
  onStatus(listener: (status: EngineStatus) => void): () => void;

  release(): void;
}
