import type { Track } from '../../types';
import type { MediaLibraryStrategy, PermissionState, ScanProgress } from './contract';
import { importPickedFiles } from './importFiles';
import { scanSandboxTracks } from './sandboxScan';

/**
 * Sandbox backed scanning for iOS.
 *
 * There is no permission to ask for and nothing to enumerate outside the app's
 * own container, because iOS keeps the Music app's library behind
 * `MPMediaLibrary`, which no Expo module exposes. What this can see is
 * everything the user has put into LoopWave: files shared to the app, dropped
 * into its folder in the Files app, or copied over with iTunes file sharing.
 *
 * The scan walks both the app's own library folder and the top level of the
 * Documents directory, so a file dropped straight into LoopWave's folder in the
 * Files app is found without the user having to import it again.
 */
export class IosMediaLibraryStrategy implements MediaLibraryStrategy {
  readonly canEnumerateSystemLibrary = false;

  readonly accessSummary =
    'iOS keeps the Music app library sealed off from other apps, so LoopWave plays audio files you add to it. Add them from the Files app, AirDrop, or by importing below.';

  /**
   * No system permission exists for this path. Reporting "unsupported" lets the
   * permission screen show the import flow instead of a prompt that would never
   * appear.
   */
  async getPermission(): Promise<PermissionState> {
    return 'unsupported';
  }

  async requestPermission(): Promise<PermissionState> {
    return 'unsupported';
  }

  async scan(onProgress?: (progress: ScanProgress) => void): Promise<Track[]> {
    return scanSandboxTracks(onProgress);
  }

  async importFiles(): Promise<Track[]> {
    return importPickedFiles();
  }
}
