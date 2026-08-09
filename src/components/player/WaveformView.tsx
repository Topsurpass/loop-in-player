import { useCallback, useMemo, useState } from 'react';
import { View } from 'react-native';
import { Canvas, Group, Path, Skia, rect, rrect } from '@shopify/react-native-skia';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';

import type { LoopMarker, LoopRegion } from '../../types';
import { MIN_LOOP_DURATION_SECONDS } from '../../services/loop-engine';
import { clamp } from '../../lib/utils/math';
import { secondsFromX } from '../../lib/utils/worklets';
import { isSkiaReady } from '../../lib/skia/prepareSkia';
import { radii } from '../../theme/tokens';
import { useThemeColors } from '../../theme/ThemeProvider';

export interface WaveformViewProps {
  peaks: number[];
  position: number;
  duration: number;
  region: LoopRegion | null;
  height?: number;
  onSeek: (seconds: number) => void;
  /** Fired once, when a marker drag finishes. */
  onChangeRegion: (region: LoopRegion) => void;
}

/** Width of a marker's invisible touch strip. Comfortably past the 44px minimum. */
const MARKER_TOUCH_WIDTH = 48;
const BAR_GAP = 2;

/**
 * The scrubbable waveform with draggable A and B markers.
 *
 * Bars are drawn once into a single Skia path and then recoloured by clipping:
 * the played portion and the loop region are the same geometry redrawn inside a
 * clip rect. That keeps a progress tick to three cheap draw calls rather than
 * rebuilding ninety-six rounded rects ten times a second.
 *
 * Marker drags are animated entirely on the UI thread and only report back to
 * JS when the finger lifts. Calling into the store on every frame of a drag
 * would re-render the player at 60fps to move one line four pixels.
 */
export function WaveformView({
  peaks,
  position,
  duration,
  region,
  height = 96,
  onSeek,
  onChangeRegion,
}: WaveformViewProps) {
  const colors = useThemeColors();
  const [width, setWidth] = useState(0);

  const secondsToX = useCallback(
    (seconds: number) => (duration > 0 ? clamp(seconds / duration, 0, 1) * width : 0),
    [duration, width],
  );

  const xToSeconds = useCallback(
    (x: number) => (width > 0 ? clamp(x / width, 0, 1) * duration : 0),
    [duration, width],
  );

  // Geometry only changes when the track or the layout does.
  // Built through PathBuilder rather than mutating an SkPath: SkPath.addRRect()
  // is deprecated in Skia 2.x.
  const barsPath = useMemo(() => {
    const builder = Skia.PathBuilder.Make();
    if (width <= 0 || peaks.length === 0) return builder.build();

    const barWidth = Math.max(2, (width - BAR_GAP * (peaks.length - 1)) / peaks.length);
    const radius = barWidth / 2;

    peaks.forEach((peak, index) => {
      const x = index * (barWidth + BAR_GAP);
      const barHeight = Math.max(barWidth, peak * height);
      const y = (height - barHeight) / 2;
      builder.addRRect(rrect(rect(x, y, barWidth, barHeight), radius, radius));
    });

    return builder.build();
  }, [peaks, width, height]);

  const playheadX = secondsToX(position);
  const regionStartX = region ? secondsToX(region.start) : 0;
  const regionEndX = region ? secondsToX(region.end) : 0;
  const hasRegion = region != null && regionEndX > regionStartX;

  // Tint behind the bars marking the loop region.
  const regionPath = useMemo(
    () =>
      hasRegion
        ? Skia.Path.RRect(
            rrect(rect(regionStartX, 0, regionEndX - regionStartX, height), radii.sm, radii.sm),
          )
        : null,
    [hasRegion, regionStartX, regionEndX, height],
  );

  // Always true on native. False in a browser where CanvasKit could not load,
  // in which case the waveform degrades to plain views rather than throwing and
  // taking the player screen down with it.
  const canDrawWithSkia = isSkiaReady();

  // `secondsFromX` is a worklet. The `xToSeconds` callback above cannot be used
  // here: a useCallback closure lives on the JS runtime, and calling one from a
  // gesture handler throws "Tried to synchronously call a Remote Function".
  const seekGesture = useMemo(
    () =>
      Gesture.Pan()
        .minDistance(0)
        .onBegin((event) => runOnJS(onSeek)(secondsFromX(event.x, width, duration)))
        .onUpdate((event) => runOnJS(onSeek)(secondsFromX(event.x, width, duration))),
    [onSeek, width, duration],
  );

  return (
    <View
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={{ height }}
      accessibilityRole="adjustable"
      accessibilityLabel="Waveform scrubber"
      accessibilityHint="Drag to move through the track"
    >
      <GestureDetector gesture={seekGesture}>
        <View style={{ height }}>
          {canDrawWithSkia ? (
            <Canvas style={{ width: '100%', height }}>
              {/* Region tint sits behind the bars so it reads as a highlighted band. */}
              {regionPath ? <Path path={regionPath} color={colors.accent} opacity={0.12} /> : null}

              <Path path={barsPath} color={colors.borderStrong} />

              <Group clip={rect(0, 0, Math.max(0, playheadX), height)}>
                <Path path={barsPath} color={colors.primary} />
              </Group>

              {/* Region drawn last so it wins over the played colour inside the loop. */}
              {hasRegion ? (
                <Group clip={rect(regionStartX, 0, regionEndX - regionStartX, height)}>
                  <Path path={barsPath} color={colors.accent} />
                </Group>
              ) : null}
            </Canvas>
          ) : (
            <FallbackBars
              peaks={peaks}
              height={height}
              width={width}
              playheadX={playheadX}
              regionStartX={regionStartX}
              regionEndX={regionEndX}
            />
          )}
        </View>
      </GestureDetector>

      {region && width > 0 ? (
        <>
          <MarkerHandle
            marker="start"
            x={regionStartX}
            height={height}
            color={colors.accent}
            label="Loop start marker A"
            onCommit={(deltaX) => {
              const nextStart = clamp(
                xToSeconds(regionStartX + deltaX),
                0,
                region.end - MIN_LOOP_DURATION_SECONDS,
              );
              onChangeRegion({ start: nextStart, end: region.end });
            }}
          />
          <MarkerHandle
            marker="end"
            x={regionEndX}
            height={height}
            color={colors.accent}
            label="Loop end marker B"
            onCommit={(deltaX) => {
              const nextEnd = clamp(
                xToSeconds(regionEndX + deltaX),
                region.start + MIN_LOOP_DURATION_SECONDS,
                duration,
              );
              onChangeRegion({ start: region.start, end: nextEnd });
            }}
          />
        </>
      ) : null}

      {/* Playhead. Non-interactive; the canvas underneath handles seeking. */}
      <View
        style={{
          pointerEvents: 'none',
          position: 'absolute',
          left: clamp(playheadX - 1, 0, Math.max(0, width - 2)),
          top: -4,
          width: 2,
          height: height + 8,
          borderRadius: 1,
          backgroundColor: colors.textPrimary,
          opacity: 0.9,
        }}
      />
    </View>
  );
}

/**
 * Plain-view waveform, used when Skia is unavailable.
 *
 * Renders the same peaks as coloured `View`s. Costlier per bar than one Skia
 * path, which is exactly why it is the fallback and not the default, but at
 * ninety-six bars it is perfectly fine and it keeps the loop markers usable.
 */
function FallbackBars({
  peaks,
  height,
  width,
  playheadX,
  regionStartX,
  regionEndX,
}: {
  peaks: number[];
  height: number;
  width: number;
  playheadX: number;
  regionStartX: number;
  regionEndX: number;
}) {
  const colors = useThemeColors();
  if (width <= 0 || peaks.length === 0) return <View style={{ height }} />;

  const barWidth = Math.max(2, (width - BAR_GAP * (peaks.length - 1)) / peaks.length);
  const hasRegion = regionEndX > regionStartX;

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', height, gap: BAR_GAP }}>
      {peaks.map((peak, index) => {
        const x = index * (barWidth + BAR_GAP);
        const inRegion = hasRegion && x >= regionStartX && x <= regionEndX;
        const played = x <= playheadX;

        return (
          <View
            key={index}
            style={{
              width: barWidth,
              height: Math.max(barWidth, peak * height),
              borderRadius: barWidth / 2,
              backgroundColor: inRegion
                ? colors.accent
                : played
                  ? colors.primary
                  : colors.borderStrong,
            }}
          />
        );
      })}
    </View>
  );
}

interface MarkerHandleProps {
  marker: LoopMarker;
  x: number;
  height: number;
  color: string;
  label: string;
  /** Receives the horizontal distance dragged, in pixels. */
  onCommit: (deltaX: number) => void;
}

/**
 * A draggable loop boundary.
 *
 * The visible line is thin, the touch strip is 48px, and the label pill sits on
 * the inside of the region so the two markers never overlap their own handles
 * when the loop is short.
 */
function MarkerHandle({ marker, x, height, color, label, onCommit }: MarkerHandleProps) {
  const translateX = useSharedValue(0);

  const gesture = useMemo(
    () =>
      Gesture.Pan()
        .onUpdate((event) => {
          translateX.value = event.translationX;
        })
        .onEnd((event) => {
          runOnJS(onCommit)(event.translationX);
          // Snap back to zero: the committed value arrives as a new `x` prop.
          translateX.value = 0;
        }),
    [onCommit, translateX],
  );

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityHint="Drag to move this loop point"
        style={[
          {
            position: 'absolute',
            left: x - MARKER_TOUCH_WIDTH / 2,
            top: -10,
            width: MARKER_TOUCH_WIDTH,
            height: height + 20,
            alignItems: 'center',
            justifyContent: 'flex-start',
          },
          animatedStyle,
        ]}
      >
        <View
          style={{
            width: 20,
            height: 20,
            borderRadius: radii.pill,
            backgroundColor: color,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: '#0B0E14' }} />
        </View>
        <View
          style={{
            width: 2,
            flex: 1,
            backgroundColor: color,
            // Nudge the line to the region's inner edge so the two markers of a
            // short loop stay visually distinct.
            transform: [{ translateX: marker === 'start' ? 1 : -1 }],
          }}
        />
      </Animated.View>
    </GestureDetector>
  );
}
