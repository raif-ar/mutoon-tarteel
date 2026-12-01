import { Stack, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { Ring } from "../../../src/components/ui/Ring";
import { WeekRow } from "../../../src/components/ui/WeekRow";
import { loadProgressStats, type ProgressStats } from "../../../src/lib/stats/progressStats";
import { makeStyles, useTheme, type Theme } from "../../../src/theme/theme";
import { scaleCap } from "../../../src/theme/tokens";
import { ListRow, ListSection, Stat, StatRow } from "../../../src/ui";

const WEEKS = 12;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const catKey = (c: string) => c.toLowerCase() as "tajweed" | "aqeedah" | "hadith";

function heatColor(t: Theme, count: number): string {
  if (count <= 0) return t.c.fill;
  if (count === 1) return t.c.accentFill;
  if (count === 2) return t.c.accentFillStrong;
  return t.c.accent;
}

/** How the practice is going: pace, streak, totals, the last weeks and each started matn. */
export default function ProgressScreen() {
  const router = useRouter();
  const t = useTheme();
  const s = useStyles();
  const [stats, setStats] = useState<ProgressStats | null>(null);

  useFocusEffect(
    useCallback(() => {
      // A load that finishes after the screen lost focus is dropped.
      let live = true;
      void loadProgressStats().then((next) => live && setStats(next));
      return () => {
        live = false;
      };
    }, []),
  );

  const minutesToday = stats ? Math.floor(stats.secondsToday / 60) : 0;
  const minutesLeft = stats ? Math.max(0, stats.dailyGoalMin - minutesToday) : 0;
  const paceFraction = stats ? Math.min(1, stats.secondsToday / (stats.dailyGoalMin * 60)) : 0;
  // Oldest first; keep the last WEEKS weeks.
  const heatDays = stats ? stats.heatmap.slice(-WEEKS * 7) : [];
  const activeDays = heatDays.filter((n) => n > 0).length;

  return (
    <>
      <Stack.Screen options={{ title: "Progress" }} />
      <ScrollView style={s.root} contentInsetAdjustmentBehavior="automatic">
        {stats ? (
          <>
            <ListSection header="Today's pace">
              <ListRow
                title={`${minutesToday} of ${stats.dailyGoalMin} min today`}
                subtitle={minutesLeft > 0 ? `${minutesLeft} min to go` : "Pace reached"}
                leading={<Ring size={30} stroke={4} pct={paceFraction * 100} />}
                accessibilityLabel={`${minutesToday} of ${stats.dailyGoalMin} minutes today, ${
                  minutesLeft > 0 ? `${minutesLeft} minutes to go` : "pace reached"
                }`}
              />
            </ListSection>

            <ListSection header="Streak">
              <ListRow
                title={`${stats.streak}-day streak`}
                subtitle={`Best ${stats.bestStreak}`}
                icon="flame.fill"
                iconColor={t.c.streak}
                accessibilityLabel={`${stats.streak}-day streak, best ${stats.bestStreak}`}
              />
              <View style={s.blockInner}>
                <WeekRow week={stats.week} dotSize={30} />
              </View>
            </ListSection>

            <View style={s.stats}>
              <StatRow>
                <Stat value={String(stats.linesMemorized)} label="Lines memorized" />
                <Stat value={String(stats.minutesRecited)} label="Minutes recited" />
                <Stat
                  value={stats.avgAccuracyPct != null ? `${Math.round(stats.avgAccuracyPct)}%` : "–"}
                  label="Avg accuracy"
                />
              </StatRow>
            </View>

            <ListSection header={`Last ${WEEKS} weeks`}>
              <View
                style={[s.blockInner, s.heatmap]}
                accessible
                accessibilityLabel={`Last ${WEEKS} weeks: practiced on ${plural(activeDays, "day")}`}
              >
                {Array.from({ length: WEEKS }, (_, w) => (
                  <View key={w} style={s.heatCol}>
                    {Array.from({ length: 7 }, (_, d) => (
                      <View
                        key={d}
                        style={[s.heatCell, { backgroundColor: heatColor(t, heatDays[w * 7 + d] ?? 0) }]}
                      />
                    ))}
                  </View>
                ))}
              </View>
            </ListSection>

            {stats.inProgress.length > 0 ? (
              <ListSection header="In progress">
                {stats.inProgress.map((p) => {
                  const pct = Math.round(p.pct);
                  return (
                    <ListRow
                      key={p.matn.id}
                      title={p.matn.title}
                      subtitle={`${p.linesDone} of ${p.matn.totalLines} lines`}
                      value={`${pct}%`}
                      onPress={() => router.push({ pathname: "/library/[id]", params: { id: p.matn.id } })}
                      accessibilityLabel={`${p.matn.title}, ${p.linesDone} of ${p.matn.totalLines} lines, ${pct}%`}
                      leading={
                        <View style={[s.monogram, { backgroundColor: t.c.category[catKey(p.matn.category)] }]}>
                          <Text style={s.letter} maxFontSizeMultiplier={scaleCap.control}>
                            {p.matn.titleAr.charAt(0)}
                          </Text>
                        </View>
                      }
                    />
                  );
                })}
              </ListSection>
            ) : null}
          </>
        ) : null}
      </ScrollView>
    </>
  );
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1, backgroundColor: t.c.bg },
  blockInner: { padding: t.space.md },
  stats: { marginHorizontal: t.space.md, marginBottom: t.space.xl },
  heatmap: { flexDirection: "row", gap: t.space.xxs },
  heatCol: { flex: 1, gap: t.space.xxs },
  heatCell: { aspectRatio: 1, borderRadius: t.radius.xs },
  // Same 40pt monogram as the Library's matn rows.
  monogram: {
    width: 40,
    height: 40,
    borderRadius: t.radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  letter: { ...t.arabic.row, color: t.c.onAccent, lineHeight: 30, includeFontPadding: false },
}));
