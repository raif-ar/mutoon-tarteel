/**
 * Mutoon design tokens: the one source for colour, type, spacing, radius and
 * control sizes. Screens never write a raw number or colour for these; they
 * read a token. Colours come in a light and a dark set with the same keys.
 *
 * Chain: component style > semantic token (this file) > primitive (`palette`).
 */
import { Platform, type TextStyle } from "react-native";
import { fonts } from "./fonts";

/** Primitives. Only the semantic sets below may reference these. */
export const palette = {
  teal600: "#0C8C7E", // brand fill; white bold labels on it: 4.14:1 (HIG: bold text needs 3:1)
  teal700: "#0A7A6E", // teal as text on the light background: 4.87:1
  teal400: "#23B3A2", // dark-mode fill, under dark text: 6.55:1
  teal300: "#4CC9B8", // dark-mode teal as text: 8.36:1
  teal950: "#04201C",
  ink900: "#16211E",
  grey600: "#5E6B66", // secondary text on the light background: 5.19:1
  grey500: "#8A9590", // icons and chevrons (non-text): 3.1:1 on white
  grey050: "#F5F7FA",
  white: "#FFFFFF",
  night950: "#0D1211",
  night900: "#171E1C",
  night850: "#1F2826",
  mist100: "#ECF1EF",
  mist400: "#A3AEA9", // dark secondary text: 7.41:1 on a card
  mist600: "#7F8A85", // dark icons: 4.74:1 on a card
  red500: "#D94545",
  red600: "#C23434", // red as text: 5.1:1
  red300: "#FF6B6B",
  amber500: "#E0912A", // flame fill only
  amber700: "#9A6410", // amber as text: 4.99:1
  amber300: "#F0A447",
  blue600: "#2F5FC4",
  blue300: "#6E9BF0",
  gold700: "#8F6212",
  gold300: "#E0B25C",
} as const;

export interface ColorTokens {
  /** Screen background. */
  bg: string;
  /** Cards, rows, sheets' contents. */
  surface: string;
  /** Sheets and pop-overs that float above a card. */
  surfaceRaised: string;
  /** Neutral tinted fill: chips, inactive pills, tracks. */
  fill: string;
  fillStrong: string;
  /** Hairline between rows; outline of quiet controls. */
  separator: string;
  label: string;
  labelSecondary: string;
  /** Icons, chevrons and placeholder marks. Not for text. */
  icon: string;
  accent: string;
  /** Text and glyphs that sit on an accent fill. */
  onAccent: string;
  accentText: string;
  /** Accent wash behind selected or current items. */
  accentFill: string;
  accentFillStrong: string;
  danger: string;
  dangerText: string;
  dangerFill: string;
  streak: string;
  streakText: string;
  streakFill: string;
  scrim: string;
  /** Floating bars (tab bar, recite toolbar) over content. */
  bar: string;
  barBorder: string;
  category: { tajweed: string; aqeedah: string; hadith: string };
  categoryText: { tajweed: string; aqeedah: string; hadith: string };
  /** Shadow colour; cards drop their shadow in dark mode. */
  shadow: string;
  shadowOpacity: number;
  statusBar: "dark-content" | "light-content";
  blurTint: "light" | "dark";
}

const a = (hex: string, pct: number) =>
  `${hex}${Math.round((pct / 100) * 255)
    .toString(16)
    .padStart(2, "0")}`;

export const light: ColorTokens = {
  bg: palette.grey050,
  surface: palette.white,
  surfaceRaised: palette.white,
  fill: a(palette.ink900, 5),
  fillStrong: a(palette.ink900, 10),
  separator: a(palette.ink900, 8),
  label: palette.ink900,
  labelSecondary: palette.grey600,
  icon: palette.grey500,
  accent: palette.teal600,
  onAccent: palette.white,
  accentText: palette.teal700,
  accentFill: a(palette.teal600, 10),
  accentFillStrong: a(palette.teal600, 18),
  danger: palette.red500,
  dangerText: palette.red600,
  dangerFill: a(palette.red500, 10),
  streak: palette.amber500,
  streakText: palette.amber700,
  streakFill: a(palette.amber500, 14),
  scrim: "rgba(13,18,17,0.32)",
  bar: "rgba(255,255,255,0.86)",
  barBorder: "rgba(255,255,255,0.7)",
  category: { tajweed: palette.teal600, aqeedah: "#3B6FD4", hadith: "#C4861A" },
  categoryText: { tajweed: palette.teal700, aqeedah: palette.blue600, hadith: palette.gold700 },
  shadow: "#141E1A",
  shadowOpacity: 1,
  statusBar: "dark-content",
  blurTint: "light",
};

export const dark: ColorTokens = {
  bg: palette.night950,
  surface: palette.night900,
  surfaceRaised: palette.night850,
  fill: "rgba(255,255,255,0.07)",
  fillStrong: "rgba(255,255,255,0.13)",
  separator: "rgba(255,255,255,0.09)",
  label: palette.mist100,
  labelSecondary: palette.mist400,
  icon: palette.mist600,
  accent: palette.teal400,
  onAccent: palette.teal950,
  accentText: palette.teal300,
  accentFill: a(palette.teal400, 14),
  accentFillStrong: a(palette.teal400, 24),
  danger: palette.red300,
  dangerText: palette.red300,
  dangerFill: a(palette.red300, 14),
  streak: palette.amber300,
  streakText: palette.amber300,
  streakFill: a(palette.amber300, 16),
  scrim: "rgba(0,0,0,0.55)",
  bar: "rgba(31,40,38,0.82)",
  barBorder: "rgba(255,255,255,0.08)",
  category: { tajweed: palette.teal400, aqeedah: palette.blue300, hadith: palette.gold300 },
  categoryText: { tajweed: palette.teal300, aqeedah: palette.blue300, hadith: palette.gold300 },
  shadow: "#000000",
  shadowOpacity: 0,
  statusBar: "light-content",
  blurTint: "dark",
};

/** A colour at pct% opacity (hex in, 8-digit hex out). */
export function alpha(hex: string, pct: number): string {
  return a(hex.slice(0, 7), Math.max(0, Math.min(100, pct)));
}

/**
 * Type ramp: Apple's iOS text styles at the default (Large) size, set in
 * IBM Plex Sans Arabic. Only these sizes appear in the app.
 */
const t = (
  fontFamily: string,
  fontSize: number,
  lineHeight: number,
  letterSpacing = 0,
): TextStyle => ({ fontFamily, fontSize, lineHeight, letterSpacing });

export const type = {
  largeTitle: t(fonts.uiBold, 34, 41, -0.6),
  title1: t(fonts.uiBold, 28, 34, -0.5),
  title2: t(fonts.uiBold, 22, 28, -0.3),
  title3: t(fonts.uiSemiBold, 20, 25, -0.2),
  headline: t(fonts.uiSemiBold, 17, 22, -0.2),
  body: t(fonts.ui, 17, 24),
  callout: t(fonts.uiSemiBold, 16, 21),
  subhead: t(fonts.ui, 15, 20),
  footnote: t(fonts.ui, 13, 18),
  caption: t(fonts.uiMedium, 12, 16),
  caption2: t(fonts.uiSemiBold, 11, 13),
} as const;

/** Arabic matn text (Noto Naskh). Line heights leave room for harakat. */
export const arabic = {
  display: t(fonts.arabicBold, 30, 50),
  verse: t(fonts.arabic, 23, 40),
  line: t(fonts.arabic, 19, 34),
  row: t(fonts.arabicBold, 17, 29),
  inline: t(fonts.arabic, 15, 24),
} as const;

/** 4-point spacing scale. `gutter` is the screen's side margin. */
export const space = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
  xxxl: 40,
  gutter: 20,
} as const;

/** Corner radii. Nested shapes step down one level. */
export const radius = {
  xs: 6, // badges, tags
  sm: 10, // chips, segmented items, small tiles
  md: 14, // buttons, rows, fields, icon tiles
  lg: 20, // cards
  xl: 28, // sheets, the hero card
  full: 999,
} as const;

/** Control heights. Every tappable thing is at least `minTarget` square. */
export const size = {
  minTarget: 44,
  buttonLg: 52,
  buttonMd: 44,
  iconButton: 44,
  row: 56,
  tabBar: 64,
  icon: 22,
  iconSm: 17,
} as const;

/** Max Dynamic Type multiplier per role, so fixed-height controls never clip. */
export const scaleCap = {
  control: 1.3,
  text: 2,
} as const;

export const motion = {
  ease: [0.32, 0.72, 0, 1] as const,
  press: 220,
  enter: 360,
  exit: 240,
} as const;

export function shadows(c: ColorTokens) {
  return {
    card: Platform.select({
      ios: {
        shadowColor: c.shadow,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.06 * c.shadowOpacity,
        shadowRadius: 10,
      },
      default: { elevation: c.shadowOpacity ? 2 : 0 },
    })!,
    float: Platform.select({
      ios: {
        shadowColor: c.shadow,
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: c.shadowOpacity ? 0.14 : 0.4,
        shadowRadius: 20,
      },
      default: { elevation: 8 },
    })!,
  };
}
