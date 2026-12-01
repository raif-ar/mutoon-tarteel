import { Text, View } from "react-native";
import type { MatnCategory, MatnListItem } from "../lib/content/matnMeta";
import { fonts } from "../theme/fonts";
import { makeStyles, useTheme } from "../theme/theme";
import { alpha, scaleCap, type ColorTokens } from "../theme/tokens";
import { ChevronRightIcon } from "./MutoonIcons";
import { Press } from "./ui/Press";
import { Ring } from "./ui/Ring";

/** A matn category's key in `t.c.category` / `t.c.categoryText`. */
export function categoryKey(category: MatnCategory): keyof ColorTokens["category"] {
  switch (category) {
    case "Aqeedah":
      return "aqeedah";
    case "Hadith":
      return "hadith";
    default:
      return "tajweed";
  }
}

interface MatnCardProps {
  matn: MatnListItem;
  progressLines: number;
  onPress: () => void;
}

/** Library list card: icon tile, title/author, progress ring once started. */
export function MatnCard({ matn, progressLines, onPress }: MatnCardProps) {
  const t = useTheme();
  const s = useStyles();
  const key = categoryKey(matn.category);
  const fillColor = t.c.category[key];
  const textColor = t.c.categoryText[key];
  const pct =
    matn.totalLines > 0
      ? Math.min(100, (progressLines / matn.totalLines) * 100)
      : 0;
  const started = progressLines > 0;
  const label = started
    ? `${matn.title}, ${progressLines} of ${matn.totalLines} lines, ${Math.round(pct)}%`
    : `${matn.title}, ${matn.author}, ${matn.totalLines} lines`;

  return (
    <Press onPress={onPress} scale={0.98} accessibilityLabel={label}>
      <View style={s.card}>
        <View style={[s.icon, { backgroundColor: alpha(fillColor, 8) }]}>
          <Text
            style={[s.iconLetter, { color: textColor }]}
            maxFontSizeMultiplier={scaleCap.control}
          >
            {matn.titleAr.charAt(0)}
          </Text>
        </View>

        <View style={s.body}>
          <Text style={s.title} numberOfLines={1}>
            {matn.title}
          </Text>
          <Text style={s.sub} numberOfLines={1}>
            {matn.author} · {matn.totalLines} lines
          </Text>
        </View>

        {started ? (
          <Ring size={40} stroke={3.5} pct={pct} color={fillColor}>
            <Text
              style={[s.ringPct, { color: textColor }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              maxFontSizeMultiplier={scaleCap.control}
            >
              {Math.round(pct)}%
            </Text>
          </Ring>
        ) : (
          <ChevronRightIcon size={t.size.iconSm} color={t.c.icon} />
        )}
      </View>
    </Press>
  );
}

const useStyles = makeStyles((t) => ({
  card: {
    flexDirection: "row",
    direction: "ltr",
    alignItems: "center",
    gap: t.space.sm,
    minHeight: t.size.row,
    paddingVertical: t.space.sm,
    paddingHorizontal: t.space.md,
    borderRadius: t.radius.lg,
    backgroundColor: t.c.surface,
    ...t.shadow.card,
  },
  icon: {
    width: 46,
    height: 46,
    borderRadius: t.radius.md,
    flexShrink: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  iconLetter: {
    ...t.arabic.line,
    fontFamily: fonts.arabicBold,
    includeFontPadding: false,
  },
  body: { flex: 1, minWidth: 0 },
  title: {
    ...t.type.headline,
    fontFamily: fonts.uiBold,
    color: t.c.label,
  },
  sub: {
    ...t.type.footnote,
    color: t.c.labelSecondary,
  },
  ringPct: {
    ...t.type.caption2,
    fontFamily: fonts.uiBold,
    fontVariant: ["tabular-nums"],
  },
}));
