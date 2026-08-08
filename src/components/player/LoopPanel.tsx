import { View } from 'react-native';
import { Bookmark, BookmarkCheck, ChevronLeft, ChevronRight, Repeat, X } from 'lucide-react-native';

import type { LoopMarker } from '../../types';
import type { LoopControlsApi } from '../../hooks/useLoopControls';
import { MIN_LOOP_DURATION_SECONDS } from '../../services/loop-engine';
import { formatPreciseDuration } from '../../lib/utils/time';
import { radii } from '../../theme/tokens';
import { useThemeColors } from '../../theme/ThemeProvider';
import { Card } from '../ui/Card';
import { IconButton } from '../ui/IconButton';
import { Text } from '../ui/Text';

export interface LoopPanelProps {
  loop: LoopControlsApi;
  /** Disabled until a track is loaded and its duration is known. */
  disabled?: boolean;
}

const VALIDATION_HINTS: Record<string, string> = {
  'missing-point': 'Set both A and B to arm the loop.',
  'too-short': `A loop needs to be at least ${MIN_LOOP_DURATION_SECONDS} seconds long.`,
  'invalid-duration': 'Waiting for the track to load.',
};

/**
 * The A-B loop console.
 *
 * Laid out so the two things done most often while practising, tapping Set A/B
 * and toggling the loop, are the largest targets, and the fiddly work (nudging
 * a marker by a fraction of a second) sits directly under the value it changes.
 */
export function LoopPanel({ loop, disabled = false }: LoopPanelProps) {
  const colors = useThemeColors();
  const hint = loop.validation.ok ? null : VALIDATION_HINTS[loop.validation.reason];
  const canToggle = loop.region != null && !disabled;

  return (
    <Card className="p-4" elevated>
      <View className="mb-3 flex-row items-center justify-between">
        <Text variant="subtitle" className="text-content" accessibilityRole="header">
          A-B Loop
        </Text>

        <View className="flex-row items-center gap-1">
          <IconButton
            accessibilityLabel={loop.isSaved ? 'Remove saved loop' : 'Save this loop'}
            size={38}
            disabled={!loop.region && !loop.isSaved}
            onPress={() => (loop.isSaved ? loop.removeSaved() : loop.save())}
          >
            {loop.isSaved ? (
              <BookmarkCheck size={18} color={colors.accent} />
            ) : (
              <Bookmark size={18} color={colors.textSecondary} />
            )}
          </IconButton>

          <IconButton
            accessibilityLabel="Clear loop"
            size={38}
            disabled={loop.a == null && loop.b == null}
            onPress={loop.clear}
          >
            <X size={18} color={colors.textSecondary} />
          </IconButton>
        </View>
      </View>

      <View className="flex-row gap-3">
        <MarkerColumn
          marker="start"
          letter="A"
          seconds={loop.a}
          nudgeSeconds={loop.nudgeSeconds}
          disabled={disabled}
          onSet={loop.setAAtPlayhead}
          onNudge={loop.nudge}
        />
        <MarkerColumn
          marker="end"
          letter="B"
          seconds={loop.b}
          nudgeSeconds={loop.nudgeSeconds}
          disabled={disabled}
          onSet={loop.setBAtPlayhead}
          onNudge={loop.nudge}
        />
      </View>

      <LoopToggle enabled={loop.enabled} disabled={!canToggle} onPress={loop.toggle} />

      {hint ? (
        <Text variant="small" className="text-content-tertiary mt-2 text-center">
          {hint}
        </Text>
      ) : (
        <Text variant="small" className="text-content-tertiary mt-2 text-center">
          {loop.region
            ? `Looping ${formatPreciseDuration(loop.region.end - loop.region.start)} of audio`
            : ''}
        </Text>
      )}
    </Card>
  );
}

interface MarkerColumnProps {
  marker: LoopMarker;
  letter: 'A' | 'B';
  seconds: number | null;
  nudgeSeconds: number;
  disabled: boolean;
  onSet: () => void;
  onNudge: (marker: LoopMarker, direction: 1 | -1) => void;
}

/** One marker: a big "set at playhead" button with nudge arrows under it. */
function MarkerColumn({
  marker,
  letter,
  seconds,
  nudgeSeconds,
  disabled,
  onSet,
  onNudge,
}: MarkerColumnProps) {
  const colors = useThemeColors();
  const isSet = seconds != null;
  const nudgeLabel = `${nudgeSeconds} second${nudgeSeconds === 1 ? '' : 's'}`;

  return (
    <View className="flex-1">
      <IconButton
        accessibilityLabel={
          isSet
            ? `Move point ${letter} to the current position, currently ${formatPreciseDuration(seconds)}`
            : `Set point ${letter} at the current position`
        }
        onPress={onSet}
        disabled={disabled}
        size={60}
        className="w-full"
      >
        <View
          className={`w-full items-center justify-center border ${
            isSet ? 'border-accent bg-accent/10' : 'border-border bg-surface-elevated'
          }`}
          style={{ height: 60, borderRadius: radii.md }}
        >
          <Text variant="caption" className={isSet ? 'text-accent' : 'text-content-tertiary'}>
            SET {letter}
          </Text>
          <Text variant="mono" className={isSet ? 'text-content mt-0.5' : 'text-content-tertiary mt-0.5'}>
            {isSet ? formatPreciseDuration(seconds) : '--:--.-'}
          </Text>
        </View>
      </IconButton>

      <View className="mt-1.5 flex-row items-center justify-center">
        <IconButton
          accessibilityLabel={`Move point ${letter} back by ${nudgeLabel}`}
          size={40}
          disabled={!isSet || disabled}
          onPress={() => onNudge(marker, -1)}
        >
          <ChevronLeft size={18} color={colors.textSecondary} />
        </IconButton>

        <Text variant="caption" className="text-content-tertiary mx-1">
          {nudgeSeconds}s
        </Text>

        <IconButton
          accessibilityLabel={`Move point ${letter} forward by ${nudgeLabel}`}
          size={40}
          disabled={!isSet || disabled}
          onPress={() => onNudge(marker, 1)}
        >
          <ChevronRight size={18} color={colors.textSecondary} />
        </IconButton>
      </View>
    </View>
  );
}

function LoopToggle({
  enabled,
  disabled,
  onPress,
}: {
  enabled: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const colors = useThemeColors();

  return (
    <IconButton
      accessibilityLabel={enabled ? 'Turn the loop off' : 'Turn the loop on'}
      onPress={onPress}
      disabled={disabled}
      size={48}
      className="mt-3 w-full"
    >
      <View
        className={`w-full flex-row items-center justify-center gap-2 ${
          enabled ? 'bg-accent' : 'bg-surface-elevated border-border border'
        }`}
        style={{ height: 48, borderRadius: radii.pill }}
      >
        <Repeat
          size={18}
          color={enabled ? '#06231F' : colors.textSecondary}
          strokeWidth={2.4}
        />
        <Text variant="bodyMedium" className={enabled ? 'text-[#06231F]' : 'text-content-secondary'}>
          {enabled ? 'Loop on' : 'Loop off'}
        </Text>
      </View>
    </IconButton>
  );
}
