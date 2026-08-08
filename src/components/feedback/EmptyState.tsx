import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Button } from '../ui/Button';
import { Text } from '../ui/Text';

export interface EmptyStateProps {
  /** An illustration or a large lucide icon. */
  illustration: ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
}

/**
 * The friendly nothing-here state.
 *
 * Always says what happened, why, and what the user can do next. An empty state
 * without an action is a dead end, so `actionLabel` is offered everywhere it
 * makes sense.
 */
export function EmptyState({
  illustration,
  title,
  description,
  actionLabel,
  onAction,
  secondaryActionLabel,
  onSecondaryAction,
}: EmptyStateProps) {
  return (
    <View className="flex-1 items-center justify-center px-6 py-12" accessibilityRole="summary">
      <View className="mb-6 opacity-90">{illustration}</View>

      <Text variant="title" className="text-content mb-2 text-center">
        {title}
      </Text>
      <Text variant="body" className="text-content-secondary mb-7 text-center">
        {description}
      </Text>

      {actionLabel && onAction ? (
        <Button label={actionLabel} onPress={onAction} />
      ) : null}

      {secondaryActionLabel && onSecondaryAction ? (
        <Button
          label={secondaryActionLabel}
          variant="ghost"
          onPress={onSecondaryAction}
          className="mt-2"
        />
      ) : null}
    </View>
  );
}
