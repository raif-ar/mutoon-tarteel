import { Text, View } from "react-native";
import { fonts } from "../../theme/fonts";
import { makeStyles, useTheme } from "../../theme/theme";
import { WhorlMark } from "./WhorlMark";

interface BrandWordmarkProps {
  /** Font size of the wordmark text (a logo size, not a text style). */
  size?: number;
  /** For accent surfaces: the wordmark takes the on-accent colour. */
  light?: boolean;
}

/** The "Mutoon" wordmark. A logo, so it keeps its size under Dynamic Type. */
export function BrandWordmark({ size = 24, light }: BrandWordmarkProps) {
  const t = useTheme();
  const s = useStyles();
  return (
    <Text
      style={[s.wordmark, { fontSize: size, color: light ? t.c.onAccent : t.c.label }]}
      maxFontSizeMultiplier={1}
      accessibilityRole="text"
    >
      Mutoon
    </Text>
  );
}

interface BrandLockupProps {
  /** Mark size; wordmark scales to ~2/3 of it. */
  size?: number;
  light?: boolean;
}

/** Primary lockup: the whorl mark beside the Mutoon wordmark. */
export function BrandLockup({ size = 36, light }: BrandLockupProps) {
  const t = useTheme();
  const s = useStyles();
  return (
    <View style={s.row}>
      <WhorlMark
        size={size}
        color={light ? t.c.onAccent : t.c.accent}
        strokeWidth={5}
        variant="full"
      />
      <BrandWordmark size={size * 0.67} light={light} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: t.space.xs,
  },
  wordmark: {
    fontFamily: fonts.brand,
    letterSpacing: -0.5,
    includeFontPadding: false,
  },
}));
