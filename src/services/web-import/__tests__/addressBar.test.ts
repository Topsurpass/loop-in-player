import { displayAddress, resolveAddress } from '../addressBar';

describe('resolveAddress', () => {
  it.each(['', '   ', '\n\t'])('returns null for blank input %p', (input) => {
    expect(resolveAddress(input)).toBeNull();
  });

  it.each([
    'https://archive.org/details/thing',
    'http://example.com',
    'HTTPS://Example.COM/Path',
  ])('navigates to an explicit http(s) URL: %s', (input) => {
    expect(resolveAddress(input)).toEqual({ kind: 'url', url: input });
  });

  it.each([
    ['archive.org', 'https://archive.org'],
    ['freemusicarchive.org/genre/Jazz', 'https://freemusicarchive.org/genre/Jazz'],
    ['example.co.uk', 'https://example.co.uk'],
    ['localhost:8081', 'https://localhost:8081'],
    ['192.168.1.4:8080/files', 'https://192.168.1.4:8080/files'],
  ])('treats %p as a location', (input, expected) => {
    expect(resolveAddress(input)).toEqual({ kind: 'url', url: expected });
  });

  it.each([
    'free music archive',
    'creative commons piano loops',
    'what is a .zip file',
    'archive.org jazz collection',
  ])('treats %p as a search, because of the space', (input) => {
    const address = resolveAddress(input);
    expect(address?.kind).toBe('search');
  });

  // A version number or a decimal is not a hostname, whatever the dot suggests.
  it.each(['1.5', 'v2.0', '3.14159'])(
    'does not mistake %p for a host',
    (input) => {
      expect(resolveAddress(input)?.kind).toBe('search');
    },
  );

  it('percent-encodes the query', () => {
    const address = resolveAddress('jazz & blues');
    expect(address).toEqual({
      kind: 'search',
      query: 'jazz & blues',
      url: 'https://duckduckgo.com/?q=jazz%20%26%20blues',
    });
  });

  it('accepts a different search engine', () => {
    const address = resolveAddress('piano', {
      searchUrl: 'https://example.org/find?q=',
    });
    expect(address).toEqual({
      kind: 'search',
      query: 'piano',
      url: 'https://example.org/find?q=piano',
    });
  });

  // Typing one of these into an address bar is the classic way to be talked
  // into running something. None of them belong in a browser this small.
  it.each([
    'javascript:alert(1)',
    'JavaScript:fetch("/steal")',
    'data:text/html,<script>alert(1)</script>',
    'file:///etc/passwd',
    'content://media/external/audio',
  ])('never navigates to %p', (input) => {
    const address = resolveAddress(input);
    expect(address?.kind).toBe('search');
    expect(address?.url.startsWith('https://')).toBe(true);
  });

  it('trims before deciding', () => {
    expect(resolveAddress('  archive.org  ')).toEqual({
      kind: 'url',
      url: 'https://archive.org',
    });
  });
});

describe('displayAddress', () => {
  it('shows the bare host for a root URL', () => {
    expect(displayAddress('https://www.archive.org/')).toBe('archive.org');
  });

  it('keeps the path when there is one', () => {
    expect(displayAddress('https://archive.org/details/x')).toBe(
      'archive.org/details/x',
    );
  });

  it('keeps the query', () => {
    expect(displayAddress('https://duckduckgo.com/?q=jazz')).toBe(
      'duckduckgo.com/?q=jazz',
    );
  });

  // Runs on every navigation, including to URLs the parser rejects. An address
  // bar that empties itself is worse than one showing something ugly.
  it('falls back to the raw string when unparseable', () => {
    expect(displayAddress('not a url')).toBe('not a url');
  });
});
