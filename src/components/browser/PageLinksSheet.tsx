import { FlatList, Pressable, View } from "react-native";
import { Download } from "lucide-react-native";

import type { PageAudioLink } from "../../services/web-import";
import { BottomSheet } from "../ui/BottomSheet";
import { Text } from "../ui/Text";
import { spacing } from "../../theme/tokens";
import { useThemeColors } from "../../theme/ThemeProvider";

export interface PageLinksSheetProps {
	visible: boolean;
	links: PageAudioLink[];
	onClose: () => void;
	onSelect: (link: PageAudioLink) => void;
}

/**
 * The audio files the current page links to.
 *
 * Exists because tapping a download link does not always work: plenty of sites
 * wrap one in a script, open it in a new window, or hide it behind a button
 * that is not an anchor at all. This lists what the page is offering so the
 * file is one tap away regardless.
 */
export function PageLinksSheet({
	visible,
	links,
	onClose,
	onSelect,
}: PageLinksSheetProps) {
	const colors = useThemeColors();

	return (
		<BottomSheet
			visible={visible}
			onClose={onClose}
			// The list scrolls itself, so the sheet must not wrap it. The empty
			// state is plain text and wants the sheet's scrolling back.
			scrollable={links.length === 0}
			title={
				links.length === 0
					? "No audio on this page"
					: `${links.length} audio ${links.length === 1 ? "file" : "files"} on this page`
			}
		>
			{links.length === 0 ? (
				<Text variant="small" className="text-content-secondary">
					LoopWave looks for links pointing straight at an audio file. A page
					that only streams, or that hides its download behind a script, will
					not show anything here.
				</Text>
			) : (
				<FlatList
					data={links}
					keyExtractor={(link) => link.url}
					renderItem={({ item }) => (
						<Pressable
							accessibilityRole="button"
							accessibilityLabel={`Download ${item.label}`}
							onPress={() => onSelect(item)}
							style={({ pressed }) => ({
								opacity: pressed ? 0.6 : 1,
								paddingVertical: spacing.md,
								flexDirection: "row",
								alignItems: "center",
								gap: spacing.md,
							})}
						>
							<Download size={17} color={colors.primary} />
							<View className="flex-1">
								<Text
									variant="bodyMedium"
									numberOfLines={1}
									className="text-content"
								>
									{item.label}
								</Text>
								<Text
									variant="caption"
									numberOfLines={1}
									className="text-content-tertiary mt-0.5"
								>
									{item.filename}
								</Text>
							</View>
						</Pressable>
					)}
				/>
			)}
		</BottomSheet>
	);
}
