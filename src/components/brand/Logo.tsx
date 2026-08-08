import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';

import { palette } from '../../theme/tokens';

export interface LogoProps {
  size?: number;
  /**
   * Draw in a single colour instead of the brand gradient. Used for the Android
   * monochrome icon and anywhere the mark sits on a coloured surface.
   */
  monochromeColor?: string;
  /** Render the enclosing disc behind the mark, as the app icon does. */
  withBackground?: boolean;
}

/**
 * The LoopWave mark.
 *
 * A play triangle sitting inside an open ring: the top of the ring is a clean
 * arc, the bottom is a sine wave, and the arc ends in an arrowhead. Read
 * together it is play, plus repeat, plus waveform, which is the whole product
 * in one glyph.
 *
 * Drawn on a 48 unit grid with weights chosen to stay legible at 32px, where
 * the wave still resolves as four distinct crests rather than a smudge.
 */
export function Logo({ size = 48, monochromeColor, withBackground = false }: LogoProps) {
  const arcColor = monochromeColor ?? 'url(#loopwave-arc)';
  const waveColor = monochromeColor ?? palette.brand.teal;
  const triangleColor = monochromeColor ?? 'url(#loopwave-triangle)';

  return (
    <Svg width={size} height={size} viewBox="0 0 48 48" fill="none">
      <Defs>
        <LinearGradient id="loopwave-arc" x1="6" y1="6" x2="42" y2="42">
          <Stop offset="0" stopColor={palette.brand.violetSoft} />
          <Stop offset="1" stopColor={palette.brand.violet} />
        </LinearGradient>
        <LinearGradient id="loopwave-triangle" x1="18" y1="15" x2="34" y2="33">
          <Stop offset="0" stopColor={palette.brand.violetSoft} />
          <Stop offset="1" stopColor={palette.brand.violet} />
        </LinearGradient>
      </Defs>

      {withBackground ? <Circle cx="24" cy="24" r="24" fill={palette.dark.background} /> : null}

      {/*
        Open ring: 220 degrees clockwise from 160 to 20, leaving a gap across
        the bottom for the wave. Endpoints are the circle at centre (24,24) with
        radius 17 evaluated at those angles.
      */}
      <Path
        d="M8.03 29.81 A 17 17 0 1 1 39.97 29.81"
        stroke={arcColor}
        strokeWidth={4}
        strokeLinecap="round"
        fill="none"
      />

      {/*
        Arrowhead terminating the ring, which is what makes it read as repeat
        rather than as a plain circle. A filled triangle rather than a stroked
        chevron: at 32px a stroked one collapses into a blob. Its base is centred
        on the arc's end point and its tip runs along the tangent there,
        (-sin20, cos20).
      */}
      <Path d="M37.40 36.86 L36.59 28.58 L43.35 31.04 Z" fill={arcColor} />

      {/* Two full sine periods carrying the bottom of the loop across the gap. */}
      <Path
        d="M10.5 37 q 2.75 -6 5.5 0 t 5.5 0 t 5.5 0 t 5.5 0"
        stroke={waveColor}
        strokeWidth={3.2}
        strokeLinecap="round"
        fill="none"
      />

      {/* Play triangle. Stroked as well as filled to round its corners. */}
      <Path
        d="M20.5 17.5 L32.5 24 L20.5 30.5 Z"
        fill={triangleColor}
        stroke={triangleColor}
        strokeWidth={4}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/**
 * Mark plus wordmark, for the splash and the About row in Settings.
 * The word is drawn as text by the caller so it picks up the loaded Sora face.
 */
export function LogoMark({ size = 48 }: { size?: number }) {
  return <Logo size={size} />;
}
