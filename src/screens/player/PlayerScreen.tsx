import { useCallback, useMemo, useState } from 'react';
import { ScrollView, View, useWindowDimensions } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { useKeepAwake } from 'expo-keep-awake';
import { ChevronDown, Heart, ListPlus, MoreHorizontal, Moon, Plus } from 'lucide-react-native';

import { Artwork } from '../../components/library/Artwork';
import { TrackActionsSheet } from '../../components/library/TrackActionsSheet';
import { LoopPanel } from '../../components/player/LoopPanel';
import { PlayerControls } from '../../components/player/PlayerControls';
import { PlayerTransport } from '../../components/player/PlayerTransport';
import { SpeedControl } from '../../components/player/SpeedControl';
import { BottomSheet, SheetOption } from '../../components/ui/BottomSheet';
import { EmptyState } from '../../components/feedback/EmptyState';
import { IconButton } from '../../components/ui/IconButton';
import { Screen } from '../../components/ui/Screen';
import { Text } from '../../components/ui/Text';
import { NoMusicIllustration } from '../../components/onboarding/Illustrations';
import { useAudioPlayer } from '../../hooks/useAudioPlayer';
import { useLoopControls } from '../../hooks/useLoopControls';
import { useShareLoop } from '../../hooks/useShareLoop';
import { useSleepTimer, SLEEP_TIMER_PRESETS } from '../../hooks/useSleepTimer';
import { useWaveform } from '../../hooks/useWaveform';
import { useLibraryStore } from '../../stores/useLibraryStore';
import { usePlaylistStore } from '../../stores/usePlaylistStore';
import { gradientForTrack } from '../../lib/utils/artwork';
import { spacing } from '../../theme/tokens';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { useThemeColors } from '../../theme/ThemeProvider';

/**
 * The full player.
 *
 * Presented as a modal so the vertical swipe-to-dismiss gesture comes from the
 * navigator rather than from a hand-rolled pan handler competing with the
 * scrubber and the waveform for the same drags.
 */
export function PlayerScreen() {
  const navigation = useNavigation();
  const colors = useThemeColors();
  const { width } = useWindowDimensions();

  const player = useAudioPlayer();
  const loop = useLoopControls();
  const sleepTimer = useSleepTimer();
  const shareLoop = useShareLoop();
  const [shareMessage, setShareMessage] = useState<string | null>(null);

  const track = player.currentTrack;
  const peaks = useWaveform(track);

  const favouriteIds = useLibraryStore((state) => state.favouriteIds);
  const playlists = usePlaylistStore((state) => state.playlists);
  const keepAwake = useSettingsStore((state) => state.settings.keepAwakeOnPlayer);

  const [sleepSheetOpen, setSleepSheetOpen] = useState(false);
  const [playlistSheetOpen, setPlaylistSheetOpen] = useState(false);
  const [actionsOpen, setActionsOpen] = useState(false);

  // Practising means watching the screen without touching it, so the player can
  // hold the screen on when the user asks it to.
  useKeepAwake(keepAwake ? 'loopwave-player' : undefined);

  // Live position is deliberately NOT read here. `PlayerTransport` subscribes
  // to it instead, so a progress tick re-renders the scrubber and waveform
  // rather than this whole screen. See that component for the measurements.
  const knownDuration = player.duration > 0 ? player.duration : (track?.duration ?? 0);

  const handleSeek = useCallback((seconds: number) => void player.seekTo(seconds), [player]);

  const handleShareLoop = useCallback(() => {
    if (!track || !loop.region) return;
    setShareMessage(null);
    void shareLoop.share(track, loop.region).then((outcome) => {
      if (outcome.status === 'failed') setShareMessage(outcome.message);
      else if (outcome.status === 'downloaded') setShareMessage('Clip downloaded.');
    });
  }, [track, loop.region, shareLoop]);

  const artSize = Math.min(width - spacing.gutter * 2, 320);
  const gradient = useMemo(
    () => (track ? gradientForTrack(track.id) : (['#000000', '#000000'] as const)),
    [track],
  );

  if (!track) {
    return (
      <Screen edges={['top', 'bottom']}>
        <EmptyState
          illustration={<NoMusicIllustration />}
          title="Nothing is playing"
          description="Pick a track from your library and it will show up here."
          actionLabel="Back to library"
          onAction={() => navigation.goBack()}
        />
      </Screen>
    );
  }

  const isFavourite = favouriteIds.includes(track.id);

  return (
    <View className="bg-background flex-1">
      {/* Ambient wash sampled from the track's artwork colours. */}
      <LinearGradient
        colors={[gradient[0], `${gradient[1]}00`, colors.background]}
        locations={[0, 0.45, 0.8]}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 460, opacity: 0.28 }}
      />

      <Screen edges={['top', 'bottom']} padded={false}>
        <View
          className="flex-row items-center justify-between"
          style={{ paddingHorizontal: spacing.md }}
        >
          <IconButton accessibilityLabel="Minimise player" onPress={() => navigation.goBack()}>
            <ChevronDown size={24} color={colors.textPrimary} />
          </IconButton>

          <Text variant="caption" className="text-content-secondary">
            NOW PLAYING
          </Text>

          <IconButton
            accessibilityLabel={sleepTimer.isArmed ? 'Sleep timer running' : 'Set a sleep timer'}
            active={sleepTimer.isArmed}
            onPress={() => setSleepSheetOpen(true)}
          >
            <Moon size={20} color={sleepTimer.isArmed ? colors.accent : colors.textSecondary} />
          </IconButton>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            paddingHorizontal: spacing.gutter,
            paddingBottom: spacing.xxl,
          }}
        >
          <View className="items-center pb-6 pt-3">
            <Artwork track={track} size={artSize} radius={28} decorative={false} />
          </View>

          <View className="mb-4 flex-row items-center">
            <View className="flex-1">
              <Text variant="title" numberOfLines={2} className="text-content">
                {track.title}
              </Text>
              <Text variant="body" numberOfLines={1} className="text-content-secondary mt-1">
                {track.artist}
              </Text>
            </View>

            <IconButton
              accessibilityLabel={isFavourite ? 'Remove from favourites' : 'Add to favourites'}
              onPress={() => useLibraryStore.getState().toggleFavourite(track.id)}
            >
              <Heart
                size={22}
                color={isFavourite ? colors.danger : colors.textSecondary}
                fill={isFavourite ? colors.danger : 'transparent'}
              />
            </IconButton>

            <IconButton
              accessibilityLabel="Add to a playlist"
              onPress={() => setPlaylistSheetOpen(true)}
            >
              <ListPlus size={22} color={colors.textSecondary} />
            </IconButton>

            <IconButton
              accessibilityLabel="Rename or delete this track"
              onPress={() => setActionsOpen(true)}
            >
              <MoreHorizontal size={22} color={colors.textSecondary} />
            </IconButton>
          </View>

          <PlayerTransport
            peaks={peaks}
            fallbackDuration={knownDuration}
            region={loop.region}
            onSeek={handleSeek}
            onChangeRegion={loop.setRegion}
          />

          <PlayerControls
            isPlaying={player.isPlaying}
            isBuffering={player.isBuffering}
            shuffle={player.shuffle}
            repeatMode={player.repeatMode}
            onToggle={() => void player.toggle()}
            onNext={() => void player.next()}
            onPrevious={() => void player.previous()}
            onToggleShuffle={player.toggleShuffle}
            onCycleRepeat={player.cycleRepeatMode}
          />

          <View className="mt-6">
            <LoopPanel
              loop={loop}
              disabled={knownDuration <= 0}
              onShare={handleShareLoop}
              sharing={shareLoop.busy}
            />
          </View>

          <View className="mt-6">
            <SpeedControl rate={player.rate} onChange={player.setRate} />
          </View>

          {shareMessage ? (
            <Text variant="small" className="text-content-tertiary mt-3 text-center">
              {shareMessage}
            </Text>
          ) : null}

          {sleepTimer.isArmed ? (
            <Text variant="small" className="text-accent mt-5 text-center">
              Pausing in {sleepTimer.minutesRemaining} min
            </Text>
          ) : null}
        </ScrollView>
      </Screen>

      <TrackActionsSheet
        track={actionsOpen ? track : null}
        onClose={() => setActionsOpen(false)}
      />

      <BottomSheet
        visible={sleepSheetOpen}
        onClose={() => setSleepSheetOpen(false)}
        title="Sleep timer"
      >
        {SLEEP_TIMER_PRESETS.map((minutes) => (
          <SheetOption
            key={minutes}
            label={`${minutes} minutes`}
            selected={sleepTimer.minutesRemaining === minutes}
            onPress={() => {
              sleepTimer.start(minutes);
              setSleepSheetOpen(false);
            }}
          />
        ))}
        {sleepTimer.isArmed ? (
          <SheetOption
            label="Cancel timer"
            destructive
            onPress={() => {
              sleepTimer.cancel();
              setSleepSheetOpen(false);
            }}
          />
        ) : null}
      </BottomSheet>

      <BottomSheet
        visible={playlistSheetOpen}
        onClose={() => setPlaylistSheetOpen(false)}
        title="Add to playlist"
      >
        <SheetOption
          label="New playlist"
          icon={<Plus size={18} color={colors.primary} />}
          onPress={() => {
            usePlaylistStore.getState().create(track.title, [track.id]);
            setPlaylistSheetOpen(false);
          }}
        />
        {playlists.map((playlist) => (
          <SheetOption
            key={playlist.id}
            label={playlist.name}
            description={`${playlist.trackIds.length} tracks`}
            selected={playlist.trackIds.includes(track.id)}
            onPress={() => {
              usePlaylistStore.getState().addTracks(playlist.id, [track.id]);
              setPlaylistSheetOpen(false);
            }}
          />
        ))}
      </BottomSheet>
    </View>
  );
}
