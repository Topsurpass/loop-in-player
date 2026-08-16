import { useCallback } from "react";
import { FlatList, Pressable, View } from "react-native";
import { Download } from "lucide-react-native";

import type { PageAudioLink } from "../../services/web-import";
import { BottomSheet } from "../ui/BottomSheet";
import { Text } from "../ui/Text";
import { spacing } from "../../theme/tokens";
import { useThemeColors } from "../../theme/ThemeProvider";

/**
 * Fixed row height, so the list can place rows arithmetically through
 * `getItemLayout` instead of measuring each one, and so a row cannot be
 * squeezed when space is tight.
 */
const LINK_ROW_HEIGHT = 60;

/** Cap for the list, shared with the sheet so the two agree. */
const LINKS_MAX_HEIGHT = 420;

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

	const getItemLayout = useCallback(
		(_data: ArrayLike<PageAudioLink> | null | undefined, index: number) => ({
			length: LINK_ROW_HEIGHT,
			offset: LINK_ROW_HEIGHT * index,
			index,
		}),
		[],
	);

	return (
		<BottomSheet
			visible={visible}
			onClose={onClose}
			// The list scrolls itself, so the sheet must not wrap it. The empty
			// state is plain text and wants the sheet's scrolling back.
			scrollable={links.length === 0}
			maxHeight={LINKS_MAX_HEIGHT}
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
					getItemLayout={getItemLayout}
					// A definite height rather than a cap: a list given only a
					// maximum has an indefinite one and never virtualizes.
					style={{
						height: Math.min(LINKS_MAX_HEIGHT, links.length * LINK_ROW_HEIGHT),
					}}
					initialNumToRender={10}
					maxToRenderPerBatch={10}
					windowSize={9}
					removeClippedSubviews
					renderItem={({ item }) => (
						<Pressable
							accessibilityRole="button"
							accessibilityLabel={`Download ${item.label}`}
							onPress={() => onSelect(item)}
							style={({ pressed }) => ({
								opacity: pressed ? 0.6 : 1,
								height: LINK_ROW_HEIGHT,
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
