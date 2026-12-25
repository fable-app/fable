/**
 * Themed styles
 * Turns the host app's theme into the design tokens the screens use
 */

import { useMemo } from 'react';
import { colors as defaultColors, spacing as defaultSpacing } from '@fable/design-system';
import { useTheme } from '../context/SDKContext';
import type { FableTheme } from '../types';
import { getDefaultTheme } from './theme';

// The design system's token groups, with plain strings in place of its literal colors
type Tokens<T> = { [K in keyof T]: T[K] extends string ? string : Tokens<T[K]> };

export interface ThemeTokens {
  colors: Tokens<typeof defaultColors>;
  spacing: Record<keyof typeof defaultSpacing, number>;
  fonts: {
    regular: string;
    medium: string;
    semibold: string;
    reading: string;
    readingMedium: string;
  };
}

export function createTokens(theme: FableTheme): ThemeTokens {
  const base = getDefaultTheme();
  const c = { ...base.colors, ...theme.colors } as Required<NonNullable<FableTheme['colors']>>;
  const f = { ...base.fonts, ...theme.fonts } as Required<NonNullable<FableTheme['fonts']>>;
  const d = defaultColors;
  const customBackground = c.background !== base.colors?.background;

  return {
    colors: {
      ...d,
      background: {
        ...d.background,
        primary: c.background,
        secondary: c.secondary,
        // Cards and panels carry `text`, so they follow a custom background.
        // Staying white would hide the light text of a dark theme.
        elevated: customBackground ? c.background : d.background.elevated,
      },
      text: { ...d.text, primary: c.text, secondary: c.textSecondary, accent: c.accent },
      interactive: { ...d.interactive, default: c.primary },
      progress: { ...d.progress, fill: c.primary },
      divider: c.divider,
      borderSubtle: c.divider,
    },
    spacing: { ...defaultSpacing, ...theme.spacing },
    fonts: {
      ...f,
      // Story text is set in Literata unless the host app brings its own font
      reading: f.regular === base.fonts?.regular ? 'Literata_400Regular' : f.regular,
      readingMedium: f.medium === base.fonts?.medium ? 'Literata_500Medium' : f.medium,
    },
  };
}

/** Make a hook that returns `build`'s styles for the current theme */
export function createThemedStyles<T>(build: (tokens: ThemeTokens) => T): () => T {
  return () => {
    const theme = useTheme();
    return useMemo(() => build(createTokens(theme)), [theme]);
  };
}

export function useTokens(): ThemeTokens {
  const theme = useTheme();
  return useMemo(() => createTokens(theme), [theme]);
}
