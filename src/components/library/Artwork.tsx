import { memo } from 'react';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';

import type { Track } from '../../types';
import { radii } from '../../theme/tokens';
import { gradientForTrack, initialsForTitle } from '../../lib/utils/artwork';
import { Text } from '../ui/Text';

export interface ArtworkProps {
  track: Track;
  size: number;
  radius?: number;
  /** Hidden from screen readers when the surrounding row already names the track. */
  decorative?: boolean;
}

/**
 * Album art, or a deterministic stand-in when there is none.
 *
 * No Expo module reads embedded cover art on either platform, so most tracks
 * have no artwork at all. Rather than repeating one grey placeholder down the
 * whole list, each track gets a gradient and initials derived from its id, so
 * rows stay visually distinct and a given song always looks the same.
 */
export const Artwork = memo(function Artwork({
  track,
  size,
  radius = radii.md,
  decorative = true,
}: ArtworkProps) {
  const accessibility = decorative
    ? { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' as const }
    : { accessibilityRole: 'image' as const, accessibilityLabel: `Artwork for ${track.title}` };

  if (track.artworkUri) {
    return (
      <Image
        source={{ uri: track.artworkUri }}
        style={{ width: size, height: size, borderRadius: radius }}
        contentFit="cover"
        transition={180}
        {...accessibility}
      />
    );
  }

  const [from, to] = gradientForTrack(track.id);
  const initialsFontSize = Math.max(12, Math.round(size * 0.3));

  return (
    <LinearGradient
      colors={[from, to]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        alignItems: 'center',
        justifyContent: 'center',
      }}
      {...accessibility}
    >
      {/* Initials only earn their place once the tile is big enough to read them. */}
      {size >= 40 ? (
        <Text
          variant="subtitle"
          numberOfLines={1}
          className="text-white"
          // `lineHeight` has to scale with `fontSize`. The variant ships a fixed
          // 23, so overriding only the size left a 96pt glyph in a 23pt line box
          // on the player artwork and clipped the initials top and bottom.
          style={{
            fontSize: initialsFontSize,
            lineHeight: Math.round(initialsFontSize * 1.2),
            textAlign: 'center',
            opacity: 0.92,
          }}
        >
          {initialsForTitle(track.title)}
        </Text>
      ) : null}
    </LinearGradient>
  );
});
