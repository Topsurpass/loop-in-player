import { useMemo } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { useAppTheme } from '../theme/ThemeProvider';
import { useOnboardingStore } from '../stores/useOnboardingStore';
import { useLibraryStore } from '../stores/useLibraryStore';
import { OnboardingScreen } from '../screens/onboarding/OnboardingScreen';
import { PermissionsScreen } from '../screens/permissions/PermissionsScreen';
import { ScanScreen } from '../screens/scan/ScanScreen';
import { PlayerScreen } from '../screens/player/PlayerScreen';
import { SearchScreen } from '../screens/search/SearchScreen';
import { SavedLoopsScreen } from '../screens/saved-loops/SavedLoopsScreen';
import { SchedulesScreen } from '../screens/schedules/SchedulesScreen';
import { BrowserScreen } from '../screens/browser/BrowserScreen';
import { OverdubScreen } from '../screens/overdub/OverdubScreen';
import { ScheduleEditorScreen } from '../screens/schedules/ScheduleEditorScreen';
import { PlaylistDetailScreen } from '../screens/playlist-detail/PlaylistDetailScreen';
import { CollectionScreen } from '../screens/collection/CollectionScreen';
import { TabNavigator } from './TabNavigator';
import type { RootStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();

export function RootNavigator() {
  const { navigationTheme } = useAppTheme();
  const hasCompletedOnboarding = useOnboardingStore((state) => state.hasCompletedOnboarding);
  const hasSeenPermissionPrompt = useOnboardingStore((state) => state.hasSeenPermissionPrompt);
  const trackCount = useLibraryStore((state) => state.tracks.length);

  /**
   * Where a cold start lands.
   *
   * Computed once per mount rather than watched, so completing onboarding
   * navigates forward normally instead of the whole stack being swapped out
   * underneath the user mid-transition.
   */
  const initialRouteName = useMemo<keyof RootStackParamList>(() => {
    if (!hasCompletedOnboarding) return 'Onboarding';
    if (!hasSeenPermissionPrompt) return 'Permissions';
    // Onboarded, permission handled, but nothing found yet: go straight to a scan.
    if (trackCount === 0) return 'Scan';
    return 'Tabs';
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <NavigationContainer theme={navigationTheme}>
      <Stack.Navigator
        initialRouteName={initialRouteName}
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: navigationTheme.colors.background },
          animation: 'slide_from_right',
        }}
      >
        <Stack.Screen
          name="Onboarding"
          component={OnboardingScreen}
          options={{ animation: 'fade' }}
        />
        <Stack.Screen name="Permissions" component={PermissionsScreen} />
        <Stack.Screen name="Scan" component={ScanScreen} options={{ animation: 'fade' }} />
        <Stack.Screen name="Tabs" component={TabNavigator} options={{ animation: 'fade' }} />

        {/*
          The player is a modal that slides up from the mini player and can be
          swiped back down, which is the gesture the design calls for.
        */}
        <Stack.Screen
          name="Player"
          component={PlayerScreen}
          options={{
            presentation: 'modal',
            animation: 'slide_from_bottom',
            gestureEnabled: true,
            gestureDirection: 'vertical',
          }}
        />

        <Stack.Screen
          name="Search"
          component={SearchScreen}
          options={{ animation: 'fade_from_bottom' }}
        />
        <Stack.Screen name="SavedLoops" component={SavedLoopsScreen} />
        <Stack.Screen name="Schedules" component={SchedulesScreen} />
        <Stack.Screen name="Browser" component={BrowserScreen} />
        <Stack.Screen name="Overdub" component={OverdubScreen} />
        <Stack.Screen name="ScheduleEditor" component={ScheduleEditorScreen} />
        <Stack.Screen name="PlaylistDetail" component={PlaylistDetailScreen} />
        <Stack.Screen name="Collection" component={CollectionScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
