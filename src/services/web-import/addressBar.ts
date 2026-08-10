/**
 * What the user typed in the address bar: somewhere to go, or something to look
 * for.
 *
 * Pure and deterministic. Every browser does this and every browser does it with
 * a heuristic, because the two cases genuinely overlap: `archive.org` is a host
 * and `free music archive` is a query, and nothing in the string says which
 * without guessing at intent.
 */

/** Search engine used for anything that is not a location. */
export const DEFAULT_SEARCH_URL = 'https://duckduckgo.com/?q=';

export type Address =
  /** Go here. */
  | { kind: 'url'; url: string }
  /** Look this up. */
  | { kind: 'search'; url: string; query: string };

export interface ResolveAddressOptions {
  /** Prefix a query is appended to, encoded. */
  searchUrl?: string;
}

/** Schemes worth opening in a browser. Anything else is treated as text. */
const SAFE_SCHEME = /^https?:\/\//i;

/**
 * Host, optional port, optional path. The final label has to be at least two
 * letters, which is what keeps `1.5` and `v2.0` out.
 */
const LOOKS_LIKE_HOST =
  /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}(?::\d{1,5})?(?:[/?#].*)?$/i;

/** `localhost`, with the same optional port and path. */
const LOOKS_LIKE_LOCALHOST = /^localhost(?::\d{1,5})?(?:[/?#].*)?$/i;

/** Dotted quad, so a device on the local network can be reached. */
const LOOKS_LIKE_IPV4 =
  /^(?:\d{1,3}\.){3}\d{1,3}(?::\d{1,5})?(?:[/?#].*)?$/;

/**
 * Decide between navigating and searching.
 *
 * Returns `null` for blank input, so the caller has nothing to special-case.
 *
 * A scheme other than http(s) is searched rather than opened. `javascript:` and
 * `data:` in an address bar are the classic way to talk someone into running
 * something in the context of a page they are signed in to, and `file:` would
 * hand a remote page a reader for the app's own sandbox. None of them are worth
 * supporting for the sake of typing one in by hand.
 */
export function resolveAddress(
  input: string,
  options: ResolveAddressOptions = {},
): Address | null {
  const trimmed = input.trim();
  if (trimmed.length === 0) return null;

  const searchUrl = options.searchUrl ?? DEFAULT_SEARCH_URL;

  if (SAFE_SCHEME.test(trimmed)) {
    return { kind: 'url', url: trimmed };
  }

  // A space settles it: no host contains one, and it is the single most common
  // thing that separates a search from an address.
  const hasSpace = /\s/.test(trimmed);

  // Note there is no separate "is this some other scheme" test. Trying one was
  // a bug: `/^[a-z][a-z0-9+.-]*:/` reads `localhost:8081` and `example.com:8080`
  // as scheme names and sends a perfectly good address to a search engine. The
  // three patterns below are strict enough on their own, because each allows
  // only `:<digits>` after the host, so `javascript:alert(1)` and `file:///x`
  // fail all three and fall through to search.
  if (
    !hasSpace &&
    (LOOKS_LIKE_HOST.test(trimmed) ||
      LOOKS_LIKE_LOCALHOST.test(trimmed) ||
      LOOKS_LIKE_IPV4.test(trimmed))
  ) {
    return { kind: 'url', url: `https://${trimmed}` };
  }

  return {
    kind: 'search',
    query: trimmed,
    url: `${searchUrl}${encodeURIComponent(trimmed)}`,
  };
}

/**
 * Shorten a URL to the bit worth reading, for the address bar when it is not
 * focused.
 *
 * Falls back to the whole string rather than throwing: this runs on every
 * navigation, including to URLs the parser does not like, and an address bar
 * that empties itself is worse than one showing something ugly.
 */
export function displayAddress(url: string): string {
  try {
    const parsed = new URL(url);
    const host = parsed.host.replace(/^www\./i, '');
    return parsed.pathname === '/' && !parsed.search
      ? host
      : `${host}${parsed.pathname}${parsed.search}`;
  } catch {
    return url;
  }
}
