import { useCallback } from 'react';
import { View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { clampWorklet } from '../../lib/utils/worklets';

export interface ReorderableListProps<T> {
  data: readonly T[];
  /** Fixed row height. Required, because the shift maths depends on it. */
  itemHeight: number;
  keyExtractor: (item: T, index: number) => string;
  renderItem: (item: T, index: number) => React.ReactNode;
  onReorder: (fromIndex: number, toIndex: number) => void;
}

/**
 * Long-press to drag, drop to reorder.
 *
 * Hand rolled rather than pulled in as a dependency. The only maintained option
 * for this is `react-native-draggable-flatlist`, whose Reanimated 4 support on
 * RN 0.86 is unverified, and the behaviour needed here is about a hundred lines:
 * translate the dragged row, shift the rows it passes, commit an index on
 * release.
 *
 * Not virtualised, by design. It renders every row, which is correct for
 * playlists (tens of tracks) and wrong for the library (thousands), so the
 * library uses a FlatList instead.
 *
 * The whole gesture runs on the UI thread; JS only hears about it once, when
 * the finger lifts.
 */
export function ReorderableList<T>({
  data,
  itemHeight,
  keyExtractor,
  renderItem,
  onReorder,
}: ReorderableListProps<T>) {
  const activeIndex = useSharedValue(-1);
  const translateY = useSharedValue(0);

  const commit = useCallback(
    (from: number, to: number) => {
      if (from !== to) onReorder(from, to);
    },
    [onReorder],
  );

  return (
    <View style={{ height: data.length * itemHeight }}>
      {data.map((item, index) => (
        <ReorderableRow
          key={keyExtractor(item, index)}
          index={index}
          count={data.length}
          itemHeight={itemHeight}
          activeIndex={activeIndex}
          translateY={translateY}
          onCommit={commit}
        >
          {renderItem(item, index)}
        </ReorderableRow>
      ))}
    </View>
  );
}

interface ReorderableRowProps {
  index: number;
  count: number;
  itemHeight: number;
  activeIndex: ReturnType<typeof useSharedValue<number>>;
  translateY: ReturnType<typeof useSharedValue<number>>;
  onCommit: (from: number, to: number) => void;
  children: React.ReactNode;
}

function ReorderableRow({
  index,
  count,
  itemHeight,
  activeIndex,
  translateY,
  onCommit,
  children,
}: ReorderableRowProps) {
  const gesture = Gesture.Pan()
    // A plain pan would fight the parent scroll view; requiring a long press
    // makes the intent to reorder explicit.
    .activateAfterLongPress(220)
    .onStart(() => {
      activeIndex.value = index;
      translateY.value = 0;
    })
    .onUpdate((event) => {
      if (activeIndex.value !== index) return;
      // Clamp so a row cannot be dragged out of the list's bounds.
      translateY.value = clampWorklet(
        event.translationY,
        -index * itemHeight,
        (count - 1 - index) * itemHeight,
      );
    })
    .onEnd(() => {
      if (activeIndex.value !== index) return;
      const target = clampWorklet(index + Math.round(translateY.value / itemHeight), 0, count - 1);
      runOnJS(onCommit)(index, target);
      activeIndex.value = -1;
      // Settle in place; the reordered data arrives as new props.
      translateY.value = withTiming(0, { duration: 140 });
    })
    .onFinalize(() => {
      if (activeIndex.value === index) {
        activeIndex.value = -1;
        translateY.value = withTiming(0, { duration: 140 });
      }
    });

  const animatedStyle = useAnimatedStyle(() => {
    const isActive = activeIndex.value === index;

    if (isActive) {
      return {
        transform: [{ translateY: translateY.value }, { scale: 1.03 }],
        zIndex: 20,
        elevation: 8,
        opacity: 0.96,
      };
    }

    if (activeIndex.value === -1) {
      return { transform: [{ translateY: 0 }, { scale: 1 }], zIndex: 0, elevation: 0, opacity: 1 };
    }

    // Make room: rows the dragged item has passed slide the other way.
    const from = activeIndex.value;
    const to = clampWorklet(from + Math.round(translateY.value / itemHeight), 0, count - 1);

    let shift = 0;
    if (from < index && index <= to) shift = -itemHeight;
    else if (to <= index && index < from) shift = itemHeight;

    return {
      transform: [{ translateY: withSpring(shift, { damping: 22, stiffness: 220 }) }, { scale: 1 }],
      zIndex: 0,
      elevation: 0,
      opacity: 1,
    };
  });

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View
        style={[
          {
            position: 'absolute',
            top: index * itemHeight,
            left: 0,
            right: 0,
            height: itemHeight,
          },
          animatedStyle,
        ]}
      >
        {children}
      </Animated.View>
    </GestureDetector>
  );
}
