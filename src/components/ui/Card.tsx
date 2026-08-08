import type { ReactNode } from 'react';
import { Platform, View, type ViewProps } from 'react-native';

import { radii } from '../../theme/tokens';

export interface CardProps extends ViewProps {
  children: ReactNode;
  /** Lift the card off the background with a border and a soft shadow. */
  elevated?: boolean;
  className?: string;
}

/**
 * Surface container.
 *
 * The glassmorphism-lite look comes from a translucent-feeling surface colour
 * plus a hairline border, rather than an actual blur view: a real blur costs a
 * render pass per card and would show up immediately in a scrolling list.
 */
export function Card({ children, elevated = false, className = '', style, ...rest }: CardProps) {
  return (
    <View
      className={`bg-surface border border-border ${className}`}
      style={[
        { borderRadius: radii.card },
        elevated
          ? Platform.select({
              ios: {
                shadowColor: '#000',
                shadowOpacity: 0.35,
                shadowRadius: 18,
                shadowOffset: { width: 0, height: 8 },
              },
              android: { elevation: 6 },
              default: {},
            })
          : null,
        style,
      ]}
      {...rest}
    >
      {children}
    </View>
  );
}
