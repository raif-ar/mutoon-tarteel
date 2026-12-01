import type { ReactNode } from "react";
import { Text, View, type StyleProp, type ViewStyle } from "react-native";
import { makeStyles } from "../../theme/theme";
import { scaleCap } from "../../theme/tokens";
import { Press } from "./Press";

interface CtaProps {
  label: string;
  onPress?: () => void;
  /** "primary": accent fill, the screen's main action. "secondary": card fill. */
  variant?: "primary" | "ghost";
  /** "lg": 52 high, the main action of a screen. "sm": 44 high, for rows and cards. */
  size?: "lg" | "sm";
  /** Shown before the label. The caller picks its colour to suit the variant. */
  icon?: ReactNode;
  disabled?: boolean;
  /** Defaults to the label. */
  accessibilityLabel?: string;
  /** Applied to the outer wrapper, e.g. `{ flex: 1 }` inside a row. */
  style?: StyleProp<ViewStyle>;
}

/** The app's button. Fills its parent's width unless `style` says otherwise. */
export function Cta({
  label,
  onPress,
  variant = "primary",
  size = "lg",
  icon,
  disabled = false,
  accessibilityLabel,
  style,
}: CtaProps) {
  const s = useStyles();
  const ghost = variant === "ghost";
  const small = size === "sm";

  return (
    <Press
      onPress={onPress}
      disabled={disabled}
      accessibilityLabel={accessibilityLabel ?? label}
      style={[s.wrap, style]}
    >
      <View
        style={[
          s.base,
          small ? s.sm : s.lg,
          ghost ? s.ghost : s.primary,
          disabled && s.disabled,
        ]}
      >
        {icon}
        <Text
          style={[s.label, ghost && s.labelGhost]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.75}
          maxFontSizeMultiplier={scaleCap.control}
        >
          {label}
        </Text>
      </View>
    </Press>
  );
}

const useStyles = makeStyles((t) => ({
  wrap: { alignSelf: "stretch" },
  base: {
    flexDirection: "row",
    direction: "ltr",
    alignItems: "center",
    justifyContent: "center",
    gap: t.space.xs,
    borderRadius: t.radius.md,
    paddingHorizontal: t.space.md,
  },
  lg: { minHeight: t.size.buttonLg },
  sm: { minHeight: t.size.buttonMd },
  primary: { backgroundColor: t.c.accent },
  ghost: { backgroundColor: t.c.surface, ...t.shadow.card },
  disabled: { opacity: 0.45 },
  label: {
    ...t.type.headline,
    flexShrink: 1,
    color: t.c.onAccent,
    textAlign: "center",
  },
  labelGhost: { color: t.c.label },
}));
