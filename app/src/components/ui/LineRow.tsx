import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { makeStyles } from "../../theme/theme";
import { fonts } from "../../theme/fonts";
import { scaleCap } from "../../theme/tokens";
import { ArabicText } from "../ArabicText";

interface LineRowProps {
  /** Shown in the circle: the line's 1-based number in the matn. */
  number: number | string;
  /** The Arabic line. */
  text: string;
  onPress?: () => void;
  /** Trailing content after the text, e.g. a slip count badge. */
  right?: ReactNode;
  /** Defaults to "Line {number}". */
  accessibilityLabel?: string;
}

/**
 * The app's one line-number badge: a 28pt accent-wash circle with the number
 * in accent text. Every list of matn lines uses it.
 */
export function LineBadge({ number }: { number: number | string }) {
  const s = useStyles();
  return (
    <View style={s.num}>
      <Text style={s.numText} maxFontSizeMultiplier={scaleCap.control}>
        {number}
      </Text>
    </View>
  );
}

/** A tappable matn line: number in a circle, then the Arabic text. */
export function LineRow({
  number,
  text,
  onPress,
  right,
  accessibilityLabel,
}: LineRowProps) {
  const s = useStyles();
  return (
    <Pressable
      style={({ pressed }) => [s.row, pressed && s.rowPressed]}
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={accessibilityLabel ?? `Line ${number}`}
    >
      <LineBadge number={number} />
      <ArabicText size="line" style={s.text}>
        {text}
      </ArabicText>
      {right}
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  // A plain LTR row keeps the number on the left on every device; the text
  // itself runs right to left.
  row: {
    flexDirection: "row",
    direction: "ltr",
    alignItems: "center",
    gap: t.space.sm,
    minHeight: t.size.minTarget,
    paddingVertical: t.space.xs,
    paddingHorizontal: t.space.sm,
    borderRadius: t.radius.md,
    backgroundColor: t.c.surface,
    borderWidth: 1,
    borderColor: t.c.separator,
  },
  rowPressed: {
    backgroundColor: t.c.accentFill,
    borderColor: t.c.accentFillStrong,
  },
  num: {
    width: 28,
    height: 28,
    borderRadius: t.radius.full,
    backgroundColor: t.c.accentFill,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  numText: {
    ...t.type.caption,
    fontFamily: fonts.uiSemiBold,
    color: t.c.accentText,
    fontVariant: ["tabular-nums"],
  },
  text: {
    flex: 1,
    minWidth: 0,
    textAlign: "right",
  },
}));
