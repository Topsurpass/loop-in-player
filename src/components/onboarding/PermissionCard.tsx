import { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { Check, ChevronDown, FolderOpen, Info, ShieldCheck, TriangleAlert } from 'lucide-react-native';

import type { PermissionState } from '../../services/media-library';
import { useThemeColors } from '../../theme/ThemeProvider';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Text } from '../ui/Text';

export interface PermissionCardProps {
  state: PermissionState;
  /** Platform specific one liner from the media library strategy. */
  summary: string;
  requesting?: boolean;
  onRequest: () => void;
  onImportFiles: () => void;
  importing?: boolean;
}

const PROMISES = [
  'Only audio files. Photos and video are never requested.',
  'Everything stays on your device. Nothing is uploaded.',
  'Your files are only read, never modified or deleted.',
];

/**
 * Explains the permission before the system dialog appears, and handles the
 * refusal case.
 *
 * Asking cold gets refused, and on Android a refusal with "don't ask again" is
 * permanent from inside the app, so the denied state routes to system settings
 * instead of re-prompting into a dialog that will never show.
 */
export function PermissionCard({
  state,
  summary,
  requesting = false,
  onRequest,
  onImportFiles,
  importing = false,
}: PermissionCardProps) {
  const colors = useThemeColors();
  const [showDetail, setShowDetail] = useState(false);

  const isDenied = state === 'denied';
  const isGranted = state === 'granted';
  // No system permission exists on this platform, so importing is the way in.
  const isUnsupported = state === 'unsupported';

  return (
    <Card className="p-5" elevated>
      <View className="mb-4 flex-row items-center gap-3">
        <View
          className={`h-11 w-11 items-center justify-center rounded-full ${
            isDenied ? 'bg-danger/15' : isGranted ? 'bg-success/15' : 'bg-primary/15'
          }`}
        >
          {isDenied ? (
            <TriangleAlert size={20} color={colors.danger} />
          ) : isGranted ? (
            <Check size={20} color={colors.success} />
          ) : (
            <ShieldCheck size={20} color={colors.primary} />
          )}
        </View>

        <View className="flex-1">
          <Text variant="subtitle" className="text-content">
            {isDenied
              ? 'Access was turned down'
              : isGranted
                ? 'Access granted'
                : isUnsupported
                  ? 'Add your music'
                  : 'Access your music'}
          </Text>
          <Text variant="small" className="text-content-secondary mt-0.5">
            {isDenied
              ? 'LoopWave cannot see any music without it.'
              : 'One permission, nothing else.'}
          </Text>
        </View>
      </View>

      <Text variant="body" className="text-content-secondary mb-4">
        {summary}
      </Text>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Why LoopWave needs this"
        accessibilityState={{ expanded: showDetail }}
        onPress={() => setShowDetail((previous) => !previous)}
        className="mb-4 flex-row items-center gap-1.5"
        hitSlop={8}
      >
        <Info size={14} color={colors.primary} />
        <Text variant="small" className="text-primary">
          Why LoopWave needs this
        </Text>
        <ChevronDown
          size={14}
          color={colors.primary}
          style={{ transform: [{ rotate: showDetail ? '180deg' : '0deg' }] }}
        />
      </Pressable>

      {showDetail ? (
        <View className="bg-surface-elevated mb-4 gap-2 rounded-2xl p-4">
          {PROMISES.map((promise) => (
            <View key={promise} className="flex-row items-start gap-2">
              <Check size={14} color={colors.accent} style={{ marginTop: 3 }} />
              <Text variant="small" className="text-content-secondary flex-1">
                {promise}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      {isDenied ? (
        <View className="gap-2">
          <Button
            label="Open device settings"
            onPress={() => void Linking.openSettings()}
            fullWidth
          />
          <Button label="Try again" variant="secondary" onPress={onRequest} fullWidth />
        </View>
      ) : isUnsupported ? (
        <Button
          label="Choose audio files"
          icon={<FolderOpen size={17} color="#FFFFFF" />}
          loading={importing}
          onPress={onImportFiles}
          fullWidth
        />
      ) : isGranted ? null : (
        <View className="gap-2">
          <Button label="Allow access" loading={requesting} onPress={onRequest} fullWidth />
          <Button
            label="Import files instead"
            variant="ghost"
            loading={importing}
            onPress={onImportFiles}
            fullWidth
          />
        </View>
      )}
    </Card>
  );
}
