import { useCallback, useMemo, useState } from 'react';
import { View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

import type { LoopRegion } from '../../types';
import { clamp } from '../../lib/utils/math';
import { clampWorklet, secondsFromX } from '../../lib/utils/worklets';
import { formatDuration } from '../../lib/utils/time';
import { radii } from '../../theme/tokens';
import { useThemeColors } from '../../theme/ThemeProvider';
import { Text } from '../ui/Text';

export interface ScrubberProps {
  position: number;
  duration: number;
  onSeek: (seconds: number) => void;
  /** Draws the A-B region as a teal band inside the track. */
  region?: LoopRegion | null;
  showTimes?: boolean;
}

const TRACK_HEIGHT = 4;
const THUMB_SIZE = 14;

/**
 * Linear progress bar with scrubbing.
 *
 * Drag state is local to this component so a scrub re-renders the bar and its
 * two timecodes, not the whole player screen. The thumb itself moves on the UI
 * thread, so it tracks the finger even while JS is busy.
 */
export function Scrubber({ position, duration, onSeek, region, showTimes = true }: ScrubberProps) {
  const colors = useThemeColors();
  const [width, setWidth] = useState(0);
  const [scrubSeconds, setScrubSeconds] = useState<number | null>(null);

  const dragX = useSharedValue(0);
  const isDragging = useSharedValue(false);

  // While dragging, the displayed position follows the finger rather than the
  // engine, which is still reporting the pre-seek position.
  const displayed = scrubSeconds ?? position;
  const ratio = duration > 0 ? clamp(displayed / duration, 0, 1) : 0;

  const commit = useCallback(
    (seconds: number) => {
      setScrubSeconds(null);
      onSeek(seconds);
    },
    [onSeek],
  );

  // Everything inside these callbacks runs on the UI runtime, so only worklets
  // may be called: `clamp` from lib/utils/math is a remote function there.
  const gesture = useMemo(
    () =>
      Gesture.Pan()
        .minDistance(0)
        .onBegin((event) => {
          isDragging.value = true;
          dragX.value = event.x;
          runOnJS(setScrubSeconds)(secondsFromX(event.x, width, duration));
        })
        .onUpdate((event) => {
          dragX.value = clampWorklet(event.x, 0, width);
          runOnJS(setScrubSeconds)(secondsFromX(event.x, width, duration));
        })
        .onEnd((event) => {
          isDragging.value = false;
          runOnJS(commit)(secondsFromX(event.x, width, duration));
        }),
    [commit, dragX, duration, isDragging, width],
  );

  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{ scale: isDragging.value ? 1.35 : 1 }],
  }));

  const regionLeft = region && duration > 0 ? clamp(region.start / duration, 0, 1) * width : 0;
  const regionWidth =
    region && duration > 0 ? clamp((region.end - region.start) / duration, 0, 1) * width : 0;

  return (
    <View>
      <GestureDetector gesture={gesture}>
        <View
          onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
          accessibilityRole="adjustable"
          accessibilityLabel="Playback position"
          accessibilityValue={{
            min: 0,
            max: Math.max(1, Math.floor(duration)),
            now: Math.floor(displayed),
            text: `${formatDuration(displayed)} of ${formatDuration(duration)}`,
          }}
          // Generous vertical padding turns a 4px bar into a comfortable target.
          style={{ paddingVertical: 14, justifyContent: 'center' }}
        >
          <View
            className="bg-surface-elevated w-full"
            style={{ height: TRACK_HEIGHT, borderRadius: radii.pill }}
          />

          {region && regionWidth > 0 ? (
            <View
              style={{
                pointerEvents: 'none',
                position: 'absolute',
                left: regionLeft,
                width: regionWidth,
                height: TRACK_HEIGHT,
                borderRadius: radii.pill,
                backgroundColor: colors.accent,
                opacity: 0.35,
              }}
            />
          ) : null}

          <View
            style={{
              pointerEvents: 'none',
              position: 'absolute',
              width: ratio * width,
              height: TRACK_HEIGHT,
              borderRadius: radii.pill,
              backgroundColor: colors.primary,
            }}
          />

          <Animated.View
            style={[
              {
                pointerEvents: 'none',
                position: 'absolute',
                left: clamp(ratio * width - THUMB_SIZE / 2, 0, Math.max(0, width - THUMB_SIZE)),
                width: THUMB_SIZE,
                height: THUMB_SIZE,
                borderRadius: radii.pill,
                backgroundColor: colors.textPrimary,
              },
              thumbStyle,
            ]}
          />
        </View>
      </GestureDetector>

      {showTimes ? (
        <View className="-mt-1 flex-row justify-between">
          <Text variant="mono" className="text-content-secondary">
            {formatDuration(displayed)}
          </Text>
          <Text variant="mono" className="text-content-tertiary">
            {formatDuration(duration)}
          </Text>
        </View>
      ) : null}
    </View>
  );
}
