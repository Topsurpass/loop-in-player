import { useEffect, useRef } from 'react';
import { View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  cancelAnimation,
} from 'react-native-reanimated';

import { Logo } from '../../components/brand/Logo';
import { Button } from '../../components/ui/Button';
import { Screen } from '../../components/ui/Screen';
import { Text } from '../../components/ui/Text';
import { TrackListSkeleton } from '../../components/ui/Skeleton';
import { useLibraryScan } from '../../hooks/useLibraryScan';
import { useLibraryStore } from '../../stores/useLibraryStore';
import type { RootStackParamList } from '../../navigation/types';

/**
 * Runs the library scan and reports live progress.
 *
 * Navigates on once the scan finishes, including when it finds nothing: the
 * empty library state lives on the Home screen and is more useful there, where
 * the user can act on it.
 */
export function ScanScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { scan } = useLibraryScan();

  const status = useLibraryStore((state) => state.status);
  const scannedCount = useLibraryStore((state) => state.scannedCount);
  const error = useLibraryStore((state) => state.error);

  const pulse = useSharedValue(1);
  const hasStarted = useRef(false);

  useEffect(() => {
    // Guard against the effect running twice under strict mode and kicking off
    // two concurrent scans.
    if (hasStarted.current) return;
    hasStarted.current = true;
    void scan();
  }, [scan]);

  useEffect(() => {
    pulse.value = withRepeat(
      withTiming(1.08, { duration: 1100, easing: Easing.inOut(Easing.quad) }),
      -1,
      true,
    );
    return () => cancelAnimation(pulse);
  }, [pulse]);

  useEffect(() => {
    if (status !== 'ready') return;
    navigation.replace('Tabs', { screen: 'Home' });
  }, [navigation, status]);

  const pulseStyle = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }] }));

  if (status === 'error') {
    return (
      <Screen>
        <View className="flex-1 items-center justify-center">
          <Text variant="title" className="text-content mb-2 text-center">
            The scan could not finish
          </Text>
          <Text variant="body" className="text-content-secondary mb-6 text-center">
            {error ?? 'Something went wrong reading your files.'}
          </Text>
          <Button label="Try again" onPress={() => void scan()} />
          <Button
            label="Skip for now"
            variant="ghost"
            className="mt-2"
            onPress={() => navigation.replace('Tabs', { screen: 'Home' })}
          />
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <View className="flex-1 justify-center">
        <View className="mb-10 items-center">
          <Animated.View style={pulseStyle}>
            <Logo size={72} />
          </Animated.View>

          <Text variant="title" className="text-content mt-6">
            Finding your music
          </Text>

          <Text
            variant="body"
            className="text-content-secondary mt-2"
            accessibilityLiveRegion="polite"
          >
            {scannedCount > 0
              ? `Found ${scannedCount} ${scannedCount === 1 ? 'song' : 'songs'}...`
              : 'Looking through your audio files...'}
          </Text>
        </View>

        {/* Skeleton rows shaped like the list that is about to appear, so the
            transition into the library reads as filling in rather than swapping. */}
        <TrackListSkeleton rows={6} />
      </View>
    </Screen>
  );
}
