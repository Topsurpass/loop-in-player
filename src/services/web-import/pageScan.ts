import { audioLinkFromUrl, type AudioLink } from './audioLink';

/**
 * Finding the audio download links a page is offering.
 *
 * This is the "Save Audio As" of a desktop browser, moved to a button because a
 * phone has no right click. It reads the page's own `<a href>` links, which is
 * to say the downloads the site is already offering, and nothing else. It does
 * not touch `<audio>` sources, media fragments or network traffic, so it finds
 * files a site publishes and does not extract streams from sites that do not.
 */

/** Anchors read per scan. Long index pages exist; unbounded loops do not. */
export const MAX_SCANNED_ANCHORS = 400;

/** Links offered to the user. More than this is a list nobody reads. */
export const MAX_PAGE_LINKS = 60;

export const PAGE_SCAN_MESSAGE = 'loopwave:page-links';

export interface PageAudioLink extends AudioLink {
  /** The anchor's own text, which is usually the track name. */
  label: string;
}

interface RawAnchor {
  href?: unknown;
  text?: unknown;
}

/**
 * Injected into the page to collect its links.
 *
 * Reads `a.href` rather than `getAttribute('href')` because the DOM property is
 * already resolved against the page's base URL, so a relative link arrives
 * absolute and downloadable.
 *
 * Wrapped in try/catch and ending in `true` on purpose: an exception in injected
 * JavaScript surfaces on iOS as a silent failure to evaluate, and the trailing
 * value stops a warning about the last statement being non-primitive.
 */
export const PAGE_SCAN_SCRIPT = `(function () {
  try {
    var anchors = Array.prototype.slice.call(
      document.querySelectorAll('a[href]'), 0, ${MAX_SCANNED_ANCHORS}
    );
    var links = anchors.map(function (a) {
      return { href: a.href, text: (a.textContent || '').trim().slice(0, 120) };
    });
    window.ReactNativeWebView.postMessage(
      JSON.stringify({ type: '${PAGE_SCAN_MESSAGE}', links: links })
    );
  } catch (error) {
    window.ReactNativeWebView.postMessage(
      JSON.stringify({ type: '${PAGE_SCAN_MESSAGE}', links: [] })
    );
  }
  true;
})();`;

/**
 * Turn the message back into links worth showing.
 *
 * Everything arriving here was produced by a web page, so none of it is
 * trusted: the shape is checked field by field, anything that is not a plain
 * http(s) audio URL is dropped by `audioLinkFromUrl`, and the result is capped.
 * Returns `[]` rather than throwing for any message that is not a page scan,
 * because the same channel carries other messages.
 */
export function parsePageScan(raw: string): PageAudioLink[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }

  if (typeof parsed !== 'object' || parsed === null) return [];

  const message = parsed as { type?: unknown; links?: unknown };
  if (message.type !== PAGE_SCAN_MESSAGE) return [];
  if (!Array.isArray(message.links)) return [];

  const seen = new Set<string>();
  const found: PageAudioLink[] = [];

  for (const entry of message.links as RawAnchor[]) {
    if (found.length >= MAX_PAGE_LINKS) break;
    if (typeof entry?.href !== 'string') continue;

    const link = audioLinkFromUrl(entry.href);
    if (!link) continue;

    // The same file is often linked more than once on a page, from the title
    // and again from a download icon.
    if (seen.has(link.url)) continue;
    seen.add(link.url);

    const text = typeof entry.text === 'string' ? entry.text.trim() : '';
    found.push({ ...link, label: text.length > 0 ? text : link.filename });
  }

  return found;
}
