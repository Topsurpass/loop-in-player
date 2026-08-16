import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Linking, Platform, Pressable, ScrollView, Switch, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import Constants from 'expo-constants';
import {
  AlarmClock,
  Database,
  FolderSearch,
  Globe,
  Info,
  Mic,
  Moon,
  Repeat,
  ShieldCheck,
  Smartphone,
  Sun,
  Vibrate,
  Waves,
} from 'lucide-react-native';

import type { ThemePreference } from '../../types';
import { Logo } from '../../components/brand/Logo';
import { BottomSheet, SheetOption } from '../../components/ui/BottomSheet';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Screen } from '../../components/ui/Screen';
import { Text } from '../../components/ui/Text';
import { MINI_PLAYER_HEIGHT } from '../../components/player/MiniPlayer';
import { formatBytes } from '../../lib/utils/bytes';
import { LOOP_NUDGE_OPTIONS, useSettingsStore } from '../../stores/useSettingsStore';
import { useLibraryStore } from '../../stores/useLibraryStore';
import { useLoopStore } from '../../stores/useLoopStore';
import { useOnboardingStore } from '../../stores/useOnboardingStore';
import { useLibraryScan } from '../../hooks/useLibraryScan';
import { useScheduleStore } from '../../stores/useScheduleStore';
import { clearAllPersistedState, getPersistedStorageSize } from '../../services/storage/persist';
import { mediaLibrary } from '../../services/media-library';
import { spacing } from '../../theme/tokens';
import { useAppTheme, useThemeColors } from '../../theme/ThemeProvider';
import type { RootStackParamList } from '../../navigation/types';

const THEME_OPTIONS: { value: ThemePreference; label: string; description: string }[] = [
  { value: 'dark', label: 'Dark', description: 'The default. Easier on the eyes at night.' },
  { value: 'light', label: 'Light', description: 'High contrast in daylight.' },
  { value: 'system', label: 'Match system', description: 'Follows your device setting.' },
];

export function SettingsScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const colors = useThemeColors();
  const { name: themeName } = useAppTheme();

  const settings = useSettingsStore((state) => state.settings);
  const trackCount = useLibraryStore((state) => state.tracks.length);
  const savedLoopCount = Object.keys(useLoopStore((state) => state.savedLoops)).length;
  const { scan } = useLibraryScan();
  const scheduleCount = useScheduleStore((state) => state.schedules.length);

  const [themeSheetOpen, setThemeSheetOpen] = useState(false);
  const [nudgeSheetOpen, setNudgeSheetOpen] = useState(false);
  const [storageBytes, setStorageBytes] = useState<number | null>(null);

  const refreshStorage = useCallback(() => {
    void getPersistedStorageSize().then(setStorageBytes);
  }, []);

  useEffect(refreshStorage, [refreshStorage]);

  const update = useSettingsStore((state) => state.update);
  const activeTheme = THEME_OPTIONS.find((option) => option.value === settings.themePreference);

  return (
    <Screen edges={['top']} padded={false}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: spacing.gutter,
          paddingBottom: MINI_PLAYER_HEIGHT + spacing.xl,
        }}
      >
        <Text variant="heading" accessibilityRole="header" className="text-content mb-5">
          Settings
        </Text>

        <SettingsGroup title="Appearance">
          <SettingsRow
            icon={themeName === 'dark' ? <Moon size={18} color={colors.primary} /> : <Sun size={18} color={colors.primary} />}
            label="Theme"
            value={activeTheme?.label}
            onPress={() => setThemeSheetOpen(true)}
          />
        </SettingsGroup>

        <SettingsGroup title="Looping">
          <SettingsRow
            icon={<Repeat size={18} color={colors.accent} />}
            label="Nudge increment"
            description="How far the arrows move A and B"
            value={`${settings.loopNudgeSeconds}s`}
            onPress={() => setNudgeSheetOpen(true)}
          />
          <SettingsRow
            icon={<Vibrate size={18} color={colors.accent} />}
            label="Haptics"
            description="A tap when you set or nudge a loop point"
            control={
              <Switch
                accessibilityLabel="Haptics"
                value={settings.hapticsEnabled}
                onValueChange={(hapticsEnabled) => update({ hapticsEnabled })}
                trackColor={{ false: colors.surfaceElevated, true: colors.primary }}
                thumbColor={colors.textPrimary}
              />
            }
          />
        </SettingsGroup>

        <SettingsGroup title="Playback">
          <SettingsRow
            icon={<Waves size={18} color={colors.primary} />}
            label="Crossfade"
            description="Blend between queue tracks. Never applied inside an A-B loop."
            control={
              <Switch
                accessibilityLabel="Crossfade"
                value={settings.crossfadeEnabled}
                onValueChange={(crossfadeEnabled) => update({ crossfadeEnabled })}
                trackColor={{ false: colors.surfaceElevated, true: colors.primary }}
                thumbColor={colors.textPrimary}
              />
            }
          />
          <SettingsRow
            icon={<Smartphone size={18} color={colors.primary} />}
            label="Keep screen on"
            description="While the player is open"
            control={
              <Switch
                accessibilityLabel="Keep screen on while the player is open"
                value={settings.keepAwakeOnPlayer}
                onValueChange={(keepAwakeOnPlayer) => update({ keepAwakeOnPlayer })}
                trackColor={{ false: colors.surfaceElevated, true: colors.primary }}
                thumbColor={colors.textPrimary}
              />
            }
          />
        </SettingsGroup>

        {Platform.OS !== 'web' ? (
          <SettingsGroup title="Recording">
            <SettingsRow
              icon={<Mic size={18} color={colors.accent} />}
              label="Record over a track"
              description="Sing or play along and keep both"
              onPress={() => navigation.navigate('Overdub')}
            />
          </SettingsGroup>
        ) : null}

        <SettingsGroup title="Scheduling">
          <SettingsRow
            icon={<AlarmClock size={18} color={colors.accent} />}
            label="Scheduled playback"
            description="Start a track or a set at a chosen time"
            value={scheduleCount > 0 ? String(scheduleCount) : undefined}
            onPress={() => navigation.navigate('Schedules')}
          />
        </SettingsGroup>

        <SettingsGroup title="Library">
          {/*
            Native only. A page cannot embed and script a cross-origin site, so
            there would be nothing on web for the browser to download from.
          */}
          {Platform.OS !== 'web' ? (
            <SettingsRow
              icon={<Globe size={18} color={colors.primary} />}
              label="Find music online"
              description="Search and download without leaving LoopWave"
              onPress={() => navigation.navigate('Browser')}
            />
          ) : null}
          <SettingsRow
            icon={<FolderSearch size={18} color={colors.primary} />}
            label="Rescan device"
            description={`${trackCount} ${trackCount === 1 ? 'track' : 'tracks'} indexed`}
            onPress={() => {
              void scan();
              navigation.navigate('Scan');
            }}
          />
          <SettingsRow
            icon={<ShieldCheck size={18} color={colors.primary} />}
            label="Permissions"
            description={mediaLibrary.canEnumerateSystemLibrary ? 'Manage audio access' : 'Managed by iOS'}
            onPress={() => void Linking.openSettings()}
          />
          <SettingsRow
            icon={<Database size={18} color={colors.primary} />}
            label="Stored data"
            description={`${savedLoopCount} saved ${savedLoopCount === 1 ? 'loop' : 'loops'}`}
            value={storageBytes == null ? '...' : formatBytes(storageBytes)}
          />
        </SettingsGroup>

        <Card className="mt-2 items-center p-6">
          <Logo size={52} />
          <Text variant="subtitle" className="text-content mt-3">
            LoopWave
          </Text>
          <Text variant="small" className="text-content-secondary mt-1">
            Version {Constants.expoConfig?.version ?? '1.0.0'}
          </Text>
          <View className="mt-3 flex-row items-center gap-1.5">
            <Info size={13} color={colors.textTertiary} />
            <Text variant="caption" className="text-content-tertiary">
              Local playback only. Nothing leaves your device.
            </Text>
          </View>
        </Card>

        <Button
          label="Replay the introduction"
          variant="ghost"
          fullWidth
          className="mt-4"
          onPress={() => {
            useOnboardingStore.getState().reset();
            navigation.reset({ index: 0, routes: [{ name: 'Onboarding' }] });
          }}
        />

        <Button
          label="Reset all LoopWave data"
          variant="danger"
          fullWidth
          className="mt-2"
          onPress={() => {
            void clearAllPersistedState().then(() => {
              useLoopStore.getState().clearAllSaved();
              useLibraryStore.getState().clearLibrary();
              useOnboardingStore.getState().reset();
              refreshStorage();
              navigation.reset({ index: 0, routes: [{ name: 'Onboarding' }] });
            });
          }}
        />
      </ScrollView>

      <BottomSheet visible={themeSheetOpen} onClose={() => setThemeSheetOpen(false)} title="Theme">
        {THEME_OPTIONS.map((option) => (
          <SheetOption
            key={option.value}
            label={option.label}
            description={option.description}
            selected={settings.themePreference === option.value}
            onPress={() => {
              update({ themePreference: option.value });
              setThemeSheetOpen(false);
            }}
          />
        ))}
      </BottomSheet>

      <BottomSheet
        visible={nudgeSheetOpen}
        onClose={() => setNudgeSheetOpen(false)}
        title="Nudge increment"
      >
        {LOOP_NUDGE_OPTIONS.map((option) => (
          <SheetOption
            key={option}
            label={`${option} seconds`}
            description={
              option <= 0.25 ? 'Fine adjustment, for tight passages' : 'Coarse, for whole phrases'
            }
            selected={settings.loopNudgeSeconds === option}
            onPress={() => {
              update({ loopNudgeSeconds: option });
              setNudgeSheetOpen(false);
            }}
          />
        ))}
      </BottomSheet>
    </Screen>
  );
}

function SettingsGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View className="mb-5">
      <Text variant="caption" className="text-content-tertiary mb-2 ml-1">
        {title.toUpperCase()}
      </Text>
      <Card>{children}</Card>
    </View>
  );
}

interface SettingsRowProps {
  icon: ReactNode;
  label: string;
  description?: string;
  value?: string;
  control?: ReactNode;
  onPress?: () => void;
}

function SettingsRow({ icon, label, description, value, control, onPress }: SettingsRowProps) {
  const colors = useThemeColors();

  const content = (
    <View className="flex-row items-center px-4 py-3.5">
      <View
        className="bg-surface-elevated mr-3 h-9 w-9 items-center justify-center rounded-full"
      >
        {icon}
      </View>

      <View className="flex-1">
        <Text variant="bodyMedium" className="text-content">
          {label}
        </Text>
        {description ? (
          <Text variant="small" className="text-content-tertiary mt-0.5">
            {description}
          </Text>
        ) : null}
      </View>

      {control ??
        (value ? (
          <Text variant="bodyMedium" style={{ color: colors.primary }}>
            {value}
          </Text>
        ) : null)}
    </View>
  );

  if (!onPress) return content;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}${value ? `, ${value}` : ''}`}
      accessibilityHint={description}
      onPress={onPress}
      style={({ pressed }) => ({ opacity: pressed ? 0.65 : 1 })}
    >
      {content}
    </Pressable>
  );
}
