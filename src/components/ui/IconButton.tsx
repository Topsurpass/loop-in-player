import type { ReactNode } from 'react';
import { Pressable, View, type PressableProps } from 'react-native';

import { MIN_TAP_TARGET, radii } from '../../theme/tokens';

export interface IconButtonProps extends Omit<PressableProps, 'children' | 'style'> {
  children: ReactNode;
  /** Screen reader label. Required, because an icon alone says nothing. */
  accessibilityLabel: string;
  size?: number;
  /** Show a filled surface behind the icon. */
  surface?: 'none' | 'muted' | 'accent';
  active?: boolean;
  className?: string;
}

/**
 * Square tap target wrapping a single icon.
 *
 * Never smaller than the minimum tap target regardless of the icon's size: the
 * loop nudge buttons draw a 16px chevron but still take a 44px touch.
 */
export function IconButton({
  children,
  accessibilityLabel,
  size = MIN_TAP_TARGET,
  surface = 'none',
  active = false,
  disabled,
  className = '',
  ...rest
}: IconButtonProps) {
  const target = Math.max(size, MIN_TAP_TARGET);
  const surfaceClass =
    surface === 'muted'
      ? 'bg-surface-elevated'
      : surface === 'accent'
        ? active
          ? 'bg-primary'
          : 'bg-surface-elevated'
        : '';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: !!disabled, selected: active }}
      hitSlop={8}
      disabled={disabled}
      className={className}
      style={({ pressed }) => ({
        opacity: disabled ? 0.4 : pressed ? 0.65 : 1,
        transform: [{ scale: pressed && !disabled ? 0.92 : 1 }],
      })}
      {...rest}
    >
      <View
        className={`items-center justify-center ${surfaceClass}`}
        style={{ width: target, height: target, borderRadius: radii.pill }}
      >
        {children}
      </View>
    </Pressable>
  );
}
