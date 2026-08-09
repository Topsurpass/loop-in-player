import type { Track } from '../../../types';
import { buildRenamedFilename, capabilitiesFor, capabilitiesForOrigin } from '../capabilities';
import {
  TRACK_ID_PREFIX,
  makeEphemeralTrackId,
  makeMediaStoreTrackId,
  makeSandboxTrackId,
  trackOrigin,
} from '../../media-library/trackId';

function track(id: string): Track {
  return {
    id,
    uri: 'file:///music/song.mp3',
    title: 'Song',
    artist: 'Artist',
    album: 'Album',
    duration: 100,
    dateAdded: 0,
    filename: 'Artist - Song.mp3',
  };
}

describe('trackOrigin', () => {
  it('classifies each id the strategies mint', () => {
    expect(trackOrigin(makeSandboxTrackId('a.mp3'))).toBe('sandbox');
    expect(trackOrigin(makeMediaStoreTrackId('1234'))).toBe('media-store');
    expect(trackOrigin(makeEphemeralTrackId('a.mp3', 10))).toBe('ephemeral');
  });

  it('falls back to unknown rather than guessing', () => {
    expect(trackOrigin('something-else')).toBe('unknown');
    expect(trackOrigin('')).toBe('unknown');
  });

  it('mints stable ids for the same input', () => {
    expect(makeSandboxTrackId('a.mp3')).toBe(makeSandboxTrackId('a.mp3'));
    expect(makeEphemeralTrackId('a.mp3', 10)).toBe(makeEphemeralTrackId('a.mp3', 10));
  });

  it('changes the sandbox id when the filename changes, which is why renames migrate', () => {
    expect(makeSandboxTrackId('a.mp3')).not.toBe(makeSandboxTrackId('b.mp3'));
  });

  it('distinguishes ephemeral files with the same name but different sizes', () => {
    expect(makeEphemeralTrackId('a.mp3', 10)).not.toBe(makeEphemeralTrackId('a.mp3', 11));
  });
});

describe('capabilitiesFor', () => {
  it('gives full control over files the app owns', () => {
    const caps = capabilitiesFor(track(`${TRACK_ID_PREFIX.sandbox}abc`));
    expect(caps.canRenameFile).toBe(true);
    expect(caps.canDeleteFile).toBe(true);
    expect(caps.renameLimitation).toBeNull();
  });

  it('allows deleting but not renaming Android shared music', () => {
    const caps = capabilitiesFor(track(`${TRACK_ID_PREFIX.mediaStore}42`));
    expect(caps.canRenameFile).toBe(false);
    expect(caps.canDeleteFile).toBe(true);
    expect(caps.deleteAsksSystemPermission).toBe(true);
    expect(caps.renameLimitation).toMatch(/LoopWave only/);
  });

  it('allows neither for a browser object URL', () => {
    const caps = capabilitiesFor(track(`${TRACK_ID_PREFIX.ephemeral}abc`));
    expect(caps.canRenameFile).toBe(false);
    expect(caps.canDeleteFile).toBe(false);
  });

  it('refuses everything for an unrecognised id rather than assuming', () => {
    const caps = capabilitiesForOrigin('unknown');
    expect(caps.canRenameFile).toBe(false);
    expect(caps.canDeleteFile).toBe(false);
  });

  it('always explains why a file rename is unavailable', () => {
    for (const origin of ['media-store', 'ephemeral', 'unknown'] as const) {
      expect(capabilitiesForOrigin(origin).renameLimitation).toBeTruthy();
    }
  });
});

describe('buildRenamedFilename', () => {
  it('keeps the original extension', () => {
    expect(buildRenamedFilename('old.mp3', 'New Name')).toBe('New Name.mp3');
    expect(buildRenamedFilename('old.flac', 'New Name')).toBe('New Name.flac');
  });

  it('strips path separators and illegal characters', () => {
    expect(buildRenamedFilename('old.mp3', 'AC/DC: Back?')).toBe('AC DC Back.mp3');
  });

  it('keeps hyphens and spaces, which are ordinary in track names', () => {
    expect(buildRenamedFilename('old.mp3', 'Twenty-One Pilots')).toBe('Twenty-One Pilots.mp3');
  });

  it('collapses whitespace and trims', () => {
    expect(buildRenamedFilename('old.mp3', '  spaced   out  ')).toBe('spaced out.mp3');
  });

  it('refuses to create a hidden file', () => {
    expect(buildRenamedFilename('old.mp3', '...')).toBeNull();
    expect(buildRenamedFilename('old.mp3', '.hidden')).toBe('hidden.mp3');
  });

  it('rejects a name with nothing usable left', () => {
    expect(buildRenamedFilename('old.mp3', '')).toBeNull();
    expect(buildRenamedFilename('old.mp3', '   ')).toBeNull();
    expect(buildRenamedFilename('old.mp3', '///')).toBeNull();
  });

  it('handles a file with no extension', () => {
    expect(buildRenamedFilename('noextension', 'New')).toBe('New');
  });

  it('does not treat a leading dot as an extension', () => {
    expect(buildRenamedFilename('.hidden', 'New')).toBe('New');
  });
});
