import { useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ArrowDownUp, Disc3, FolderPlus, Heart, Search, Users } from 'lucide-react-native';

import type { Track, TrackSortKey } from '../../types';
import { Artwork } from '../../components/library/Artwork';
import { SearchBar } from '../../components/library/SearchBar';
import { SectionHeader } from '../../components/library/SectionHeader';
import { TrackListItem } from '../../components/library/TrackListItem';
import { EmptyState } from '../../components/feedback/EmptyState';
import { NoMusicIllustration, NoResultsIllustration } from '../../components/onboarding/Illustrations';
import { BottomSheet, SheetOption } from '../../components/ui/BottomSheet';
import { IconButton } from '../../components/ui/IconButton';
import { Screen } from '../../components/ui/Screen';
import { Text } from '../../components/ui/Text';
import { TrackListSkeleton } from '../../components/ui/Skeleton';
import { useAudioPlayer } from '../../hooks/useAudioPlayer';
import { useLibraryScan } from '../../hooks/useLibraryScan';
import { useLibraryStore } from '../../stores/useLibraryStore';
import { useLoopStore } from '../../stores/useLoopStore';
import {
  useAlbums,
  useArtists,
  useFavouriteTracks,
  useRecentlyPlayedTracks,
  useSortedTracks,
} from '../../stores/librarySelectors';
import { fuzzySearch } from '../../lib/utils/fuzzy';
import { formatLibrarySummary } from '../../lib/utils/time';
import { MINI_PLAYER_HEIGHT } from '../../components/player/MiniPlayer';
import { radii, spacing } from '../../theme/tokens';
import { useThemeColors } from '../../theme/ThemeProvider';
import type { RootStackParamList } from '../../navigation/types';

/** Width of a Recently Played card. Fixed so the row stays a tidy grid. */
const RECENT_CARD_WIDTH = 116;

type LibrarySection = 'songs' | 'albums' | 'artists' | 'favourites';

const SECTIONS: { key: LibrarySection; label: string }[] = [
  { key: 'songs', label: 'Songs' },
  { key: 'albums', label: 'Albums' },
  { key: 'artists', label: 'Artists' },
  { key: 'favourites', label: 'Favourites' },
];

const SORT_OPTIONS: { key: TrackSortKey; label: string; description: string }[] = [
  { key: 'title', label: 'Title', description: 'A to Z' },
  { key: 'artist', label: 'Artist', description: 'Grouped by performer' },
  { key: 'album', label: 'Album', description: 'Grouped by release' },
  { key: 'dateAdded', label: 'Date added', description: 'Newest files first' },
  { key: 'duration', label: 'Duration', description: 'Shortest first' },
];

/**
 * The library.
 *
 * Everything is one FlatList with a header rather than nested scroll views: the
 * track list is the only unbounded thing on the screen, and virtualising it is
 * what keeps a several thousand song library scrolling at frame rate.
 */
export function HomeScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const colors = useThemeColors();

  const { playFrom, currentTrackId } = useAudioPlayer();
  const { importFiles, scan } = useLibraryScan();

  const status = useLibraryStore((state) => state.status);
  const sort = useLibraryStore((state) => state.sort);
  const favouriteIds = useLibraryStore((state) => state.favouriteIds);
  const savedLoops = useLoopStore((state) => state.savedLoops);

  const sortedTracks = useSortedTracks();
  const albums = useAlbums();
  const artists = useArtists();
  const favourites = useFavouriteTracks();
  const recentlyPlayed = useRecentlyPlayedTracks();

  const [section, setSection] = useState<LibrarySection>('songs');
  const [query, setQuery] = useState('');
  const [sortSheetOpen, setSortSheetOpen] = useState(false);

  const baseTracks = section === 'favourites' ? favourites : sortedTracks;

  const visibleTracks = useMemo(() => {
    if (query.trim().length === 0) return baseTracks;
    return fuzzySearch(baseTracks, query, (track) => [track.title, track.artist, track.album]).map(
      (match) => match.item,
    );
  }, [baseTracks, query]);

  const totalSeconds = useMemo(
    () => sortedTracks.reduce((sum, track) => sum + track.duration, 0),
    [sortedTracks],
  );

  const handlePlay = useCallback(
    (track: Track) => {
      void playFrom(
        visibleTracks.map((item) => item.id),
        track.id,
      );
    },
    [playFrom, visibleTracks],
  );

  const handleToggleFavourite = useCallback((track: Track) => {
    useLibraryStore.getState().toggleFavourite(track.id);
  }, []);

  const renderTrack = useCallback(
    ({ item, index }: { item: Track; index: number }) => (
      <TrackListItem
        track={item}
        index={index}
        total={visibleTracks.length}
        isPlaying={item.id === currentTrackId}
        isFavourite={favouriteIds.includes(item.id)}
        hasSavedLoop={savedLoops[item.id] != null}
        onPress={handlePlay}
        onToggleFavourite={handleToggleFavourite}
      />
    ),
    [currentTrackId, favouriteIds, handlePlay, handleToggleFavourite, savedLoops, visibleTracks.length],
  );

  const isEmptyLibrary = sortedTracks.length === 0 && status !== 'scanning';
  const showCollections = section === 'albums' || section === 'artists';

  const header = (
    <View>
      <View className="mb-4 flex-row items-center justify-between">
        <View className="flex-1">
          <Text variant="heading" accessibilityRole="header" className="text-content">
            Library
          </Text>
          {sortedTracks.length > 0 ? (
            <Text variant="small" className="text-content-secondary mt-0.5">
              {formatLibrarySummary(sortedTracks.length, totalSeconds)}
            </Text>
          ) : null}
        </View>

        <IconButton
          accessibilityLabel="Open search"
          onPress={() => navigation.navigate('Search')}
        >
          <Search size={20} color={colors.textSecondary} />
        </IconButton>
        <IconButton accessibilityLabel="Sort library" onPress={() => setSortSheetOpen(true)}>
          <ArrowDownUp size={19} color={colors.textSecondary} />
        </IconButton>
      </View>

      <SearchBar value={query} onChangeText={setQuery} placeholder="Search this library" />

      {recentlyPlayed.length > 0 && query.length === 0 ? (
        <View className="mt-6">
          <SectionHeader title="Recently played" className="mb-3" />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: spacing.md }}
          >
            {recentlyPlayed.map((track) => (
              <Pressable
                key={track.id}
                accessibilityRole="button"
                accessibilityLabel={`Play ${track.title} by ${track.artist}`}
                onPress={() => handlePlay(track)}
                /*
                 * A bare `width` is not enough inside a flex row. A flex item
                 * defaults to `min-width: auto`, so a long single-line title
                 * stretched the card past its width and pushed the next one
                 * along with it. Pinning basis and shrink, and clipping the
                 * overflow, keeps every card the same size and lets the title
                 * ellipsise instead.
                 */
                style={({ pressed }) => ({
                  opacity: pressed ? 0.75 : 1,
                  width: RECENT_CARD_WIDTH,
                  flexGrow: 0,
                  flexShrink: 0,
                  flexBasis: RECENT_CARD_WIDTH,
                  minWidth: 0,
                  overflow: 'hidden',
                })}
              >
                <Artwork track={track} size={RECENT_CARD_WIDTH} radius={radii.lg} />
                <Text variant="small" numberOfLines={1} className="text-content mt-2">
                  {track.title}
                </Text>
                <Text variant="caption" numberOfLines={1} className="text-content-tertiary mt-0.5">
                  {track.artist}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: spacing.sm }}
        className="mt-6"
      >
        {SECTIONS.map((entry) => {
          const active = entry.key === section;
          return (
            <Pressable
              key={entry.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={entry.label}
              onPress={() => setSection(entry.key)}
              style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
            >
              <View
                className={`justify-center border px-4 ${
                  active ? 'border-primary bg-primary/15' : 'border-border bg-surface'
                }`}
                style={{ height: 36, borderRadius: radii.pill }}
              >
                <Text variant="small" className={active ? 'text-primary' : 'text-content-secondary'}>
                  {entry.label}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>

      {showCollections ? (
        <View className="mt-5">
          {(section === 'albums' ? albums : artists).map((collection) => (
            <Pressable
              key={collection.name}
              accessibilityRole="button"
              accessibilityLabel={`${collection.name}, ${collection.tracks.length} tracks`}
              onPress={() =>
                navigation.navigate('Collection', {
                  kind: section === 'albums' ? 'album' : 'artist',
                  value: collection.name,
                })
              }
              className="flex-row items-center py-2.5"
              style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
            >
              <View
                className="bg-surface-elevated items-center justify-center"
                style={{ width: 48, height: 48, borderRadius: radii.md }}
              >
                {section === 'albums' ? (
                  <Disc3 size={20} color={colors.primary} />
                ) : (
                  <Users size={20} color={colors.primary} />
                )}
              </View>
              <View className="ml-3 flex-1">
                <Text variant="bodyMedium" numberOfLines={1} className="text-content">
                  {collection.name}
                </Text>
                <Text variant="small" className="text-content-secondary mt-0.5">
                  {collection.tracks.length}{' '}
                  {collection.tracks.length === 1 ? 'track' : 'tracks'}
                </Text>
              </View>
            </Pressable>
          ))}
        </View>
      ) : (
        <View className="mt-3" />
      )}
    </View>
  );

  if (status === 'scanning') {
    return (
      <Screen edges={['top']}>
        <Text variant="heading" className="text-content mb-5">
          Library
        </Text>
        <TrackListSkeleton rows={9} />
      </Screen>
    );
  }

  return (
    <Screen edges={['top']} padded={false}>
      <FlatList
        data={showCollections ? [] : visibleTracks}
        keyExtractor={(item) => item.id}
        renderItem={renderTrack}
        ListHeaderComponent={header}
        contentContainerStyle={{
          paddingHorizontal: spacing.gutter,
          // Clears the docked mini player so the last row is never hidden.
          paddingBottom: MINI_PLAYER_HEIGHT + spacing.xl,
        }}
        keyboardShouldPersistTaps="handled"
        // Tuned for long libraries: render a screenful at a time and let the
        // rest come in as the user scrolls.
        initialNumToRender={12}
        maxToRenderPerBatch={12}
        windowSize={9}
        removeClippedSubviews
        ListEmptyComponent={
          showCollections ? null : isEmptyLibrary ? (
            <EmptyState
              illustration={<NoMusicIllustration />}
              title="No music found yet"
              description="LoopWave could not find any audio on this device. Import a few files, or run the scan again."
              actionLabel="Import audio files"
              onAction={() => void importFiles()}
              secondaryActionLabel="Scan again"
              onSecondaryAction={() => void scan()}
            />
          ) : query.length > 0 ? (
            <EmptyState
              illustration={<NoResultsIllustration />}
              title="Nothing matched"
              description={`No song, artist, or album matches "${query.trim()}".`}
              actionLabel="Clear search"
              onAction={() => setQuery('')}
            />
          ) : (
            <EmptyState
              illustration={<Heart size={64} color={colors.textTertiary} />}
              title="No favourites yet"
              description="Tap the heart on any track to keep it here."
              actionLabel="Browse songs"
              onAction={() => setSection('songs')}
            />
          )
        }
      />

      <BottomSheet
        visible={sortSheetOpen}
        onClose={() => setSortSheetOpen(false)}
        title="Sort library"
      >
        {SORT_OPTIONS.map((option) => (
          <SheetOption
            key={option.key}
            label={option.label}
            description={option.description}
            selected={sort.key === option.key}
            onPress={() => {
              // Tapping the active key flips direction, which is the behaviour
              // people expect from a sort control.
              useLibraryStore.getState().setSort({
                key: option.key,
                direction:
                  sort.key === option.key && sort.direction === 'asc' ? 'desc' : 'asc',
              });
              setSortSheetOpen(false);
            }}
          />
        ))}
        <SheetOption
          label="Import more audio"
          icon={<FolderPlus size={18} color={colors.primary} />}
          onPress={() => {
            setSortSheetOpen(false);
            void importFiles();
          }}
        />
      </BottomSheet>
    </Screen>
  );
}
