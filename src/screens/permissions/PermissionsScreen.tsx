import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { PermissionCard } from '../../components/onboarding/PermissionCard';
import { Logo } from '../../components/brand/Logo';
import { Button } from '../../components/ui/Button';
import { Screen } from '../../components/ui/Screen';
import { Text } from '../../components/ui/Text';
import { mediaLibrary, type PermissionState } from '../../services/media-library';
import { useLibraryScan } from '../../hooks/useLibraryScan';
import { useOnboardingStore } from '../../stores/useOnboardingStore';
import type { RootStackParamList } from '../../navigation/types';

/**
 * Asks for library access, or explains why there is nothing to ask for.
 *
 * The system dialog is never the first thing the user sees. The card states
 * what is being requested and what it will not touch, because a cold prompt is
 * the single easiest way to get permanently refused.
 */
export function PermissionsScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { importFiles } = useLibraryScan();

  const [state, setState] = useState<PermissionState>('undetermined');
  const [requesting, setRequesting] = useState(false);
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    // Returning users may already have granted this, in which case the screen
    // is a pass-through rather than a prompt.
    void mediaLibrary.getPermission().then(setState);
  }, []);

  const proceed = useCallback(() => {
    useOnboardingStore.getState().markPermissionPromptSeen();
    navigation.replace('Scan');
  }, [navigation]);

  const handleRequest = useCallback(async () => {
    setRequesting(true);
    try {
      const result = await mediaLibrary.requestPermission();
      setState(result);
      if (result === 'granted') proceed();
    } finally {
      setRequesting(false);
    }
  }, [proceed]);

  const handleImport = useCallback(async () => {
    setImporting(true);
    try {
      const count = await importFiles();
      if (count > 0) {
        useOnboardingStore.getState().markPermissionPromptSeen();
        navigation.replace('Tabs', { screen: 'Home' });
      }
    } finally {
      setImporting(false);
    }
  }, [importFiles, navigation]);

  return (
    <Screen>
      <View className="flex-1 justify-center">
        <View className="mb-8 items-center">
          <Logo size={64} />
          <Text variant="title" className="text-content mt-5 text-center">
            One quick thing
          </Text>
          <Text variant="body" className="text-content-secondary mt-2 text-center">
            LoopWave needs to find your audio files before it can loop anything.
          </Text>
        </View>

        <PermissionCard
          state={state}
          summary={mediaLibrary.accessSummary}
          requesting={requesting}
          importing={importing}
          onRequest={() => void handleRequest()}
          onImportFiles={() => void handleImport()}
        />

        {state === 'granted' ? (
          <Button label="Continue" size="lg" fullWidth className="mt-5" onPress={proceed} />
        ) : (
          <Button
            label="Continue without access"
            variant="ghost"
            fullWidth
            className="mt-4"
            onPress={proceed}
          />
        )}
      </View>
    </Screen>
  );
}
