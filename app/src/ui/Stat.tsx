import { Text, View } from "react-native";
import { makeStyles } from "../theme/theme";

/** One number with its label, used in a row of three inside a section. */
export function Stat({ value, label }: { value: string; label: string }) {
  const s = useStyles();
  return (
    <View style={s.stat} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text style={s.value}>{value}</Text>
      <Text style={s.label}>{label}</Text>
    </View>
  );
}

export function StatRow({ children }: { children: React.ReactNode }) {
  const s = useStyles();
  return <View style={s.row}>{children}</View>;
}

const useStyles = makeStyles((t) => ({
  row: {
    flexDirection: "row",
    backgroundColor: t.c.surface,
    borderRadius: t.radius.lg,
    paddingVertical: t.space.md,
  },
  stat: { flex: 1, alignItems: "center", gap: 2 },
  value: { ...t.type.title2, color: t.c.label, fontVariant: ["tabular-nums"] },
  label: { ...t.type.footnote, color: t.c.labelSecondary, textAlign: "center" },
}));
