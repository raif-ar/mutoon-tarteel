import { useMemo } from "react";
import { StyleSheet, useColorScheme } from "react-native";
import {
  alpha,
  palette,
  arabic,
  dark,
  light,
  radius,
  shadows,
  size,
  space,
  type,
  weight,
  type ColorTokens,
} from "./tokens";

export interface Theme {
  c: ColorTokens;
  dark: boolean;
  type: typeof type;
  weight: typeof weight;
  arabic: typeof arabic;
  space: typeof space;
  radius: typeof radius;
  size: typeof size;
  shadow: ReturnType<typeof shadows>;
  /**
   * The old colour names, mapped onto the semantic tokens. Only for files
   * another branch is still changing (the recite screen), so their diff stays
   * a rename. New code uses `c`.
   */
  legacy: ReturnType<typeof legacyColors>;
  /** `color` (accent by default) at pct% opacity. */
  tint: (pct: number, color?: string) => string;
}

function legacyColors(c: ColorTokens) {
  return {
    bg: c.bg,
    paper: c.surface,
    surface: c.surface,
    card: c.surface,
    text: c.label,
    ink: c.label,
    textMuted: c.labelSecondary,
    faint: c.icon,
    accent: c.accent,
    accentText: c.accentText,
    accentDim: c.accentText,
    onAccent: c.onAccent,
    accentSoft: c.accentFill,
    accentMid: c.accentFill,
    accentBorder: alpha(c.accent, 40),
    error: c.danger,
    errorText: c.dangerText,
    warning: c.streak,
    warningText: c.streakText,
    amber: c.streak,
    divider: c.separator,
    border: c.separator,
    capsule: c.bar,
    capsuleBorder: c.barBorder,
    shadow: c.shadow,
    /** Words still to come on the active line. */
    upcoming: alpha(c.label, 32),
    /** Words on a finished line. */
    settled: alpha(c.label, 45),
    /** Words on lines not yet reached. */
    pending: alpha(c.label, 80),
    /** The dark slip pop-over (inverted surface). */
    inverse: c.label,
    onInverse: c.bg,
    onInverseDanger: c.statusBar === "dark-content" ? palette.red300 : palette.red600,
  };
}

const build = (isDark: boolean): Theme => {
  const c = isDark ? dark : light;
  return {
    c,
    dark: isDark,
    type,
    weight,
    arabic,
    space,
    radius,
    size,
    shadow: shadows(c),
    legacy: legacyColors(c),
    tint: (pct, color = c.accent) => alpha(color, pct),
  };
};
const THEMES = { light: build(false), dark: build(true) };

/** The theme for the system appearance (light or dark). */
export function useTheme(): Theme {
  return useColorScheme() === "dark" ? THEMES.dark : THEMES.light;
}

/**
 * Styles that follow the appearance. Write
 * `const useStyles = makeStyles((t) => ({ ... }))` beside the component and
 * `const s = useStyles()` inside it. Each appearance is built once.
 */
export function makeStyles<T extends StyleSheet.NamedStyles<T>>(
  fn: (t: Theme) => T,
) {
  const cache: { light?: T; dark?: T } = {};
  return function useStyles(): T {
    const theme = useTheme();
    const key = theme.dark ? "dark" : "light";
    return useMemo(() => {
      if (!cache[key]) cache[key] = StyleSheet.create(fn(theme));
      return cache[key]!;
    }, [key, theme]);
  };
}
