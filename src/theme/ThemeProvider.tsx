import {
	createContext,
	useContext,
	useEffect,
	useMemo,
	type ReactNode,
} from "react";
import { useColorScheme as useDeviceColorScheme } from "react-native";
import { colorScheme as nativeWindColorScheme } from "nativewind";
import {
	DarkTheme as NavigationDarkTheme,
	DefaultTheme as NavigationLightTheme,
	type Theme as NavigationTheme,
} from "@react-navigation/native";

import { useSettingsStore } from "../stores/useSettingsStore";
import {
	fontFamily,
	radii,
	spacing,
	themes,
	type ThemeColors,
	type ThemeName,
} from "./tokens";

interface ThemeContextValue {
	/** The scheme actually being rendered, after resolving "system". */
	name: ThemeName;
	colors: ThemeColors;
	spacing: typeof spacing;
	radii: typeof radii;
	fontFamily: typeof fontFamily;
	/** Ready made theme for the navigation container. */
	navigationTheme: NavigationTheme;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

/**
 * Resolves the user's theme preference against the device scheme, pushes the
 * result into NativeWind so `className` styling flips too, and exposes typed
 * tokens for the parts of the UI that cannot use `className` (Skia, gradients,
 * navigation, status bar).
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
	const preference = useSettingsStore(
		(state) => state.settings.themePreference,
	);
	const deviceScheme = useDeviceColorScheme();

	// "system" follows the device; anything else is an explicit override. The app
	// ships dark first, so an unset device scheme resolves to dark rather than light.
	const name: ThemeName =
		preference === "system"
			? deviceScheme === "light"
				? "light"
				: "dark"
			: preference;

	useEffect(() => {
		nativeWindColorScheme.set(name);
	}, [name]);

	const value = useMemo<ThemeContextValue>(() => {
		const colors = themes[name];
		const base =
			name === "dark" ? NavigationDarkTheme : NavigationLightTheme;

		return {
			name,
			colors,
			spacing,
			radii,
			fontFamily,
			navigationTheme: {
				...base,
				dark: name === "dark",
				colors: {
					...base.colors,
					primary: colors.primary,
					background: colors.background,
					card: colors.surface,
					text: colors.textPrimary,
					border: colors.border,
					notification: colors.accent,
				},
			},
		};
	}, [name]);

	return (
		<ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
	);
}

/**
 * Typed access to the active theme.
 *
 * Throws rather than falling back to a default, because a silent fallback would
 * render an unthemed screen that looks almost right and is hard to trace.
 */
export function useAppTheme(): ThemeContextValue {
	const context = useContext(ThemeContext);
	if (!context) {
		throw new Error("useAppTheme must be used inside a ThemeProvider");
	}
	return context;
}

/** Convenience for the common case of only needing colours. */
export function useThemeColors(): ThemeColors {
	return useAppTheme().colors;
}
