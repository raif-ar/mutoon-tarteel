import { Text, View } from "react-native";
import { fonts } from "../theme/fonts";
import { makeStyles, useTheme } from "../theme/theme";
import { scaleCap } from "../theme/tokens";
import { CheckIcon, ChevronLeftIcon } from "./MutoonIcons";
import { Press } from "./ui/Press";
import { Ring } from "./ui/Ring";

interface SectionRowProps {
  /** The section's Arabic title. */
  titleAr: string;
  /** First and last line of the section (matn-wide indices, inclusive). */
  from: number;
  to: number;
  /** Lines of the section recited so far. Leave out while progress is loading. */
  done?: number;
  /** Ring colour on a partly recited section (a fill token). Defaults to the accent. */
  color?: string;
  /** Colour of the count inside the ring (a text token). Defaults to accentText. */
  textColor?: string;
  onPress: () => void;
}

/** A section of a matn: its title, its lines and how much of it is recited. */
export function SectionRow({
  titleAr,
  from,
  to,
  done,
  color,
  textColor,
  onPress,
}: SectionRowProps) {
  const t = useTheme();
  const s = useStyles();
  const ringColor = color ?? t.c.accent;
  const countColor = textColor ?? t.c.accentText;
  const total = to - from + 1;
  const known = done != null;
  const recited = done ?? 0;
  const complete = known && recited >= total;
  const partial = recited > 0 && recited < total;
  const sub = `Lines ${from + 1}–${to + 1}${
    partial ? ` · ${recited} of ${total} done` : ""
  }`;

  return (
    <Press
      onPress={onPress}
      scale={0.98}
      accessibilityLabel={`${titleAr}, ${sub}${complete ? ", done" : ""}`}
    >
      <View style={s.card}>
        <ChevronLeftIcon size={15} color={t.c.icon} />
        {/* Arabic content reads right to left: the chevron points the way it reads, at the far end. */}
        <View style={s.body}>
          <Text style={s.title} numberOfLines={1}>
            {titleAr}
          </Text>
          <Text style={s.sub} numberOfLines={1}>
            {sub}
          </Text>
        </View>

        {complete ? (
          <View style={[s.state, s.stateDone]}>
            <CheckIcon size={14} />
          </View>
        ) : partial ? (
          <Ring
            size={30}
            stroke={3}
            pct={(recited / total) * 100}
            color={ringColor}
            track={t.c.fill}
          >
            <Text
              style={[s.count, { color: countColor }]}
              maxFontSizeMultiplier={scaleCap.control}
            >
              {recited}
            </Text>
          </Ring>
        ) : (
          // Nothing is drawn until the progress is known, so an untouched
          // section never flashes before its real state.
          <View style={[s.state, known && s.stateNone]} />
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
  body: { flex: 1, minWidth: 0 },
  title: {
    ...t.arabic.row,
    color: t.c.label,
    textAlign: "right",
    writingDirection: "rtl",
    includeFontPadding: false,
  },
  sub: {
    ...t.type.caption,
    fontFamily: fonts.ui,
    color: t.c.labelSecondary,
    textAlign: "right",
  },
  state: {
    width: 30,
    height: 30,
    borderRadius: t.radius.full,
    flexShrink: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  stateDone: { backgroundColor: t.c.accentFill },
  stateNone: { borderWidth: 1.5, borderColor: t.c.separator },
  count: {
    ...t.type.caption2,
    fontFamily: fonts.uiBold,
    fontVariant: ["tabular-nums"],
  },
}));
