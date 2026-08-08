import { Pressable, View } from 'react-native';
import { ChevronRight } from 'lucide-react-native';

import { useThemeColors } from '../../theme/ThemeProvider';
import { Text } from '../ui/Text';

export interface SectionHeaderProps {
  title: string;
  /** Optional right-hand affordance, for example "See all". */
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}

export function SectionHeader({ title, actionLabel, onAction, className = '' }: SectionHeaderProps) {
  const colors = useThemeColors();

  return (
    <View className={`flex-row items-center justify-between ${className}`}>
      <Text variant="subtitle" accessibilityRole="header" className="text-content">
        {title}
      </Text>

      {actionLabel && onAction ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${actionLabel}, ${title}`}
          onPress={onAction}
          hitSlop={10}
          className="flex-row items-center gap-0.5"
          style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
        >
          <Text variant="small" className="text-primary">
            {actionLabel}
          </Text>
          <ChevronRight size={15} color={colors.primary} />
        </Pressable>
      ) : null}
    </View>
  );
}
