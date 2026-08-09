import type { Track } from '../../../types';
import { applyOverrides, mergeOverride, moveOverride } from '../overrides';

function track(id: string, title: string, artist: string): Track {
  return {
    id,
    uri: `file:///${id}.mp3`,
    title,
    artist,
    album: 'Album',
    duration: 100,
    dateAdded: 0,
    filename: `${title}.mp3`,
  };
}

const tracks = [track('1', 'Parsed Title', 'Parsed Artist'), track('2', 'Other', 'Someone')];

describe('applyOverrides', () => {
  it('returns a copy untouched when there are no overrides', () => {
    expect(applyOverrides(tracks, {})).toEqual(tracks);
  });

  it('replaces the title', () => {
    const [first] = applyOverrides(tracks, { '1': { title: 'Real Title' } });
    expect(first.title).toBe('Real Title');
    expect(first.artist).toBe('Parsed Artist');
  });

  it('replaces the artist', () => {
    const [first] = applyOverrides(tracks, { '1': { artist: 'Real Artist' } });
    expect(first.artist).toBe('Real Artist');
    expect(first.title).toBe('Parsed Title');
  });

  it('leaves other tracks alone', () => {
    const [, second] = applyOverrides(tracks, { '1': { title: 'Real Title' } });
    expect(second).toEqual(tracks[1]);
  });

  it('ignores blank values rather than blanking the row', () => {
    const [first] = applyOverrides(tracks, { '1': { title: '   ', artist: '' } });
    expect(first.title).toBe('Parsed Title');
    expect(first.artist).toBe('Parsed Artist');
  });

  it('trims what it applies', () => {
    const [first] = applyOverrides(tracks, { '1': { title: '  Spaced  ' } });
    expect(first.title).toBe('Spaced');
  });

  it('ignores an override for a track that is not in the library', () => {
    expect(applyOverrides(tracks, { zz: { title: 'Ghost' } })).toEqual(tracks);
  });

  it('does not mutate the input', () => {
    applyOverrides(tracks, { '1': { title: 'Real Title' } });
    expect(tracks[0].title).toBe('Parsed Title');
  });
});

describe('mergeOverride', () => {
  it('adds an override', () => {
    expect(mergeOverride({}, '1', { title: 'A' })).toEqual({ '1': { title: 'A', artist: undefined } });
  });

  it('keeps a field that is not being changed', () => {
    const existing = { '1': { title: 'A', artist: 'B' } };
    expect(mergeOverride(existing, '1', { title: 'C' })).toEqual({
      '1': { title: 'C', artist: 'B' },
    });
  });

  it('drops the entry when everything is cleared, rather than storing an empty record', () => {
    const existing = { '1': { title: 'A' } };
    expect(mergeOverride(existing, '1', { title: '' })).toEqual({});
  });

  it('never stores a whitespace-only value', () => {
    expect(mergeOverride({}, '1', { title: '   ' })).toEqual({});
  });

  it('leaves other entries alone', () => {
    const existing = { '1': { title: 'A' }, '2': { title: 'B' } };
    expect(mergeOverride(existing, '1', { title: '' })).toEqual({ '2': { title: 'B' } });
  });
});

describe('moveOverride', () => {
  it('re-keys an override onto the new id', () => {
    expect(moveOverride({ old: { title: 'A' } }, 'old', 'new')).toEqual({ new: { title: 'A' } });
  });

  it('is a no-op when there was nothing to move', () => {
    expect(moveOverride({ other: { title: 'B' } }, 'old', 'new')).toEqual({
      other: { title: 'B' },
    });
  });
});
