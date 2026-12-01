import { Text, View } from "react-native";
import { makeStyles, useTheme } from "../../theme/theme";
import { scaleCap } from "../../theme/tokens";
import { Symbol } from "../../ui/Symbol";

interface WeekRowProps {
  /** Sessions per day for the last 7 days, oldest first; the last entry is today. */
  week: number[];
  /** Diameter of each day dot. */
  dotSize?: number;
}

const WEEK_LABELS = ["M", "T", "W", "T", "F", "S", "S"];

interface WeekDay {
  label: string;
  done: boolean;
  isToday: boolean;
}

/** Labels each of the last 7 days by its real weekday, ending today. */
function lastSevenDays(week: number[]): WeekDay[] {
  // Today is always the last entry, so a short list (still loading) is padded
  // at the start and the row keeps its seven dots.
  const recent = week.slice(-7);
  const offset = 7 - recent.length;
  const today = new Date();
  const days: WeekDay[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() - (6 - i));
    const weekday = (d.getDay() + 6) % 7; // 0 = Monday
    const count = i >= offset ? recent[i - offset] : 0;
    days.push({
      label: WEEK_LABELS[weekday],
      done: count > 0,
      isToday: i === 6,
    });
  }
  return days;
}

/** Seven day dots for the practice streak: a check on each day with a session. */
export function WeekRow({ week, dotSize = 28 }: WeekRowProps) {
  const t = useTheme();
  const s = useStyles();
  const days = lastSevenDays(week);
  const doneCount = days.filter((d) => d.done).length;
  const dot = { width: dotSize, height: dotSize, borderRadius: dotSize / 2 };
  const checkSize = Math.round(dotSize * 0.43);

  return (
    <View
      style={s.row}
      accessible
      accessibilityLabel={`Practiced ${doneCount} of the last 7 days`}
    >
      {days.map((d, i) => (
        <View key={i} style={s.day}>
          <View
            style={[
              s.dot,
              dot,
              d.done && (d.isToday ? s.dotToday : s.dotDone),
            ]}
          >
            {d.done ? (
              <Symbol
                name="checkmark"
                weight="bold"
                size={checkSize}
                color={d.isToday ? t.c.onAccent : t.c.accentText}
              />
            ) : null}
          </View>
          <Text
            style={[s.label, d.isToday && s.labelToday]}
            maxFontSizeMultiplier={scaleCap.control}
          >
            {d.label}
          </Text>
        </View>
      ))}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  row: {
    alignSelf: "stretch",
    flexDirection: "row",
    direction: "ltr",
    justifyContent: "space-between",
  },
  day: {
    alignItems: "center",
    gap: t.space.xxs,
  },
  dot: {
    backgroundColor: t.c.fill,
    alignItems: "center",
    justifyContent: "center",
  },
  dotDone: {
    backgroundColor: t.c.accentFill,
  },
  dotToday: {
    backgroundColor: t.c.streak,
    ...t.shadow.card,
  },
  label: {
    ...t.type.caption2,
    fontWeight: t.weight.semibold,
    color: t.c.labelSecondary,
  },
  labelToday: {
    color: t.c.label,
  },
}));
