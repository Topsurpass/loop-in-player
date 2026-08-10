import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, Switch, TextInput, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { Check, Trash2 } from 'lucide-react-native';

import type { Track, Weekday } from '../../types';
import { WEEKDAY_LABELS } from '../../types';
import { Artwork } from '../../components/library/Artwork';
import { Button } from '../../components/ui/Button';
import { IconButton } from '../../components/ui/IconButton';
import { Screen } from '../../components/ui/Screen';
import { ScreenHeader } from '../../components/ui/ScreenHeader';
import { Text } from '../../components/ui/Text';
import { useScheduleStore } from '../../stores/useScheduleStore';
import { useSortedTracks } from '../../stores/librarySelectors';
import { fontFamily, fontSize, radii, spacing } from '../../theme/tokens';
import { useThemeColors } from '../../theme/ThemeProvider';
import type { RootStackParamList } from '../../navigation/types';

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
/** Five minute steps: fine enough for practice, few enough to scroll through. */
const MINUTES = Array.from({ length: 12 }, (_, index) => index * 5);
const WEEKDAYS: Weekday[] = [1, 2, 3, 4, 5, 6, 0];

export function ScheduleEditorScreen() {
  const route = useRoute<RouteProp<RootStackParamList, 'ScheduleEditor'>>();
  const navigation = useNavigation();
  const colors = useThemeColors();

  const scheduleId = route.params?.scheduleId;
  const existing = useScheduleStore((state) =>
    scheduleId ? state.schedules.find((s) => s.id === scheduleId) : undefined,
  );
  const tracks = useSortedTracks();

  const [label, setLabel] = useState(existing?.label ?? 'Practice');
  const [hour, setHour] = useState(existing?.hour ?? 8);
  const [minute, setMinute] = useState(existing?.minute ?? 0);
  const [weekdays, setWeekdays] = useState<Weekday[]>(existing?.weekdays ?? []);
  const [startSavedLoop, setStartSavedLoop] = useState(existing?.startSavedLoop ?? false);
  const [selected, setSelected] = useState<string[]>(existing?.trackIds ?? []);

  const toggleWeekday = useCallback((day: Weekday) => {
    setWeekdays((current) =>
      current.includes(day) ? current.filter((d) => d !== day) : [...current, day],
    );
  }, []);

  const toggleTrack = useCallback((track: Track) => {
    setSelected((current) =>
      current.includes(track.id)
        ? current.filter((id) => id !== track.id)
        : [...current, track.id],
    );
  }, []);

  const canSave = selected.length > 0;

  const save = useCallback(() => {
    const draft = { label, hour, minute, weekdays, startSavedLoop, trackIds: selected };
    if (scheduleId) useScheduleStore.getState().update(scheduleId, draft);
    else useScheduleStore.getState().create(draft);
    navigation.goBack();
  }, [label, hour, minute, weekdays, startSavedLoop, selected, scheduleId, navigation]);

  const summary = useMemo(
    () =>
      weekdays.length === 0
        ? 'Plays once, at the next time this comes round'
        : 'Repeats every week on the selected days',
    [weekdays],
  );

  return (
    <Screen>
      <ScreenHeader
        title={scheduleId ? 'Edit schedule' : 'New schedule'}
        actions={
          scheduleId ? (
            <IconButton
              accessibilityLabel="Delete this schedule"
              onPress={() => {
                useScheduleStore.getState().remove(scheduleId);
                navigation.goBack();
              }}
            >
              <Trash2 size={19} color={colors.danger} />
            </IconButton>
          ) : null
        }
      />

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 120 }}>
        <Text variant="caption" className="text-content-tertiary mb-1.5">
          NAME
        </Text>
        <TextInput
          accessibilityLabel="Schedule name"
          value={label}
          onChangeText={setLabel}
          placeholderTextColor={colors.textTertiary}
          className="bg-surface-elevated border-border border"
          style={{
            borderRadius: radii.md,
            paddingHorizontal: spacing.lg,
            height: 50,
            color: colors.textPrimary,
            fontFamily: fontFamily.body,
            fontSize: fontSize.body,
          }}
        />

        <Text variant="caption" className="text-content-tertiary mb-1.5 mt-5">
          TIME
        </Text>
        <View className="flex-row items-center gap-2">
          <NumberStrip
            label="Hour"
            values={HOURS}
            selected={hour}
            onSelect={setHour}
            format={(value) => String(value).padStart(2, '0')}
          />
          <Text variant="title" className="text-content-tertiary">
            :
          </Text>
          <NumberStrip
            label="Minute"
            values={MINUTES}
            selected={minute}
            onSelect={setMinute}
            format={(value) => String(value).padStart(2, '0')}
          />
        </View>

        <Text variant="caption" className="text-content-tertiary mb-1.5 mt-5">
          REPEAT
        </Text>
        <View className="flex-row flex-wrap gap-2">
          {WEEKDAYS.map((day) => {
            const active = weekdays.includes(day);
            return (
              <Pressable
                key={day}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: active }}
                accessibilityLabel={WEEKDAY_LABELS[day]}
                onPress={() => toggleWeekday(day)}
                style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
              >
                <View
                  className={`items-center justify-center border px-3 ${
                    active ? 'border-primary bg-primary/15' : 'border-border bg-surface'
                  }`}
                  style={{ height: 40, borderRadius: radii.pill, minWidth: 52 }}
                >
                  <Text
                    variant="small"
                    className={active ? 'text-primary' : 'text-content-secondary'}
                  >
                    {WEEKDAY_LABELS[day]}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
        <Text variant="small" className="text-content-tertiary mt-2">
          {summary}
        </Text>

        <View className="mt-5 flex-row items-center justify-between">
          <View className="mr-3 flex-1">
            <Text variant="bodyMedium" className="text-content">
              Start the saved loop
            </Text>
            <Text variant="small" className="text-content-tertiary mt-0.5">
              If the first track has an A-B loop saved, arm it automatically
            </Text>
          </View>
          <Switch
            accessibilityLabel="Start the saved loop"
            value={startSavedLoop}
            onValueChange={setStartSavedLoop}
            trackColor={{ false: colors.surfaceElevated, true: colors.primary }}
            thumbColor={colors.textPrimary}
          />
        </View>

        <Text variant="caption" className="text-content-tertiary mb-1.5 mt-5">
          TRACKS ({selected.length} SELECTED)
        </Text>
        {tracks.length === 0 ? (
          <Text variant="small" className="text-content-tertiary">
            Your library is empty, so there is nothing to schedule yet.
          </Text>
        ) : (
          tracks.map((track) => {
            const checked = selected.includes(track.id);
            return (
              <Pressable
                key={track.id}
                accessibilityRole="checkbox"
                accessibilityState={{ checked }}
                accessibilityLabel={`${track.title} by ${track.artist}`}
                onPress={() => toggleTrack(track)}
                className="flex-row items-center py-2"
                style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
              >
                <Artwork track={track} size={40} radius={radii.sm} />
                <View className="ml-3 flex-1">
                  <Text variant="bodyMedium" numberOfLines={1} className="text-content">
                    {track.title}
                  </Text>
                  <Text variant="small" numberOfLines={1} className="text-content-secondary">
                    {track.artist}
                  </Text>
                </View>
                <View
                  className={`items-center justify-center border ${
                    checked ? 'border-primary bg-primary' : 'border-border'
                  }`}
                  style={{ width: 24, height: 24, borderRadius: radii.sm }}
                >
                  {checked ? <Check size={15} color="#FFFFFF" strokeWidth={3} /> : null}
                </View>
              </Pressable>
            );
          })
        )}
      </ScrollView>

      <View className="absolute bottom-6 left-0 right-0" style={{ paddingHorizontal: spacing.gutter }}>
        <Button
          label={scheduleId ? 'Save changes' : 'Create schedule'}
          size="lg"
          fullWidth
          disabled={!canSave}
          onPress={save}
        />
      </View>
    </Screen>
  );
}

interface NumberStripProps {
  label: string;
  values: number[];
  selected: number;
  onSelect: (value: number) => void;
  format: (value: number) => string;
}

/** Horizontal picker. Cheaper than a wheel and works identically on web. */
function NumberStrip({ label, values, selected, onSelect, format }: NumberStripProps) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: spacing.sm }}
      className="flex-1"
    >
      {values.map((value) => {
        const active = value === selected;
        return (
          <Pressable
            key={value}
            accessibilityRole="radio"
            accessibilityState={{ selected: active }}
            accessibilityLabel={`${label} ${format(value)}`}
            onPress={() => onSelect(value)}
            style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
          >
            <View
              className={`items-center justify-center border ${
                active ? 'border-primary bg-primary/15' : 'border-border bg-surface'
              }`}
              style={{ height: 44, minWidth: 48, borderRadius: radii.md }}
            >
              <Text variant="mono" className={active ? 'text-primary' : 'text-content-secondary'}>
                {format(value)}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
