import { useCallback, useMemo } from "react";
import { FlatList, Pressable, Switch, View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { AlarmClock, Plus, Repeat } from "lucide-react-native";

import type { PlaybackSchedule } from "../../types";
import { AlarmWarningCard } from "../../components/schedules/AlarmWarningCard";
import { EmptyState } from "../../components/feedback/EmptyState";
import { EmptyShelfIllustration } from "../../components/onboarding/Illustrations";
import { Card } from "../../components/ui/Card";
import { IconButton } from "../../components/ui/IconButton";
import { Screen } from "../../components/ui/Screen";
import { ScreenHeader } from "../../components/ui/ScreenHeader";
import { Text } from "../../components/ui/Text";
import { MINI_PLAYER_HEIGHT } from "../../components/player/MiniPlayer";
import { describeRecurrence, nextOccurrence } from "../../services/scheduler";
import { useAlarmWarnings } from "../../hooks/useAlarmWarnings";
import { useScheduleStore } from "../../stores/useScheduleStore";
import { useTrackIndex } from "../../stores/librarySelectors";
import { spacing } from "../../theme/tokens";
import { useThemeColors } from "../../theme/ThemeProvider";
import type { RootStackParamList } from "../../navigation/types";

/** "in 2h 15m", or the weekday when it is further out. */
function describeNextFire(schedule: PlaybackSchedule): string {
	const next = nextOccurrence(schedule);
	if (!next) return schedule.enabled ? "Not scheduled" : "Off";

	const minutes = Math.round((next.getTime() - Date.now()) / 60_000);
	if (minutes < 60) return `in ${Math.max(1, minutes)} min`;
	if (minutes < 24 * 60)
		return `in ${Math.floor(minutes / 60)}h ${minutes % 60}m`;

	const days = Math.round(minutes / (24 * 60));
	return days === 1 ? "tomorrow" : `in ${days} days`;
}

export function SchedulesScreen() {
	const navigation =
		useNavigation<NativeStackNavigationProp<RootStackParamList>>();
	const colors = useThemeColors();

	const schedules = useScheduleStore((state) => state.schedules);
	const index = useTrackIndex();

	const { warnings, openSettingsFor } = useAlarmWarnings(
		schedules.some((schedule) => schedule.enabled),
	);

	const ordered = useMemo(
		() =>
			[...schedules].sort((left, right) => {
				const a =
					nextOccurrence(left)?.getTime() ?? Number.POSITIVE_INFINITY;
				const b =
					nextOccurrence(right)?.getTime() ??
					Number.POSITIVE_INFINITY;
				return a - b;
			}),
		[schedules],
	);

	const renderSchedule = useCallback(
		({ item }: { item: PlaybackSchedule }) => {
			const first = index.get(item.trackIds[0]);
			const extra = item.trackIds.length - 1;
			const tracks = first
				? `${first.title}${extra > 0 ? ` and ${extra} more` : ""}`
				: "Track no longer in your library";

			return (
				<Card className="mb-3 p-4">
					<Pressable
						accessibilityRole="button"
						accessibilityLabel={`Edit ${item.label}, ${describeRecurrence(item)}`}
						onPress={() =>
							navigation.navigate("ScheduleEditor", {
								scheduleId: item.id,
							})
						}
						style={({ pressed }) => ({
							opacity: pressed ? 0.7 : 1,
						})}
					>
						<View className="flex-row items-start">
							<View className="flex-1">
								<Text
									variant="subtitle"
									numberOfLines={1}
									className="text-content"
								>
									{item.label}
								</Text>
								<Text
									variant="small"
									className="text-content-secondary mt-0.5"
								>
									{describeRecurrence(item)}
								</Text>
								<Text
									variant="small"
									numberOfLines={1}
									className="text-content-tertiary mt-1"
								>
									{tracks}
								</Text>
							</View>

							<Switch
								accessibilityLabel={`${item.label} enabled`}
								value={item.enabled}
								onValueChange={(enabled) =>
									useScheduleStore
										.getState()
										.setEnabled(item.id, enabled)
								}
								trackColor={{
									false: colors.surfaceElevated,
									true: colors.primary,
								}}
								thumbColor={colors.textPrimary}
							/>
						</View>

						<View className="mt-3 flex-row items-center gap-3">
							<View className="flex-row items-center gap-1.5">
								<AlarmClock
									size={13}
									color={
										item.enabled
											? colors.accent
											: colors.textTertiary
									}
								/>
								<Text
									variant="caption"
									className={
										item.enabled
											? "text-accent"
											: "text-content-tertiary"
									}
								>
									{describeNextFire(item)}
								</Text>
							</View>

							{item.startSavedLoop ? (
								<View className="flex-row items-center gap-1.5">
									<Repeat
										size={12}
										color={colors.textTertiary}
										strokeWidth={2.4}
									/>
									<Text
										variant="caption"
										className="text-content-tertiary"
									>
										Starts saved loop
									</Text>
								</View>
							) : null}
						</View>
					</Pressable>
				</Card>
			);
		},
		[colors, index, navigation],
	);

	return (
		<Screen>
			<ScreenHeader
				title="Scheduled playback"
				subtitle={
					schedules.length > 0
						? `${schedules.length} scheduled`
						: undefined
				}
				actions={
					<IconButton
						accessibilityLabel="New schedule"
						surface="muted"
						onPress={() =>
							navigation.navigate("ScheduleEditor", {})
						}
					>
						<Plus size={20} color={colors.primary} />
					</IconButton>
				}
			/>

			<FlatList
				data={ordered}
				keyExtractor={(item) => item.id}
				renderItem={renderSchedule}
				// Above the list rather than inside it: the warning is about
				// every schedule, and repeating it per row would be noise.
				ListHeaderComponent={
					warnings.length > 0 ? (
						<View>
							{warnings.map((warning) => (
								<AlarmWarningCard
									key={warning.kind}
									warning={warning}
									onPress={() =>
										openSettingsFor(warning.kind)
									}
								/>
							))}
						</View>
					) : null
				}
				contentContainerStyle={{
					paddingBottom: MINI_PLAYER_HEIGHT + spacing.xl,
				}}
				ListEmptyComponent={
					<EmptyState
						illustration={<EmptyShelfIllustration />}
						title="Nothing scheduled"
						description="Set a time for LoopWave to start a track or a set of them, once or every week."
						actionLabel="New schedule"
						onAction={() =>
							navigation.navigate("ScheduleEditor", {})
						}
					/>
				}
			/>
		</Screen>
	);
}
