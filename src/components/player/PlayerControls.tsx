import { View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import {
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
} from 'lucide-react-native';

import type { RepeatMode } from '../../types';
import { gradients, radii } from '../../theme/tokens';
import { useThemeColors } from '../../theme/ThemeProvider';
import { IconButton } from '../ui/IconButton';

export interface PlayerControlsProps {
  isPlaying: boolean;
  isBuffering: boolean;
  shuffle: boolean;
  repeatMode: RepeatMode;
  onToggle: () => void;
  onNext: () => void;
  onPrevious: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
}

const REPEAT_LABELS: Record<RepeatMode, string> = {
  off: 'Repeat off',
  queue: 'Repeat queue',
  track: 'Repeat this track',
};

/** The standard transport row: shuffle, previous, play/pause, next, repeat. */
export function PlayerControls({
  isPlaying,
  isBuffering,
  shuffle,
  repeatMode,
  onToggle,
  onNext,
  onPrevious,
  onToggleShuffle,
  onCycleRepeat,
}: PlayerControlsProps) {
  const colors = useThemeColors();
  const RepeatIcon = repeatMode === 'track' ? Repeat1 : Repeat;

  return (
    <View className="flex-row items-center justify-between">
      <IconButton
        accessibilityLabel={shuffle ? 'Shuffle on' : 'Shuffle off'}
        active={shuffle}
        onPress={onToggleShuffle}
      >
        <Shuffle size={20} color={shuffle ? colors.accent : colors.textSecondary} strokeWidth={2.2} />
      </IconButton>

      <IconButton accessibilityLabel="Previous track" size={52} onPress={onPrevious}>
        <SkipBack size={26} color={colors.textPrimary} fill={colors.textPrimary} />
      </IconButton>

      <IconButton
        accessibilityLabel={isPlaying ? 'Pause' : 'Play'}
        size={72}
        onPress={onToggle}
        disabled={isBuffering}
      >
        <LinearGradient
          colors={[...gradients.brand]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            width: 72,
            height: 72,
            borderRadius: radii.pill,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {isPlaying ? (
            <Pause size={30} color="#FFFFFF" fill="#FFFFFF" />
          ) : (
            // Nudged right so the triangle looks optically centred in the circle.
            <Play size={30} color="#FFFFFF" fill="#FFFFFF" style={{ marginLeft: 3 }} />
          )}
        </LinearGradient>
      </IconButton>

      <IconButton accessibilityLabel="Next track" size={52} onPress={onNext}>
        <SkipForward size={26} color={colors.textPrimary} fill={colors.textPrimary} />
      </IconButton>

      <IconButton
        accessibilityLabel={REPEAT_LABELS[repeatMode]}
        active={repeatMode !== 'off'}
        onPress={onCycleRepeat}
      >
        <RepeatIcon
          size={20}
          color={repeatMode === 'off' ? colors.textSecondary : colors.accent}
          strokeWidth={2.2}
        />
      </IconButton>
    </View>
  );
}
