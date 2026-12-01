import {
  StyleSheet,
  Text,
  type StyleProp,
  type TextProps,
  type TextStyle,
} from "react-native";
import { makeStyles } from "../theme/theme";
import { arabic } from "../theme/tokens";

interface ArabicTextProps extends TextProps {
  /** title → display 30, verse → verse 23, line and body → line 19. */
  size?: "body" | "line" | "title" | "verse";
  muted?: boolean;
  inline?: boolean;
}

export function ArabicText({
  size = "body",
  muted,
  inline,
  style,
  ...rest
}: ArabicTextProps) {
  const s = useStyles();
  return (
    <Text
      {...rest}
      style={[
        base.text,
        size === "title" && base.title,
        size === "verse" && base.verse,
        (size === "line" || size === "body") && base.line,
        muted ? s.muted : s.label,
        !inline && base.block,
        style,
      ]}
    />
  );
}

/**
 * Block / parent line — sets RTL paragraph direction. No colour: callers set
 * it, so the helper works outside a component (e.g. inside a `.map`).
 */
export function arabicLineStyle(
  extra?: StyleProp<TextStyle>
): StyleProp<TextStyle> {
  return [
    base.text,
    base.verse,
    { textAlign: "right" as const, writingDirection: "rtl" as const },
    extra,
  ];
}

/** Inline word spans inside an RTL parent Text — omit writingDirection to avoid bidi fights. No colour. */
export function arabicWordStyle(
  extra?: StyleProp<TextStyle>
): StyleProp<TextStyle> {
  return [base.verse, extra];
}

/** Appearance-independent styles: font, size, direction. */
const base = StyleSheet.create({
  text: {
    ...arabic.line,
    textAlign: "right",
    writingDirection: "rtl",
    includeFontPadding: false,
  },
  block: {
    width: "100%",
    alignSelf: "stretch",
  },
  title: { ...arabic.display },
  verse: { ...arabic.verse },
  line: { ...arabic.line },
});

const useStyles = makeStyles((t) => ({
  label: { color: t.c.label },
  muted: { color: t.c.labelSecondary },
}));
