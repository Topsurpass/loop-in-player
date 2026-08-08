import { useCallback } from 'react';

import { mediaLibrary } from '../services/media-library';
import { useLibraryStore } from '../stores/useLibraryStore';

export interface LibraryScanApi {
  scan: () => Promise<void>;
  importFiles: () => Promise<number>;
}

/**
 * Runs a library scan and folds the result into the library store.
 *
 * The store owns status and the live count so the scan screen can render from
 * it without holding the scan itself, which means navigating away mid-scan does
 * not cancel it.
 */
export function useLibraryScan(): LibraryScanApi {
  const scan = useCallback(async () => {
    const store = useLibraryStore.getState();
    store.beginScan();

    try {
      const tracks = await mediaLibrary.scan((progress) => {
        useLibraryStore.getState().reportScanProgress(progress.found);
      });
      useLibraryStore.getState().completeScan(tracks);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not read your music files.';
      useLibraryStore.getState().failScan(message);
    }
  }, []);

  const importFiles = useCallback(async () => {
    const imported = await mediaLibrary.importFiles();
    if (imported.length === 0) return 0;

    const store = useLibraryStore.getState();
    // Merge rather than replace: an import adds to whatever the scan found, and
    // re-importing the same file must not duplicate the row.
    const byId = new Map(store.tracks.map((track) => [track.id, track]));
    for (const track of imported) byId.set(track.id, track);

    store.completeScan([...byId.values()]);
    return imported.length;
  }, []);

  return { scan, importFiles };
}
