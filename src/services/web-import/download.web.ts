import type { AudioLink } from './audioLink';
import type { DownloadHandle, DownloadProgressSnapshot } from './download';

export type {
  DownloadHandle,
  DownloadOutcome,
  DownloadProgressSnapshot,
} from './download';

/**
 * Not available on web, and not a gap worth papering over.
 *
 * The browser screen is native-only to begin with: a page cannot embed and
 * script a cross-origin site, so there is nothing on web to download *from*.
 * Even if there were, web tracks are `blob:` URLs that die on reload and the
 * library store refuses to persist them, so a saved file would vanish anyway.
 *
 * Kept as a stub with the same shape so the service imports cleanly into the
 * web bundle rather than needing a guard at every call site.
 */
export function downloadAudioLink(
  _link: AudioLink,
  _onProgress?: (snapshot: DownloadProgressSnapshot) => void,
): DownloadHandle {
  return {
    outcome: Promise.resolve({
      status: 'failed',
      message: 'Downloading is not available in a browser.',
    }),
    cancel: () => {},
  };
}
