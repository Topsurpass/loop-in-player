import { decodeAudioData } from 'react-native-audio-api';
import { File } from 'expo-file-system';

import type { Track } from '../../types';
import { encodeWav } from '../loop-export/wavEncoder';
import {
  getLibraryDirectory,
  toSandboxTrack,
  uniqueDestination,
} from '../media-library/importFiles';
import { planAlignment } from './alignment';
import { mixOverdub, resampleLinear, toMono, type MixGains } from './mixer';
import { overdubFilename } from './overdubName';

/**
 * Turning a backing track and a recording into one finished file.
 *
 * Both are decoded to float samples, aligned, summed and written back out as a
 * WAV in the library folder, so a take becomes an ordinary track: it can be
 * played, looped, renamed, scheduled and shared like anything else.
 */

/**
 * Longest source this will decode.
 *
 * Same reasoning as the loop export, doubled because an overdub holds two
 * decoded buffers and the mix at once. `decodeAudioData` expands the entire
 * file before anything can be done with it, at roughly 21MB per stereo minute,
 * so an unbounded version takes the app down on a long recording rather than
 * failing with a sentence.
 */
export const MAX_OVERDUB_SOURCE_SECONDS = 10 * 60;

export interface MixdownOptions {
  track: Track;
  /** Where the recorder wrote the take. */
  voiceUri: string;
  /** Player position at the instant recording started. */
  anchorSeconds: number;
  latencyMs: number;
  gains: MixGains;
  /** Portion of the backing track to keep. Defaults to all of it. */
  startSeconds?: number;
  endSeconds?: number;
  /** Injected so the filename is deterministic under test. */
  now?: Date;
}

export type MixdownResult =
  | {
      ok: true;
      track: Track;
      /** True when levels were pulled down to stop the mix clipping. */
      limited: boolean;
      durationSeconds: number;
    }
  | { ok: false; message: string };

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export async function mixdownOverdub(options: MixdownOptions): Promise<MixdownResult> {
  const { track } = options;

  if (track.duration > MAX_OVERDUB_SOURCE_SECONDS) {
    return {
      ok: false,
      message: `Mixing decodes the whole track, and this one is longer than ${
        MAX_OVERDUB_SOURCE_SECONDS / 60
      } minutes.`,
    };
  }

  let music;
  let voice;
  try {
    music = await decodeAudioData(track.uri);
  } catch (error) {
    return { ok: false, message: `The backing track could not be decoded. ${describe(error)}` };
  }
  try {
    voice = await decodeAudioData(options.voiceUri);
  } catch (error) {
    return { ok: false, message: `The recording could not be decoded. ${describe(error)}` };
  }

  const sampleRate = music.sampleRate;
  if (!Number.isFinite(sampleRate) || sampleRate <= 0) {
    return { ok: false, message: 'The backing track has no usable sample rate.' };
  }

  const startSeconds = Math.max(0, options.startSeconds ?? 0);
  const musicDuration = music.length / sampleRate;
  const endSeconds = Math.min(musicDuration, options.endSeconds ?? musicDuration);
  const regionSeconds = Math.max(0, endSeconds - startSeconds);

  // Pull the region out rather than the whole file, so recording over one verse
  // does not carry the rest of the song into memory a second time.
  const startFrame = Math.min(music.length, Math.round(startSeconds * sampleRate));
  const regionFrames = Math.min(
    music.length - startFrame,
    Math.round(regionSeconds * sampleRate),
  );

  const musicChannels: Float32Array[] = [];
  for (let channel = 0; channel < music.numberOfChannels; channel += 1) {
    const slice = new Float32Array(Math.max(0, regionFrames));
    if (regionFrames > 0) music.copyFromChannel(slice, channel, startFrame);
    musicChannels.push(slice);
  }

  // A voice is one performer in the middle of the image, so it is folded to
  // mono before anything else. It also halves the work in the mix loop.
  const voiceChannels: Float32Array[] = [];
  for (let channel = 0; channel < voice.numberOfChannels; channel += 1) {
    const whole = new Float32Array(voice.length);
    voice.copyFromChannel(whole, channel, 0);
    voiceChannels.push(whole);
  }

  // The recorder and the source file do not have to agree on a rate. Mixing
  // across a mismatch does not glitch, it detunes the voice and drifts it
  // steadily out of time, which reads as a latency problem and is not one.
  const voiceMono = resampleLinear(toMono(voiceChannels), voice.sampleRate, sampleRate);

  const plan = planAlignment({
    anchorSeconds: options.anchorSeconds,
    latencyMs: options.latencyMs,
    startSeconds,
    regionSeconds,
    voiceSeconds: voiceMono.length / sampleRate,
    sampleRate,
  });

  if (plan.outputSamples <= 0) {
    return { ok: false, message: 'There is nothing to mix: no music and no recording.' };
  }

  const mixed = mixOverdub(musicChannels, voiceMono, plan, options.gains);

  try {
    const filename = overdubFilename(track.title, track.artist, options.now ?? new Date());
    const destination = uniqueDestination(getLibraryDirectory(), filename);

    destination.create();
    destination.write(encodeWav(mixed.channels, sampleRate));

    const saved = await toSandboxTrack(new File(destination.uri));
    if (!saved) {
      // The bytes were written but will not decode back. Leaving the file would
      // put a row in the library that never opens.
      try {
        if (destination.exists) destination.delete();
      } catch {
        // Nothing useful to do if the cleanup also fails.
      }
      return { ok: false, message: 'The mix was written but could not be read back.' };
    }

    return {
      ok: true,
      track: saved,
      limited: mixed.limiterGain !== 1,
      durationSeconds: plan.outputSamples / sampleRate,
    };
  } catch (error) {
    return { ok: false, message: `The mix could not be saved. ${describe(error)}` };
  }
}
