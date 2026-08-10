import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import type { PlaybackSchedule, TrackId, Weekday } from '../types';
import { hashToId } from '../lib/utils/hash';
import { initialHydration, persistConfig, StorageKeys, type HydrationSlice } from '../services/storage/persist';

export interface ScheduleDraft {
  label: string;
  trackIds: TrackId[];
  hour: number;
  minute: number;
  weekdays: Weekday[];
  startSavedLoop: boolean;
}

interface ScheduleState extends HydrationSlice {
  schedules: PlaybackSchedule[];

  create: (draft: ScheduleDraft) => PlaybackSchedule;
  update: (id: string, patch: Partial<ScheduleDraft>) => void;
  setEnabled: (id: string, enabled: boolean) => void;
  remove: (id: string) => void;
  /** Stamp a schedule as fired, which is what stops it repeating within a minute. */
  markFired: (id: string, firedAt: number) => void;
  /** Drop a deleted track from every schedule, disabling any left with nothing. */
  purgeTrack: (trackId: TrackId) => void;
  migrateTrackId: (fromId: TrackId, toId: TrackId) => void;
}

/**
 * Saved playback schedules.
 *
 * Only the user's intent lives here. Deciding when a schedule next fires is
 * `services/scheduler/recurrence.ts`, which is pure and tested; this store never
 * computes a time itself.
 */
export const useScheduleStore = create<ScheduleState>()(
  persist(
    (set) => ({
      ...initialHydration,
      schedules: [],

      create: (draft) => {
        const schedule: PlaybackSchedule = {
          id: `sch_${hashToId(`${draft.label}:${Date.now()}:${Math.random()}`)}`,
          label: draft.label.trim() || 'Scheduled playback',
          trackIds: draft.trackIds,
          hour: draft.hour,
          minute: draft.minute,
          weekdays: draft.weekdays,
          startSavedLoop: draft.startSavedLoop,
          enabled: true,
          createdAt: Date.now(),
          lastFiredAt: null,
        };
        set((state) => ({ schedules: [schedule, ...state.schedules] }));
        return schedule;
      },

      update: (id, patch) =>
        set((state) => ({
          schedules: state.schedules.map((schedule) =>
            schedule.id === id
              ? {
                  ...schedule,
                  ...patch,
                  label: (patch.label ?? schedule.label).trim() || schedule.label,
                  // Editing re-arms a one-off that had already run.
                  lastFiredAt: null,
                }
              : schedule,
          ),
        })),

      setEnabled: (id, enabled) =>
        set((state) => ({
          schedules: state.schedules.map((schedule) =>
            schedule.id === id
              ? { ...schedule, enabled, lastFiredAt: enabled ? null : schedule.lastFiredAt }
              : schedule,
          ),
        })),

      remove: (id) =>
        set((state) => ({ schedules: state.schedules.filter((s) => s.id !== id) })),

      markFired: (id, firedAt) =>
        set((state) => ({
          schedules: state.schedules.map((schedule) =>
            schedule.id === id ? { ...schedule, lastFiredAt: firedAt } : schedule,
          ),
        })),

      purgeTrack: (trackId) =>
        set((state) => ({
          schedules: state.schedules.map((schedule) => {
            if (!schedule.trackIds.includes(trackId)) return schedule;
            const trackIds = schedule.trackIds.filter((id) => id !== trackId);
            // A schedule with nothing left to play is switched off rather than
            // deleted, so the user sees what happened instead of losing the row.
            return { ...schedule, trackIds, enabled: trackIds.length > 0 && schedule.enabled };
          }),
        })),

      migrateTrackId: (fromId, toId) =>
        set((state) => ({
          schedules: state.schedules.map((schedule) =>
            schedule.trackIds.includes(fromId)
              ? { ...schedule, trackIds: schedule.trackIds.map((id) => (id === fromId ? toId : id)) }
              : schedule,
          ),
        })),
    }),
    persistConfig<ScheduleState, Pick<ScheduleState, 'schedules'>>(
      StorageKeys.schedules,
      (state) => ({ schedules: state.schedules }),
    ),
  ),
);
