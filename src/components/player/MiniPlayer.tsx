import { Pressable, View } from 'react-native';
import { Pause, Play, Repeat, SkipForward } from 'lucide-react-native';

import { useAudioPlayer } from '../../hooks/useAudioPlayer';
import { useProgress } from '../../hooks/useProgress';
import { useLoopStore } from '../../stores/useLoopStore';
import { progressRatio } from '../../lib/utils/time';
import { radii, spacing } from '../../theme/tokens';
import { useThemeColors } from '../../theme/ThemeProvider';
import { Artwork } from '../library/Artwork';
import { IconButton } from '../ui/IconButton';
import { Text } from '../ui/Text';

export interface MiniPlayerProps {
  onPress: () => void;
}

export const MINI_PLAYER_HEIGHT = 64;

/**
 * The docked now-playing bar.
 *
 * Renders nothing when there is no track, so screens can mount it
 * unconditionally instead of each one deciding whether the bar belongs.
 *
 * It subscribes to progress itself rather than taking it as a prop, which keeps
 * the ten-times-a-second update inside this component instead of re-rendering
 * whichever screen is hosting it.
 */
export function MiniPlayer({ onPress }: MiniPlayerProps) {
  const colors = useThemeColors();
  const { currentTrack, isPlaying, toggle, next } = useAudioPlayer();
  const { position, duration } = useProgress();
  const loopEnabled = useLoopStore((state) => state.enabled);

  if (!currentTrack) return null;

  const ratio = progressRatio(position, duration || currentTrack.duration);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Now playing, ${currentTrack.title} by ${currentTrack.artist}`}
      accessibilityHint="Opens the full player"
      onPress={onPress}
      style={({ pressed }) => ({ opacity: pressed ? 0.9 : 1 })}
      className="bg-surface border-border overflow-hidden border"
      // Sits above the tab bar with the standard gutter either side.
      // eslint-disable-next-line react-native/no-inline-styles
    >
      <View style={{ borderRadius: radii.lg, overflow: 'hidden' }}>
        {/* Progress sliver across the very top of the bar. */}
        <View className="bg-surface-elevated h-0.5 w-full">
          <View
            style={{
              width: `${ratio * 100}%`,
              height: '100%',
              backgroundColor: loopEnabled ? colors.accent : colors.primary,
            }}
          />
        </View>

        <View
          className="flex-row items-center"
          style={{ height: MINI_PLAYER_HEIGHT, paddingHorizontal: spacing.sm }}
        >
          <Artwork track={currentTrack} size={44} radius={radii.sm} />

          <View className="ml-3 flex-1">
            <View className="flex-row items-center gap-1.5">
              {loopEnabled ? <Repeat size={11} color={colors.accent} strokeWidth={2.6} /> : null}
              <Text variant="bodyMedium" numberOfLines={1} className="text-content flex-1">
                {currentTrack.title}
              </Text>
            </View>
            <Text variant="small" numberOfLines={1} className="text-content-secondary">
              {currentTrack.artist}
            </Text>
          </View>

          <IconButton
            accessibilityLabel={isPlaying ? 'Pause' : 'Play'}
            onPress={() => void toggle()}
          >
            {isPlaying ? (
              <Pause size={22} color={colors.textPrimary} fill={colors.textPrimary} />
            ) : (
              <Play size={22} color={colors.textPrimary} fill={colors.textPrimary} />
            )}
          </IconButton>

          <IconButton accessibilityLabel="Next track" onPress={() => void next()}>
            <SkipForward size={20} color={colors.textSecondary} fill={colors.textSecondary} />
          </IconButton>
        </View>
      </View>
    </Pressable>
  );
}
