import { View } from "react-native";
import { CircleAlert, CircleCheck, Download } from "lucide-react-native";

import type { ActiveDownload, DownloadNotice } from "../../hooks/useWebImport";
import { Button } from "../ui/Button";
import { Text } from "../ui/Text";
import { formatTransfer, transferRatio } from "../../lib/utils/bytes";
import { radii, spacing } from "../../theme/tokens";
import { useThemeColors } from "../../theme/ThemeProvider";

export interface DownloadBarProps {
	active: ActiveDownload | null;
	notice: DownloadNotice | null;
	onCancel: () => void;
	onDismiss: () => void;
}

function noticeText(notice: DownloadNotice): { text: string; ok: boolean } {
	switch (notice.kind) {
		case "saved":
			return { text: `Saved ${notice.title} to your library`, ok: true };
		case "cancelled":
			return { text: "Download cancelled", ok: true };
		case "unplayable":
			// The extension or content type said audio and the bytes disagreed.
			// Usually a login page, an expired link, or a DRM container.
			return {
				text: "That file is not audio LoopWave can play",
				ok: false,
			};
		case "already-downloading":
			return { text: "One download at a time. Let this one finish.", ok: false };
		case "failed":
			return { text: notice.message, ok: false };
	}
}

/**
 * Progress while downloading, then the result.
 *
 * Sits above the page rather than replacing it, so the user can keep reading
 * while a file comes down and can see what happened without losing their place.
 */
export function DownloadBar({
	active,
	notice,
	onCancel,
	onDismiss,
}: DownloadBarProps) {
	const colors = useThemeColors();

	if (active) {
		const ratio = transferRatio(active.bytesWritten, active.totalBytes);

		return (
			<View
				className="bg-surface-elevated"
				style={{ borderRadius: radii.md, padding: spacing.md }}
			>
				<View className="flex-row items-center gap-2">
					<Download size={15} color={colors.accent} />
					<Text
						variant="small"
						numberOfLines={1}
						className="text-content flex-1"
					>
						{active.link.filename}
					</Text>
					<Button label="Cancel" variant="ghost" size="md" onPress={onCancel} />
				</View>

				{/*
					A determinate bar only when the server sent a Content-Length.
					Faking one from an unknown total gives a bar that never moves,
					which reads as a hang.
				*/}
				<View
					className="bg-surface mt-2 overflow-hidden"
					style={{ height: 4, borderRadius: radii.pill }}
					accessibilityRole="progressbar"
					accessibilityValue={
						ratio == null
							? { text: "Downloading, size unknown" }
							: { min: 0, max: 100, now: Math.round(ratio * 100) }
					}
				>
					{ratio != null ? (
						<View
							style={{
								width: `${ratio * 100}%`,
								height: "100%",
								backgroundColor: colors.accent,
							}}
						/>
					) : null}
				</View>

				<Text variant="caption" className="text-content-tertiary mt-1.5">
					{formatTransfer(active.bytesWritten, active.totalBytes)}
				</Text>
			</View>
		);
	}

	if (!notice) return null;

	const { text, ok } = noticeText(notice);

	return (
		<View
			className="bg-surface-elevated flex-row items-center gap-2"
			style={{ borderRadius: radii.md, padding: spacing.md }}
			accessibilityLiveRegion="polite"
		>
			{ok ? (
				<CircleCheck size={15} color={colors.accent} />
			) : (
				<CircleAlert size={15} color={colors.danger} />
			)}
			<Text variant="small" numberOfLines={2} className="text-content flex-1">
				{text}
			</Text>
			<Button label="Dismiss" variant="ghost" size="md" onPress={onDismiss} />
		</View>
	);
}
