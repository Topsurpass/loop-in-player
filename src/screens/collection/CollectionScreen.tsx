import { useCallback, useMemo, useState } from 'react';
import { FlatList } from 'react-native';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { Play } from 'lucide-react-native';

import type { Track } from '../../types';
import { TrackActionsSheet } from '../../components/library/TrackActionsSheet';
import { TrackListItem } from '../../components/library/TrackListItem';
import { EmptyState } from '../../components/feedback/EmptyState';
import { NoMusicIllustration } from '../../components/onboarding/Illustrations';
import { Button } from '../../components/ui/Button';
import { Screen } from '../../components/ui/Screen';
import { ScreenHeader } from '../../components/ui/ScreenHeader';
import { MINI_PLAYER_HEIGHT } from '../../components/player/MiniPlayer';
import { useAudioPlayer } from '../../hooks/useAudioPlayer';
import { useLibraryStore } from '../../stores/useLibraryStore';
import { useLoopStore } from '../../stores/useLoopStore';
import { useFavouriteTracks, useSortedTracks } from '../../stores/librarySelectors';
import { formatLibrarySummary } from '../../lib/utils/time';
import { spacing } from '../../theme/tokens';
import type { RootStackParamList } from '../../navigation/types';

/**
 * One screen for album, artist, and favourites.
 *
 * They differ only in how the track list is filtered, so they share a screen
 * rather than each getting a near-identical copy.
 */
export function CollectionScreen() {
  const route = useRoute<RouteProp<RootStackParamList, 'Collection'>>();
  const { kind, value } = route.params;

  const { playFrom, currentTrackId } = useAudioPlayer();
  const allTracks = useSortedTracks();
  const favourites = useFavouriteTracks();
  const favouriteIds = useLibraryStore((state) => state.favouriteIds);
  const savedLoops = useLoopStore((state) => state.savedLoops);
  const [actionsTrack, setActionsTrack] = useState<Track | null>(null);

  const tracks = useMemo(() => {
    if (kind === 'favourites') return favourites;
    if (kind === 'album') return allTracks.filter((track) => track.album === value);
    return allTracks.filter((track) => track.artist === value);
  }, [allTracks, favourites, kind, value]);

  const totalSeconds = useMemo(
    () => tracks.reduce((sum, track) => sum + track.duration, 0),
    [tracks],
  );

  const handlePlay = useCallback(
    (track: Track) => {
      void playFrom(
        tracks.map((item) => item.id),
        track.id,
      );
    },
    [playFrom, tracks],
  );

  const handleToggleFavourite = useCallback((track: Track) => {
    useLibraryStore.getState().toggleFavourite(track.id);
  }, []);

  const title = kind === 'favourites' ? 'Favourites' : value;

  return (
    <Screen>
      <ScreenHeader
        title={title}
        subtitle={
          tracks.length > 0 ? formatLibrarySummary(tracks.length, totalSeconds) : undefined
        }
      />

      {tracks.length > 0 ? (
        <Button
          label="Play all"
          icon={<Play size={16} color="#FFFFFF" fill="#FFFFFF" />}
          fullWidth
          className="mb-3"
          onPress={() => handlePlay(tracks[0])}
        />
      ) : null}

      <FlatList
        data={tracks}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ paddingBottom: MINI_PLAYER_HEIGHT + spacing.xl }}
        initialNumToRender={12}
        maxToRenderPerBatch={12}
        windowSize={9}
        renderItem={({ item, index }) => (
          <TrackListItem
            track={item}
            index={index}
            total={tracks.length}
            isPlaying={item.id === currentTrackId}
            isFavourite={favouriteIds.includes(item.id)}
            hasSavedLoop={savedLoops[item.id] != null}
            onPress={handlePlay}
            onToggleFavourite={handleToggleFavourite}
            onLongPress={setActionsTrack}
          />
        )}
        ListEmptyComponent={
          <EmptyState
            illustration={<NoMusicIllustration />}
            title="Nothing here"
            description={
              kind === 'favourites'
                ? 'Tap the heart on any track to keep it here.'
                : 'No tracks in this collection any more.'
            }
          />
        }
      />

      <TrackActionsSheet track={actionsTrack} onClose={() => setActionsTrack(null)} />
    </Screen>
  );
}
