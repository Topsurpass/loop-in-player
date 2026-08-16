import { decodeAudioData } from 'react-native-audio-api';
import { Directory, File, Paths } from 'expo-file-system';

import { encodeWav } from '../loop-export/wavEncoder';
import {
  detectOnset,
  generateClick,
  measureLatency,
  type LatencyMeasurement,
} from './clickDetect';
import { toMono } from './mixer';

/**
 * The file and decode half of latency measurement.
 *
 * The judgement lives in `clickDetect.ts` and is pure. This part only writes a
 * click somewhere playable and reads a recording back, so the thing that
 * decides the number stays testable without a microphone.
 */

const CALIBRATION_FOLDER = 'overdub-calibration';
const CLICK_FILENAME = 'click.wav';
const CLICK_SAMPLE_RATE = 44_100;

/**
 * Silence recorded before the click is played.
 *
 * Two jobs. It gives the detector a stretch of room tone to measure a noise
 * floor from, and it absorbs the fact that opening a microphone is not
 * instantaneous: a click played the moment recording starts can land before the
 * input stream is actually running and never appear at all.
 */
export const CLICK_DELAY_SECONDS = 0.5;

/** Long enough to catch a click on a slow device without a long wait. */
export const CALIBRATION_RECORD_SECONDS = 2;

/** Write the click somewhere a player can reach, returning its uri. */
export function prepareClickFile(): string {
  const directory = new Directory(Paths.cache, CALIBRATION_FOLDER);
  if (!directory.exists) directory.create({ intermediates: true });

  const file = new File(directory, CLICK_FILENAME);
  if (file.exists) file.delete();

  file.create();
  file.write(encodeWav([generateClick(CLICK_SAMPLE_RATE)], CLICK_SAMPLE_RATE));

  return file.uri;
}

export type CalibrationOutcome =
  | { ok: true; measurement: LatencyMeasurement }
  | { ok: false; message: string };

/**
 * Decode a calibration take and work out the round trip.
 *
 * Failure here is expected often enough to be worth wording well: the phone was
 * muted, the click went to headphones the microphone cannot hear, or the room
 * was too loud. Guessing in any of those cases would bake a wrong number into
 * every future take.
 */
export async function analyseCalibrationRecording(
  uri: string,
): Promise<CalibrationOutcome> {
  let decoded;
  try {
    decoded = await decodeAudioData(uri);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    return { ok: false, message: `The test recording could not be read. ${detail}` };
  }

  const channels: Float32Array[] = [];
  for (let channel = 0; channel < decoded.numberOfChannels; channel += 1) {
    const whole = new Float32Array(decoded.length);
    decoded.copyFromChannel(whole, channel, 0);
    channels.push(whole);
  }

  const onset = detectOnset(toMono(channels), decoded.sampleRate);
  if (!onset) {
    return {
      ok: false,
      message:
        'The click was not heard. Turn the volume up, take your headphones off so the speaker can be picked up, and try somewhere quieter.',
    };
  }

  const measurement = measureLatency(onset, CLICK_DELAY_SECONDS);
  if (!measurement) {
    return {
      ok: false,
      message: 'That measurement did not make sense. Try again somewhere quieter.',
    };
  }

  return { ok: true, measurement };
}
