import {
  audioLinkFromResponse,
  audioLinkFromUrl,
  filenameFromContentDisposition,
  filenameFromUrl,
  safeAudioFilename,
} from '../audioLink';

describe('filenameFromContentDisposition', () => {
  it.each([null, undefined, '', 'attachment'])(
    'returns null when there is no filename (%p)',
    (header) => {
      expect(filenameFromContentDisposition(header)).toBeNull();
    },
  );

  it('reads a quoted filename', () => {
    expect(
      filenameFromContentDisposition('attachment; filename="Nocturne.mp3"'),
    ).toBe('Nocturne.mp3');
  });

  it('reads an unquoted filename', () => {
    expect(filenameFromContentDisposition('attachment; filename=song.flac')).toBe(
      'song.flac',
    );
  });

  it('reads inline as well as attachment', () => {
    expect(filenameFromContentDisposition('inline; filename="x.ogg"')).toBe(
      'x.ogg',
    );
  });

  // RFC 6266: the extended form wins, and is the only one that carries
  // non-ASCII. Servers send both, the plain one being a mangled fallback.
  it('prefers filename* over filename', () => {
    expect(
      filenameFromContentDisposition(
        "attachment; filename=\"Faure.mp3\"; filename*=UTF-8''Faur%C3%A9.mp3",
      ),
    ).toBe('Fauré.mp3');
  });

  it('decodes percent-encoded spaces in the extended form', () => {
    expect(
      filenameFromContentDisposition(
        "attachment; filename*=UTF-8''Piano%20Sonata.mp3",
      ),
    ).toBe('Piano Sonata.mp3');
  });

  it('falls back to the plain form when the extended one is malformed', () => {
    expect(
      filenameFromContentDisposition(
        "attachment; filename=\"good.mp3\"; filename*=UTF-8''bad%zz",
      ),
    ).toBe('good.mp3');
  });
});

describe('filenameFromUrl', () => {
  it('takes the last path segment', () => {
    expect(filenameFromUrl('https://example.com/music/track.mp3')).toBe(
      'track.mp3',
    );
  });

  it('ignores the query and fragment', () => {
    expect(filenameFromUrl('https://example.com/a/b.mp3?token=9#t=30')).toBe(
      'b.mp3',
    );
  });

  it('percent-decodes', () => {
    expect(filenameFromUrl('https://example.com/Piano%20Sonata.mp3')).toBe(
      'Piano Sonata.mp3',
    );
  });

  it.each(['https://example.com', 'https://example.com/'])(
    'returns null when there is no segment (%s)',
    (url) => {
      expect(filenameFromUrl(url)).toBeNull();
    },
  );
});

describe('safeAudioFilename', () => {
  it('keeps a name that already has a playable extension', () => {
    expect(safeAudioFilename('Nocturne.mp3', null)).toBe('Nocturne.mp3');
  });

  // parseFilename reads "Artist - Title.mp3" to get the artist. Mangling the
  // separator would lose it, so these characters must survive sanitising.
  it('preserves spaces and hyphens', () => {
    expect(safeAudioFilename('Chopin - Nocturne No. 2.mp3', null)).toBe(
      'Chopin - Nocturne No. 2.mp3',
    );
  });

  it.each([
    ['a/b.mp3', 'a_b.mp3'],
    ['a:b.mp3', 'a_b.mp3'],
    ['a?b.mp3', 'a_b.mp3'],
    ['a"b.mp3', 'a_b.mp3'],
    ['a|b.mp3', 'a_b.mp3'],
  ])('replaces %p, which breaks a filesystem', (input, expected) => {
    expect(safeAudioFilename(input, null)).toBe(expected);
  });

  it('strips a leading dot, which would hide the file', () => {
    expect(safeAudioFilename('.hidden.mp3', null)).toBe('hidden.mp3');
  });

  it('adds the fallback extension when there is none', () => {
    expect(safeAudioFilename('Untitled', 'mp3')).toBe('Untitled.mp3');
  });

  it('replaces an unplayable extension with the fallback', () => {
    expect(safeAudioFilename('track.bin', 'mp3')).toBe('track.mp3');
  });

  // toSandboxTrack refuses anything isSupportedAudioFile rejects, so a file
  // saved without a usable extension silently never reaches the library.
  it('refuses a name it cannot give a playable extension', () => {
    expect(safeAudioFilename('readme.txt', null)).toBeNull();
    expect(safeAudioFilename('', null)).toBeNull();
  });

  it('names an unnamed download rather than giving up', () => {
    expect(safeAudioFilename(null, 'mp3')).toBe('Downloaded track.mp3');
    expect(safeAudioFilename('', 'flac')).toBe('Downloaded track.flac');
  });

  // ".mp3" alone is an extension with no name, not a file called "mp3".
  it('does not accept a bare extension as a whole filename', () => {
    expect(safeAudioFilename('.mp3', 'mp3')).toBe('Downloaded track.mp3');
  });
});

describe('audioLinkFromUrl', () => {
  it('accepts a direct link to a supported file', () => {
    expect(audioLinkFromUrl('https://example.com/a/Song.mp3')).toEqual({
      url: 'https://example.com/a/Song.mp3',
      filename: 'Song.mp3',
      evidence: 'extension',
    });
  });

  it.each(['flac', 'ogg', 'm4a', 'wav', 'opus', 'aiff'])(
    'accepts .%s',
    (extension) => {
      expect(
        audioLinkFromUrl(`https://example.com/t.${extension}`)?.filename,
      ).toBe(`t.${extension}`);
    },
  );

  it.each([
    'https://example.com/page.html',
    'https://example.com/playlist.m3u8',
    'https://example.com/notes.txt',
    'https://example.com/download?id=8412',
  ])('rejects %s, which is not an audio file', (url) => {
    expect(audioLinkFromUrl(url)).toBeNull();
  });

  it.each([
    'file:///sdcard/song.mp3',
    'javascript:void(0)',
    'data:audio/mpeg;base64,AAA',
    'content://media/audio/1.mp3',
  ])('refuses the non-http scheme %p', (url) => {
    expect(audioLinkFromUrl(url)).toBeNull();
  });
});

describe('audioLinkFromResponse', () => {
  // The URL says nothing; the headers settle it. This is the case a URL-only
  // check cannot handle, and the reason this function exists.
  it('accepts an opaque URL when the content type is audio', () => {
    expect(
      audioLinkFromResponse('https://example.com/download?id=8412', {
        contentType: 'audio/mpeg',
      }),
    ).toEqual({
      url: 'https://example.com/download?id=8412',
      filename: 'download.mp3',
      evidence: 'content-type',
    });
  });

  it('prefers the name the server chose', () => {
    expect(
      audioLinkFromResponse('https://example.com/get?id=1', {
        contentType: 'audio/mpeg',
        contentDisposition: 'attachment; filename="Chopin - Nocturne.mp3"',
      }),
    ).toEqual({
      url: 'https://example.com/get?id=1',
      filename: 'Chopin - Nocturne.mp3',
      evidence: 'content-disposition',
    });
  });

  it('ignores charset parameters and casing on the content type', () => {
    expect(
      audioLinkFromResponse('https://example.com/x', {
        contentType: 'Audio/MPEG; charset=binary',
      })?.filename,
    ).toBe('x.mp3');
  });

  it.each([
    ['audio/mpeg', 'mp3'],
    ['audio/flac', 'flac'],
    ['audio/x-flac', 'flac'],
    ['audio/ogg', 'ogg'],
    ['application/ogg', 'ogg'],
    ['audio/mp4', 'm4a'],
    ['audio/x-m4a', 'm4a'],
    ['audio/wav', 'wav'],
    ['audio/x-wav', 'wav'],
    ['audio/opus', 'opus'],
  ])('maps %s to .%s', (contentType, extension) => {
    expect(
      audioLinkFromResponse('https://example.com/get', { contentType })
        ?.filename,
    ).toBe(`get.${extension}`);
  });

  // A playlist is a list of URLs, not audio. Saving one would put a text file
  // in the library that never opens.
  it.each(['audio/x-mpegurl', 'application/vnd.apple.mpegurl', 'audio/x-scpls'])(
    'refuses the playlist type %s',
    (contentType) => {
      expect(
        audioLinkFromResponse('https://example.com/list', { contentType }),
      ).toBeNull();
    },
  );

  it('refuses an HTML page', () => {
    expect(
      audioLinkFromResponse('https://example.com/album', {
        contentType: 'text/html; charset=utf-8',
      }),
    ).toBeNull();
  });

  // The server said "save this" but described it as bytes. The URL is the only
  // thing left to go on.
  it('falls back to the URL extension for a generic content type', () => {
    expect(
      audioLinkFromResponse('https://example.com/Song.mp3', {
        contentType: 'application/octet-stream',
        contentDisposition: 'attachment',
      }),
    ).toEqual({
      url: 'https://example.com/Song.mp3',
      filename: 'Song.mp3',
      evidence: 'extension',
    });
  });

  it('refuses when neither the headers nor the URL say audio', () => {
    expect(
      audioLinkFromResponse('https://example.com/thing', {
        contentType: 'application/octet-stream',
        contentDisposition: 'attachment; filename="thing.bin"',
      }),
    ).toBeNull();
  });

  it('works with no headers at all, on the URL alone', () => {
    expect(audioLinkFromResponse('https://example.com/a.mp3', {})).toEqual({
      url: 'https://example.com/a.mp3',
      filename: 'a.mp3',
      evidence: 'extension',
    });
  });
});
