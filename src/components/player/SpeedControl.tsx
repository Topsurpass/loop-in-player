import { Pressable, ScrollView, View } from 'react-native';
import { Gauge } from 'lucide-react-native';

import { PLAYBACK_RATE_PRESETS } from '../../stores/usePlaybackStore';
import { radii } from '../../theme/tokens';
import { useThemeColors } from '../../theme/ThemeProvider';
import { Text } from '../ui/Text';

export interface SpeedControlProps {
  rate: number;
  onChange: (rate: number) => void;
}

/**
 * Playback speed chips.
 *
 * Presets rather than a slider: practising means switching between a small set
 * of known speeds and back to 1x, and a slider makes returning to exactly 1x
 * fiddly. Pitch correction is applied by the engine, so 0.5x stays in key.
 */
export function SpeedControl({ rate, onChange }: SpeedControlProps) {
  const colors = useThemeColors();

  return (
    <View>
      <View className="mb-2 flex-row items-center gap-1.5">
        <Gauge size={14} color={colors.textSecondary} />
        <Text variant="caption" className="text-content-secondary">
          PLAYBACK SPEED
        </Text>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 8 }}
      >
        {PLAYBACK_RATE_PRESETS.map((preset) => {
          const active = Math.abs(rate - preset) < 0.001;
          return (
            <Pressable
              key={preset}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`${preset} times speed`}
              onPress={() => onChange(preset)}
              style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
            >
              <View
                className={`items-center justify-center border px-4 ${
                  active ? 'border-primary bg-primary/15' : 'border-border bg-surface-elevated'
                }`}
                style={{ height: 38, borderRadius: radii.pill, minWidth: 58 }}
              >
                <Text variant="mono" className={active ? 'text-primary' : 'text-content-secondary'}>
                  {preset}x
                </Text>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
