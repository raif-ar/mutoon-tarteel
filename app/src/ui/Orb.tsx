import type { SFSymbol } from "expo-symbols";
import { useEffect } from "react";
import { Pressable, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { haptic } from "../theme/haptics";
import { makeStyles, useTheme } from "../theme/theme";
import { Symbol } from "./Symbol";

/**
 * The record button: one large emerald orb. While listening it turns red and
 * a soft halo breathes around it (still under Reduce Motion). Used for every
 * "start reciting" and "play" control, at 64 or 80.
 */
export function Orb({
  active,
  onPress,
  icon,
  activeIcon = "stop.fill",
  size = 80,
  accessibilityLabel,
  kind = "record",
}: {
  /** "record" turns red while active; "play" stays emerald. */
  kind?: "record" | "play";
  active: boolean;
  onPress: () => void;
  icon: SFSymbol;
  activeIcon?: SFSymbol;
  size?: 64 | 80;
  accessibilityLabel: string;
}) {
  const t = useTheme();
  const s = useStyles();
  const reduce = useReducedMotion();
  const pulse = useSharedValue(0);
  useEffect(() => {
    pulse.value = active && !reduce
      ? withRepeat(withTiming(1, { duration: 1400, easing: Easing.inOut(Easing.ease) }), -1, true)
      : withTiming(0, { duration: 200 });
  }, [active, reduce, pulse]);
  const halo = useAnimatedStyle(() => ({
    opacity: active ? 0.25 + pulse.value * 0.2 : 0,
    transform: [{ scale: 1 + pulse.value * 0.18 }],
  }));
  const fill = active && kind === "record" ? t.c.danger : t.c.accent;
  return (
    <View style={{ width: size + 28, height: size + 28, alignItems: "center", justifyContent: "center" }}>
      <Animated.View
        pointerEvents="none"
        style={[s.halo, { width: size + 28, height: size + 28, borderRadius: (size + 28) / 2, backgroundColor: fill }, halo]}
      />
      <Pressable
        onPress={() => {
          haptic.tap();
          onPress();
        }}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ selected: active }}
        style={({ pressed }) => [
          s.orb,
          { width: size, height: size, borderRadius: size / 2, backgroundColor: fill },
          pressed && { transform: [{ scale: 0.95 }] },
        ]}
      >
        <Symbol name={active ? activeIcon : icon} size={size * 0.38} color={t.c.onAccent} weight="semibold" />
      </Pressable>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  halo: { position: "absolute" },
  orb: {
    alignItems: "center",
    justifyContent: "center",
    shadowColor: t.c.accent,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
  },
}));
