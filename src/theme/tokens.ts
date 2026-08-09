/**
 * Typed design tokens.
 *
 * `palette.json` is the one place colours are written down. Tailwind reads it
 * through `tailwind.config.js` for `className` styling; this module reads the
 * same file for the places Tailwind cannot reach: Skia paints, gradient stops,
 * the React Navigation theme, and the native status bar. Because both paths
 * resolve to the same JSON, a Tailwind class and a Skia paint can never
 * disagree about what "surface" means.
 */
import palette from "./palette.json";

export type ThemeName = "dark" | "light";

export interface ThemeColors {
	background: string;
	surface: string;
	surfaceElevated: string;
	surfaceMuted: string;
	border: string;
	borderStrong: string;
	textPrimary: string;
	textSecondary: string;
	textTertiary: string;
	danger: string;
	warning: string;
	success: string;
	scrim: string;
	/** Electric violet. Primary actions, active tab, play button. */
	primary: string;
	primarySoft: string;
	primaryDeep: string;
	/** Teal. Reserved for the active loop region and waveform highlight. */
	accent: string;
	accentSoft: string;
	accentDeep: string;
	/**
	 * Near-black teal for text and icons sitting on an `accent` fill. White on
	 * teal fails contrast; this passes in both schemes.
	 */
	accentContrast: string;
}

function withBrand(scheme: (typeof palette)["dark"]): ThemeColors {
	return {
		...scheme,
		primary: palette.brand.violet,
		primarySoft: palette.brand.violetSoft,
		primaryDeep: palette.brand.violetDeep,
		accent: palette.brand.teal,
		accentSoft: palette.brand.tealSoft,
		accentDeep: palette.brand.tealDeep,
		accentContrast: palette.brand.tealContrast,
	};
}

export const themes: Record<ThemeName, ThemeColors> = {
	dark: withBrand(palette.dark),
	light: withBrand(palette.light),
};

/** Base 4 spacing scale. `gutter` is the standard screen edge inset. */
export const spacing = {
	xs: 4,
	sm: 8,
	md: 12,
	lg: 16,
	gutter: 20,
	xl: 24,
	xxl: 32,
	xxxl: 48,
} as const;

/** Large radii are part of the brand. Nothing in the app is sharp cornered. */
export const radii = {
	sm: 8,
	md: 12,
	lg: 16,
	card: 20,
	xl: 24,
	sheet: 28,
	pill: 999,
} as const;

export const fontFamily = {
	display: "Sora_700Bold",
	displaySemibold: "Sora_600SemiBold",
	body: "Inter_400Regular",
	bodyMedium: "Inter_500Medium",
	bodySemibold: "Inter_600SemiBold",
} as const;

export const fontSize = {
	caption: 11,
	small: 13,
	body: 15,
	subtitle: 17,
	title: 22,
	heading: 28,
	display: 34,
} as const;

/** Animation timings. Kept here so motion feels consistent across screens. */
export const motion = {
	instant: 120,
	fast: 200,
	base: 320,
	slow: 520,
	splash: 1500,
} as const;

/**
 * Minimum touch target. Every interactive control must meet this, including the
 * small loop nudge buttons, which is why several of them use `hitSlop`.
 */
export const MIN_TAP_TARGET = 44;

/** Gradient stop sets used behind album art and on the splash. */
export const gradients = {
	brand: [palette.brand.violet, palette.brand.teal] as const,
	brandSoft: [palette.brand.violetSoft, palette.brand.tealSoft] as const,
	splash: [
		palette.dark.background,
		palette.brand.violetDeep,
		palette.dark.background,
	] as const,
	/** Fades a scrolling list out from under the docked mini player. */
	scrimDown: ["#00000000", palette.dark.background] as const,
} as const;

/**
 * Stand-in artwork gradients.
 *
 * Neither platform gives an Expo app embedded cover art, so a track without
 * artwork gets a gradient picked deterministically from its id. Every pair is
 * drawn from the brand's violet-to-teal arc so a library of them reads as one
 * set rather than as a colour swatch page.
 */
export const artworkGradients = [
	[palette.brand.violet, palette.brand.teal],
	[palette.brand.violetDeep, palette.brand.violet],
	[palette.brand.teal, palette.brand.violetSoft],
	[palette.brand.violetSoft, palette.brand.tealDeep],
	[palette.brand.tealDeep, palette.brand.violetDeep],
	[palette.brand.violet, palette.brand.tealSoft],
] as const satisfies readonly (readonly [string, string])[];

export { palette };
