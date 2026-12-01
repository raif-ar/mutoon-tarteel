import { BlurView } from "expo-blur";
import { GlassView, isLiquidGlassAvailable } from "expo-glass-effect";
import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { makeStyles, useTheme } from "../theme/theme";

/**
 * A floating control bar on Liquid Glass (iOS 26+), with a blur fallback on
 * older systems. Only controls go on glass, never content (HIG: materials).
 */
export function GlassBar({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  const s = useStyles();
  if (isLiquidGlassAvailable()) {
    return (
      <GlassView glassEffectStyle="regular" isInteractive style={[s.bar, style]}>
        {children}
      </GlassView>
    );
  }
  return (
    <View style={[s.bar, s.fallback, style]}>
      <BlurView intensity={60} tint={t.c.blurTint} style={StyleSheet.absoluteFill} />
      {children}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  bar: {
    borderRadius: t.radius.full,
    flexDirection: "row",
    alignItems: "center",
    overflow: "hidden",
  },
  fallback: { backgroundColor: t.c.bar, borderWidth: 0.5, borderColor: t.c.barBorder },
}));
