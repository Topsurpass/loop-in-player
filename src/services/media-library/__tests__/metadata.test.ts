import {
  UNKNOWN_ALBUM,
  UNKNOWN_ARTIST,
  albumFromPath,
  getExtension,
  isSupportedAudioFile,
  parseFilename,
  stripExtension,
} from '../metadata';

describe('extension helpers', () => {
  it('strips a trailing extension', () => {
    expect(stripExtension('Let Down.mp3')).toBe('Let Down');
  });

  it('keeps dots that are part of the name', () => {
    expect(stripExtension('Mr. Brightside.mp3')).toBe('Mr. Brightside');
  });

  it('leaves a name without an extension alone', () => {
    expect(stripExtension('Let Down')).toBe('Let Down');
  });

  it('does not treat a leading dot as an extension', () => {
    expect(stripExtension('.hidden')).toBe('.hidden');
    expect(getExtension('.hidden')).toBe('');
  });

  it('reads the extension in lower case', () => {
    expect(getExtension('Track.FLAC')).toBe('flac');
  });

  it('recognises the supported containers and rejects others', () => {
    expect(isSupportedAudioFile('a.mp3')).toBe(true);
    expect(isSupportedAudioFile('a.m4a')).toBe(true);
    expect(isSupportedAudioFile('a.opus')).toBe(true);
    expect(isSupportedAudioFile('a.txt')).toBe(false);
    expect(isSupportedAudioFile('a.jpg')).toBe(false);
    expect(isSupportedAudioFile('noextension')).toBe(false);
  });
});

describe('parseFilename', () => {
  it('reads track number, artist, and title', () => {
    expect(parseFilename('05 - Radiohead - Let Down.mp3')).toEqual({
      trackNumber: 5,
      artist: 'Radiohead',
      title: 'Let Down',
    });
  });

  it('reads artist and title without a track number', () => {
    expect(parseFilename('Radiohead - Let Down.mp3')).toEqual({
      trackNumber: null,
      artist: 'Radiohead',
      title: 'Let Down',
    });
  });

  it('reads a numbered title with no artist', () => {
    expect(parseFilename('05. Let Down.mp3')).toEqual({
      trackNumber: 5,
      artist: UNKNOWN_ARTIST,
      title: 'Let Down',
    });
  });

  it('falls back to the bare name', () => {
    expect(parseFilename('Let Down.mp3')).toEqual({
      trackNumber: null,
      artist: UNKNOWN_ARTIST,
      title: 'Let Down',
    });
  });

  it('accepts en and em dashes as separators', () => {
    expect(parseFilename('Radiohead – Let Down.mp3').artist).toBe('Radiohead');
    expect(parseFilename('Radiohead — Let Down.mp3').artist).toBe('Radiohead');
  });

  it('keeps the whole title when it contains a dash', () => {
    expect(parseFilename('Bill Evans - Waltz - Take 2.mp3')).toEqual({
      trackNumber: null,
      artist: 'Bill Evans',
      title: 'Waltz - Take 2',
    });
  });

  it('does not split a hyphenated word', () => {
    // No surrounding spaces, so this is one title rather than artist and title.
    expect(parseFilename('Twenty-One Pilots.mp3')).toEqual({
      trackNumber: null,
      artist: UNKNOWN_ARTIST,
      title: 'Twenty-One Pilots',
    });
  });

  it('handles a bracketed track number style', () => {
    expect(parseFilename('12) Giant Steps.mp3')).toEqual({
      trackNumber: 12,
      artist: UNKNOWN_ARTIST,
      title: 'Giant Steps',
    });
  });

  it('survives an empty-ish filename', () => {
    expect(parseFilename('.mp3').title).toBe('.mp3');
  });
});

describe('albumFromPath', () => {
  it('uses the containing folder as the album', () => {
    expect(albumFromPath('file:///storage/emulated/0/Music/OK Computer/05.mp3')).toBe(
      'OK Computer',
    );
  });

  it('decodes percent encoded folder names', () => {
    expect(albumFromPath('file:///var/mobile/Kid%20A/01.mp3')).toBe('Kid A');
  });

  it('rejects generic container folders', () => {
    expect(albumFromPath('file:///storage/emulated/0/Music/05.mp3')).toBe(UNKNOWN_ALBUM);
    expect(albumFromPath('file:///var/mobile/Documents/05.mp3')).toBe(UNKNOWN_ALBUM);
  });

  it('falls back when there is no parent folder', () => {
    expect(albumFromPath('05.mp3')).toBe(UNKNOWN_ALBUM);
  });

  it('ignores a query string', () => {
    expect(albumFromPath('file:///Music/Kid A/01.mp3?v=2')).toBe('Kid A');
  });
});
