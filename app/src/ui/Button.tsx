import type { SFSymbol } from "expo-symbols";
import { Pressable, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { makeStyles, useTheme } from "../theme/theme";
import { scaleCap } from "../theme/tokens";
import { Symbol } from "./Symbol";

interface ButtonProps {
  title: string;
  onPress?: () => void;
  /**
   * "filled": the screen's one most likely action (accent fill).
   * "tinted": a second action (accent wash). "plain": text only.
   * "hero" / "heroTinted": the same two, on a Hero.
   */
  variant?: "filled" | "tinted" | "plain" | "hero" | "heroTinted" | "heroPlain";
  size?: "large" | "medium";
  icon?: SFSymbol;
  disabled?: boolean;
  destructive?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

/** The app's one button: a capsule, as iOS 26 draws buttons. Fills its parent's width. */
export function Button({
  title,
  onPress,
  variant = "filled",
  size = "large",
  icon,
  disabled,
  destructive,
  style,
  accessibilityLabel,
}: ButtonProps) {
  const t = useTheme();
  const s = useStyles();
  const fg =
    variant === "hero"
      ? t.c.heroBottom
      : variant === "heroTinted"
        ? t.c.onHero
        : variant === "heroPlain"
          ? t.c.onHeroSecondary
        : variant === "filled"
      ? t.c.onAccent
      : destructive
        ? t.c.dangerText
        : t.c.accentText;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [
        s.base,
        size === "large" ? s.large : s.medium,
        variant === "filled" && (destructive ? s.filledDanger : s.filled),
        variant === "tinted" && (destructive ? s.tintedDanger : s.tinted),
        variant === "hero" && s.hero,
        variant === "heroTinted" && s.heroTinted,
        pressed && s.pressed,
        disabled && s.disabled,
        style,
      ]}
    >
      <View style={s.inner}>
        {icon ? <Symbol name={icon} size={size === "large" ? 19 : 17} color={fg} weight="semibold" /> : null}
        <Text
          style={[size === "large" ? s.labelLarge : s.labelMedium, { color: fg }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.8}
          maxFontSizeMultiplier={scaleCap.control}
        >
          {title}
        </Text>
      </View>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  base: {
    borderRadius: t.radius.full,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: t.space.lg,
  },
  large: { minHeight: t.size.buttonLg },
  medium: { minHeight: t.size.buttonMd },
  filled: { backgroundColor: t.c.accent },
  filledDanger: { backgroundColor: t.c.danger },
  tinted: { backgroundColor: t.c.accentFill },
  tintedDanger: { backgroundColor: t.c.dangerFill },
  /** On a Hero: the main action is white, the second a frosted wash. */
  hero: { backgroundColor: t.c.onHero },
  heroTinted: { backgroundColor: "rgba(255,255,255,0.16)" },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.4 },
  inner: { flexDirection: "row", alignItems: "center", gap: t.space.xs },
  labelLarge: { ...t.type.headline },
  labelMedium: { ...t.type.subhead, fontWeight: t.weight.semibold },
}));
