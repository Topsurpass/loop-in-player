import type { LoopClip } from './exportLoop';
import type { DeliveryResult } from './contract';

/**
 * Hand a clip over in a browser.
 *
 * Tries the Web Share API first, which on a phone browser opens the same native
 * sheet as the app would and so covers Bluetooth, messaging apps and AirDrop.
 * Desktop browsers mostly cannot share files, so the fallback is a download,
 * which is the honest equivalent: the user gets the file and can send it with
 * whatever they like.
 */
export async function deliverClip(clip: LoopClip): Promise<DeliveryResult> {
  try {
    // Copy into a fresh buffer: the typed array may be a view onto a larger
    // allocation, and Blob would otherwise capture all of it.
    const blob = new Blob([clip.bytes.slice()], { type: 'audio/wav' });
    const file = new File([blob], clip.filename, { type: 'audio/wav' });

    const shareData = { files: [file], title: 'Share loop' };
    if (navigator.canShare?.(shareData)) {
      await navigator.share(shareData);
      return { ok: true };
    }

    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = clip.filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    // Revoking immediately can cancel the download in some browsers.
    setTimeout(() => URL.revokeObjectURL(url), 10_000);

    return { ok: true, downloaded: true };
  } catch (error) {
    // A user dismissing the share sheet rejects the promise; that is not a fault.
    if (error instanceof DOMException && error.name === 'AbortError') return { ok: true };
    const detail = error instanceof Error ? error.message : String(error);
    return { ok: false, message: `The clip could not be shared. ${detail}` };
  }
}
