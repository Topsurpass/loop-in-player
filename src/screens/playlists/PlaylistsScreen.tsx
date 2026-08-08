import { useMemo, useState } from 'react';
import { FlatList, TextInput, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Plus, Repeat } from 'lucide-react-native';

import type { Playlist } from '../../types';
import { PlaylistCard } from '../../components/library/PlaylistCard';
import { EmptyState } from '../../components/feedback/EmptyState';
import { EmptyShelfIllustration } from '../../components/onboarding/Illustrations';
import { BottomSheet, SheetOption } from '../../components/ui/BottomSheet';
import { Button } from '../../components/ui/Button';
import { IconButton } from '../../components/ui/IconButton';
import { Screen } from '../../components/ui/Screen';
import { Text } from '../../components/ui/Text';
import { MINI_PLAYER_HEIGHT } from '../../components/player/MiniPlayer';
import { usePlaylistStore } from '../../stores/usePlaylistStore';
import { useLoopStore } from '../../stores/useLoopStore';
import { fontFamily, fontSize, palette, radii, spacing } from '../../theme/tokens';
import { useThemeColors } from '../../theme/ThemeProvider';
import type { RootStackParamList } from '../../navigation/types';

/** Fixed gradient for the Saved Loops tile so it reads as a system playlist. */
const SAVED_LOOPS_GRADIENT = [palette.brand.teal, palette.brand.violet] as const;

export function PlaylistsScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const colors = useThemeColors();

  const playlists = usePlaylistStore((state) => state.playlists);
  const savedLoops = useLoopStore((state) => state.savedLoops);
  const savedLoopCount = useMemo(() => Object.keys(savedLoops).length, [savedLoops]);

  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [actionTarget, setActionTarget] = useState<Playlist | null>(null);
  const [renaming, setRenaming] = useState(false);

  const createPlaylist = () => {
    const playlist = usePlaylistStore.getState().create(newName);
    setNewName('');
    setCreateOpen(false);
    navigation.navigate('PlaylistDetail', { playlistId: playlist.id });
  };

  return (
    <Screen edges={['top']} padded={false}>
      <FlatList
        data={playlists}
        keyExtractor={(item) => item.id}
        numColumns={2}
        columnWrapperStyle={{ gap: spacing.md }}
        contentContainerStyle={{
          paddingHorizontal: spacing.gutter,
          paddingBottom: MINI_PLAYER_HEIGHT + spacing.xl,
          gap: spacing.md,
        }}
        ListHeaderComponent={
          <View>
            <View className="mb-4 flex-row items-center justify-between">
              <Text variant="heading" accessibilityRole="header" className="text-content">
                Playlists
              </Text>
              <IconButton
                accessibilityLabel="Create a playlist"
                surface="muted"
                onPress={() => setCreateOpen(true)}
              >
                <Plus size={20} color={colors.primary} />
              </IconButton>
            </View>

            {/* Saved Loops is derived, not stored, so it sits above the grid
                rather than inside it where it could be renamed or deleted. */}
            <View className="mb-4 flex-row" style={{ gap: spacing.md }}>
              <PlaylistCard
                id="saved-loops"
                name="Saved Loops"
                trackCount={savedLoopCount}
                subtitle={`${savedLoopCount} ${savedLoopCount === 1 ? 'loop' : 'loops'}`}
                gradient={SAVED_LOOPS_GRADIENT}
                icon={<Repeat size={17} color="#FFFFFF" />}
                onPress={() => navigation.navigate('SavedLoops')}
              />
              {/* Spacer keeps the special card at half width, matching the grid. */}
              <View className="flex-1" />
            </View>

            {playlists.length > 0 ? (
              <Text variant="subtitle" className="text-content mb-3">
                Your playlists
              </Text>
            ) : null}
          </View>
        }
        renderItem={({ item }) => (
          <PlaylistCard
            id={item.id}
            name={item.name}
            trackCount={item.trackIds.length}
            onPress={() => navigation.navigate('PlaylistDetail', { playlistId: item.id })}
            onLongPress={() => setActionTarget(item)}
          />
        )}
        ListEmptyComponent={
          <EmptyState
            illustration={<EmptyShelfIllustration />}
            title="No playlists yet"
            description="Group the tracks you practise together, or start from a track's menu in the player."
            actionLabel="Create a playlist"
            onAction={() => setCreateOpen(true)}
          />
        }
      />

      <BottomSheet
        visible={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New playlist"
        maxHeight={200}
      >
        <TextInput
          accessibilityLabel="Playlist name"
          value={newName}
          onChangeText={setNewName}
          placeholder="Practice set"
          placeholderTextColor={colors.textTertiary}
          autoFocus
          returnKeyType="done"
          onSubmitEditing={createPlaylist}
          className="bg-surface-elevated border-border border"
          style={{
            borderRadius: radii.md,
            paddingHorizontal: spacing.lg,
            height: 50,
            color: colors.textPrimary,
            fontFamily: fontFamily.body,
            fontSize: fontSize.body,
          }}
        />
        <Button label="Create" fullWidth className="mt-4" onPress={createPlaylist} />
      </BottomSheet>

      <BottomSheet
        visible={actionTarget != null && !renaming}
        onClose={() => setActionTarget(null)}
        title={actionTarget?.name ?? ''}
        maxHeight={200}
      >
        <SheetOption
          label="Rename"
          onPress={() => {
            setNewName(actionTarget?.name ?? '');
            setRenaming(true);
          }}
        />
        <SheetOption
          label="Delete playlist"
          destructive
          onPress={() => {
            if (actionTarget) usePlaylistStore.getState().remove(actionTarget.id);
            setActionTarget(null);
          }}
        />
      </BottomSheet>

      <BottomSheet
        visible={renaming}
        onClose={() => {
          setRenaming(false);
          setActionTarget(null);
        }}
        title="Rename playlist"
        maxHeight={200}
      >
        <TextInput
          accessibilityLabel="Playlist name"
          value={newName}
          onChangeText={setNewName}
          autoFocus
          returnKeyType="done"
          className="bg-surface-elevated border-border border"
          style={{
            borderRadius: radii.md,
            paddingHorizontal: spacing.lg,
            height: 50,
            color: colors.textPrimary,
            fontFamily: fontFamily.body,
            fontSize: fontSize.body,
          }}
        />
        <Button
          label="Save"
          fullWidth
          className="mt-4"
          onPress={() => {
            if (actionTarget) usePlaylistStore.getState().rename(actionTarget.id, newName);
            setRenaming(false);
            setActionTarget(null);
          }}
        />
      </BottomSheet>
    </Screen>
  );
}
