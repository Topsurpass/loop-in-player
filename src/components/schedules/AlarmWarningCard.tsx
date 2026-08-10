import { View } from "react-native";
import { TriangleAlert } from "lucide-react-native";

import type { AlarmWarning } from "../../services/scheduler/alarmWarnings";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { Text } from "../ui/Text";
import { useThemeColors } from "../../theme/ThemeProvider";

export interface AlarmWarningCardProps {
	warning: AlarmWarning;
	onPress: () => void;
}

/**
 * Explains one Android setting that is stopping schedules from behaving.
 *
 * Says what happens rather than naming the permission. "Schedules may run late"
 * is something a user can decide about; "SCHEDULE_EXACT_ALARM is not granted" is
 * not.
 */
export function AlarmWarningCard({ warning, onPress }: AlarmWarningCardProps) {
	const colors = useThemeColors();

	return (
		<Card className="mb-3 p-4">
			<View className="flex-row items-center gap-2">
				<TriangleAlert size={15} color={colors.danger} />
				<Text variant="subtitle" className="text-content flex-1">
					{warning.title}
				</Text>
			</View>

			<Text variant="small" className="text-content-secondary mt-2">
				{warning.description}
			</Text>

			<Button
				label={warning.actionLabel}
				variant="ghost"
				className="mt-3 self-start"
				onPress={onPress}
			/>
		</Card>
	);
}
