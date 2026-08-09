import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import type { Playlist, TrackId } from '../types';
import { initialHydration, persistConfig, StorageKeys, type HydrationSlice } from '../services/storage/persist';
import { hashToId } from '../lib/utils/hash';
import { moveItem } from '../lib/utils/array';

interface PlaylistState extends HydrationSlice {
  playlists: Playlist[];

  create: (name: string, trackIds?: TrackId[]) => Playlist;
  rename: (id: string, name: string) => void;
  remove: (id: string) => void;
  addTracks: (id: string, trackIds: TrackId[]) => void;
  removeTrack: (id: string, trackId: TrackId) => void;
  reorderTracks: (id: string, fromIndex: number, toIndex: number) => void;
  getById: (id: string) => Playlist | undefined;
  /** Drop a deleted track from every playlist that referenced it. */
  purgeTrack: (trackId: TrackId) => void;
  /** Re-key a track across every playlist after a file rename. */
  migrateTrackId: (fromId: TrackId, toId: TrackId) => void;
}

/** Ids are time plus name derived, which is collision safe at human input rates. */
function createPlaylistId(name: string): string {
  return `pl_${hashToId(`${name}:${Date.now()}:${Math.random()}`)}`;
}

export const usePlaylistStore = create<PlaylistState>()(
  persist(
    (set, get) => ({
      ...initialHydration,
      playlists: [],

      create: (name, trackIds = []) => {
        const now = Date.now();
        const playlist: Playlist = {
          id: createPlaylistId(name),
          name: name.trim() || 'Untitled playlist',
          trackIds,
          createdAt: now,
          updatedAt: now,
        };
        set((state) => ({ playlists: [playlist, ...state.playlists] }));
        return playlist;
      },

      rename: (id, name) =>
        set((state) => ({
          playlists: state.playlists.map((playlist) =>
            playlist.id === id
              ? { ...playlist, name: name.trim() || playlist.name, updatedAt: Date.now() }
              : playlist,
          ),
        })),

      remove: (id) =>
        set((state) => ({ playlists: state.playlists.filter((playlist) => playlist.id !== id) })),

      addTracks: (id, trackIds) =>
        set((state) => ({
          playlists: state.playlists.map((playlist) => {
            if (playlist.id !== id) return playlist;
            // Appending is the expected behaviour, and a track already in the
            // playlist is not added twice.
            const additions = trackIds.filter((trackId) => !playlist.trackIds.includes(trackId));
            if (additions.length === 0) return playlist;
            return {
              ...playlist,
              trackIds: [...playlist.trackIds, ...additions],
              updatedAt: Date.now(),
            };
          }),
        })),

      removeTrack: (id, trackId) =>
        set((state) => ({
          playlists: state.playlists.map((playlist) =>
            playlist.id === id
              ? {
                  ...playlist,
                  trackIds: playlist.trackIds.filter((candidate) => candidate !== trackId),
                  updatedAt: Date.now(),
                }
              : playlist,
          ),
        })),

      reorderTracks: (id, fromIndex, toIndex) =>
        set((state) => ({
          playlists: state.playlists.map((playlist) =>
            playlist.id === id
              ? {
                  ...playlist,
                  trackIds: moveItem(playlist.trackIds, fromIndex, toIndex),
                  updatedAt: Date.now(),
                }
              : playlist,
          ),
        })),

      getById: (id) => get().playlists.find((playlist) => playlist.id === id),

      purgeTrack: (trackId) =>
        set((state) => ({
          playlists: state.playlists.map((playlist) =>
            playlist.trackIds.includes(trackId)
              ? {
                  ...playlist,
                  trackIds: playlist.trackIds.filter((id) => id !== trackId),
                  updatedAt: Date.now(),
                }
              : playlist,
          ),
        })),

      migrateTrackId: (fromId, toId) =>
        set((state) => ({
          playlists: state.playlists.map((playlist) =>
            playlist.trackIds.includes(fromId)
              ? {
                  ...playlist,
                  trackIds: playlist.trackIds.map((id) => (id === fromId ? toId : id)),
                  updatedAt: Date.now(),
                }
              : playlist,
          ),
        })),
    }),
    persistConfig<PlaylistState, Pick<PlaylistState, 'playlists'>>(
      StorageKeys.playlists,
      (state) => ({ playlists: state.playlists }),
    ),
  ),
);
