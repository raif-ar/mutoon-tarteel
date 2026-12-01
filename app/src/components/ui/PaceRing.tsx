import type { ReactNode } from "react";
import { useTheme } from "../../theme/theme";
import { Ring } from "./Ring";

interface PaceRingProps {
  /** Share of today's pace done, 0 to 1. Values outside that range are clamped. */
  fraction: number;
  size?: number;
  stroke?: number;
  /** Passed to the ring; makes it one accessible element that reads its value. */
  accessibilityLabel?: string;
  /** Centered inside the ring, e.g. a percentage. */
  children?: ReactNode;
}

/** Ring for today's pace: accent arc on an accent-wash track. */
export function PaceRing({
  fraction,
  size = 46,
  stroke = 5,
  accessibilityLabel,
  children,
}: PaceRingProps) {
  const t = useTheme();
  // A pace of zero minutes or a value still loading would otherwise reach the
  // ring as NaN.
  const safe = Number.isFinite(fraction) ? Math.max(0, Math.min(1, fraction)) : 0;

  return (
    <Ring
      size={size}
      stroke={stroke}
      pct={safe * 100}
      color={t.c.accent}
      track={t.c.accentFill}
      accessibilityLabel={accessibilityLabel}
    >
      {children}
    </Ring>
  );
}
