import { useEffect } from "react";
import { View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
  Easing,
} from "react-native-reanimated";
import { useTheme } from "../../theme/theme";

interface WaveformProps {
  active: boolean;
  /** Defaults to the accent. */
  color?: string;
  bars?: number;
  height?: number;
  width?: number;
}

function Bar({
  active,
  color,
  height,
  width,
  index,
}: {
  active: boolean;
  color: string;
  height: number;
  width: number;
  index: number;
}) {
  const scale = useSharedValue(0.3);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    if (reduceMotion) {
      // A still, mid-height bar says "listening" without the motion.
      scale.value = active ? 0.65 : 0.3;
      return;
    }
    if (active) {
      const duration = (800 + (index % 3) * 250) / 2;
      scale.value = withRepeat(
        withSequence(
          withTiming(1, { duration, easing: Easing.inOut(Easing.ease) }),
          withTiming(0.3, { duration, easing: Easing.inOut(Easing.ease) })
        ),
        -1
      );
    } else {
      scale.value = withTiming(0.3, {
        duration: 400,
        easing: Easing.bezier(0.16, 1, 0.3, 1),
      });
    }
  }, [active, index, scale, reduceMotion]);

  const style = useAnimatedStyle(() => ({
    transform: [{ scaleY: scale.value }],
  }));

  return (
    <Animated.View
      style={[
        {
          width,
          height,
          borderRadius: width,
          backgroundColor: color,
        },
        style,
      ]}
    />
  );
}

/** Live waveform bars while listening — the redesign's M2Waveform. */
export function Waveform({
  active,
  color,
  bars = 5,
  height = 16,
  width = 3,
}: WaveformProps) {
  const t = useTheme();
  const fill = color ?? t.c.accent;
  return (
    <View
      style={{
        flexDirection: "row",
        gap: 2.5,
        alignItems: "center",
        height,
      }}
    >
      {Array.from({ length: bars }, (_, i) => (
        <Bar
          key={i}
          active={active}
          color={fill}
          height={height}
          width={width}
          index={i}
        />
      ))}
    </View>
  );
}
