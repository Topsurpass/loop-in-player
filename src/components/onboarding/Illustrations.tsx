import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { palette } from '../../theme/tokens';

const SIZE = 200;

/**
 * Onboarding artwork.
 *
 * Drawn as inline SVG rather than shipped as raster assets: these are flat
 * geometric shapes, so vectors stay crisp at every density, weigh nothing in
 * the bundle, and pick up the brand colours from tokens instead of baking them
 * into a PNG that would drift when the palette changes.
 */

/** Deterministic bar heights, so the illustrations render identically every time. */
const WAVE_HEIGHTS = [18, 34, 52, 28, 62, 40, 70, 46, 30, 56, 24, 44, 16];

function waveBars(originX: number, originY: number, gap: number, width: number) {
  return WAVE_HEIGHTS.map((height, index) => ({
    x: originX + index * gap,
    y: originY - height / 2,
    width,
    height,
    key: `bar-${index}`,
  }));
}

/** Slide 1: a phone playing a waveform. */
export function PhoneWaveIllustration({ size = SIZE }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 200 200" fill="none">
      <Defs>
        <LinearGradient id="phone-glow" x1="40" y1="20" x2="160" y2="180">
          <Stop offset="0" stopColor={palette.brand.violet} stopOpacity="0.28" />
          <Stop offset="1" stopColor={palette.brand.teal} stopOpacity="0.1" />
        </LinearGradient>
      </Defs>

      <Circle cx="100" cy="100" r="82" fill="url(#phone-glow)" />

      <Rect
        x="56"
        y="24"
        width="88"
        height="152"
        rx="18"
        fill={palette.dark.surface}
        stroke={palette.dark.borderStrong}
        strokeWidth="2"
      />
      <Rect x="88" y="34" width="24" height="4" rx="2" fill={palette.dark.borderStrong} />

      {waveBars(68, 100, 5.6, 3).map((bar) => (
        <Rect
          key={bar.key}
          x={bar.x}
          y={bar.y}
          width={bar.width}
          height={bar.height}
          rx="1.5"
          fill={palette.brand.violet}
        />
      ))}

      <Rect x="68" y="150" width="64" height="4" rx="2" fill={palette.dark.borderStrong} />
      <Rect x="68" y="150" width="38" height="4" rx="2" fill={palette.brand.teal} />
    </Svg>
  );
}

/** Slide 2: a waveform with the A-B region called out. */
export function LoopRegionIllustration({ size = SIZE }: { size?: number }) {
  const bars = waveBars(28, 100, 11, 6);

  return (
    <Svg width={size} height={size} viewBox="0 0 200 200" fill="none">
      <Defs>
        <LinearGradient id="loop-glow" x1="20" y1="60" x2="180" y2="140">
          <Stop offset="0" stopColor={palette.brand.teal} stopOpacity="0.2" />
          <Stop offset="1" stopColor={palette.brand.violet} stopOpacity="0.12" />
        </LinearGradient>
      </Defs>

      <Circle cx="100" cy="100" r="82" fill="url(#loop-glow)" />

      {/* The highlighted region, drawn behind the bars. */}
      <Rect x="66" y="52" width="70" height="96" rx="10" fill={palette.brand.teal} fillOpacity="0.16" />

      {bars.map((bar, index) => {
        const inRegion = bar.x >= 66 && bar.x <= 130;
        return (
          <Rect
            key={bar.key}
            x={bar.x}
            y={bar.y}
            width={bar.width}
            height={bar.height}
            rx="3"
            fill={inRegion ? palette.brand.teal : palette.dark.borderStrong}
            opacity={inRegion ? 1 : 0.7}
            // Referenced so the map index is used, keeping keys and order explicit.
            data-index={index}
          />
        );
      })}

      {/* A and B markers. */}
      <Rect x="64" y="46" width="3" height="108" rx="1.5" fill={palette.brand.teal} />
      <Circle cx="65.5" cy="46" r="8" fill={palette.brand.teal} />
      <Rect x="133" y="46" width="3" height="108" rx="1.5" fill={palette.brand.teal} />
      <Circle cx="134.5" cy="46" r="8" fill={palette.brand.teal} />

      {/* Repeat arrow arcing between them. */}
      <Path
        d="M78 166 A 26 20 0 0 0 122 166"
        stroke={palette.brand.violet}
        strokeWidth="3.5"
        strokeLinecap="round"
        fill="none"
      />
      <Path
        d="M116 160 L123 167 L116 172"
        stroke={palette.brand.violet}
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </Svg>
  );
}

/** Slide 3: local files, no network. */
export function OfflineIllustration({ size = SIZE }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 200 200" fill="none">
      <Defs>
        <LinearGradient id="offline-glow" x1="40" y1="40" x2="160" y2="160">
          <Stop offset="0" stopColor={palette.brand.violet} stopOpacity="0.22" />
          <Stop offset="1" stopColor={palette.brand.teal} stopOpacity="0.1" />
        </LinearGradient>
      </Defs>

      <Circle cx="100" cy="100" r="82" fill="url(#offline-glow)" />

      {/* Stacked file cards. */}
      <Rect
        x="52"
        y="72"
        width="80"
        height="66"
        rx="12"
        fill={palette.dark.surfaceElevated}
        stroke={palette.dark.borderStrong}
        strokeWidth="2"
        opacity="0.6"
      />
      <Rect
        x="62"
        y="60"
        width="80"
        height="66"
        rx="12"
        fill={palette.dark.surface}
        stroke={palette.dark.borderStrong}
        strokeWidth="2"
      />

      {/* Note glyph on the top card. */}
      <Circle cx="88" cy="102" r="8" fill={palette.brand.violet} />
      <Rect x="94" y="74" width="3.5" height="28" rx="1.75" fill={palette.brand.violet} />
      <Path
        d="M97.5 74 L114 79 L114 87 L97.5 82 Z"
        fill={palette.brand.violet}
      />

      {/* Struck-through cloud, saying no network needed. */}
      <Path
        d="M120 148 a12 12 0 0 1 2-23.8 16 16 0 0 1 30 4.2 A10 10 0 0 1 150 148 Z"
        fill={palette.dark.surfaceElevated}
        stroke={palette.dark.borderStrong}
        strokeWidth="2"
      />
      <Path
        d="M116 152 L156 118"
        stroke={palette.dark.danger}
        strokeWidth="4"
        strokeLinecap="round"
      />
    </Svg>
  );
}

/** Shown when a scan turns up nothing. */
export function NoMusicIllustration({ size = 140 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 140 140" fill="none">
      <Circle cx="70" cy="70" r="58" fill={palette.dark.surface} />
      <Circle cx="70" cy="70" r="58" stroke={palette.dark.border} strokeWidth="2" />

      {[38, 50, 62, 74, 86].map((x, index) => {
        const heights = [16, 30, 44, 26, 14];
        const height = heights[index];
        return (
          <Rect
            key={x}
            x={x}
            y={70 - height / 2}
            width={6}
            height={height}
            rx="3"
            fill={palette.dark.borderStrong}
          />
        );
      })}

      <Circle cx="96" cy="96" r="20" fill={palette.dark.surfaceElevated} />
      <Path
        d="M89 89 L103 103 M103 89 L89 103"
        stroke={palette.dark.textTertiary}
        strokeWidth="3"
        strokeLinecap="round"
      />
    </Svg>
  );
}

/** Shown when there are no playlists or no saved loops yet. */
export function EmptyShelfIllustration({ size = 140 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 140 140" fill="none">
      <Circle cx="70" cy="70" r="58" fill={palette.dark.surface} />
      <Circle cx="70" cy="70" r="58" stroke={palette.dark.border} strokeWidth="2" />

      <Rect x="38" y="44" width="30" height="30" rx="8" fill={palette.brand.violet} opacity="0.45" />
      <Rect x="74" y="44" width="30" height="30" rx="8" fill={palette.brand.teal} opacity="0.35" />
      <Rect x="38" y="80" width="30" height="30" rx="8" fill={palette.dark.surfaceElevated} />
      <Rect
        x="74"
        y="80"
        width="30"
        height="30"
        rx="8"
        fill="none"
        stroke={palette.dark.borderStrong}
        strokeWidth="2"
        strokeDasharray="5 4"
      />
      <Path
        d="M89 89 L89 101 M83 95 L95 95"
        stroke={palette.dark.textTertiary}
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </Svg>
  );
}

/** Shown when a search returns nothing. */
export function NoResultsIllustration({ size = 140 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 140 140" fill="none">
      <Circle cx="70" cy="70" r="58" fill={palette.dark.surface} />
      <Circle cx="70" cy="70" r="58" stroke={palette.dark.border} strokeWidth="2" />
      <Circle
        cx="64"
        cy="64"
        r="22"
        stroke={palette.brand.violet}
        strokeWidth="4"
        fill="none"
      />
      <Path
        d="M80 80 L96 96"
        stroke={palette.brand.violet}
        strokeWidth="5"
        strokeLinecap="round"
      />
      <Path
        d="M56 64 h16"
        stroke={palette.dark.textTertiary}
        strokeWidth="3"
        strokeLinecap="round"
      />
    </Svg>
  );
}
