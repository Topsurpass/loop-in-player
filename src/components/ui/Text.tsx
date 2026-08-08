import { Text as RNText, type TextProps as RNTextProps } from 'react-native';

import { fontFamily, fontSize } from '../../theme/tokens';

export type TextVariant =
  | 'display'
  | 'heading'
  | 'title'
  | 'subtitle'
  | 'body'
  | 'bodyMedium'
  | 'small'
  | 'caption'
  | 'mono';

export interface TextProps extends RNTextProps {
  variant?: TextVariant;
  /** Tailwind colour class. Defaults to primary body colour. */
  className?: string;
}

/**
 * Typography primitive.
 *
 * Font family and size come from tokens, colour comes from a Tailwind class, so
 * no screen ever writes a raw font name or point size. Sora carries headings
 * and numerals, Inter carries body copy.
 */
const VARIANTS: Record<TextVariant, { fontFamily: string; fontSize: number; lineHeight: number }> = {
  display: { fontFamily: fontFamily.display, fontSize: fontSize.display, lineHeight: 40 },
  heading: { fontFamily: fontFamily.display, fontSize: fontSize.heading, lineHeight: 34 },
  title: { fontFamily: fontFamily.display, fontSize: fontSize.title, lineHeight: 28 },
  subtitle: { fontFamily: fontFamily.displaySemibold, fontSize: fontSize.subtitle, lineHeight: 23 },
  body: { fontFamily: fontFamily.body, fontSize: fontSize.body, lineHeight: 22 },
  bodyMedium: { fontFamily: fontFamily.bodyMedium, fontSize: fontSize.body, lineHeight: 22 },
  small: { fontFamily: fontFamily.body, fontSize: fontSize.small, lineHeight: 18 },
  caption: { fontFamily: fontFamily.bodyMedium, fontSize: fontSize.caption, lineHeight: 14 },
  // Tabular figures keep loop timecodes from jittering as the digits change.
  mono: { fontFamily: fontFamily.displaySemibold, fontSize: fontSize.small, lineHeight: 18 },
};

export function Text({ variant = 'body', className = 'text-content', style, ...rest }: TextProps) {
  return <RNText className={className} style={[VARIANTS[variant], style]} {...rest} />;
}
