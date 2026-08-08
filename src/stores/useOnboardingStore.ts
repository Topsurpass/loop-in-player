import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { initialHydration, persistConfig, StorageKeys, type HydrationSlice } from '../services/storage/persist';

interface OnboardingState extends HydrationSlice {
  /** True once the user has swiped through the slides and pressed Get Started. */
  hasCompletedOnboarding: boolean;
  /** True once the permission screen has been shown, granted or not. */
  hasSeenPermissionPrompt: boolean;
  completeOnboarding: () => void;
  markPermissionPromptSeen: () => void;
  reset: () => void;
}

/**
 * Drives which screen the app opens on. Kept separate from settings because it
 * is first-run bookkeeping rather than a user preference, and because Settings
 * exposes a "replay onboarding" action that resets only this slice.
 */
export const useOnboardingStore = create<OnboardingState>()(
  persist(
    (set) => ({
      ...initialHydration,
      hasCompletedOnboarding: false,
      hasSeenPermissionPrompt: false,
      completeOnboarding: () => set({ hasCompletedOnboarding: true }),
      markPermissionPromptSeen: () => set({ hasSeenPermissionPrompt: true }),
      reset: () => set({ hasCompletedOnboarding: false, hasSeenPermissionPrompt: false }),
    }),
    persistConfig<OnboardingState, Pick<OnboardingState, 'hasCompletedOnboarding' | 'hasSeenPermissionPrompt'>>(
      StorageKeys.onboarding,
      (state) => ({
        hasCompletedOnboarding: state.hasCompletedOnboarding,
        hasSeenPermissionPrompt: state.hasSeenPermissionPrompt,
      }),
    ),
  ),
);
