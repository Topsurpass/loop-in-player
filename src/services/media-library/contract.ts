import type { Track } from '../../types';

/**
 * How LoopWave finds the audio already on a device.
 *
 * The two platforms are genuinely different here, and pretending otherwise is
 * how apps ship an iOS build that silently finds nothing:
 *
 * Android exposes the shared music collection through MediaStore, which
 * `expo-media-library` reads once `READ_MEDIA_AUDIO` is granted. Scanning finds
 * everything the user has on the device.
 *
 * iOS keeps the Music app's library behind `MPMediaLibrary`, which no Expo
 * module wraps. `expo-media-library` on iOS covers the Photos library only and
 * returns no audio at all. What an Expo app can read is its own sandbox, so on
 * iOS the library is the set of files the user has put into LoopWave through
 * Files, AirDrop, or iTunes file sharing. `importFiles` is the primary way in,
 * not an afterthought.
 *
 * Both strategies satisfy the same contract so nothing above this layer has to
 * branch on platform.
 */

export type PermissionState = 'granted' | 'denied' | 'undetermined' | 'unsupported';

export interface ScanProgress {
  /** Tracks discovered so far. Drives the live count on the scan screen. */
  found: number;
}

export interface MediaLibraryStrategy {
  /**
   * Whether this platform can enumerate the device's own music collection.
   * False on iOS, where the UI offers an import flow instead of a permission
   * prompt.
   */
  readonly canEnumerateSystemLibrary: boolean;

  /** One line explaining the platform's constraint, shown on the permission screen. */
  readonly accessSummary: string;

  getPermission(): Promise<PermissionState>;
  requestPermission(): Promise<PermissionState>;

  /** Enumerate everything currently reachable. */
  scan(onProgress?: (progress: ScanProgress) => void): Promise<Track[]>;

  /**
   * Let the user pick files and bring them into the library.
   * Returns the tracks that were added.
   */
  importFiles(): Promise<Track[]>;
}
