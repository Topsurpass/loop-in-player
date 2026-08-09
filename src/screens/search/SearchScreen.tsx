import { useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Clock, X } from 'lucide-react-native';

import type { Track } from '../../types';
import { SearchBar } from '../../components/library/SearchBar';
import { TrackActionsSheet } from '../../components/library/TrackActionsSheet';
import { TrackListItem } from '../../components/library/TrackListItem';
import { EmptyState } from '../../components/feedback/EmptyState';
import { NoResultsIllustration } from '../../components/onboarding/Illustrations';
import { Screen } from '../../components/ui/Screen';
import { Text } from '../../components/ui/Text';
import { IconButton } from '../../components/ui/IconButton';
import { useAudioPlayer } from '../../hooks/useAudioPlayer';
import { useLibraryStore } from '../../stores/useLibraryStore';
import { useLoopStore } from '../../stores/useLoopStore';
import { useSearchStore } from '../../stores/useSearchStore';
import { fuzzySearch } from '../../lib/utils/fuzzy';
import { spacing } from '../../theme/tokens';
import { useThemeColors } from '../../theme/ThemeProvider';

const MAX_RESULTS = 60;

/**
 * Dedicated search.
 *
 * Filters as you type against the in-memory library, so there is no debounce
 * and no spinner: the corpus is already loaded and the matcher is a subsequence
 * scan. A query is only written to history once it is acted on, which keeps
 * every prefix of a word out of the recent list.
 */
export function SearchScreen() {
  const navigation = useNavigation();
  const colors = useThemeColors();

  const { playFrom, currentTrackId } = useAudioPlayer();
  const tracks = useLibraryStore((state) => state.tracks);
  const favouriteIds = useLibraryStore((state) => state.favouriteIds);
  const savedLoops = useLoopStore((state) => state.savedLoops);
  const recentQueries = useSearchStore((state) => state.recentQueries);

  const [query, setQuery] = useState('');
  const [actionsTrack, setActionsTrack] = useState<Track | null>(null);
  const trimmed = query.trim();

  const results = useMemo(() => {
    if (trimmed.length === 0) return [];
    return fuzzySearch(
      tracks,
      trimmed,
      (track) => [track.title, track.artist, track.album],
      MAX_RESULTS,
    ).map((match) => match.item);
  }, [tracks, trimmed]);

  const handlePlay = useCallback(
    (track: Track) => {
      useSearchStore.getState().remember(trimmed);
      void playFrom(
        results.map((item) => item.id),
        track.id,
      );
    },
    [playFrom, results, trimmed],
  );

  return (
    <Screen edges={['top']} padded={false}>
      <View className="flex-row items-center gap-2" style={{ paddingHorizontal: spacing.md }}>
        <View className="flex-1">
          <SearchBar value={query} onChangeText={setQuery} autoFocus />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close search"
          onPress={() => navigation.goBack()}
          hitSlop={10}
          style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
        >
          <Text variant="bodyMedium" className="text-primary">
            Done
          </Text>
        </Pressable>
      </View>

      {trimmed.length === 0 ? (
        <View style={{ paddingHorizontal: spacing.gutter }} className="mt-6 flex-1">
          {recentQueries.length > 0 ? (
            <>
              <View className="mb-2 flex-row items-center justify-between">
                <Text variant="subtitle" accessibilityRole="header" className="text-content">
                  Recent searches
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Clear recent searches"
                  onPress={() => useSearchStore.getState().clear()}
                  hitSlop={10}
                >
                  <Text variant="small" className="text-primary">
                    Clear
                  </Text>
                </Pressable>
              </View>

              {recentQueries.map((recent) => (
                <View key={recent} className="flex-row items-center">
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Search again for ${recent}`}
                    onPress={() => setQuery(recent)}
                    className="flex-1 flex-row items-center gap-3 py-3"
                    style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
                  >
                    <Clock size={16} color={colors.textTertiary} />
                    <Text variant="body" className="text-content-secondary flex-1">
                      {recent}
                    </Text>
                  </Pressable>
                  <IconButton
                    accessibilityLabel={`Remove ${recent} from recent searches`}
                    size={36}
                    onPress={() => useSearchStore.getState().forget(recent)}
                  >
                    <X size={15} color={colors.textTertiary} />
                  </IconButton>
                </View>
              ))}
            </>
          ) : (
            <Text variant="body" className="text-content-tertiary mt-10 text-center">
              Search your library by song, artist, or album.
            </Text>
          )}
        </View>
      ) : (
        <FlatList
          data={results}
          keyExtractor={(item) => item.id}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={{
            paddingHorizontal: spacing.gutter,
            paddingTop: spacing.md,
            paddingBottom: spacing.xxl,
          }}
          renderItem={({ item, index }) => (
            <TrackListItem
              track={item}
              index={index}
              total={results.length}
              isPlaying={item.id === currentTrackId}
              isFavourite={favouriteIds.includes(item.id)}
              hasSavedLoop={savedLoops[item.id] != null}
              onPress={handlePlay}
              onLongPress={setActionsTrack}
            />
          )}
          ListEmptyComponent={
            <EmptyState
              illustration={<NoResultsIllustration />}
              title="Nothing matched"
              description={`No song, artist, or album matches "${trimmed}".`}
              actionLabel="Clear search"
              onAction={() => setQuery('')}
            />
          }
        />
      )}

      <TrackActionsSheet track={actionsTrack} onClose={() => setActionsTrack(null)} />
    </Screen>
  );
}
