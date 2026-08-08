import { fuzzyScore, fuzzySearch } from '../fuzzy';

interface Song {
  title: string;
  artist: string;
}

const library: Song[] = [
  { title: 'Hey Jude', artist: 'The Beatles' },
  { title: 'They Say Hey Somewhere', artist: 'Nobody' },
  { title: 'Black Dog', artist: 'Led Zeppelin' },
  { title: 'Giant Steps', artist: 'John Coltrane' },
];

const fields = (song: Song) => [song.title, song.artist];

describe('fuzzyScore', () => {
  it('rejects a needle that is not a subsequence', () => {
    expect(fuzzyScore('xyz', 'Hey Jude')).toBeNull();
  });

  it('rejects a needle longer than the haystack', () => {
    expect(fuzzyScore('a very long query', 'short')).toBeNull();
  });

  it('returns every index for an exact match', () => {
    const match = fuzzyScore('hey jude', 'Hey Jude');
    expect(match?.indices).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });

  it('scores a prefix above a scattered subsequence', () => {
    const prefix = fuzzyScore('hey', 'Hey Jude');
    const scattered = fuzzyScore('hey', 'The Yellow Submarine');
    expect(prefix!.score).toBeGreaterThan(scattered!.score);
  });

  it('scores a word start above a mid word hit', () => {
    const boundary = fuzzyScore('d', 'Black Dog');
    const midWord = fuzzyScore('d', 'Jude');
    expect(boundary!.score).toBeGreaterThan(midWord!.score);
  });

  it('reports the matched indices for highlighting', () => {
    expect(fuzzyScore('bd', 'Black Dog')?.indices).toEqual([0, 6]);
  });

  it('treats an empty needle as a neutral match', () => {
    expect(fuzzyScore('', 'Hey Jude')).toEqual({ item: 'Hey Jude', score: 0, indices: [] });
  });

  it('ignores surrounding whitespace and case', () => {
    expect(fuzzyScore('  HEY  ', 'hey jude')).not.toBeNull();
  });
});

describe('fuzzySearch', () => {
  it('returns everything for an empty query', () => {
    expect(fuzzySearch(library, '   ', fields)).toHaveLength(library.length);
  });

  it('ranks the tighter title match first', () => {
    const results = fuzzySearch(library, 'hey', fields);
    expect(results[0].item.title).toBe('Hey Jude');
  });

  it('matches on any provided field', () => {
    const results = fuzzySearch(library, 'coltrane', fields);
    expect(results.map((r) => r.item.title)).toEqual(['Giant Steps']);
  });

  it('drops non matching items entirely', () => {
    expect(fuzzySearch(library, 'zzzz', fields)).toEqual([]);
  });

  it('respects the result limit', () => {
    expect(fuzzySearch(library, 'e', fields, 2)).toHaveLength(2);
  });

  it('limits the passthrough result set too', () => {
    expect(fuzzySearch(library, '', fields, 1)).toHaveLength(1);
  });
});
