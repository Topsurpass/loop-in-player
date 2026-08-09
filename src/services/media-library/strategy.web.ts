import type { MediaLibraryStrategy } from './contract';
import { WebMediaLibraryStrategy } from './webStrategy';

export const mediaLibrary: MediaLibraryStrategy = new WebMediaLibraryStrategy();
