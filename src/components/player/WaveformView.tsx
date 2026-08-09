import { memo, useCallback, useMemo, useState } from 'react';
import { View } from 'react-native';
import { Canvas, Group, Path, Skia, rect, rrect, type SkPath } from '@shopify/react-native-skia';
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
 * clip rect, rather than ninety-six rounded rects rebuilt per frame.
 *
 * Three separate things keep this off the critical path while audio plays:
 *
 * - The Skia layer is memoised (`WaveformCanvas`) and its played-portion clip is
 *   snapped to whole bars, so it repaints when the playhead crosses a bar
 *   instead of ten times a second.
 * - The playhead is a plain view outside the canvas, so it still moves on every
 *   tick without dragging a repaint along with it.
 * - Marker and scrub drags run entirely on the UI thread and report back to JS
 *   only when the finger lifts. Seeking per frame issued sixty exact seeks a
 *   second and stalled the decoder.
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
  /** Finger position while scrubbing. Null when not dragging. */
  const [scrubSeconds, setScrubSeconds] = useState<number | null>(null);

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

  // While dragging, follow the finger rather than the engine, which is still
  // reporting the pre-seek position.
  const playheadX = secondsToX(scrubSeconds ?? position);
  const regionStartX = region ? secondsToX(region.start) : 0;
  const regionEndX = region ? secondsToX(region.end) : 0;
  const hasRegion = region != null && regionEndX > regionStartX;


  /**
   * Played-portion clip, snapped to whole bars.
   *
   * The canvas used to repaint on every progress tick, ten times a second, and
   * each repaint redraws ninety-six rounded rectangles three times over. That
   * alone took the player screen from 60fps to about 4fps while playing, which
   * is what made the app feel frozen while a loop ran.
   *
   * Snapping to bar boundaries costs nothing visually, because the bars are
   * already the resolution of the drawing: a clip halfway through a bar looks
   * identical to one at its edge. It changes only when the playhead crosses a
   * bar, which for a three minute track is roughly once every two seconds
   * rather than ten times a second. The playhead line itself is a plain view
   * outside the canvas, so it still moves smoothly on every tick.
   */
  const playedWidth = useMemo(() => {
    const barCount = peaks.length;
    if (width <= 0 || barCount === 0 || duration <= 0) return 0;

    const barWidth = Math.max(2, (width - BAR_GAP * (barCount - 1)) / barCount);
    const played = clamp((scrubSeconds ?? position) / duration, 0, 1);
    const bars = Math.round(played * barCount);
    return bars <= 0 ? 0 : bars * (barWidth + BAR_GAP) - BAR_GAP;
  }, [peaks.length, width, duration, scrubSeconds, position]);

  // Always true on native. False in a browser where CanvasKit could not load,
  // in which case the waveform degrades to plain views rather than throwing and
  // taking the player screen down with it.
  const canDrawWithSkia = isSkiaReady();

  const commitSeek = useCallback(
    (seconds: number) => {
      setScrubSeconds(null);
      onSeek(seconds);
    },
    [onSeek],
  );

  /**
   * Scrub locally, seek once on release.
   *
   * Seeking on every pan frame issued sixty exact seeks a second, and an exact
   * seek forces the decoder to re-sync. That saturated the audio pipeline and
   * froze the app mid-drag. The playhead still tracks the finger, because the
   * preview position is what gets drawn.
   *
   * `secondsFromX` is a worklet. The `xToSeconds` callback above cannot be used
   * here: a useCallback closure lives on the JS runtime, and calling one from a
   * gesture handler throws "Tried to synchronously call a Remote Function".
   */
  const seekGesture = useMemo(
    () =>
      Gesture.Pan()
        .minDistance(0)
        .onBegin((event) => runOnJS(setScrubSeconds)(secondsFromX(event.x, width, duration)))
        .onUpdate((event) => runOnJS(setScrubSeconds)(secondsFromX(event.x, width, duration)))
        .onEnd((event) => runOnJS(commitSeek)(secondsFromX(event.x, width, duration)))
        // Covers a cancelled gesture, which never reaches onEnd.
        .onFinalize(() => runOnJS(setScrubSeconds)(null)),
    [commitSeek, width, duration],
  );

  /*
   * Marker commit handlers are memoised so the pan gestures below are not
   * rebuilt on every progress tick. An inline arrow here gave each marker a new
   * `onCommit` ten times a second, which rebuilt its `Gesture.Pan()` and made
   * the gesture handler re-register that often while audio played.
   */
  const commitStart = useCallback(
    (deltaX: number) => {
      if (!region) return;
      const nextStart = clamp(
        xToSeconds(regionStartX + deltaX),
        0,
        region.end - MIN_LOOP_DURATION_SECONDS,
      );
      onChangeRegion({ start: nextStart, end: region.end });
    },
    [region, regionStartX, xToSeconds, onChangeRegion],
  );

  const commitEnd = useCallback(
    (deltaX: number) => {
      if (!region) return;
      const nextEnd = clamp(
        xToSeconds(regionEndX + deltaX),
        region.start + MIN_LOOP_DURATION_SECONDS,
        duration,
      );
      onChangeRegion({ start: region.start, end: nextEnd });
    },
    [region, regionEndX, duration, xToSeconds, onChangeRegion],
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
          {/*
            The loop region tint is a plain view, not a Skia path. It is a solid
            rounded rectangle, so Skia buys nothing, and drawing it through
            CanvasKit killed the renderer process outright on web with no
            JavaScript error to trace. Cheapest primitive that does the job.
          */}
          {hasRegion ? (
            <View
              style={{
                pointerEvents: 'none',
                position: 'absolute',
                left: regionStartX,
                top: 0,
                width: regionEndX - regionStartX,
                height,
                borderRadius: radii.sm,
                backgroundColor: colors.accent,
                opacity: 0.12,
              }}
            />
          ) : null}

          {canDrawWithSkia ? (
            <WaveformCanvas
              barsPath={barsPath}
              height={height}
              playedWidth={playedWidth}
              regionStartX={regionStartX}
              regionEndX={regionEndX}
              hasRegion={hasRegion}
              baseColor={colors.borderStrong}
              playedColor={colors.primary}
              regionColor={colors.accent}
            />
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
            onCommit={commitStart}
          />
          <MarkerHandle
            marker="end"
            x={regionEndX}
            height={height}
            color={colors.accent}
            label="Loop end marker B"
            onCommit={commitEnd}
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

interface WaveformCanvasProps {
  barsPath: SkPath;
  height: number;
  /** Width of the played-colour clip, already snapped to a bar boundary. */
  playedWidth: number;
  regionStartX: number;
  regionEndX: number;
  hasRegion: boolean;
  baseColor: string;
  playedColor: string;
  regionColor: string;
}

/**
 * The Skia layer, memoised.
 *
 * Split out purely so it can be skipped. The player screen re-renders on every
 * progress tick; without this boundary that dragged a full canvas repaint along
 * with it. Every prop here is stable between ticks except `playedWidth`, which
 * only moves when the playhead crosses a bar.
 */
const WaveformCanvas = memo(function WaveformCanvas({
  barsPath,
  height,
  playedWidth,
  regionStartX,
  regionEndX,
  hasRegion,
  baseColor,
  playedColor,
  regionColor,
}: WaveformCanvasProps) {
  return (
    <Canvas style={{ width: '100%', height }}>
      <Path path={barsPath} color={baseColor} />

      <Group clip={rect(0, 0, Math.max(0, playedWidth), height)}>
        <Path path={barsPath} color={playedColor} />
      </Group>

      {/* Region drawn last so it wins over the played colour inside the loop. */}
      {hasRegion ? (
        <Group clip={rect(regionStartX, 0, regionEndX - regionStartX, height)}>
          <Path path={barsPath} color={regionColor} />
        </Group>
      ) : null}
    </Canvas>
  );
});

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
