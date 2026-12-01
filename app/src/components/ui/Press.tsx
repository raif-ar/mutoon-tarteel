import type { ReactNode } from "react";
import {
  Pressable,
  type AccessibilityRole,
  type AccessibilityState,
  type Insets,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { motion } from "../../theme/tokens";

interface PressProps {
  children: ReactNode;
  onPress?: () => void;
  /** Scale while pressed (springs back on release). */
  scale?: number;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  hitSlop?: number | Insets;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  accessibilityRole?: AccessibilityRole;
  accessibilityState?: AccessibilityState;
}

const EASE = Easing.bezier(...motion.ease);

/**
 * Press wrapper: scales down on touch and springs back. Under Reduce Motion it
 * dims instead of scaling (HIG: replace scale with a fade).
 */
export function Press({
  children,
  onPress,
  scale = 0.97,
  disabled,
  style,
  hitSlop,
  accessibilityLabel,
  accessibilityHint,
  accessibilityRole = "button",
  accessibilityState,
}: PressProps) {
  const pressed = useSharedValue(0);
  const reduceMotion = useReducedMotion();

  const animatedStyle = useAnimatedStyle(() => {
    const timing = { duration: motion.press, easing: EASE };
    return reduceMotion
      ? { opacity: withTiming(pressed.value ? 0.7 : 1, timing) }
      : { transform: [{ scale: withTiming(pressed.value ? scale : 1, timing) }] };
  });

  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => (pressed.value = 1)}
      onPressOut={() => (pressed.value = 0)}
      disabled={disabled}
      hitSlop={hitSlop}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!disabled, ...accessibilityState }}
      style={style}
    >
      <Animated.View style={animatedStyle}>{children}</Animated.View>
    </Pressable>
  );
}
