import type { ReactNode } from "react";
import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import Animated, {
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
  Easing,
} from "react-native-reanimated";
import { useTheme } from "../../theme/theme";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const EASE_OUT = Easing.bezier(0.16, 1, 0.3, 1);

interface RingProps {
  size?: number;
  stroke?: number;
  /** 0–100 */
  pct: number;
  /** Arc colour. Defaults to the accent. */
  color?: string;
  /** Track colour. Defaults to the neutral fill. */
  track?: string;
  /** Extra ms before the ring draws in. */
  delay?: number;
  /**
   * What the ring measures, e.g. "Tuhfatul Atfaal progress". When given, the
   * ring is one accessible element that reads its percentage.
   */
  accessibilityLabel?: string;
  children?: ReactNode;
}

/** Progress ring that draws in on mount; under Reduce Motion it appears drawn. */
export function Ring({
  size = 48,
  stroke = 4.5,
  pct,
  color,
  track,
  delay = 0,
  accessibilityLabel,
  children,
}: RingProps) {
  const t = useTheme();
  const reduceMotion = useReducedMotion();
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(pct, 100));
  const progress = useSharedValue(reduceMotion ? clamped / 100 : 0);

  useEffect(() => {
    if (reduceMotion) {
      progress.value = clamped / 100;
      return;
    }
    progress.value = withDelay(
      120 + delay,
      withTiming(clamped / 100, {
        duration: 1200,
        easing: EASE_OUT,
      })
    );
  }, [clamped, delay, progress, reduceMotion]);

  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: c * (1 - progress.value),
  }));

  return (
    <View
      style={{ width: size, height: size, flexShrink: 0 }}
      accessible={accessibilityLabel != null}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole={accessibilityLabel != null ? "progressbar" : undefined}
      accessibilityValue={
        accessibilityLabel != null
          ? { min: 0, max: 100, now: Math.round(clamped) }
          : undefined
      }
    >
      <Svg
        width={size}
        height={size}
        style={{ transform: [{ rotate: "-90deg" }] }}
      >
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={track ?? t.c.fill}
          strokeWidth={stroke}
        />
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color ?? t.c.accent}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${c}`}
          animatedProps={animatedProps}
        />
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.center]}>{children}</View>
    </View>
  );
}

// Layout only, no tokens involved.
const styles = StyleSheet.create({
  center: {
    alignItems: "center",
    justifyContent: "center",
  },
});
