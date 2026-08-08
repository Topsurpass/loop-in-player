import { useCallback, useRef, useState } from 'react';
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import {
  LoopRegionIllustration,
  OfflineIllustration,
  PhoneWaveIllustration,
} from '../../components/onboarding/Illustrations';
import {
  OnboardingSlide,
  PaginationDots,
} from '../../components/onboarding/OnboardingSlide';
import { Button } from '../../components/ui/Button';
import { Screen } from '../../components/ui/Screen';
import { Text } from '../../components/ui/Text';
import { useOnboardingStore } from '../../stores/useOnboardingStore';
import type { RootStackParamList } from '../../navigation/types';

const SLIDES = [
  {
    key: 'library',
    title: 'Your music, your way',
    description:
      'LoopWave plays the audio already on your phone. No account, no library to rebuild, no streaming.',
    Illustration: PhoneWaveIllustration,
  },
  {
    key: 'loop',
    title: 'Loop any part, endlessly',
    description:
      'Drop an A and a B anywhere in a track and LoopWave repeats just that passage, cleanly, for as long as you need it.',
    Illustration: LoopRegionIllustration,
  },
  {
    key: 'offline',
    title: 'Distraction-free, offline-first',
    description:
      'Everything runs on your device. Nothing is uploaded, nothing needs a connection, and nothing interrupts you.',
    Illustration: OfflineIllustration,
  },
] as const;

export function OnboardingScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { width } = useWindowDimensions();
  const scrollRef = useRef<ScrollView>(null);
  const [index, setIndex] = useState(0);

  const isLastSlide = index === SLIDES.length - 1;

  const finish = useCallback(() => {
    useOnboardingStore.getState().completeOnboarding();
    navigation.replace('Permissions');
  }, [navigation]);

  const goNext = useCallback(() => {
    if (isLastSlide) {
      finish();
      return;
    }
    scrollRef.current?.scrollTo({ x: (index + 1) * width, animated: true });
  }, [finish, index, isLastSlide, width]);

  return (
    <Screen padded={false}>
      <View className="h-11 flex-row items-center justify-end px-5">
        {!isLastSlide ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Skip the introduction"
            onPress={finish}
            hitSlop={12}
            style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
          >
            <Text variant="bodyMedium" className="text-content-secondary">
              Skip
            </Text>
          </Pressable>
        ) : null}
      </View>

      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        // Snapping is driven by paging; this only keeps the dots in step.
        onMomentumScrollEnd={(event) => {
          setIndex(Math.round(event.nativeEvent.contentOffset.x / width));
        }}
        className="flex-1"
      >
        {SLIDES.map((slide) => (
          <OnboardingSlide
            key={slide.key}
            title={slide.title}
            description={slide.description}
            illustration={<slide.Illustration />}
          />
        ))}
      </ScrollView>

      <View className="gap-6 px-5 pb-6">
        <PaginationDots count={SLIDES.length} activeIndex={index} />
        <Button
          label={isLastSlide ? 'Get Started' : 'Next'}
          size="lg"
          fullWidth
          onPress={goNext}
        />
      </View>
    </Screen>
  );
}
