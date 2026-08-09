import { Pressable, View } from 'react-native';
import { ChevronUp, Pause, Play, Repeat, SkipForward } from 'lucide-react-native';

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
 * The docked now-playing bar, and the way into the A-B loop controls.
 *
 * Renders nothing when there is no track, so screens can mount it
 * unconditionally instead of each one deciding whether the bar belongs.
 *
 * It subscribes to progress itself rather than taking it as a prop, which keeps
 * the ten-times-a-second update inside this component instead of re-rendering
 * whichever screen is hosting it.
 *
 * The expand chevron is not decoration. Everything loop-related lives on the
 * full player, and without a visible affordance the bar reads as a status
 * display rather than a door, which leaves the app's whole point undiscoverable.
 */
export function MiniPlayer({ onPress }: MiniPlayerProps) {
  const colors = useThemeColors();
  const { currentTrack, isPlaying, toggle, next } = useAudioPlayer();
  const { position, duration } = useProgress();
  const loopEnabled = useLoopStore((state) => state.enabled);

  if (!currentTrack) return null;

  const ratio = progressRatio(position, duration || currentTrack.duration);

  return (
    <View
      className="bg-surface border-border overflow-hidden border"
      style={{ borderRadius: radii.lg }}
    >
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

      {/*
        The bar and the transport buttons are siblings. React Native Web renders
        a Pressable with `accessibilityRole="button"` as a real `<button>`, and
        nesting one inside another is invalid DOM that React rejects.
      */}
      <View
        className="flex-row items-center"
        style={{ height: MINI_PLAYER_HEIGHT, paddingHorizontal: spacing.sm }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Now playing, ${currentTrack.title} by ${currentTrack.artist}`}
          accessibilityHint="Opens the full player, where the A-B loop controls are"
          onPress={onPress}
          className="flex-1 flex-row items-center"
          style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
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
              {loopEnabled ? 'Looping' : currentTrack.artist}
            </Text>
          </View>

          <ChevronUp size={18} color={colors.textTertiary} />
        </Pressable>

        {/*
          An explicit, labelled way into the loop controls.
          The bar as a whole opens the player, but on a wide screen that is a
          very large target with a very small hint, and looping is the entire
          point of the app. A named control removes the guesswork.
        */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            loopEnabled ? 'A-B loop is on, open loop controls' : 'Open A-B loop controls'
          }
          onPress={onPress}
          style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
          className="ml-1 mr-1"
        >
          <View
            className={`flex-row items-center gap-1 px-2.5 ${
              loopEnabled ? 'bg-accent' : 'bg-surface-elevated border-border border'
            }`}
            style={{ height: 32, borderRadius: radii.pill }}
          >
            <Repeat
              size={13}
              strokeWidth={2.6}
              color={loopEnabled ? colors.accentContrast : colors.accent}
            />
            <Text
              variant="caption"
              style={loopEnabled ? { color: colors.accentContrast } : { color: colors.accent }}
            >
              A-B
            </Text>
          </View>
        </Pressable>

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
  );
}
