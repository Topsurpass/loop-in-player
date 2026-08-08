import { useCallback, useMemo } from 'react';
import { ScrollView, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { GripVertical, Play, Trash2 } from 'lucide-react-native';

import { Artwork } from '../../components/library/Artwork';
import { EmptyState } from '../../components/feedback/EmptyState';
import { EmptyShelfIllustration } from '../../components/onboarding/Illustrations';
import { ReorderableList } from '../../components/list/ReorderableList';
import { Button } from '../../components/ui/Button';
import { IconButton } from '../../components/ui/IconButton';
import { Screen } from '../../components/ui/Screen';
import { ScreenHeader } from '../../components/ui/ScreenHeader';
import { Text } from '../../components/ui/Text';
import { MINI_PLAYER_HEIGHT } from '../../components/player/MiniPlayer';
import { useAudioPlayer } from '../../hooks/useAudioPlayer';
import { usePlaylistStore } from '../../stores/usePlaylistStore';
import { useTrackIndex } from '../../stores/librarySelectors';
import { resolveByIds } from '../../lib/utils/array';
import { formatDuration } from '../../lib/utils/time';
import { radii, spacing } from '../../theme/tokens';
import { useThemeColors } from '../../theme/ThemeProvider';
import type { RootStackParamList } from '../../navigation/types';

const ROW_HEIGHT = 64;

export function PlaylistDetailScreen() {
  const route = useRoute<RouteProp<RootStackParamList, 'PlaylistDetail'>>();
  const navigation = useNavigation();
  const colors = useThemeColors();

  const { playFrom, currentTrackId } = useAudioPlayer();
  const playlists = usePlaylistStore((state) => state.playlists);
  const index = useTrackIndex();

  const playlist = useMemo(
    () => playlists.find((item) => item.id === route.params.playlistId),
    [playlists, route.params.playlistId],
  );

  // Ids whose track has since left the library are dropped here rather than
  // rendered as blank rows.
  const tracks = useMemo(
    () => (playlist ? resolveByIds(playlist.trackIds, index) : []),
    [index, playlist],
  );

  const totalSeconds = useMemo(
    () => tracks.reduce((sum, track) => sum + track.duration, 0),
    [tracks],
  );

  const handleReorder = useCallback(
    (from: number, to: number) => {
      if (playlist) usePlaylistStore.getState().reorderTracks(playlist.id, from, to);
    },
    [playlist],
  );

  if (!playlist) {
    return (
      <Screen>
        <ScreenHeader title="Playlist" />
        <EmptyState
          illustration={<EmptyShelfIllustration />}
          title="This playlist is gone"
          description="It may have been deleted from another screen."
          actionLabel="Go back"
          onAction={() => navigation.goBack()}
        />
      </Screen>
    );
  }

  return (
    <Screen>
      <ScreenHeader
        title={playlist.name}
        subtitle={`${tracks.length} ${tracks.length === 1 ? 'track' : 'tracks'} · ${formatDuration(totalSeconds)}`}
        actions={
          <IconButton
            accessibilityLabel="Delete this playlist"
            onPress={() => {
              usePlaylistStore.getState().remove(playlist.id);
              navigation.goBack();
            }}
          >
            <Trash2 size={19} color={colors.danger} />
          </IconButton>
        }
      />

      {tracks.length === 0 ? (
        <EmptyState
          illustration={<EmptyShelfIllustration />}
          title="Nothing in here yet"
          description="Add tracks from the player: open a song, tap the playlist icon, and pick this one."
          actionLabel="Browse library"
          onAction={() => navigation.goBack()}
        />
      ) : (
        <>
          <Button
            label="Play all"
            icon={<Play size={16} color="#FFFFFF" fill="#FFFFFF" />}
            fullWidth
            className="mb-4"
            onPress={() =>
              void playFrom(
                tracks.map((track) => track.id),
                tracks[0].id,
              )
            }
          />

          <Text variant="caption" className="text-content-tertiary mb-2">
            LONG PRESS A TRACK TO REORDER
          </Text>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: MINI_PLAYER_HEIGHT + spacing.xl }}
          >
            <ReorderableList
              data={tracks}
              itemHeight={ROW_HEIGHT}
              keyExtractor={(track) => track.id}
              onReorder={handleReorder}
              renderItem={(track) => (
                <View
                  className="bg-background flex-row items-center"
                  style={{ height: ROW_HEIGHT }}
                >
                  <GripVertical size={18} color={colors.textTertiary} />
                  <View className="ml-2">
                    <Artwork track={track} size={44} radius={radii.sm} />
                  </View>

                  <View className="ml-3 flex-1">
                    <Text
                      variant="bodyMedium"
                      numberOfLines={1}
                      className={track.id === currentTrackId ? 'text-accent' : 'text-content'}
                    >
                      {track.title}
                    </Text>
                    <Text variant="small" numberOfLines={1} className="text-content-secondary">
                      {track.artist}
                    </Text>
                  </View>

                  <IconButton
                    accessibilityLabel={`Play ${track.title}`}
                    size={38}
                    onPress={() =>
                      void playFrom(
                        tracks.map((item) => item.id),
                        track.id,
                      )
                    }
                  >
                    <Play size={17} color={colors.textSecondary} fill={colors.textSecondary} />
                  </IconButton>

                  <IconButton
                    accessibilityLabel={`Remove ${track.title} from this playlist`}
                    size={38}
                    onPress={() =>
                      usePlaylistStore.getState().removeTrack(playlist.id, track.id)
                    }
                  >
                    <Trash2 size={16} color={colors.textTertiary} />
                  </IconButton>
                </View>
              )}
            />
          </ScrollView>
        </>
      )}
    </Screen>
  );
}
