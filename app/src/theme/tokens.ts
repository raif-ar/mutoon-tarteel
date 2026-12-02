/**
 * Mutoon design tokens: the one source for colour, type, spacing, radius and
 * control sizes. Screens never write a raw number or colour for these; they
 * read a token. Colours come in a light and a dark set with the same keys.
 *
 * Chain: component style > semantic token (this file) > primitive (`palette`).
 */
import { Platform, type TextStyle } from "react-native";
import { fonts } from "./fonts";

/**
 * Primitives. Neutrals follow Apple's iOS system palette (grouped
 * backgrounds, labels, fills, separators) so the app sits in iOS like a
 * first-party app; teal is the app's tint. Only the semantic sets below may
 * reference these.
 */
export const palette = {
  teal600: "#12806F", // emerald tint and filled buttons; white text on it 4.84:1
  teal700: "#0F6B5D", // emerald as text: 5.9:1 on the background
  teal400: "#3CC2A8", // dark-mode tint, under dark text 7.71:1
  teal300: "#3CC2A8", // dark-mode emerald as text: 7.61:1
  teal950: "#062019",
  black: "#0B1F1C", // ink
  night: "#071412", // dark page
  emerald800: "#0F4C43", // hero top
  emerald950: "#0B2B26", // hero bottom
  gold400: "#D8B76E", // illumination: on the hero 5.11:1
  gold700: "#7E5F1F", // gold as text on white 5.93:1
  heroMist: "#CFE3DD", // secondary text on the hero 7.35:1
  white: "#FFFFFF",
  gray6: "#F4F6F5", // page (a cool, faintly green white)
  gray600: "#5B6B67", // secondary text: 5.17:1 on gray6
  gray500: "#8E8E93", // systemGray: icons only (3.26:1 on white)
  gray300: "#9DB2AC", // dark secondary text: 7.55:1 on a dark card
  dark1: "#0F201D", // dark surface (ink)
  dark2: "#16302B", // dark raised surface
  red500: "#D94545",
  red600: "#C23434", // red as text: 5.48:1
  red300: "#FF6B6B",
  amber500: "#E0912A",
  amber700: "#9A6410", // amber as text: 4.99:1
  amber300: "#F0A447",
  blue500: "#3B6FD4",
  blue600: "#2F5FC4",
  blue300: "#6E9BF0",
  gold500: "#C4861A",
  hadith700: "#8F6212",
  gold300: "#E0B25C",
} as const;

export interface ColorTokens {
  /** Screen background (grouped). */
  bg: string;
  /** Rows, cards and sections on the background. */
  surface: string;
  /** Sheets and pop-overs, and controls inside a card. */
  surfaceRaised: string;
  /** Neutral fill: chips, tracks, segmented controls, icon wells. */
  fill: string;
  fillStrong: string;
  /** Hairline between rows. */
  separator: string;
  label: string;
  labelSecondary: string;
  /** Icons, chevrons and placeholder marks. Not for text. */
  icon: string;
  accent: string;
  /** Text and glyphs that sit on an accent fill. */
  onAccent: string;
  accentText: string;
  /** Accent wash behind selected or current items, and tinted buttons. */
  accentFill: string;
  accentFillStrong: string;
  danger: string;
  dangerText: string;
  dangerFill: string;
  streak: string;
  streakText: string;
  streakFill: string;
  scrim: string;
  /** Fallback bar fill where Liquid Glass is not available. */
  bar: string;
  barBorder: string;
  category: { tajweed: string; aqeedah: string; hadith: string };
  categoryText: { tajweed: string; aqeedah: string; hadith: string };
  /** Illumination gold: ornament, milestones, the current word. */
  gold: string;
  goldText: string;
  /** The hero panel (the same deep emerald in both appearances). */
  heroTop: string;
  heroBottom: string;
  onHero: string;
  onHeroSecondary: string;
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
  bg: palette.gray6,
  surface: palette.white,
  surfaceRaised: palette.white,
  fill: "rgba(120,120,128,0.12)",
  fillStrong: "rgba(120,120,128,0.20)",
  separator: "rgba(60,60,67,0.22)",
  label: palette.black,
  labelSecondary: palette.gray600,
  icon: palette.gray500,
  accent: palette.teal600,
  onAccent: palette.white,
  accentText: palette.teal700,
  accentFill: a(palette.teal600, 12),
  accentFillStrong: a(palette.teal600, 20),
  danger: palette.red500,
  dangerText: palette.red600,
  dangerFill: a(palette.red500, 12),
  streak: palette.amber500,
  streakText: palette.amber700,
  streakFill: a(palette.amber500, 16),
  scrim: "rgba(0,0,0,0.3)",
  bar: "rgba(249,249,249,0.94)",
  barBorder: "rgba(0,0,0,0.08)",
  category: { tajweed: palette.teal600, aqeedah: palette.blue500, hadith: palette.gold500 },
  categoryText: { tajweed: palette.teal700, aqeedah: palette.blue600, hadith: palette.hadith700 },
  gold: palette.gold400,
  goldText: palette.gold700,
  heroTop: palette.emerald800,
  heroBottom: palette.emerald950,
  onHero: palette.white,
  onHeroSecondary: palette.heroMist,
  shadow: palette.black,
  shadowOpacity: 1,
  statusBar: "dark-content",
  blurTint: "light",
};

export const dark: ColorTokens = {
  bg: palette.night,
  surface: palette.dark1,
  surfaceRaised: palette.dark2,
  fill: "rgba(120,120,128,0.24)",
  fillStrong: "rgba(120,120,128,0.36)",
  separator: "rgba(84,84,88,0.6)",
  label: "#EEF4F2",
  labelSecondary: palette.gray300,
  icon: palette.gray500,
  accent: palette.teal400,
  onAccent: palette.teal950,
  accentText: palette.teal300,
  accentFill: a(palette.teal400, 18),
  accentFillStrong: a(palette.teal400, 28),
  danger: palette.red300,
  dangerText: palette.red300,
  dangerFill: a(palette.red300, 18),
  streak: palette.amber300,
  streakText: palette.amber300,
  streakFill: a(palette.amber300, 18),
  scrim: "rgba(0,0,0,0.55)",
  bar: "rgba(30,30,30,0.9)",
  barBorder: "rgba(255,255,255,0.1)",
  category: { tajweed: palette.teal400, aqeedah: palette.blue300, hadith: palette.gold300 },
  categoryText: { tajweed: palette.teal300, aqeedah: palette.blue300, hadith: palette.gold300 },
  gold: palette.gold400,
  goldText: palette.gold400,
  heroTop: palette.emerald800,
  heroBottom: palette.emerald950,
  onHero: palette.white,
  onHeroSecondary: palette.heroMist,
  shadow: palette.black,
  shadowOpacity: 0,
  statusBar: "light-content",
  blurTint: "dark",
};

/** A colour at pct% opacity (hex in, 8-digit hex out). */
export function alpha(hex: string, pct: number): string {
  return a(hex.slice(0, 7), Math.max(0, Math.min(100, pct)));
}

/**
 * Type ramp: Apple's iOS text styles at the default (Large) size, in the
 * system font (SF Pro), so the app reads like iOS and scales with Dynamic
 * Type. Weight changes go through `weight`, never another family.
 */
const t = (
  fontSize: number,
  lineHeight: number,
  fontWeight: TextStyle["fontWeight"] = "400",
  letterSpacing = 0,
): TextStyle => ({ fontSize, lineHeight, fontWeight, letterSpacing });

export const weight = {
  regular: "400",
  medium: "500",
  semibold: "600",
  bold: "700",
} as const satisfies Record<string, TextStyle["fontWeight"]>;

export const type = {
  largeTitle: t(34, 41, "700", 0.4),
  title1: t(28, 34, "700", 0.38),
  title2: t(22, 28, "700", -0.26),
  title3: t(20, 25, "600", -0.45),
  headline: t(17, 22, "600", -0.43),
  body: t(17, 22, "400", -0.43),
  callout: t(16, 21, "400", -0.31),
  subhead: t(15, 20, "400", -0.23),
  footnote: t(13, 18, "400", -0.08),
  caption: t(12, 16, "400", 0),
  caption2: t(11, 13, "400", 0.06),
} as const;

/** Arabic matn text (Noto Naskh). Line heights leave room for harakat. */
const ar = (fontFamily: string, fontSize: number, lineHeight: number): TextStyle => ({
  fontFamily,
  fontSize,
  lineHeight,
});

export const arabic = {
  /** The line you're on, large: Aref Ruqaa calligraphy. */
  hero: ar(fonts.quran, 36, 72),
  display: ar(fonts.quranBold, 32, 58),
  /** Recite: plain, Quran-style naskh (Noto Naskh), legible with full harakat. */
  recite: ar(fonts.arabic, 32, 64),
  reciteSmall: ar(fonts.arabic, 21, 40),
  verse: ar(fonts.matn, 25, 46),
  line: ar(fonts.matn, 21, 40),
  row: ar(fonts.matnBold, 19, 34),
  inline: ar(fonts.matn, 17, 30),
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
  sm: 8, // icon wells in list rows (Settings-style)
  md: 12, // fields, line rows, tiles
  lg: 26, // inset-grouped sections and cards (iOS 26)
  xl: 34, // sheets
  /** Buttons and chips are capsules, as in iOS 26. */
  full: 999,
} as const;

/** Control heights. Every tappable thing is at least `minTarget` square. */
export const size = {
  minTarget: 44,
  buttonLg: 50,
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
