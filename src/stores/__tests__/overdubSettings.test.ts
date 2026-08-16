import { MAX_LATENCY_MS, MIN_LATENCY_MS } from '../../services/overdub/alignment';
import {
  DEFAULT_OVERDUB_SETTINGS,
  MAX_COUNT_IN_SECONDS,
  MAX_GAIN,
  MIN_GAIN,
  useOverdubStore,
} from '../useOverdubStore';

/**
 * These settings feed straight into the mix, so a bad value does not surface as
 * a validation error, it surfaces as a ruined take. Everything is clamped on
 * the way in rather than trusted.
 */
beforeEach(() => {
  useOverdubStore.getState().reset();
});

describe('useOverdubStore', () => {
  it('starts with the backing track sitting under the voice', () => {
    const { settings } = useOverdubStore.getState();
    expect(settings.musicGain).toBeLessThan(settings.voiceGain);
    expect(settings.calibrated).toBe(false);
  });

  it('keeps a value inside range', () => {
    useOverdubStore.getState().update({ musicGain: 0.6 });
    expect(useOverdubStore.getState().settings.musicGain).toBe(0.6);
  });

  it.each([
    ['musicGain', MAX_GAIN + 5, MAX_GAIN],
    ['musicGain', -3, MIN_GAIN],
    ['voiceGain', MAX_GAIN + 5, MAX_GAIN],
    ['voiceGain', -3, MIN_GAIN],
  ] as const)('clamps %s from %p to %p', (key, input, expected) => {
    useOverdubStore.getState().update({ [key]: input });
    expect(useOverdubStore.getState().settings[key]).toBe(expected);
  });

  // Repeated float addition from the stepper otherwise persists 0.8500000000000001.
  it('rounds gains to a hundredth', () => {
    useOverdubStore.getState().update({ voiceGain: 0.8500000000000001 });
    expect(useOverdubStore.getState().settings.voiceGain).toBe(0.85);
  });

  it.each([
    [MAX_LATENCY_MS + 400, MAX_LATENCY_MS],
    [MIN_LATENCY_MS - 400, MIN_LATENCY_MS],
  ])('clamps latency %p to %p', (input, expected) => {
    useOverdubStore.getState().update({ latencyMs: input });
    expect(useOverdubStore.getState().settings.latencyMs).toBe(expected);
  });

  it.each([
    [MAX_COUNT_IN_SECONDS + 10, MAX_COUNT_IN_SECONDS],
    [-4, 0],
    [2.6, 3],
  ])('clamps count-in %p to %p', (input, expected) => {
    useOverdubStore.getState().update({ countInSeconds: input });
    expect(useOverdubStore.getState().settings.countInSeconds).toBe(expected);
  });

  it('leaves untouched fields alone', () => {
    useOverdubStore.getState().update({ voiceGain: 0.5 });
    const { settings } = useOverdubStore.getState();
    expect(settings.musicGain).toBe(DEFAULT_OVERDUB_SETTINGS.musicGain);
    expect(settings.countInSeconds).toBe(DEFAULT_OVERDUB_SETTINGS.countInSeconds);
  });

  // The flag is what stops the screen nagging about an unmeasured device, so it
  // must only be set by an actual measurement.
  it('marks the device calibrated when a measurement is applied', () => {
    useOverdubStore.getState().applyMeasuredLatency(87);
    const { settings } = useOverdubStore.getState();
    expect(settings.latencyMs).toBe(87);
    expect(settings.calibrated).toBe(true);
  });

  it('does not mark it calibrated when the slider is nudged', () => {
    useOverdubStore.getState().update({ latencyMs: 87 });
    expect(useOverdubStore.getState().settings.calibrated).toBe(false);
  });

  it('clamps a measurement too, however it was arrived at', () => {
    useOverdubStore.getState().applyMeasuredLatency(99_999);
    expect(useOverdubStore.getState().settings.latencyMs).toBe(MAX_LATENCY_MS);
  });

  it('restores every default on reset', () => {
    useOverdubStore.getState().update({ musicGain: 0.1, countInSeconds: 8 });
    useOverdubStore.getState().applyMeasuredLatency(200);
    useOverdubStore.getState().reset();
    expect(useOverdubStore.getState().settings).toEqual(DEFAULT_OVERDUB_SETTINGS);
  });
});
