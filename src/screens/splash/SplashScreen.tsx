import { useEffect } from 'react';
import { View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { Logo } from '../../components/brand/Logo';
import { Text } from '../../components/ui/Text';
import { gradients, motion } from '../../theme/tokens';

export interface SplashScreenProps {
  /** Fired once the reveal finishes, so the app can hand over to navigation. */
  onFinish: () => void;
}

/**
 * Animated brand reveal.
 *
 * The mark scales up while its ring rotates a quarter turn, so the loop reads as
 * looping rather than as a static badge. Everything runs on the UI thread,
 * which matters here specifically: this is playing while fonts load and the
 * persisted stores rehydrate, and a JS-driven animation would stutter through
 * exactly that work.
 */
export function SplashScreen({ onFinish }: SplashScreenProps) {
  const scale = useSharedValue(0.72);
  const opacity = useSharedValue(0);
  const rotation = useSharedValue(-90);
  const wordmarkOpacity = useSharedValue(0);

  useEffect(() => {
    opacity.value = withTiming(1, { duration: motion.base });
    scale.value = withSequence(
      withTiming(1.06, { duration: motion.slow, easing: Easing.out(Easing.cubic) }),
      withTiming(1, { duration: motion.fast }),
    );
    rotation.value = withTiming(0, { duration: motion.slow + 120, easing: Easing.out(Easing.cubic) });
    wordmarkOpacity.value = withDelay(motion.base, withTiming(1, { duration: motion.base }));

    const timer = setTimeout(onFinish, motion.splash);
    return () => clearTimeout(timer);
  }, [onFinish, opacity, rotation, scale, wordmarkOpacity]);

  const markStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scale: scale.value }, { rotate: `${rotation.value}deg` }],
  }));

  const wordmarkStyle = useAnimatedStyle(() => ({
    opacity: wordmarkOpacity.value,
    transform: [{ translateY: (1 - wordmarkOpacity.value) * 8 }],
  }));

  return (
    <View className="flex-1">
      <LinearGradient
        colors={[...gradients.splash]}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}
      >
        <Animated.View style={markStyle}>
          <Logo size={104} />
        </Animated.View>

        <Animated.View style={wordmarkStyle} className="mt-6 items-center">
          <Text variant="heading" className="text-content">
            LoopWave
          </Text>
          <Text variant="small" className="text-content-secondary mt-1">
            Loop any part, endlessly
          </Text>
        </Animated.View>
      </LinearGradient>
    </View>
  );
}
