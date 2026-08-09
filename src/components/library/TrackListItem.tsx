import { memo } from 'react';
import { Pressable, View } from 'react-native';
import { Heart, Music4, Repeat } from 'lucide-react-native';

import type { Track } from '../../types';
import { formatDuration } from '../../lib/utils/time';
import { useThemeColors } from '../../theme/ThemeProvider';
import { Artwork } from './Artwork';
import { Text } from '../ui/Text';
import { IconButton } from '../ui/IconButton';

export interface TrackListItemProps {
  track: Track;
  onPress: (track: Track) => void;
  onToggleFavourite?: (track: Track) => void;
  /** Long press opens the rename / delete sheet. */
  onLongPress?: (track: Track) => void;
  isPlaying?: boolean;
  isFavourite?: boolean;
  /** Shows the loop badge for tracks with a saved A-B region. */
  hasSavedLoop?: boolean;
  /** Position in the list, announced to screen readers. */
  index?: number;
  total?: number;
}

/**
 * One row in any track list.
 *
 * The row and the favourite button are siblings, not nested. React Native Web
 * renders a Pressable with `accessibilityRole="button"` as a real `<button>`,
 * and a button inside a button is invalid DOM that React rejects outright. Two
 * sibling controls is also the more honest structure: they do different things
 * and a screen reader should reach them separately.
 *
 * Memoised because the library list can be thousands of rows and re-renders on
 * every playback state change; without it, each update would walk the whole list.
 */
export const TrackListItem = memo(function TrackListItem({
  track,
  onPress,
  onToggleFavourite,
  onLongPress,
  isPlaying = false,
  isFavourite = false,
  hasSavedLoop = false,
  index,
  total,
}: TrackListItemProps) {
  const colors = useThemeColors();

  const positionLabel = index != null && total != null ? `, ${index + 1} of ${total}` : '';
  const stateLabel = isPlaying ? ', now playing' : '';
  const loopLabel = hasSavedLoop ? ', has a saved loop' : '';

  return (
    <View className="flex-row items-center py-2">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${track.title} by ${track.artist}${loopLabel}${stateLabel}${positionLabel}`}
        accessibilityHint={
          onLongPress ? 'Plays this track. Long press to rename or delete it.' : 'Plays this track'
        }
        onPress={() => onPress(track)}
        onLongPress={onLongPress ? () => onLongPress(track) : undefined}
        style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
        className="flex-1 flex-row items-center"
      >
        <Artwork track={track} size={52} />

        <View className="ml-3 flex-1">
          <View className="flex-row items-center gap-1.5">
            {isPlaying ? <Music4 size={13} color={colors.accent} strokeWidth={2.5} /> : null}
            <Text
              variant="bodyMedium"
              numberOfLines={1}
              className={isPlaying ? 'text-accent flex-1' : 'text-content flex-1'}
            >
              {track.title}
            </Text>
          </View>

          <View className="mt-0.5 flex-row items-center gap-1.5">
            <Text variant="small" numberOfLines={1} className="text-content-secondary flex-shrink">
              {track.artist}
            </Text>
            {hasSavedLoop ? <Repeat size={11} color={colors.accent} strokeWidth={2.5} /> : null}
          </View>
        </View>

        <Text variant="mono" className="text-content-tertiary ml-2">
          {formatDuration(track.duration)}
        </Text>
      </Pressable>

      {onToggleFavourite ? (
        <IconButton
          accessibilityLabel={
            isFavourite ? `Remove ${track.title} from favourites` : `Add ${track.title} to favourites`
          }
          size={36}
          onPress={() => onToggleFavourite(track)}
          className="ml-1"
        >
          <Heart
            size={17}
            color={isFavourite ? colors.danger : colors.textTertiary}
            fill={isFavourite ? colors.danger : 'transparent'}
          />
        </IconButton>
      ) : null}
    </View>
  );
});
