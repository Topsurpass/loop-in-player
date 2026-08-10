export interface MusicSource {
  name: string;
  url: string;
  description: string;
}

/**
 * Starting points offered on the browser's blank page.
 *
 * Every one of these publishes audio it has the right to publish, and offers a
 * plain download link rather than a stream, which is what the link interception
 * can actually catch. That combination is why they are here: they are the sites
 * where this feature works at all, not a curated taste list.
 *
 * The address bar goes anywhere, so this is a shortcut rather than a boundary.
 */
export const MUSIC_SOURCES: readonly MusicSource[] = [
  {
    name: 'Internet Archive',
    url: 'https://archive.org/details/audio',
    description: 'Live recordings, 78s and public domain audio.',
  },
  {
    name: 'Free Music Archive',
    url: 'https://freemusicarchive.org',
    description: 'Creative Commons tracks, sorted by genre.',
  },
  {
    name: 'Jamendo',
    url: 'https://www.jamendo.com/start',
    description: 'Independent artists releasing under Creative Commons.',
  },
  {
    name: 'ccMixter',
    url: 'http://ccmixter.org',
    description: 'Remixes and stems cleared for reuse.',
  },
  {
    name: 'Bandcamp',
    url: 'https://bandcamp.com',
    description: 'Your purchases, downloadable from your collection.',
  },
];
