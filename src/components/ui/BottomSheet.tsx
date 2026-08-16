import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { radii, spacing } from '../../theme/tokens';
import { useThemeColors } from '../../theme/ThemeProvider';
import { Text } from './Text';

export interface BottomSheetProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  /** Cap the content height so a long list scrolls instead of filling the screen. */
  maxHeight?: number;
  /**
   * Set `false` when the content scrolls itself, which means a `FlatList` or any
   * other virtualized list.
   *
   * The default wraps children in a `ScrollView`, which is right for a handful
   * of options and wrong for a list. A `VirtualizedList` inside a `ScrollView`
   * is handed unbounded height, so it stops virtualizing and renders badly or
   * not at all. Two nested vertical `ScrollView`s misbehave for the same reason.
   */
  scrollable?: boolean;
}

/**
 * Modal sheet used for every secondary choice: sort, add to playlist, sleep
 * timer, playlist naming.
 *
 * Built on the platform Modal rather than a gesture-driven sheet library. This
 * app needs one sheet behaviour, and the platform one already handles the back
 * button, focus, and the screen reader correctly.
 */
export function BottomSheet({
  visible,
  onClose,
  title,
  children,
  maxHeight = 460,
  scrollable = true,
}: BottomSheetProps) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Close"
        onPress={onClose}
        style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: 'flex-end' }}
      >
        {/* Swallow presses inside the sheet so tapping content does not dismiss it. */}
        <Pressable
          onPress={(event) => event.stopPropagation()}
          style={{
            backgroundColor: colors.surface,
            borderTopLeftRadius: radii.sheet,
            borderTopRightRadius: radii.sheet,
            borderTopWidth: 1,
            borderColor: colors.border,
            paddingBottom: insets.bottom + spacing.lg,
          }}
        >
          <View className="items-center pb-3 pt-3">
            <View
              className="bg-border-strong"
              style={{ width: 38, height: 4, borderRadius: radii.pill }}
            />
          </View>

          <Text
            variant="subtitle"
            accessibilityRole="header"
            className="text-content px-5 pb-3"
          >
            {title}
          </Text>

          {scrollable ? (
            <ScrollView style={{ maxHeight }} contentContainerStyle={{ paddingHorizontal: spacing.gutter }}>
              {children}
            </ScrollView>
          ) : (
            // Capped but not scrolled here. The child sizes itself up to the cap
            // and does its own scrolling, which is what keeps a FlatList
            // virtualizing.
            <View style={{ maxHeight, paddingHorizontal: spacing.gutter }}>{children}</View>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export interface SheetOptionProps {
  label: string;
  description?: string;
  selected?: boolean;
  destructive?: boolean;
  icon?: ReactNode;
  onPress: () => void;
}

/** One tappable row inside a sheet. */
export function SheetOption({
  label,
  description,
  selected = false,
  destructive = false,
  icon,
  onPress,
}: SheetOptionProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      onPress={onPress}
      className="flex-row items-center gap-3 py-3.5"
      style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
    >
      {icon}
      <View className="flex-1">
        <Text
          variant="bodyMedium"
          className={destructive ? 'text-danger' : selected ? 'text-primary' : 'text-content'}
        >
          {label}
        </Text>
        {description ? (
          <Text variant="small" className="text-content-tertiary mt-0.5">
            {description}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}
