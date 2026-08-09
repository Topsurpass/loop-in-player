import { memo } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import type { Track } from '../../types';
import { radii } from '../../theme/tokens';
import { Artwork } from './Artwork';
import { Text } from '../ui/Text';

/** Width of a Recently Played card. Every card is exactly this wide. */
export const RECENT_CARD_WIDTH = 116;

export interface RecentTrackCardProps {
  track: Track;
  onPress: (track: Track) => void;
}

/**
 * One tile in the Recently Played carousel.
 *
 * The width is pinned in three places on purpose, because each one alone leaves
 * a platform where a long title still stretches the card and shoves the next
 * one down the row:
 *
 * - `width` plus `flexBasis` and no grow or shrink, so the flex row cannot
 *   resize the card.
 * - `minWidth: 0`, because a flex item defaults to `min-width: auto` on web and
 *   will happily grow past its width to fit unwrappable content.
 * - An explicit `width` on each label. This is the one that actually guarantees
 *   truncation everywhere: a `Text` with a fixed width and `numberOfLines={1}`
 *   ellipsises on Android, iOS and web alike, and can never report a content
 *   width larger than its parent.
 *
 * `overflow: 'hidden'` is the backstop for anything that still escapes.
 */
export const RecentTrackCard = memo(function RecentTrackCard({
  track,
  onPress,
}: RecentTrackCardProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Play ${track.title} by ${track.artist}`}
      onPress={() => onPress(track)}
      style={({ pressed }) => [styles.card, { opacity: pressed ? 0.75 : 1 }]}
    >
      <Artwork track={track} size={RECENT_CARD_WIDTH} radius={radii.lg} />

      <Text
        variant="small"
        numberOfLines={1}
        ellipsizeMode="tail"
        className="text-content mt-2"
        style={styles.label}
      >
        {track.title}
      </Text>

      <Text
        variant="caption"
        numberOfLines={1}
        ellipsizeMode="tail"
        className="text-content-tertiary mt-0.5"
        style={styles.label}
      >
        {track.artist}
      </Text>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  card: {
    width: RECENT_CARD_WIDTH,
    flexGrow: 0,
    flexShrink: 0,
    flexBasis: RECENT_CARD_WIDTH,
    minWidth: 0,
    overflow: 'hidden',
  },
  label: {
    width: RECENT_CARD_WIDTH,
  },
});
