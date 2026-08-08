import type { ReactNode } from 'react';
import { View, useWindowDimensions } from 'react-native';

import { spacing } from '../../theme/tokens';
import { Text } from '../ui/Text';

export interface OnboardingSlideProps {
  illustration: ReactNode;
  title: string;
  description: string;
}

/** One page of the intro pager. Sized to the viewport so paging snaps cleanly. */
export function OnboardingSlide({ illustration, title, description }: OnboardingSlideProps) {
  const { width } = useWindowDimensions();

  return (
    <View
      style={{ width, paddingHorizontal: spacing.xxl }}
      className="flex-1 items-center justify-center"
      accessible
      accessibilityLabel={`${title}. ${description}`}
    >
      <View className="mb-10">{illustration}</View>

      <Text variant="heading" className="text-content mb-3 text-center">
        {title}
      </Text>
      <Text variant="body" className="text-content-secondary text-center">
        {description}
      </Text>
    </View>
  );
}

export interface PaginationDotsProps {
  count: number;
  activeIndex: number;
}

/** Animated pagination: the active dot stretches into a pill. */
export function PaginationDots({ count, activeIndex }: PaginationDotsProps) {
  return (
    <View
      className="flex-row items-center justify-center gap-2"
      accessibilityRole="progressbar"
      accessibilityLabel={`Page ${activeIndex + 1} of ${count}`}
    >
      {Array.from({ length: count }).map((_, index) => {
        const active = index === activeIndex;
        return (
          <View
            key={index}
            className={active ? 'bg-primary' : 'bg-surface-elevated'}
            style={{ width: active ? 22 : 7, height: 7, borderRadius: 4 }}
          />
        );
      })}
    </View>
  );
}
