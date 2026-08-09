import type { Track } from '../../types';
import { useLibraryStore } from '../useLibraryStore';
import { useLoopStore } from '../useLoopStore';
import { usePlaylistStore } from '../usePlaylistStore';

/**
 * The reference cascade.
 *
 * A track id is written into saved loops, playlists, favourites and recently
 * played, and a sandbox id is derived from the filename, so renaming a file
 * mints a new id. If any one of those is missed the user silently loses work,
 * and losing a saved loop is the worst thing this app could do. These tests
 * pin the whole set moving together.
 */
function track(id: string, filename: string): Track {
  return {
    id,
    uri: `file:///music/${filename}`,
    title: 'Title',
    artist: 'Artist',
    album: 'Album',
    duration: 120,
    dateAdded: 0,
    filename,
  };
}

const OLD = 'local:old';
const NEW = 'local:new';

function seed() {
  useLibraryStore.setState({
    tracks: [track(OLD, 'old.mp3'), track('local:other', 'other.mp3')],
    favouriteIds: [OLD, 'local:other'],
    recentlyPlayedIds: ['local:other', OLD],
    nameOverrides: { [OLD]: { title: 'Chosen Name' } },
  });
  useLoopStore.setState({
    savedLoops: {
      [OLD]: { trackId: OLD, start: 10, end: 20, updatedAt: 1 },
      'local:other': { trackId: 'local:other', start: 1, end: 2, updatedAt: 2 },
    },
    activeTrackId: OLD,
  });
  usePlaylistStore.setState({
    playlists: [
      { id: 'p1', name: 'Practice', trackIds: [OLD, 'local:other'], createdAt: 0, updatedAt: 0 },
      { id: 'p2', name: 'Other', trackIds: ['local:other'], createdAt: 0, updatedAt: 0 },
    ],
  });
}

beforeEach(seed);

describe('renaming a file, which changes the track id', () => {
  function migrate() {
    useLibraryStore.getState().migrateTrackId(OLD, NEW, track(NEW, 'new.mp3'));
    useLoopStore.getState().migrateSaved(OLD, NEW);
    usePlaylistStore.getState().migrateTrackId(OLD, NEW);
  }

  it('carries the saved loop across, unchanged apart from its id', () => {
    migrate();
    const loops = useLoopStore.getState().savedLoops;
    expect(loops[OLD]).toBeUndefined();
    expect(loops[NEW]).toEqual({ trackId: NEW, start: 10, end: 20, updatedAt: 1 });
  });

  it('keeps the track in every playlist that had it, in place', () => {
    migrate();
    const [practice, other] = usePlaylistStore.getState().playlists;
    expect(practice.trackIds).toEqual([NEW, 'local:other']);
    expect(other.trackIds).toEqual(['local:other']);
  });

  it('keeps it favourited and in recently played', () => {
    migrate();
    const state = useLibraryStore.getState();
    expect(state.favouriteIds).toEqual([NEW, 'local:other']);
    expect(state.recentlyPlayedIds).toEqual(['local:other', NEW]);
  });

  it('moves the chosen name onto the new id and keeps showing it', () => {
    migrate();
    const state = useLibraryStore.getState();
    expect(state.nameOverrides[OLD]).toBeUndefined();
    expect(state.nameOverrides[NEW]).toEqual({ title: 'Chosen Name', artist: undefined });
    expect(state.tracks.find((t) => t.id === NEW)?.title).toBe('Chosen Name');
  });

  it('replaces the track record itself, filename and uri included', () => {
    migrate();
    const renamed = useLibraryStore.getState().tracks.find((t) => t.id === NEW);
    expect(renamed?.filename).toBe('new.mp3');
    expect(renamed?.uri).toBe('file:///music/new.mp3');
    expect(useLibraryStore.getState().tracks.find((t) => t.id === OLD)).toBeUndefined();
  });

  it('follows the working loop selection so the player does not lose its region', () => {
    migrate();
    expect(useLoopStore.getState().activeTrackId).toBe(NEW);
  });

  it('leaves other tracks completely alone', () => {
    migrate();
    expect(useLoopStore.getState().savedLoops['local:other']).toEqual({
      trackId: 'local:other',
      start: 1,
      end: 2,
      updatedAt: 2,
    });
  });
});

describe('deleting a track', () => {
  function purge() {
    useLibraryStore.getState().removeTrack(OLD);
    useLoopStore.getState().removeSaved(OLD);
    usePlaylistStore.getState().purgeTrack(OLD);
  }

  it('removes it from the library, favourites and recently played', () => {
    purge();
    const state = useLibraryStore.getState();
    expect(state.tracks.map((t) => t.id)).toEqual(['local:other']);
    expect(state.favouriteIds).toEqual(['local:other']);
    expect(state.recentlyPlayedIds).toEqual(['local:other']);
  });

  it('drops its saved loop and its chosen name', () => {
    purge();
    expect(useLoopStore.getState().savedLoops[OLD]).toBeUndefined();
    expect(useLibraryStore.getState().nameOverrides[OLD]).toBeUndefined();
  });

  it('takes it out of every playlist without disturbing the rest', () => {
    purge();
    const [practice, other] = usePlaylistStore.getState().playlists;
    expect(practice.trackIds).toEqual(['local:other']);
    expect(other.trackIds).toEqual(['local:other']);
  });

  it('leaves the other track fully intact', () => {
    purge();
    expect(useLoopStore.getState().savedLoops['local:other']).toBeDefined();
    expect(useLibraryStore.getState().tracks).toHaveLength(1);
  });
});

describe('library-only rename', () => {
  it('shows the chosen name without touching the id', () => {
    useLibraryStore.getState().renameTrack(OLD, { title: 'Better', artist: 'Someone' });
    const renamed = useLibraryStore.getState().tracks.find((t) => t.id === OLD);
    expect(renamed?.title).toBe('Better');
    expect(renamed?.artist).toBe('Someone');
  });

  it('survives a rescan, which re-derives titles from filenames', () => {
    useLibraryStore.getState().renameTrack(OLD, { title: 'Better' });
    useLibraryStore.getState().completeScan([track(OLD, 'old.mp3')]);
    expect(useLibraryStore.getState().tracks[0].title).toBe('Better');
  });

  it('falls back to the parsed name when the override is cleared', () => {
    useLibraryStore.getState().renameTrack(OLD, { title: 'Better' });
    useLibraryStore.getState().renameTrack(OLD, { title: '' });
    useLibraryStore.getState().completeScan([track(OLD, 'old.mp3')]);
    expect(useLibraryStore.getState().tracks[0].title).toBe('Title');
  });
});
