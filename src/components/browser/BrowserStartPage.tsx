import { Pressable, ScrollView, View } from "react-native";
import { ChevronRight, Globe } from "lucide-react-native";

import { MUSIC_SOURCES } from "../../services/web-import/sources";
import { Card } from "../ui/Card";
import { Text } from "../ui/Text";
import { spacing } from "../../theme/tokens";
import { useThemeColors } from "../../theme/ThemeProvider";

export interface BrowserStartPageProps {
	onOpen: (url: string) => void;
}

/** Shown before anything is loaded, so the browser does not open onto nothing. */
export function BrowserStartPage({ onOpen }: BrowserStartPageProps) {
	const colors = useThemeColors();

	return (
		<ScrollView
			contentContainerStyle={{ paddingBottom: spacing.xxl }}
			showsVerticalScrollIndicator={false}
		>
			<Text variant="small" className="text-content-secondary mb-4">
				Search or type an address above. When you open a link to an audio file,
				LoopWave saves it straight into your library instead of leaving the app.
			</Text>

			<Text variant="caption" className="text-content-tertiary mb-2 uppercase">
				Places to start
			</Text>

			{MUSIC_SOURCES.map((source) => (
				<Card key={source.url} className="mb-2">
					<Pressable
						accessibilityRole="button"
						accessibilityLabel={`Open ${source.name}`}
						onPress={() => onOpen(source.url)}
						style={({ pressed }) => ({
							opacity: pressed ? 0.6 : 1,
							padding: spacing.lg,
							flexDirection: "row",
							alignItems: "center",
							gap: spacing.md,
						})}
					>
						<Globe size={17} color={colors.primary} />
						<View className="flex-1">
							<Text variant="bodyMedium" className="text-content">
								{source.name}
							</Text>
							<Text
								variant="caption"
								className="text-content-tertiary mt-0.5"
							>
								{source.description}
							</Text>
						</View>
						<ChevronRight size={16} color={colors.textTertiary} />
					</Pressable>
				</Card>
			))}

			<Text variant="caption" className="text-content-tertiary mt-3">
				These sites publish audio that is free to download, which is also what
				LoopWave can catch: it saves files a page links to directly. Downloading
				music you do not have the rights to is still on you.
			</Text>
		</ScrollView>
	);
}
