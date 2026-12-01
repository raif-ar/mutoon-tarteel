import { useEffect, useRef, useState } from "react";
import { Text, type StyleProp, type TextStyle } from "react-native";
import { useReducedMotion } from "react-native-reanimated";

interface CountUpProps {
  to: number;
  decimals?: number;
  duration?: number;
  delay?: number;
  suffix?: string;
  style?: StyleProp<TextStyle>;
  maxFontSizeMultiplier?: number;
}

/**
 * Number that eases up from 0 on mount (ease-out-expo). Under Reduce Motion it
 * shows the final value at once.
 */
export function CountUp({
  to,
  decimals = 0,
  duration = 1200,
  delay = 0,
  suffix = "",
  style,
  maxFontSizeMultiplier,
}: CountUpProps) {
  const reduceMotion = useReducedMotion();
  const [value, setValue] = useState(reduceMotion ? to : 0);
  const raf = useRef<number | null>(null);

  useEffect(() => {
    if (reduceMotion) {
      setValue(to);
      return;
    }
    let start: number | undefined;
    const tick = (ts: number) => {
      if (start === undefined) start = ts;
      const p = Math.min((ts - start) / duration, 1);
      const eased = p === 1 ? 1 : 1 - Math.pow(2, -10 * p);
      setValue(to * eased);
      if (p < 1) raf.current = requestAnimationFrame(tick);
    };
    const dt = setTimeout(() => {
      raf.current = requestAnimationFrame(tick);
    }, delay);
    return () => {
      clearTimeout(dt);
      if (raf.current != null) cancelAnimationFrame(raf.current);
    };
  }, [to, duration, delay, reduceMotion]);

  return (
    <Text
      style={[{ fontVariant: ["tabular-nums"] }, style]}
      maxFontSizeMultiplier={maxFontSizeMultiplier}
    >
      {value.toFixed(decimals)}
      {suffix}
    </Text>
  );
}
