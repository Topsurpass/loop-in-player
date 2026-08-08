import { ActivityIndicator, Pressable, View, type PressableProps } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

import { MIN_TAP_TARGET, gradients, radii } from '../../theme/tokens';
import { useThemeColors } from '../../theme/ThemeProvider';
import { Text } from './Text';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'md' | 'lg';

export interface ButtonProps extends Omit<PressableProps, 'children' | 'style'> {
  label: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  /** Rendered before the label. Pass a lucide icon. */
  icon?: React.ReactNode;
  fullWidth?: boolean;
  className?: string;
}

const SIZES: Record<ButtonSize, { height: number; paddingHorizontal: number }> = {
  md: { height: MIN_TAP_TARGET, paddingHorizontal: 18 },
  lg: { height: 54, paddingHorizontal: 24 },
};

/**
 * The app's action button.
 *
 * `primary` uses the brand gradient, which is the only place in the UI a
 * gradient is used for a control, so a screen never has two competing primary
 * actions. Every variant is at least the minimum tap target tall.
 */
export function Button({
  label,
  variant = 'primary',
  size = 'md',
  loading = false,
  icon,
  fullWidth = false,
  disabled,
  className = '',
  ...rest
}: ButtonProps) {
  const colors = useThemeColors();
  const metrics = SIZES[size];
  const isDisabled = disabled || loading;

  const surfaceClass =
    variant === 'secondary'
      ? 'bg-surface-elevated border border-border'
      : variant === 'ghost'
        ? 'bg-transparent'
        : variant === 'danger'
          ? 'bg-transparent border border-danger'
          : '';

  const labelClass =
    variant === 'primary'
      ? 'text-white'
      : variant === 'danger'
        ? 'text-danger'
        : variant === 'ghost'
          ? 'text-content-secondary'
          : 'text-content';

  const content = (
    <View className="flex-row items-center justify-center gap-2">
      {loading ? (
        <ActivityIndicator size="small" color={variant === 'primary' ? '#FFFFFF' : colors.primary} />
      ) : (
        icon
      )}
      <Text variant="bodyMedium" className={labelClass}>
        {label}
      </Text>
    </View>
  );

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!isDisabled, busy: loading }}
      disabled={isDisabled}
      className={`${fullWidth ? 'w-full' : ''} ${className}`}
      style={({ pressed }) => ({
        opacity: isDisabled ? 0.45 : pressed ? 0.82 : 1,
        transform: [{ scale: pressed && !isDisabled ? 0.985 : 1 }],
      })}
      {...rest}
    >
      {variant === 'primary' ? (
        <LinearGradient
          colors={[...gradients.brand]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            height: metrics.height,
            paddingHorizontal: metrics.paddingHorizontal,
            borderRadius: radii.pill,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {content}
        </LinearGradient>
      ) : (
        <View
          className={`items-center justify-center ${surfaceClass}`}
          style={{
            height: metrics.height,
            paddingHorizontal: metrics.paddingHorizontal,
            borderRadius: radii.pill,
          }}
        >
          {content}
        </View>
      )}
    </Pressable>
  );
}
