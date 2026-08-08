import type { Track } from '../../../types';
import { collectAlbums, collectArtists, sortTracks } from '../collections';

function track(partial: Partial<Track> & Pick<Track, 'id' | 'title'>): Track {
  return {
    uri: `file:///${partial.id}.mp3`,
    artist: 'Unknown artist',
    album: 'Unknown album',
    duration: 180,
    dateAdded: 0,
    filename: `${partial.title}.mp3`,
    ...partial,
  };
}

const library: Track[] = [
  track({ id: '1', title: 'Bravo', artist: 'Zeta', album: 'Second', duration: 300, dateAdded: 30 }),
  track({ id: '2', title: 'Alpha', artist: 'Zeta', album: 'First', duration: 100, dateAdded: 10 }),
  track({ id: '3', title: 'Charlie', artist: 'Alpha', album: 'First', duration: 200, dateAdded: 20 }),
];

const titles = (tracks: Track[]) => tracks.map((item) => item.title);

describe('sortTracks', () => {
  it('sorts by title in both directions', () => {
    expect(titles(sortTracks(library, { key: 'title', direction: 'asc' }))).toEqual([
      'Alpha',
      'Bravo',
      'Charlie',
    ]);
    expect(titles(sortTracks(library, { key: 'title', direction: 'desc' }))).toEqual([
      'Charlie',
      'Bravo',
      'Alpha',
    ]);
  });

  it('sorts by duration', () => {
    expect(titles(sortTracks(library, { key: 'duration', direction: 'asc' }))).toEqual([
      'Alpha',
      'Charlie',
      'Bravo',
    ]);
  });

  it('sorts by date added', () => {
    expect(titles(sortTracks(library, { key: 'dateAdded', direction: 'desc' }))).toEqual([
      'Bravo',
      'Charlie',
      'Alpha',
    ]);
  });

  it('breaks an artist tie with the title, not with input order', () => {
    expect(titles(sortTracks(library, { key: 'artist', direction: 'asc' }))).toEqual([
      'Charlie',
      'Alpha',
      'Bravo',
    ]);
  });

  it('breaks an album tie with the title', () => {
    expect(titles(sortTracks(library, { key: 'album', direction: 'asc' }))).toEqual([
      'Alpha',
      'Charlie',
      'Bravo',
    ]);
  });

  it('does not mutate the input', () => {
    const input = [...library];
    sortTracks(input, { key: 'title', direction: 'desc' });
    expect(input).toEqual(library);
  });

  it('handles an empty library', () => {
    expect(sortTracks([], { key: 'title', direction: 'asc' })).toEqual([]);
  });
});

describe('collectAlbums and collectArtists', () => {
  it('groups by album, ordered by name', () => {
    const albums = collectAlbums(library);
    expect(albums.map((album) => album.name)).toEqual(['First', 'Second']);
    expect(albums[0].tracks).toHaveLength(2);
  });

  it('groups by artist, ordered by name', () => {
    const artists = collectArtists(library);
    expect(artists.map((artist) => artist.name)).toEqual(['Alpha', 'Zeta']);
    expect(artists[1].tracks).toHaveLength(2);
  });

  it('preserves input order within a group', () => {
    const albums = collectAlbums(library);
    expect(titles(albums[0].tracks)).toEqual(['Alpha', 'Charlie']);
  });

  it('returns nothing for an empty library', () => {
    expect(collectAlbums([])).toEqual([]);
    expect(collectArtists([])).toEqual([]);
  });
});
