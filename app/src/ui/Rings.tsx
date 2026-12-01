import { Text, View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { makeStyles, useTheme } from "../theme/theme";

export interface RingValue {
  /** 0..1, can exceed 1 (drawn full). */
  value: number;
  color: string;
  /** Text colour of the label when the ring colour is too light for text. */
  textColor?: string;
  label: string;
  detail: string;
}

/**
 * Today at a glance, as concentric rings (Apple Fitness style): the outer
 * ring is minutes against the daily pace, the inner is new lines. Always shown
 * with its legend beside it.
 */
export function Rings({ rings, size = 112 }: { rings: RingValue[]; size?: number }) {
  const t = useTheme();
  const s = useStyles();
  const stroke = 12;
  const gap = 3;
  return (
    <View
      style={s.row}
      accessible
      accessibilityLabel={rings.map((r) => `${r.label}: ${r.detail}`).join(". ")}
    >
      <Svg width={size} height={size} style={{ transform: [{ rotate: "-90deg" }] }}>
        {rings.map((r, i) => {
          const radius = size / 2 - stroke / 2 - i * (stroke + gap);
          const c = 2 * Math.PI * radius;
          const v = Math.max(0, Math.min(1, r.value));
          return (
            <Circle key={`t${i}`} cx={size / 2} cy={size / 2} r={radius} stroke={r.color} strokeOpacity={0.18} strokeWidth={stroke} fill="none" />
          );
        })}
        {rings.map((r, i) => {
          const radius = size / 2 - stroke / 2 - i * (stroke + gap);
          const c = 2 * Math.PI * radius;
          const v = Math.max(0.001, Math.min(1, r.value));
          return (
            <Circle
              key={`v${i}`}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              stroke={r.color}
              strokeWidth={stroke}
              strokeLinecap="round"
              strokeDasharray={`${c}`}
              strokeDashoffset={c * (1 - v)}
              fill="none"
            />
          );
        })}
      </Svg>
      <View style={s.legend}>
        {rings.map((r) => (
          <View key={r.label} style={s.item}>
            <Text style={[s.label, { color: r.textColor ?? r.color }]}>{r.label}</Text>
            <Text style={s.detail}>{r.detail}</Text>
          </View>
        ))}
      </View>
    </View>
  );
  void t;
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: "row", alignItems: "center", gap: t.space.lg },
  legend: { flex: 1, gap: t.space.sm },
  item: { gap: 0 },
  label: { ...t.type.footnote, fontWeight: t.weight.semibold },
  detail: { ...t.type.title3, color: t.c.label, fontVariant: ["tabular-nums"] },
}));
