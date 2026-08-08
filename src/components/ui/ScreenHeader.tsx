import type { ReactNode } from 'react';
import { View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { ChevronLeft } from 'lucide-react-native';

import { useThemeColors } from '../../theme/ThemeProvider';
import { IconButton } from './IconButton';
import { Text } from './Text';

export interface ScreenHeaderProps {
  title: string;
  subtitle?: string;
  /** Buttons rendered on the right. */
  actions?: ReactNode;
  onBack?: () => void;
}

/** Back button, title, and optional actions. Used by every pushed screen. */
export function ScreenHeader({ title, subtitle, actions, onBack }: ScreenHeaderProps) {
  const navigation = useNavigation();
  const colors = useThemeColors();

  return (
    <View className="mb-4 flex-row items-center">
      <IconButton
        accessibilityLabel="Go back"
        onPress={onBack ?? (() => navigation.goBack())}
        className="-ml-2"
      >
        <ChevronLeft size={24} color={colors.textPrimary} />
      </IconButton>

      <View className="ml-1 flex-1">
        <Text variant="title" numberOfLines={1} accessibilityRole="header" className="text-content">
          {title}
        </Text>
        {subtitle ? (
          <Text variant="small" numberOfLines={1} className="text-content-secondary mt-0.5">
            {subtitle}
          </Text>
        ) : null}
      </View>

      {actions}
    </View>
  );
}
