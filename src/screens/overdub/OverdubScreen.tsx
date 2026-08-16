import { useCallback, useMemo, useState } from "react";
import { FlatList, Pressable, ScrollView, View } from "react-native";
import { useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Circle, Music4, Settings2, Square } from "lucide-react-native";

import type { Track } from "../../types";
import { Artwork } from "../../components/library/Artwork";
import { OverdubSettingsSheet } from "../../components/overdub/OverdubSettingsSheet";
import { BottomSheet } from "../../components/ui/BottomSheet";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { IconButton } from "../../components/ui/IconButton";
import { Screen } from "../../components/ui/Screen";
import { ScreenHeader } from "../../components/ui/ScreenHeader";
import { Text } from "../../components/ui/Text";
import { useOverdubSession } from "../../hooks/useOverdubSession";
import { formatDuration } from "../../lib/utils/time";
import { useLibraryStore } from "../../stores/useLibraryStore";
import { useOverdubStore } from "../../stores/useOverdubStore";
import { spacing } from "../../theme/tokens";
import { useThemeColors } from "../../theme/ThemeProvider";
import type { RootStackParamList } from "../../navigation/types";

/**
 * Fixed row height for the track picker.
 *
 * Explicit rather than derived from padding, for two reasons. A row that sizes
 * itself gets squeezed when the list is short of space, which is what made the
 * artwork and labels shrink. And a known height is what `getItemLayout` needs:
 * with it the list can place any row arithmetically instead of measuring its
 * way there, which is the difference between smooth scrolling and a stutter on
 * a library of any size.
 */
const TRACK_ROW_HEIGHT = 56;

/** Cap for the picker list. Also the sheet's cap, so the two agree. */
const PICKER_MAX_HEIGHT = 420;

/**
 * Record a new part over an existing track.
 *
 * The sync problem is handled in `services/overdub`; this screen's job is to
 * make the two things that actually matter obvious. One is that the take needs
 * headphones, because through a speaker the microphone records the backing
 * track as well and it lands in the mix twice. The other is that the sync
 * offset is adjustable and worth measuring once.
 */
export function OverdubScreen() {
	const navigation =
		useNavigation<NativeStackNavigationProp<RootStackParamList>>();
	const route = useRoute<RouteProp<RootStackParamList, "Overdub">>();
	const colors = useThemeColors();

	const tracks = useLibraryStore((state) => state.tracks);
	const calibrated = useOverdubStore((state) => state.settings.calibrated);

	const [trackId, setTrackId] = useState<string | null>(
		route.params?.trackId ?? null,
	);
	const [pickerOpen, setPickerOpen] = useState(false);
	const [settingsOpen, setSettingsOpen] = useState(false);

	const track = useMemo(
		() => tracks.find((candidate) => candidate.id === trackId) ?? null,
		[trackId, tracks],
	);

	const session = useOverdubSession(track);
	// Destructured because `session` is a fresh object every render, so a
	// callback depending on it would be rebuilt every render regardless.
	const { reset: resetSession } = session;

	const busy =
		session.phase === "counting-in" ||
		session.phase === "recording" ||
		session.phase === "mixing";

	const renderTrack = useCallback(
		({ item }: { item: Track }) => (
			<Pressable
				accessibilityRole="button"
				accessibilityLabel={`Record over ${item.title} by ${item.artist}`}
				onPress={() => {
					setTrackId(item.id);
					setPickerOpen(false);
					resetSession();
				}}
				style={({ pressed }) => ({
					opacity: pressed ? 0.6 : 1,
					height: TRACK_ROW_HEIGHT,
					flexDirection: "row",
					alignItems: "center",
					gap: spacing.md,
				})}
			>
				<Artwork track={item} size={40} decorative />
				<View className="flex-1">
					<Text variant="bodyMedium" numberOfLines={1} className="text-content">
						{item.title}
					</Text>
					<Text
						variant="caption"
						numberOfLines={1}
						className="text-content-tertiary mt-0.5"
					>
						{item.artist}
					</Text>
				</View>
			</Pressable>
		),
		[resetSession],
	);

	// Lets the list skip measuring every row it scrolls past.
	const getItemLayout = useCallback(
		(_data: ArrayLike<Track> | null | undefined, index: number) => ({
			length: TRACK_ROW_HEIGHT,
			offset: TRACK_ROW_HEIGHT * index,
			index,
		}),
		[],
	);

	return (
		<Screen edges={["top"]}>
			<ScreenHeader
				title="Record over a track"
				subtitle="Sing or play along, and keep both"
				actions={
					<IconButton
						accessibilityLabel="Adjustments"
						surface="muted"
						onPress={() => setSettingsOpen(true)}
					>
						<Settings2 size={19} color={colors.primary} />
					</IconButton>
				}
			/>

			<ScrollView showsVerticalScrollIndicator={false}>
				<Card className="mb-4 p-4">
					{track ? (
						<View className="flex-row items-center gap-3">
							<Artwork track={track} size={52} decorative />
							<View className="flex-1">
								<Text
									variant="subtitle"
									numberOfLines={1}
									className="text-content"
								>
									{track.title}
								</Text>
								<Text
									variant="small"
									numberOfLines={1}
									className="text-content-secondary mt-0.5"
								>
									{track.artist}
								</Text>
							</View>
							{!busy ? (
								<Button
									label="Change"
									variant="ghost"
									onPress={() => setPickerOpen(true)}
								/>
							) : null}
						</View>
					) : (
						<View className="items-center py-4">
							<Music4 size={30} color={colors.textTertiary} />
							<Text variant="small" className="text-content-secondary mt-3">
								Pick something to record over.
							</Text>
							<Button
								label="Choose a track"
								className="mt-3"
								onPress={() => setPickerOpen(true)}
							/>
						</View>
					)}
				</Card>

				{track ? (
					<Card className="mb-4 items-center p-6">
						{session.phase === "counting-in" ? (
							<>
								<Text variant="display" className="text-accent">
									{session.countdown}
								</Text>
								<Text variant="small" className="text-content-secondary mt-1">
									Get ready
								</Text>
							</>
						) : session.phase === "recording" ? (
							<>
								<Text variant="display" className="text-danger">
									{formatDuration(session.elapsedSeconds)}
								</Text>
								<Text variant="small" className="text-content-secondary mt-1">
									Recording over {formatDuration(session.positionSeconds)}
								</Text>
							</>
						) : session.phase === "mixing" ? (
							<Text variant="subtitle" className="text-content">
								Mixing your take...
							</Text>
						) : (
							<Text variant="small" className="text-content-secondary">
								{session.phase === "done"
									? "Take saved."
									: "Put your headphones on, then start."}
							</Text>
						)}

						<View className="mt-5">
							{busy && session.phase !== "mixing" ? (
								<IconButton
									accessibilityLabel="Stop recording"
									surface="accent"
									size={72}
									onPress={session.stop}
								>
									<Square
										size={26}
										color={colors.textPrimary}
										fill={colors.textPrimary}
									/>
								</IconButton>
							) : (
								<IconButton
									accessibilityLabel="Start recording"
									surface="muted"
									size={72}
									disabled={session.phase === "mixing"}
									onPress={session.start}
								>
									<Circle size={30} color={colors.danger} fill={colors.danger} />
								</IconButton>
							)}
						</View>
					</Card>
				) : null}

				{session.error ? (
					<Card className="mb-4 p-4">
						<Text variant="small" className="text-danger">
							{session.error}
						</Text>
					</Card>
				) : null}

				{session.result ? (
					<Card className="mb-4 p-4">
						<Text variant="subtitle" className="text-content">
							Saved to your library
						</Text>
						<Text variant="small" className="text-content-secondary mt-1">
							{session.result.track.title} ·{" "}
							{formatDuration(session.result.durationSeconds)}
						</Text>
						{session.result.limited ? (
							<Text variant="caption" className="text-content-tertiary mt-2">
								The mix was loud enough to clip, so the whole thing was turned
								down a little. Lower the levels for the next take to avoid it.
							</Text>
						) : null}
						<View className="mt-3 flex-row gap-2">
							<Button
								label="Record another"
								variant="secondary"
								onPress={session.reset}
							/>
							<Button
								label="Go to library"
								variant="ghost"
								onPress={() => navigation.navigate("Tabs", { screen: "Home" })}
							/>
						</View>
					</Card>
				) : null}

				{track && !calibrated && session.phase === "idle" ? (
					<Card className="mb-4 p-4">
						<Text variant="small" className="text-content">
							Sync has not been measured on this device
						</Text>
						<Text variant="caption" className="text-content-tertiary mt-1">
							Every phone records a little late, by a different amount. Measuring
							it once is what makes a take land in time instead of slightly
							behind.
						</Text>
						<Button
							label="Open adjustments"
							variant="ghost"
							className="mt-2 self-start"
							onPress={() => setSettingsOpen(true)}
						/>
					</Card>
				) : null}
			</ScrollView>

			<BottomSheet
				visible={pickerOpen}
				onClose={() => setPickerOpen(false)}
				title="Record over"
				// The list below scrolls itself; wrapping it in the sheet's own
				// ScrollView would break its virtualization.
				scrollable={false}
				maxHeight={PICKER_MAX_HEIGHT}
			>
				{tracks.length === 0 ? (
					<Text variant="small" className="text-content-secondary">
						Your library is empty. Add some music first.
					</Text>
				) : (
					<FlatList
						data={tracks}
						keyExtractor={(item) => item.id}
						renderItem={renderTrack}
						getItemLayout={getItemLayout}
						// A definite height, not a cap. A list given only a maximum
						// has an indefinite one, so it lays out every row it has and
						// virtualization never engages, which is what made a large
						// library crawl. Shrinking to fit a short list keeps the
						// sheet from being needlessly tall.
						style={{
							height: Math.min(
								PICKER_MAX_HEIGHT,
								tracks.length * TRACK_ROW_HEIGHT,
							),
						}}
						initialNumToRender={10}
						maxToRenderPerBatch={10}
						windowSize={9}
						removeClippedSubviews
					/>
				)}
			</BottomSheet>

			<OverdubSettingsSheet
				visible={settingsOpen}
				onClose={() => setSettingsOpen(false)}
			/>
		</Screen>
	);
}
