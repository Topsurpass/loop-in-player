import { View } from "react-native";
import { Minus, Plus } from "lucide-react-native";

import { IconButton } from "./IconButton";
import { Text } from "./Text";
import { radii, spacing } from "../../theme/tokens";
import { useThemeColors } from "../../theme/ThemeProvider";

export interface StepperProps {
	label: string;
	/** Rendered value, already formatted. */
	display: string;
	value: number;
	min: number;
	max: number;
	step: number;
	onChange: (value: number) => void;
	/** Extra line under the label, for saying what the control does. */
	hint?: string;
}

/**
 * Numeric control built from two buttons and a readout.
 *
 * A slider is the obvious choice and the wrong one here. The values that matter
 * are milliseconds of latency, where being ten out is audible, and a thumb
 * dragged across a phone screen cannot reliably hit one step in fifty. Buttons
 * are exact, work for someone who cannot make a precise drag, and let the
 * screen reader announce the value rather than a percentage of a track.
 */
export function Stepper({
	label,
	display,
	value,
	min,
	max,
	step,
	onChange,
	hint,
}: StepperProps) {
	const colors = useThemeColors();

	const canDecrease = value > min;
	const canIncrease = value < max;

	// Clamped here rather than by the caller, so no screen can push a control
	// past its own range.
	const nudge = (delta: number) =>
		onChange(Math.min(max, Math.max(min, value + delta)));

	return (
		<View className="mb-4">
			<Text variant="small" className="text-content-secondary mb-1">
				{label}
			</Text>
			{hint ? (
				<Text variant="caption" className="text-content-tertiary mb-2">
					{hint}
				</Text>
			) : null}

			<View className="flex-row items-center gap-2">
				<IconButton
					accessibilityLabel={`Decrease ${label}`}
					surface="muted"
					disabled={!canDecrease}
					className={canDecrease ? "" : "opacity-30"}
					onPress={() => nudge(-step)}
				>
					<Minus size={18} color={colors.textPrimary} />
				</IconButton>

				<View
					className="bg-surface border-border flex-1 items-center justify-center border"
					style={{ height: 44, borderRadius: radii.md, paddingHorizontal: spacing.md }}
					accessibilityRole="adjustable"
					accessibilityLabel={label}
					accessibilityValue={{ text: display, min, max, now: value }}
				>
					<Text variant="mono" className="text-content">
						{display}
					</Text>
				</View>

				<IconButton
					accessibilityLabel={`Increase ${label}`}
					surface="muted"
					disabled={!canIncrease}
					className={canIncrease ? "" : "opacity-30"}
					onPress={() => nudge(step)}
				>
					<Plus size={18} color={colors.textPrimary} />
				</IconButton>
			</View>
		</View>
	);
}
