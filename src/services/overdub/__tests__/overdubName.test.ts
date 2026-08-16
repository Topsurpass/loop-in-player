import { overdubFilename } from '../overdubName';

const WHEN = new Date(2026, 7, 16, 14, 32);

describe('overdubFilename', () => {
  it('keeps the artist in front so the take files under the same artist', () => {
    expect(overdubFilename('Let Down', 'Radiohead', WHEN)).toBe(
      'Radiohead - Let Down (take 2026-08-16 1432).wav',
    );
  });

  it('drops the artist when there is not a real one', () => {
    expect(overdubFilename('Idea', 'Unknown artist', WHEN)).toBe(
      'Idea (take 2026-08-16 1432).wav',
    );
    expect(overdubFilename('Idea', null, WHEN)).toBe('Idea (take 2026-08-16 1432).wav');
    expect(overdubFilename('Idea', '  ', WHEN)).toBe('Idea (take 2026-08-16 1432).wav');
  });

  it('pads the timestamp so names sort correctly', () => {
    expect(overdubFilename('A', null, new Date(2026, 0, 5, 9, 7))).toBe(
      'A (take 2026-01-05 0907).wav',
    );
  });

  // Two takes of the same song in the same minute are the only collision left,
  // and uniqueDestination handles that with a "(2)" suffix.
  it('separates takes made at different times', () => {
    const first = overdubFilename('Song', 'Band', new Date(2026, 7, 16, 14, 32));
    const second = overdubFilename('Song', 'Band', new Date(2026, 7, 16, 14, 33));
    expect(first).not.toBe(second);
  });

  it.each([
    ['A/B', 'A_B'],
    ['A:B', 'A_B'],
    ['A?B', 'A_B'],
    ['A|B', 'A_B'],
  ])('replaces %p, which breaks a filesystem', (title, expected) => {
    expect(overdubFilename(title, null, WHEN)).toBe(
      `${expected} (take 2026-08-16 1432).wav`,
    );
  });

  it('names an untitled track rather than producing a bare timestamp', () => {
    expect(overdubFilename('   ', null, WHEN)).toBe(
      'Untitled (take 2026-08-16 1432).wav',
    );
  });

  it('always ends in .wav, which is what the mix is written as', () => {
    expect(overdubFilename('Anything', 'Someone', WHEN).endsWith('.wav')).toBe(true);
  });
});
