import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { initialHydration, persistConfig, StorageKeys, type HydrationSlice } from '../services/storage/persist';

export const RECENT_SEARCH_LIMIT = 8;

interface SearchState extends HydrationSlice {
  recentQueries: string[];
  remember: (query: string) => void;
  forget: (query: string) => void;
  clear: () => void;
}

/** Recent search terms, most recent first. Its own store so it can be cleared alone. */
export const useSearchStore = create<SearchState>()(
  persist(
    (set) => ({
      ...initialHydration,
      recentQueries: [],

      remember: (query) => {
        const trimmed = query.trim();
        // Single characters are noise in a history list.
        if (trimmed.length < 2) return;
        set((state) => ({
          recentQueries: [
            trimmed,
            ...state.recentQueries.filter(
              (existing) => existing.toLowerCase() !== trimmed.toLowerCase(),
            ),
          ].slice(0, RECENT_SEARCH_LIMIT),
        }));
      },

      forget: (query) =>
        set((state) => ({
          recentQueries: state.recentQueries.filter((existing) => existing !== query),
        })),

      clear: () => set({ recentQueries: [] }),
    }),
    persistConfig<SearchState, Pick<SearchState, 'recentQueries'>>(StorageKeys.search, (state) => ({
      recentQueries: state.recentQueries,
    })),
  ),
);
