import { useCallback, useMemo } from 'react';
import * as Haptics from 'expo-haptics';

import type { LoopMarker, LoopRegion } from '../types';
import { audioService } from '../services/audio-engine';
import { validateRegion, type RegionValidation } from '../services/loop-engine';
import { useLoopStore } from '../stores/useLoopStore';
import { usePlaybackStore } from '../stores/usePlaybackStore';
import { useSettingsStore } from '../stores/useSettingsStore';

export interface LoopControlsApi {
  a: number | null;
  b: number | null;
  enabled: boolean;
  /** Valid region, or null when the pair is incomplete or illegal. */
  region: LoopRegion | null;
  /** Why the current pair is not usable, for the inline hint under the markers. */
  validation: RegionValidation;
  /** True when this track already has a loop stored. */
  isSaved: boolean;
  nudgeSeconds: number;

  setAAtPlayhead: () => void;
  setBAtPlayhead: () => void;
  setRegion: (region: LoopRegion) => void;
  nudge: (marker: LoopMarker, direction: 1 | -1) => void;
  toggle: () => void;
  clear: () => void;
  save: () => boolean;
  removeSaved: () => void;
  playFromA: () => void;
}

/**
 * Everything the player screen needs to drive the A-B loop.
 *
 * Validation is delegated to the loop engine so the UI and the playback logic
 * can never disagree about whether a region is legal, and every mutation ends
 * with `audioService.syncLoop()` so the running loop picks up the change on the
 * next boundary rather than at the next poll.
 */
export function useLoopControls(): LoopControlsApi {
  const a = useLoopStore((state) => state.a);
  const b = useLoopStore((state) => state.b);
  const enabled = useLoopStore((state) => state.enabled);
  const savedLoops = useLoopStore((state) => state.savedLoops);
  const duration = usePlaybackStore((state) => state.duration);
  const currentTrackId = usePlaybackStore((state) => state.currentTrackId);
  const nudgeSeconds = useSettingsStore((state) => state.settings.loopNudgeSeconds);
  const hapticsEnabled = useSettingsStore((state) => state.settings.hapticsEnabled);

  const validation = useMemo(() => validateRegion(a, b, duration), [a, b, duration]);
  const region = validation.ok ? validation.region : null;

  const tap = useCallback(() => {
    if (hapticsEnabled) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, [hapticsEnabled]);

  const setAAtPlayhead = useCallback(() => {
    // Read the live playhead rather than the last rendered progress value, so
    // the marker lands where the user heard it, not up to 100ms earlier.
    useLoopStore.getState().setA(audioService.getPosition());
    tap();
    audioService.syncLoop();
  }, [tap]);

  const setBAtPlayhead = useCallback(() => {
    useLoopStore.getState().setB(audioService.getPosition());
    tap();
    audioService.syncLoop();
  }, [tap]);

  const setRegion = useCallback((next: LoopRegion) => {
    useLoopStore.getState().setRegion(next);
    audioService.syncLoop();
  }, []);

  const nudge = useCallback(
    (marker: LoopMarker, direction: 1 | -1) => {
      useLoopStore.getState().nudge(marker, direction * nudgeSeconds, duration);
      tap();
      audioService.syncLoop();
    },
    [duration, nudgeSeconds, tap],
  );

  const toggle = useCallback(() => {
    useLoopStore.getState().toggleEnabled();
    tap();
    audioService.syncLoop();
  }, [tap]);

  const clear = useCallback(() => {
    useLoopStore.getState().clear();
    audioService.syncLoop();
  }, []);

  const save = useCallback(() => {
    if (!currentTrackId) return false;
    const saved = useLoopStore.getState().saveCurrent(currentTrackId, duration);
    if (saved && hapticsEnabled) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
    return saved;
  }, [currentTrackId, duration, hapticsEnabled]);

  const removeSaved = useCallback(() => {
    if (currentTrackId) useLoopStore.getState().removeSaved(currentTrackId);
  }, [currentTrackId]);

  const playFromA = useCallback(() => {
    if (region) void audioService.playLoopRegion(region.start);
  }, [region]);

  const isSaved = currentTrackId != null && savedLoops[currentTrackId] != null;

  // Memoised so the loop panel is not handed a brand new object ten times a
  // second by the progress ticker re-rendering the player screen.
  return useMemo(
    () => ({
      a,
      b,
      enabled,
      region,
      validation,
      isSaved,
      nudgeSeconds,
      setAAtPlayhead,
      setBAtPlayhead,
      setRegion,
      nudge,
      toggle,
      clear,
      save,
      removeSaved,
      playFromA,
    }),
    [
      a,
      b,
      enabled,
      region,
      validation,
      isSaved,
      nudgeSeconds,
      setAAtPlayhead,
      setBAtPlayhead,
      setRegion,
      nudge,
      toggle,
      clear,
      save,
      removeSaved,
      playFromA,
    ],
  );
}
