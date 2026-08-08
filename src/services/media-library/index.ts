import { Platform } from 'react-native';

import { AndroidMediaLibraryStrategy } from './androidStrategy';
import { IosMediaLibraryStrategy } from './iosStrategy';
import type { MediaLibraryStrategy } from './contract';

export * from './contract';
export * from './metadata';
export { probeDuration, backfillDurations } from './durationProbe';
export { getLibraryDirectory, importPickedFiles, LIBRARY_FOLDER_NAME } from './importFiles';

/**
 * The strategy for the platform the app is running on.
 *
 * Picked once at module load. Everything above this layer works against the
 * `MediaLibraryStrategy` contract and never checks `Platform.OS` itself.
 */
export const mediaLibrary: MediaLibraryStrategy =
  Platform.OS === 'android' ? new AndroidMediaLibraryStrategy() : new IosMediaLibraryStrategy();
