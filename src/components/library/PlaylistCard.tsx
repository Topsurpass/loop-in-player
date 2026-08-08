import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { ListMusic } from 'lucide-react-native';

import { radii } from '../../theme/tokens';
import { gradientForTrack } from '../../lib/utils/artwork';
import { Text } from '../ui/Text';

export interface PlaylistCardProps {
  id: string;
  name: string;
  trackCount: number;
  onPress: () => void;
  onLongPress?: () => void;
  /** Overrides the derived gradient. Used by the special Saved Loops card. */
  icon?: ReactNode;
  gradient?: readonly [string, string];
  subtitle?: string;
}

/** Square tile for a playlist, sized for a two-column grid. */
export function PlaylistCard({
  id,
  name,
  trackCount,
  onPress,
  onLongPress,
  icon,
  gradient,
  subtitle,
}: PlaylistCardProps) {
  const colors = gradient ?? gradientForTrack(id);
  const countLabel = `${trackCount} ${trackCount === 1 ? 'track' : 'tracks'}`;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${subtitle ?? countLabel}`}
      accessibilityHint="Opens this playlist"
      onPress={onPress}
      onLongPress={onLongPress}
      className="flex-1"
      style={({ pressed }) => ({ opacity: pressed ? 0.78 : 1 })}
    >
      <LinearGradient
        colors={[colors[0], colors[1]]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ aspectRatio: 1, borderRadius: radii.card, padding: 14, justifyContent: 'space-between' }}
      >
        <View className="self-start rounded-full bg-black/25 p-2">
          {icon ?? <ListMusic size={17} color="#FFFFFF" />}
        </View>

        <View>
          <Text variant="bodyMedium" numberOfLines={2} className="text-white">
            {name}
          </Text>
          <Text variant="caption" className="mt-1 text-white/75">
            {subtitle ?? countLabel}
          </Text>
        </View>
      </LinearGradient>
    </Pressable>
  );
}
