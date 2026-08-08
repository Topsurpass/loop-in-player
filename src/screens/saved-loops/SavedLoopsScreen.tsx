import { useCallback, useMemo } from 'react';
import { FlatList, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Play, Repeat, Trash2 } from 'lucide-react-native';

import type { LoopPoint } from '../../types';
import { Artwork } from '../../components/library/Artwork';
import { EmptyState } from '../../components/feedback/EmptyState';
import { EmptyShelfIllustration } from '../../components/onboarding/Illustrations';
import { Card } from '../../components/ui/Card';
import { IconButton } from '../../components/ui/IconButton';
import { Screen } from '../../components/ui/Screen';
import { ScreenHeader } from '../../components/ui/ScreenHeader';
import { Text } from '../../components/ui/Text';
import { MINI_PLAYER_HEIGHT } from '../../components/player/MiniPlayer';
import { audioService } from '../../services/audio-engine';
import { useLoopStore, selectSavedLoopList } from '../../stores/useLoopStore';
import { useTrackIndex } from '../../stores/librarySelectors';
import { formatPreciseDuration } from '../../lib/utils/time';
import { radii, spacing } from '../../theme/tokens';
import { useThemeColors } from '../../theme/ThemeProvider';
import type { RootStackParamList } from '../../navigation/types';

/**
 * Every track with a stored A-B region.
 *
 * Tapping one does the whole sequence in a single action: load the track, apply
 * its saved points, arm the loop, seek to A, and play. Getting back into a
 * passage should be one tap, not five.
 */
export function SavedLoopsScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const colors = useThemeColors();

  const savedLoops = useLoopStore((state) => state.savedLoops);
  const index = useTrackIndex();

  const loops = useMemo(
    () => selectSavedLoopList({ savedLoops } as Parameters<typeof selectSavedLoopList>[0]),
    [savedLoops],
  );

  const playLoop = useCallback(
    async (loop: LoopPoint) => {
      const track = index.get(loop.trackId);
      if (!track) return;

      await audioService.playTrack(loop.trackId);

      // Applied after the track is loaded so `hydrateForTrack` cannot overwrite it.
      const store = useLoopStore.getState();
      store.setRegion({ start: loop.start, end: loop.end });
      store.setEnabled(true);

      await audioService.playLoopRegion(loop.start);
      navigation.navigate('Player');
    },
    [index, navigation],
  );

  return (
    <Screen>
      <ScreenHeader
        title="Saved Loops"
        subtitle={`${loops.length} ${loops.length === 1 ? 'loop' : 'loops'}`}
      />

      <FlatList
        data={loops}
        keyExtractor={(item) => item.trackId}
        contentContainerStyle={{
          paddingBottom: MINI_PLAYER_HEIGHT + spacing.xl,
          gap: spacing.md,
        }}
        renderItem={({ item }) => {
          const track = index.get(item.trackId);
          const length = item.end - item.start;

          if (!track) {
            return (
              <Card className="p-4">
                <Text variant="bodyMedium" className="text-content-secondary">
                  A loop for a track that is no longer in your library
                </Text>
                <IconButton
                  accessibilityLabel="Remove this orphaned loop"
                  size={38}
                  className="mt-2 self-start"
                  onPress={() => useLoopStore.getState().removeSaved(item.trackId)}
                >
                  <Trash2 size={16} color={colors.danger} />
                </IconButton>
              </Card>
            );
          }

          return (
            <Card className="flex-row items-center p-3">
              <Artwork track={track} size={52} radius={radii.sm} />

              <View className="ml-3 flex-1">
                <Text variant="bodyMedium" numberOfLines={1} className="text-content">
                  {track.title}
                </Text>
                <Text variant="small" numberOfLines={1} className="text-content-secondary">
                  {track.artist}
                </Text>

                <View className="mt-1 flex-row items-center gap-1.5">
                  <Repeat size={11} color={colors.accent} strokeWidth={2.6} />
                  <Text variant="mono" className="text-accent">
                    {formatPreciseDuration(item.start)} to {formatPreciseDuration(item.end)}
                  </Text>
                  <Text variant="caption" className="text-content-tertiary">
                    ({formatPreciseDuration(length)})
                  </Text>
                </View>
              </View>

              <IconButton
                accessibilityLabel={`Play the saved loop in ${track.title}`}
                surface="muted"
                onPress={() => void playLoop(item)}
              >
                <Play size={18} color={colors.accent} fill={colors.accent} />
              </IconButton>

              <IconButton
                accessibilityLabel={`Delete the saved loop in ${track.title}`}
                size={38}
                onPress={() => useLoopStore.getState().removeSaved(item.trackId)}
              >
                <Trash2 size={16} color={colors.textTertiary} />
              </IconButton>
            </Card>
          );
        }}
        ListEmptyComponent={
          <EmptyState
            illustration={<EmptyShelfIllustration />}
            title="No saved loops yet"
            description="Set an A and a B on any track, then tap the bookmark in the loop panel to keep it."
            actionLabel="Go back"
            onAction={() => navigation.goBack()}
          />
        }
      />
    </Screen>
  );
}
