import { LinearGradient } from "expo-linear-gradient";
import type { ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { WhorlMark } from "../components/brand/WhorlMark";
import { makeStyles, useTheme } from "../theme/theme";

/**
 * The app's one dark block: a deep emerald panel with the whorl as a faint
 * gold watermark. Every screen that has a single main thing (today's portion,
 * a matn, a finished session) shows it in a Hero, and nowhere else.
 */
export function Hero({
  children,
  style,
  watermark = true,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  watermark?: boolean;
}) {
  const t = useTheme();
  const s = useStyles();
  return (
    <View style={[s.wrap, style]}>
      <LinearGradient
        colors={[t.c.heroTop, t.c.heroBottom]}
        start={{ x: 0, y: 0 }}
        end={{ x: 0.4, y: 1 }}
        style={s.fill}
      >
        {watermark ? (
          <View style={s.mark} pointerEvents="none" importantForAccessibility="no-hide-descendants">
            <WhorlMark size={220} color={t.c.gold} strokeWidth={2.2} variant="full" />
          </View>
        ) : null}
        <View style={s.inner}>{children}</View>
      </LinearGradient>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  wrap: {
    marginHorizontal: t.space.md,
    borderRadius: t.radius.lg,
    overflow: "hidden",
    shadowColor: t.c.heroBottom,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25 * t.c.shadowOpacity,
    shadowRadius: 24,
  },
  fill: { borderRadius: t.radius.lg, overflow: "hidden" },
  mark: { position: "absolute", right: -60, top: -50, opacity: 0.12 },
  inner: { padding: t.space.lg, gap: t.space.sm },
}));
