import { useCallback, useState } from 'react';

import type { LoopRegion, Track } from '../types';
import { deliverClip, exportLoopClip } from '../services/loop-export';

export type ShareLoopOutcome =
  | { status: 'shared' }
  /** The browser could not open a share sheet, so the clip was downloaded. */
  | { status: 'downloaded' }
  | { status: 'failed'; message: string };

export interface ShareLoopApi {
  /** True while decoding, which on a long track takes a noticeable moment. */
  busy: boolean;
  share: (track: Track, region: LoopRegion) => Promise<ShareLoopOutcome>;
}

/**
 * Cut the current loop out as an audio clip and hand it to the share sheet.
 *
 * Two steps kept apart on purpose: `exportLoopClip` is platform-agnostic and
 * produces bytes, `deliverClip` is platform-split and knows how a file reaches
 * another person. Only the second half differs between a phone and a browser.
 */
export function useShareLoop(): ShareLoopApi {
  const [busy, setBusy] = useState(false);

  const share = useCallback(
    async (track: Track, region: LoopRegion): Promise<ShareLoopOutcome> => {
      setBusy(true);
      try {
        const exported = await exportLoopClip(track, region);
        if (!exported.ok) return { status: 'failed', message: exported.message };

        const delivered = await deliverClip(exported.clip);
        if (!delivered.ok) return { status: 'failed', message: delivered.message };

        return delivered.downloaded ? { status: 'downloaded' } : { status: 'shared' };
      } finally {
        setBusy(false);
      }
    },
    [],
  );

  return { busy, share };
}
