import {
  MAX_PAGE_LINKS,
  PAGE_SCAN_MESSAGE,
  PAGE_SCAN_SCRIPT,
  parsePageScan,
} from '../pageScan';

function message(links: unknown[]): string {
  return JSON.stringify({ type: PAGE_SCAN_MESSAGE, links });
}

describe('parsePageScan', () => {
  it('keeps audio links and drops everything else', () => {
    const found = parsePageScan(
      message([
        { href: 'https://example.com/a.mp3', text: 'Nocturne' },
        { href: 'https://example.com/about.html', text: 'About' },
        { href: 'https://example.com/b.flac', text: 'Prelude' },
      ]),
    );

    expect(found.map((link) => link.filename)).toEqual(['a.mp3', 'b.flac']);
  });

  it('uses the link text as the label', () => {
    const [link] = parsePageScan(
      message([{ href: 'https://example.com/x.mp3', text: '  Nocturne No. 2  ' }]),
    );
    expect(link?.label).toBe('Nocturne No. 2');
  });

  it('falls back to the filename when the link has no text', () => {
    const [link] = parsePageScan(
      message([{ href: 'https://example.com/x.mp3', text: '   ' }]),
    );
    expect(link?.label).toBe('x.mp3');
  });

  // Pages link the same file from the title and again from a download icon.
  it('deduplicates by URL', () => {
    const found = parsePageScan(
      message([
        { href: 'https://example.com/a.mp3', text: 'Nocturne' },
        { href: 'https://example.com/a.mp3', text: 'Download' },
      ]),
    );
    expect(found).toHaveLength(1);
  });

  it('caps the number of links', () => {
    const links = Array.from({ length: MAX_PAGE_LINKS + 25 }, (_unused, index) => ({
      href: `https://example.com/track-${index}.mp3`,
      text: `Track ${index}`,
    }));
    expect(parsePageScan(message(links))).toHaveLength(MAX_PAGE_LINKS);
  });

  // Everything here was produced by a web page, so none of it is trusted.
  it.each([
    ['not json at all', 'definitely not json'],
    ['a JSON scalar', '42'],
    ['null', 'null'],
    ['an array', '[]'],
    ['a different message type', JSON.stringify({ type: 'other', links: [] })],
    ['no links field', JSON.stringify({ type: PAGE_SCAN_MESSAGE })],
    ['links not an array', JSON.stringify({ type: PAGE_SCAN_MESSAGE, links: 'x' })],
  ])('returns [] for %s', (_label, raw) => {
    expect(parsePageScan(raw)).toEqual([]);
  });

  it('skips malformed entries without losing the good ones', () => {
    const found = parsePageScan(
      message([
        null,
        { text: 'no href' },
        { href: 42 },
        { href: 'https://example.com/good.mp3', text: 'Good' },
        { href: 'https://example.com/also.mp3' },
      ]),
    );
    expect(found.map((link) => link.filename)).toEqual(['good.mp3', 'also.mp3']);
  });

  // A page can put anything in an href. None of these should ever be offered as
  // something to download.
  it.each([
    'javascript:alert(1)',
    'file:///sdcard/Music/x.mp3',
    'data:audio/mpeg;base64,AAAA',
    'content://media/audio/1.mp3',
  ])('refuses the non-http href %p', (href) => {
    expect(parsePageScan(message([{ href, text: 'Tap me' }]))).toEqual([]);
  });
});

describe('PAGE_SCAN_SCRIPT', () => {
  it('names the message type it will send', () => {
    expect(PAGE_SCAN_SCRIPT).toContain(PAGE_SCAN_MESSAGE);
  });

  // An exception in injected JavaScript fails silently on iOS, and a
  // non-primitive final statement warns. Both are easy to reintroduce.
  it('catches its own errors and ends in a primitive', () => {
    expect(PAGE_SCAN_SCRIPT).toContain('catch');
    expect(PAGE_SCAN_SCRIPT.trimEnd().endsWith('})();')).toBe(true);
    expect(PAGE_SCAN_SCRIPT).toContain('true;');
  });
});
