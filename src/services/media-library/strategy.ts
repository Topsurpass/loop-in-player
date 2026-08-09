import { Platform } from 'react-native';

import { AndroidMediaLibraryStrategy } from './androidStrategy';
import { IosMediaLibraryStrategy } from './iosStrategy';
import type { MediaLibraryStrategy } from './contract';

/**
 * Native strategy selection.
 *
 * Metro resolves `strategy.web.ts` in its place for the web build, which is why
 * neither `expo-media-library` nor the `expo-file-system` sandbox walker ends up
 * in the browser bundle. A runtime `Platform.OS` check would still have pulled
 * both in and asked them to no-op.
 */
export const mediaLibrary: MediaLibraryStrategy =
  Platform.OS === 'android' ? new AndroidMediaLibraryStrategy() : new IosMediaLibraryStrategy();
