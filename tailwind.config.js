const palette = require('./src/theme/palette.json');

/**
 * NativeWind 4 requires Tailwind 3.
 *
 * Semantic colour names (`bg-surface`, `text-secondary`) resolve through CSS
 * variables so a single `data-theme` style switch flips the whole app, rather
 * than every component carrying a `dark:` twin. The variables are declared
 * below in `:root` and `.dark`.
 */
module.exports = {
  content: ['./App.tsx', './src/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset')],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // Brand colours are theme independent: violet and teal read correctly
        // on both grounds, which is why they are the accent pair.
        primary: {
          DEFAULT: palette.brand.violet,
          soft: palette.brand.violetSoft,
          deep: palette.brand.violetDeep,
        },
        accent: {
          DEFAULT: palette.brand.teal,
          soft: palette.brand.tealSoft,
          deep: palette.brand.tealDeep,
        },
        background: 'var(--color-background)',
        surface: {
          DEFAULT: 'var(--color-surface)',
          elevated: 'var(--color-surface-elevated)',
          muted: 'var(--color-surface-muted)',
        },
        border: {
          DEFAULT: 'var(--color-border)',
          strong: 'var(--color-border-strong)',
        },
        content: {
          DEFAULT: 'var(--color-text-primary)',
          secondary: 'var(--color-text-secondary)',
          tertiary: 'var(--color-text-tertiary)',
        },
        danger: 'var(--color-danger)',
        warning: 'var(--color-warning)',
        success: 'var(--color-success)',
      },
      fontFamily: {
        // Sora carries headings and numerals, Inter carries body copy.
        display: ['Sora_700Bold'],
        'display-semibold': ['Sora_600SemiBold'],
        sans: ['Inter_400Regular'],
        'sans-medium': ['Inter_500Medium'],
        'sans-semibold': ['Inter_600SemiBold'],
      },
      borderRadius: {
        card: '20px',
        sheet: '28px',
        pill: '999px',
      },
      spacing: {
        gutter: '20px',
        'mini-player': '68px',
      },
    },
  },
  plugins: [
    ({ addBase }) => {
      const toVariables = (scheme) => ({
        '--color-background': scheme.background,
        '--color-surface': scheme.surface,
        '--color-surface-elevated': scheme.surfaceElevated,
        '--color-surface-muted': scheme.surfaceMuted,
        '--color-border': scheme.border,
        '--color-border-strong': scheme.borderStrong,
        '--color-text-primary': scheme.textPrimary,
        '--color-text-secondary': scheme.textSecondary,
        '--color-text-tertiary': scheme.textTertiary,
        '--color-danger': scheme.danger,
        '--color-warning': scheme.warning,
        '--color-success': scheme.success,
      });

      // `:root` holds the light scheme and `.dark:root` overrides it, which is
      // the selector pair NativeWind rewrites when the colour scheme changes.
      // LoopWave is dark first by default, but that is a stored user setting
      // applied at boot, not a CSS default.
      addBase({
        ':root': toVariables(palette.light),
        '.dark:root': toVariables(palette.dark),
      });
    },
  ],
};
