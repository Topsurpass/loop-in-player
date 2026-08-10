import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreenModule from 'expo-splash-screen';

import './global.css';

import { RootNavigator } from './src/navigation/RootNavigator';
import { SplashScreen } from './src/screens/splash/SplashScreen';
import { ThemeProvider, useAppTheme } from './src/theme/ThemeProvider';
import { useAppFonts } from './src/theme/useAppFonts';
import { audioService } from './src/services/audio-engine';
import { prepareSkia } from './src/lib/skia/prepareSkia';
import { useRemoteCommands } from './src/hooks/useRemoteCommands';
import { useScheduler } from './src/hooks/useScheduler';
import { useLibraryStore } from './src/stores/useLibraryStore';
import { useLoopStore } from './src/stores/useLoopStore';
import { useOnboardingStore } from './src/stores/useOnboardingStore';
import { usePlaybackStore } from './src/stores/usePlaybackStore';
import { usePlaylistStore } from './src/stores/usePlaylistStore';
import { useScheduleStore } from './src/stores/useScheduleStore';
import { useSettingsStore } from './src/stores/useSettingsStore';

// Hold the native splash until the JS splash is ready to take over, so there is
// no white flash between the two.
void SplashScreenModule.preventAutoHideAsync();

/** Widest the app column gets. Above this, a browser window just adds margin. */
const MAX_CONTENT_WIDTH = 560;

/**
 * True once every persisted store has read from disk.
 *
 * The root navigator picks its initial route from onboarding and library state,
 * so rendering it before rehydration finishes would send a returning user
 * through onboarding again for a frame.
 */
function useStoresHydrated(): boolean {
  const settings = useSettingsStore((state) => state.hasHydrated);
  const onboarding = useOnboardingStore((state) => state.hasHydrated);
  const library = useLibraryStore((state) => state.hasHydrated);
  const loops = useLoopStore((state) => state.hasHydrated);
  const playlists = usePlaylistStore((state) => state.hasHydrated);
  const playback = usePlaybackStore((state) => state.hasHydrated);
  const schedules = useScheduleStore((state) => state.hasHydrated);

  return settings && onboarding && library && loops && playlists && playback && schedules;
}

function AppContent() {
  const { name: themeName, colors } = useAppTheme();
  const { fontsLoaded, fontError } = useAppFonts();
  const hydrated = useStoresHydrated();

  // Scheduled playback only starts once the saved schedules have loaded.
  useScheduler(hydrated);

  // Next / previous on the lock screen, headset and car head unit.
  useRemoteCommands();

  const [splashFinished, setSplashFinished] = useState(false);
  const [nativeSplashHidden, setNativeSplashHidden] = useState(false);
  const [skiaReady, setSkiaReady] = useState(false);

  // A missing font must not block the app; it falls back to the system face.
  const fontsReady = fontsLoaded || fontError != null;
  const ready = fontsReady && hydrated && skiaReady && splashFinished;

  useEffect(() => {
    // No-op on native. On web this downloads and instantiates CanvasKit, which
    // must finish before any Skia canvas renders. It resolves even on failure,
    // so a browser that cannot run WebAssembly still gets a working player.
    void prepareSkia().finally(() => setSkiaReady(true));
  }, []);

  useEffect(() => {
    if (nativeSplashHidden) return;
    void SplashScreenModule.hideAsync().finally(() => setNativeSplashHidden(true));
  }, [nativeSplashHidden]);

  useEffect(() => {
    if (!hydrated) return;
    // Restores the last track, position, volume, and rate without playing.
    void audioService.initialize();
  }, [hydrated]);

  const handleSplashFinish = useCallback(() => setSplashFinished(true), []);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background, alignItems: 'center' }}>
      <StatusBar style={themeName === 'dark' ? 'light' : 'dark'} />
      {/*
        Constrain to a single column on wide screens. The layout is designed for
        a phone, and stretched across a 1440px desktop a track row puts its
        duration half a metre from its title. Native is unaffected: a phone is
        always narrower than the cap.
      */}
      <View style={{ flex: 1, width: '100%', maxWidth: MAX_CONTENT_WIDTH }}>
        {ready ? <RootNavigator /> : <SplashScreen onFinish={handleSplashFinish} />}
      </View>
    </View>
  );
}

export default function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <AppContent />
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
