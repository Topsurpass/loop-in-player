import { View } from "react-native";

import { BottomSheet } from "../ui/BottomSheet";
import { Button } from "../ui/Button";
import { Stepper } from "../ui/Stepper";
import { Text } from "../ui/Text";
import { useLatencyCalibration } from "../../hooks/useLatencyCalibration";
import {
	MAX_LATENCY_MS,
	MIN_LATENCY_MS,
	describeLatency,
} from "../../services/overdub";
import {
	MAX_COUNT_IN_SECONDS,
	MAX_GAIN,
	MIN_GAIN,
	useOverdubStore,
} from "../../stores/useOverdubStore";

export interface OverdubSettingsSheetProps {
	visible: boolean;
	onClose: () => void;
}

function percent(gain: number): string {
	return `${Math.round(gain * 100)}%`;
}

/**
 * The adjustment controls: sync, levels, and the count-in.
 *
 * Sync comes first because it is the one that decides whether a take is usable.
 * Levels only decide whether it is a good balance, which can be fixed by
 * recording again; timing cannot.
 */
export function OverdubSettingsSheet({
	visible,
	onClose,
}: OverdubSettingsSheetProps) {
	const settings = useOverdubStore((state) => state.settings);
	const update = useOverdubStore((state) => state.update);
	const calibration = useLatencyCalibration();

	return (
		<BottomSheet visible={visible} onClose={onClose} title="Adjustments" maxHeight={560}>
			{/*
				No ScrollView here. The sheet already provides one, and two nested
				vertical scroll views fight each other: the inner one gets
				unbounded height from the outer and neither scrolls properly.
			*/}
			<View>
				<Stepper
					label="Sync"
					hint="How far the voice moves to line up with the music. Raise it if your voice sounds late."
					display={describeLatency(settings.latencyMs)}
					value={settings.latencyMs}
					min={MIN_LATENCY_MS}
					max={MAX_LATENCY_MS}
					step={10}
					onChange={(latencyMs) => update({ latencyMs })}
				/>

				<View className="mb-5">
					<Button
						label={
							calibration.phase === "listening"
								? "Listening..."
								: calibration.phase === "analysing"
									? "Working it out..."
									: "Measure it for me"
						}
						variant="secondary"
						fullWidth
						loading={
							calibration.phase === "listening" ||
							calibration.phase === "analysing"
						}
						onPress={calibration.run}
					/>

					<Text variant="caption" className="text-content-tertiary mt-2">
						Plays a click and listens for it coming back, which measures this
						device exactly. Take your headphones off first and turn the volume
						up, because the microphone has to hear the speaker.
					</Text>

					{calibration.phase === "done" && calibration.measuredMs != null ? (
						<Text variant="small" className="text-accent mt-2">
							Measured {calibration.measuredMs} ms and saved it.
						</Text>
					) : null}

					{calibration.error ? (
						<Text variant="small" className="text-danger mt-2">
							{calibration.error}
						</Text>
					) : null}
				</View>

				<Stepper
					label="Music level"
					display={percent(settings.musicGain)}
					value={settings.musicGain}
					min={MIN_GAIN}
					max={MAX_GAIN}
					step={0.05}
					onChange={(musicGain) => update({ musicGain })}
				/>

				<Stepper
					label="Voice level"
					display={percent(settings.voiceGain)}
					value={settings.voiceGain}
					min={MIN_GAIN}
					max={MAX_GAIN}
					step={0.05}
					onChange={(voiceGain) => update({ voiceGain })}
				/>

				<Stepper
					label="Count-in"
					hint="Music-only lead-in before recording starts."
					display={
						settings.countInSeconds === 0 ? "Off" : `${settings.countInSeconds}s`
					}
					value={settings.countInSeconds}
					min={0}
					max={MAX_COUNT_IN_SECONDS}
					step={1}
					onChange={(countInSeconds) => update({ countInSeconds })}
				/>

				<Text variant="caption" className="text-content-tertiary mt-1">
					Use headphones to record. Through the speaker, the microphone picks the
					backing track up as well as your voice, and it ends up twice in the
					mix.
				</Text>
			</View>
		</BottomSheet>
	);
}
