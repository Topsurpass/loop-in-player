import * as DocumentPicker from 'expo-document-picker';

import type { Track } from '../../types';
import type { MediaLibraryStrategy, PermissionState, ScanProgress } from './contract';
import { hashToId } from '../../lib/utils/hash';
import { UNKNOWN_ALBUM, isSupportedAudioFile, parseFilename } from './metadata';
import { probeDuration } from './durationProbe';

/**
 * Browser strategy.
 *
 * A web page cannot enumerate a filesystem. The only way in is the user
 * choosing files, which `expo-document-picker` does with a hidden file input,
 * handing back `blob:` object URLs.
 *
 * Those URLs are revoked when the page unloads, so a web library is
 * session-scoped by construction. Tracks are flagged `ephemeral` and the
 * library store refuses to persist them, because a cached row pointing at a
 * dead `blob:` URL is worse than an empty library: it looks playable and is not.
 *
 * Making this durable means holding the file bytes in IndexedDB and rebuilding
 * object URLs on load. That is a real option, deliberately not taken here, and
 * it would slot in behind this same contract.
 */
export class WebMediaLibraryStrategy implements MediaLibraryStrategy {
  readonly canEnumerateSystemLibrary = false;

  readonly accessSummary =
    'Browsers cannot read your music folder, so LoopWave plays files you choose. They stay in this tab and are never uploaded, and the list clears when you reload.';

  /** No browser permission exists for local file access; picking a file is the grant. */
  async getPermission(): Promise<PermissionState> {
    return 'unsupported';
  }

  async requestPermission(): Promise<PermissionState> {
    return 'unsupported';
  }

  /** Nothing to enumerate. The scan screen falls straight through to the library. */
  async scan(onProgress?: (progress: ScanProgress) => void): Promise<Track[]> {
    onProgress?.({ found: 0 });
    return [];
  }

  async importFiles(): Promise<Track[]> {
    const result = await DocumentPicker.getDocumentAsync({
      type: 'audio/*',
      multiple: true,
      // Must stay false: base64 would read every file fully into memory, and
      // the object URL is what makes playback streamable.
      base64: false,
    });

    if (result.canceled) return [];

    const imported: Track[] = [];

    for (const asset of result.assets) {
      try {
        if (!isSupportedAudioFile(asset.name)) continue;

        const duration = await probeDuration(asset.uri);
        if (duration <= 0) continue;

        const parsed = parseFilename(asset.name);
        imported.push({
          // Keyed on name and size rather than the object URL, which is
          // regenerated every session. This way a saved loop still matches when
          // the user re-picks the same file tomorrow.
          id: `web:${hashToId(`${asset.name}:${asset.size ?? 0}`)}`,
          uri: asset.uri,
          title: parsed.title,
          artist: parsed.artist,
          album: UNKNOWN_ALBUM,
          duration,
          dateAdded: asset.lastModified || Date.now(),
          filename: asset.name,
          size: asset.size,
          ephemeral: true,
        });
      } catch (error) {
        console.warn('[loopwave] could not import', asset.name, error);
      }
    }

    return imported;
  }
}
