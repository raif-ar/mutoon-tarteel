import { Text, type StyleProp, type TextStyle } from "react-native";
import { makeStyles } from "../theme/theme";

/**
 * A line of the matn, set in Aref Ruqaa (display) or Mirza (lines). `size` "hero" is the line you are about
 * to learn; "line" is a line in a list. Always right to left, always centred
 * in a Hero, right-aligned elsewhere.
 */
export function ArabicLine({
  children,
  size = "line",
  onHero,
  align,
  style,
}: {
  children: string;
  size?: "hero" | "display" | "line";
  onHero?: boolean;
  align?: "center" | "right";
  style?: StyleProp<TextStyle>;
}) {
  const s = useStyles();
  return (
    <Text
      // The matn is already large; past 1.5x a line breaks into one word per row.
      maxFontSizeMultiplier={size === "line" ? 2 : 1.5}
      style={[
        size === "hero" ? s.hero : size === "display" ? s.display : s.line,
        onHero && s.onHero,
        { textAlign: align ?? (onHero ? "center" : "right") },
        style,
      ]}
    >
      {children}
    </Text>
  );
}

const useStyles = makeStyles((t) => ({
  hero: { ...t.arabic.hero, color: t.c.label, writingDirection: "rtl" },
  display: { ...t.arabic.display, color: t.c.label, writingDirection: "rtl" },
  line: { ...t.arabic.line, color: t.c.label, writingDirection: "rtl" },
  onHero: { color: t.c.onHero },
}));
