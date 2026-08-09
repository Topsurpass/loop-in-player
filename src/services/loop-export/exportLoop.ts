import { decodeAudioData } from 'react-native-audio-api';

import type { LoopRegion, Track } from '../../types';
import { loopClipFilename } from './clipName';
import { sampleBoundsFor } from './regionBounds';
import { encodeWav } from './wavEncoder';

/**
 * Longest track this will decode.
 *
 * `decodeAudioData` expands the whole file into float samples before anything
 * can be sliced out of it: stereo CD quality is about 21MB per minute in memory,
 * so an hour long recording would ask for well over a gigabyte and take the app
 * down. Loops are practice passages inside songs, so refusing past twenty
 * minutes costs nothing real and turns a crash into a sentence.
 */
export const MAX_EXPORT_SOURCE_SECONDS = 20 * 60;

export interface LoopClip {
  bytes: Uint8Array;
  filename: string;
  /** Length of the exported audio, for the confirmation message. */
  durationSeconds: number;
}

export type ExportResult =
  | { ok: true; clip: LoopClip }
  | { ok: false; message: string };

/**
 * Cut the A-B region out of a track as a playable WAV.
 *
 * Decoding is done through `react-native-audio-api`, which implements the Web
 * Audio decoder on iOS, Android and web alike, so there is one code path for
 * all three. It replaced ffmpeg-kit, which was retired in early 2025 with its
 * binaries pulled and is no longer installable.
 */
export async function exportLoopClip(track: Track, region: LoopRegion): Promise<ExportResult> {
  if (track.duration > MAX_EXPORT_SOURCE_SECONDS) {
    return {
      ok: false,
      message: `Sharing a loop needs to decode the whole track, and this one is longer than ${
        MAX_EXPORT_SOURCE_SECONDS / 60
      } minutes.`,
    };
  }

  let decoded;
  try {
    decoded = await decodeAudioData(track.uri);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    return { ok: false, message: `That file could not be decoded. ${detail}` };
  }

  const bounds = sampleBoundsFor(region, decoded.sampleRate, decoded.length);
  if (!bounds) {
    return { ok: false, message: 'The loop does not line up with any audio in this track.' };
  }

  // `copyFromChannel` fills a buffer sized to the region, so only the slice is
  // held rather than a second copy of every channel.
  const channels: Float32Array[] = [];
  for (let channel = 0; channel < decoded.numberOfChannels; channel += 1) {
    const slice = new Float32Array(bounds.frames);
    decoded.copyFromChannel(slice, channel, bounds.start);
    channels.push(slice);
  }

  if (channels.length === 0) {
    return { ok: false, message: 'That file has no audio channels to export.' };
  }

  return {
    ok: true,
    clip: {
      bytes: encodeWav(channels, decoded.sampleRate),
      filename: loopClipFilename(track, region),
      durationSeconds: bounds.frames / decoded.sampleRate,
    },
  };
}
