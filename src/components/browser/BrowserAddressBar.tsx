import { useEffect, useState } from "react";
import { TextInput, View } from "react-native";
import {
	ChevronLeft,
	ChevronRight,
	RotateCw,
	Search,
	X,
} from "lucide-react-native";

import { IconButton } from "../ui/IconButton";
import { displayAddress } from "../../services/web-import";
import { radii, spacing } from "../../theme/tokens";
import { useThemeColors } from "../../theme/ThemeProvider";

export interface BrowserAddressBarProps {
	/** Where the WebView actually is, which may differ from what is typed. */
	url: string;
	loading: boolean;
	canGoBack: boolean;
	canGoForward: boolean;
	onSubmit: (text: string) => void;
	onBack: () => void;
	onForward: () => void;
	onReload: () => void;
	onStop: () => void;
}

/**
 * Address bar and the four navigation controls.
 *
 * Shows a shortened address while unfocused and the full URL once focused,
 * which is what every mobile browser does: the tidy version is for reading and
 * the complete one is for editing.
 */
export function BrowserAddressBar({
	url,
	loading,
	canGoBack,
	canGoForward,
	onSubmit,
	onBack,
	onForward,
	onReload,
	onStop,
}: BrowserAddressBarProps) {
	const colors = useThemeColors();
	const [focused, setFocused] = useState(false);
	const [text, setText] = useState(url);

	// Follow the WebView as it navigates, but never while the user is typing:
	// a redirect mid-edit would otherwise replace what they had entered.
	useEffect(() => {
		if (!focused) setText(url);
	}, [focused, url]);

	return (
		<View className="flex-row items-center gap-1">
			<IconButton
				accessibilityLabel="Back"
				onPress={onBack}
				disabled={!canGoBack}
				className={canGoBack ? "" : "opacity-30"}
			>
				<ChevronLeft size={22} color={colors.textPrimary} />
			</IconButton>

			<IconButton
				accessibilityLabel="Forward"
				onPress={onForward}
				disabled={!canGoForward}
				className={canGoForward ? "" : "opacity-30"}
			>
				<ChevronRight size={22} color={colors.textPrimary} />
			</IconButton>

			<View
				className="bg-surface-elevated flex-1 flex-row items-center"
				style={{
					borderRadius: radii.pill,
					paddingHorizontal: spacing.sm,
					height: 40,
				}}
			>
				<Search size={15} color={colors.textTertiary} />
				<TextInput
					value={focused ? text : displayAddress(text)}
					onChangeText={setText}
					onFocus={() => setFocused(true)}
					onBlur={() => setFocused(false)}
					onSubmitEditing={() => onSubmit(text)}
					placeholder="Search or enter address"
					placeholderTextColor={colors.textTertiary}
					accessibilityLabel="Address and search"
					returnKeyType="go"
					autoCapitalize="none"
					autoCorrect={false}
					// A URL is not a sentence, and autocorrect on one is a bug
					// generator. `url` also gets the keyboard a slash and a dot.
					keyboardType="url"
					selectTextOnFocus
					style={{
						flex: 1,
						marginLeft: spacing.xs,
						color: colors.textPrimary,
						fontSize: 14,
						// Android centres poorly without this and the text sits high.
						paddingVertical: 0,
					}}
				/>
			</View>

			{loading ? (
				<IconButton accessibilityLabel="Stop loading" onPress={onStop}>
					<X size={20} color={colors.textPrimary} />
				</IconButton>
			) : (
				<IconButton accessibilityLabel="Reload" onPress={onReload}>
					<RotateCw size={18} color={colors.textPrimary} />
				</IconButton>
			)}
		</View>
	);
}
