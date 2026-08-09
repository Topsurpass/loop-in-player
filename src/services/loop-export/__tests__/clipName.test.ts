import type { Track } from '../../../types';
import { loopClipFilename } from '../clipName';

function track(title: string, artist: string): Track {
  return {
    id: 'local:1',
    uri: 'file:///a.mp3',
    title,
    artist,
    album: 'Album',
    duration: 200,
    dateAdded: 0,
    filename: 'a.mp3',
  };
}

describe('loopClipFilename', () => {
  it('carries the track and the region, so the recipient knows what it is', () => {
    expect(loopClipFilename(track('Let Down', 'Radiohead'), { start: 65.4, end: 72 })).toBe(
      'Radiohead - Let Down (loop 1m05.4s-1m12s).wav',
    );
  });

  it('drops the minutes component under a minute', () => {
    expect(loopClipFilename(track('Song', 'Band'), { start: 3, end: 9.5 })).toBe(
      'Band - Song (loop 03s-09.5s).wav',
    );
  });

  it('omits an unknown artist rather than writing it into the name', () => {
    expect(loopClipFilename(track('Song', 'Unknown artist'), { start: 0, end: 1 })).toBe(
      'Song (loop 00s-01s).wav',
    );
  });

  it('strips characters a filesystem would reject', () => {
    expect(loopClipFilename(track('AC/DC: Live?', 'Band'), { start: 0, end: 1 })).toBe(
      'Band - AC DC Live (loop 00s-01s).wav',
    );
  });

  it('always produces a usable name', () => {
    expect(loopClipFilename(track('', ''), { start: 0, end: 1 })).toBe('Loop (loop 00s-01s).wav');
    expect(loopClipFilename(track('///', ''), { start: 0, end: 1 })).toMatch(/\.wav$/);
  });

  it('survives a nonsense region without producing NaN in the name', () => {
    const name = loopClipFilename(track('Song', 'Band'), { start: NaN, end: -1 });
    expect(name).not.toMatch(/NaN/);
    expect(name).toMatch(/\.wav$/);
  });
});
