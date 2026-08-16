import { View } from "react-native";
import { Globe } from "lucide-react-native";

import { Text } from "../ui/Text";
import { useThemeColors } from "../../theme/ThemeProvider";

/** Shown before anything is loaded, so the browser does not open onto a void. */
export function BrowserStartPage() {
	const colors = useThemeColors();

	return (
		<View className="flex-1 items-center justify-center">
			<Globe size={48} color={colors.textTertiary} strokeWidth={1.5} />
			<Text variant="small" className="text-content-tertiary mt-4">
				Search or enter an address
			</Text>
		</View>
	);
}
