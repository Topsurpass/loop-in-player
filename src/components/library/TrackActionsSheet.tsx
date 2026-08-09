import { useEffect, useState } from 'react';
import { TextInput, View } from 'react-native';
import { Info, Pencil, Trash2, TriangleAlert } from 'lucide-react-native';

import type { Track } from '../../types';
import { useTrackActions, type RenameOutcome } from '../../hooks/useTrackActions';
import { fontFamily, fontSize, radii, spacing } from '../../theme/tokens';
import { useThemeColors } from '../../theme/ThemeProvider';
import { BottomSheet, SheetOption } from '../ui/BottomSheet';
import { Button } from '../ui/Button';
import { Text } from '../ui/Text';

export interface TrackActionsSheetProps {
  /** The track being acted on, or null when the sheet is closed. */
  track: Track | null;
  onClose: () => void;
}

type Mode = 'menu' | 'rename' | 'confirm-delete';

/**
 * Rename and delete for a single track.
 *
 * Confirmation for delete is done in here rather than with `Alert`, which
 * react-native-web does not implement, so the same flow works on every
 * platform. The one exception is Android shared music, where the system shows
 * its own delete dialog: putting a second confirmation in front of that is just
 * two dialogs for one decision, so the sheet goes straight to it.
 */
export function TrackActionsSheet({ track, onClose }: TrackActionsSheetProps) {
  const colors = useThemeColors();
  const actions = useTrackActions();

  const [mode, setMode] = useState<Mode>('menu');
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'info' | 'error'; text: string } | null>(null);

  // Reset every time a different track opens the sheet, so nothing leaks
  // between tracks.
  useEffect(() => {
    if (!track) return;
    setMode('menu');
    setTitle(track.title);
    setArtist(track.artist);
    setBusy(false);
    setMessage(null);
  }, [track]);

  if (!track) return null;

  const capabilities = actions.capabilitiesFor(track);

  const describeRename = (outcome: RenameOutcome) => {
    if (outcome.status === 'renamed-file') {
      onClose();
      return;
    }
    if (outcome.status === 'renamed-in-library') {
      setMessage({ tone: 'info', text: outcome.reason });
      return;
    }
    setMessage({ tone: 'error', text: outcome.message });
  };

  const submitRename = async () => {
    setBusy(true);
    setMessage(null);
    try {
      describeRename(await actions.rename(track, { title, artist }));
    } finally {
      setBusy(false);
    }
  };

  const submitDelete = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const outcome = await actions.remove(track);
      if (outcome.status === 'failed') {
        setMessage({ tone: 'error', text: outcome.message });
        return;
      }
      // Cancelled, deleted or removed: nothing left to show for this track.
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const inputStyle = {
    borderRadius: radii.md,
    paddingHorizontal: spacing.lg,
    height: 50,
    color: colors.textPrimary,
    fontFamily: fontFamily.body,
    fontSize: fontSize.body,
  } as const;

  const heading =
    mode === 'rename' ? 'Rename track' : mode === 'confirm-delete' ? 'Delete track' : track.title;

  return (
    <BottomSheet visible onClose={onClose} title={heading}>
      {message ? (
        <View
          className={`mb-3 flex-row items-start gap-2 rounded-2xl p-3 ${
            message.tone === 'error' ? 'bg-danger/10' : 'bg-surface-elevated'
          }`}
        >
          {message.tone === 'error' ? (
            <TriangleAlert size={15} color={colors.danger} style={{ marginTop: 2 }} />
          ) : (
            <Info size={15} color={colors.textSecondary} style={{ marginTop: 2 }} />
          )}
          <Text
            variant="small"
            className={message.tone === 'error' ? 'text-danger flex-1' : 'text-content-secondary flex-1'}
          >
            {message.text}
          </Text>
        </View>
      ) : null}

      {mode === 'menu' ? (
        <>
          <Text variant="small" className="text-content-tertiary mb-1">
            {track.filename}
          </Text>

          <SheetOption
            label="Rename"
            description={
              capabilities.canRenameFile
                ? 'Changes the file on this device'
                : 'Changes the name in LoopWave only'
            }
            icon={<Pencil size={18} color={colors.primary} />}
            onPress={() => {
              setMessage(null);
              setMode('rename');
            }}
          />

          <SheetOption
            label={capabilities.canDeleteFile ? 'Delete from device' : 'Remove from library'}
            description={
              capabilities.canDeleteFile
                ? 'Permanently deletes the audio file'
                : 'Takes it out of LoopWave; no file is removed'
            }
            destructive
            icon={<Trash2 size={18} color={colors.danger} />}
            onPress={() => {
              setMessage(null);
              // Android shows its own confirmation, so do not stack a second one.
              if (capabilities.deleteAsksSystemPermission) void submitDelete();
              else setMode('confirm-delete');
            }}
          />
        </>
      ) : null}

      {mode === 'rename' ? (
        <View className="gap-3 pb-2">
          <View>
            <Text variant="caption" className="text-content-tertiary mb-1.5">
              TITLE
            </Text>
            <TextInput
              accessibilityLabel="Track title"
              value={title}
              onChangeText={setTitle}
              autoFocus
              selectTextOnFocus
              returnKeyType="next"
              placeholderTextColor={colors.textTertiary}
              className="bg-surface-elevated border-border border"
              style={inputStyle}
            />
          </View>

          <View>
            <Text variant="caption" className="text-content-tertiary mb-1.5">
              ARTIST
            </Text>
            <TextInput
              accessibilityLabel="Track artist"
              value={artist}
              onChangeText={setArtist}
              returnKeyType="done"
              onSubmitEditing={() => void submitRename()}
              placeholderTextColor={colors.textTertiary}
              className="bg-surface-elevated border-border border"
              style={inputStyle}
            />
          </View>

          {capabilities.renameLimitation ? (
            <Text variant="small" className="text-content-tertiary">
              {capabilities.renameLimitation}
            </Text>
          ) : null}

          <Button label="Save" fullWidth loading={busy} onPress={() => void submitRename()} />
          <Button label="Cancel" variant="ghost" fullWidth onPress={() => setMode('menu')} />
        </View>
      ) : null}

      {mode === 'confirm-delete' ? (
        <View className="gap-3 pb-2">
          <Text variant="body" className="text-content-secondary">
            {capabilities.canDeleteFile
              ? `"${track.title}" will be permanently deleted from this device. Its saved loop and its place in any playlist go with it.`
              : `"${track.title}" will be removed from LoopWave. The file itself is not touched.`}
          </Text>

          <Button
            label={capabilities.canDeleteFile ? 'Delete permanently' : 'Remove'}
            variant="danger"
            fullWidth
            loading={busy}
            onPress={() => void submitDelete()}
          />
          <Button label="Cancel" variant="ghost" fullWidth onPress={() => setMode('menu')} />
        </View>
      ) : null}
    </BottomSheet>
  );
}
