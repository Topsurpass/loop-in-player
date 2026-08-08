import type { ReactNode } from 'react';
import { View } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { spacing } from '../../theme/tokens';

export interface ScreenProps {
  children: ReactNode;
  /** Which insets to respect. Screens under the tab bar drop the bottom edge. */
  edges?: readonly Edge[];
  /** Apply the standard horizontal gutter. Off for full-bleed lists. */
  padded?: boolean;
  className?: string;
}

/** Page shell: themed background plus safe area handling in one place. */
export function Screen({
  children,
  edges = ['top'],
  padded = true,
  className = '',
}: ScreenProps) {
  return (
    <SafeAreaView edges={edges} className={`flex-1 bg-background ${className}`}>
      <View className="flex-1" style={padded ? { paddingHorizontal: spacing.gutter } : undefined}>
        {children}
      </View>
    </SafeAreaView>
  );
}
