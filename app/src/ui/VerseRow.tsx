import { forwardRef } from "react";
import { Pressable, Text, View } from "react-native";
import { makeStyles } from "../theme/theme";
import { scaleCap } from "../theme/tokens";

/** A line's number in a small accent circle. */
export function LineBadge({ number }: { number: number }) {
  const s = useStyles();
  return (
    <View style={s.badge}>
      <Text style={s.badgeText} maxFontSizeMultiplier={scaleCap.control}>
        {number}
      </Text>
    </View>
  );
}

interface VerseRowProps {
  number: number;
  text: string;
  /** The line now playing (listen): accent wash and accent text. */
  active?: boolean;
  onPress: () => void;
  onLayout?: () => void;
}

/**
 * One matn line inside a ListSection: ListRow metrics, right to left, the
 * number badge at the reading start and the whole line shown (never cut).
 */
export const VerseRow = forwardRef<View, VerseRowProps>(function VerseRow(
  { number, text, active, onPress, onLayout },
  ref,
) {
  const s = useStyles();
  return (
    <Pressable
      ref={ref}
      onLayout={onLayout}
      onPress={onPress}
      style={({ pressed }) => [s.row, active && s.rowActive, pressed && !active && s.pressed]}
      accessibilityRole="button"
      accessibilityLabel={`Line ${number}, ${text}`}
      accessibilityState={active != null ? { selected: active } : undefined}
    >
      <LineBadge number={number} />
      <Text style={[s.line, active && s.lineActive]}>{text}</Text>
    </Pressable>
  );
});

const useStyles = makeStyles((t) => ({
  row: {
    flexDirection: "row",
    direction: "ltr",
    alignItems: "center",
    gap: t.space.sm,
    minHeight: t.size.minTarget + 8,
    paddingHorizontal: t.space.md,
    paddingVertical: t.space.sm - 2,
  },
  rowActive: { backgroundColor: t.c.accentFill },
  pressed: { backgroundColor: t.c.fill },
  badge: {
    width: 28,
    height: 28,
    borderRadius: t.radius.full,
    backgroundColor: t.c.accentFill,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: {
    ...t.type.caption,
    fontWeight: t.weight.semibold,
    color: t.c.accentText,
    fontVariant: ["tabular-nums"],
  },
  line: {
    ...t.arabic.line,
    flex: 1,
    minWidth: 0,
    color: t.c.label,
    textAlign: "right",
    writingDirection: "rtl",
  },
  lineActive: { color: t.c.accentText },
}));
