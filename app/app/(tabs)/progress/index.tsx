import { Stack, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { WeekRow } from "../../../src/components/ui/WeekRow";
import { listMatns } from "../../../src/lib/content/loader";
import { toMatnListItem } from "../../../src/lib/content/matnMeta";
import { loadProgressStats, type ProgressStats } from "../../../src/lib/stats/progressStats";
import { settingsHeaderItem } from "../../../src/ui/stackOptions";
import { makeStyles, useTheme, type Theme } from "../../../src/theme/theme";
import { Hero, ListRow, ListSection, MatnCover, Rings } from "../../../src/ui";

const WEEKS = 12;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

function heatColor(t: Theme, count: number): string {
  if (count <= 0) return t.c.fill;
  if (count === 1) return t.c.accentFill;
  if (count === 2) return t.c.accentFillStrong;
  return t.c.accent;
}

/** How the practice is going: lines memorised, pace, streak, the last weeks and every matn. */
export default function ProgressScreen() {
  const router = useRouter();
  const t = useTheme();
  const s = useStyles();
  const matns = useMemo(() => listMatns().map(toMatnListItem), []);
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
  const paceFraction = stats ? Math.min(1, stats.secondsToday / (stats.dailyGoalMin * 60)) : 0;
  const daysThisWeek = stats ? stats.week.filter((d) => d > 0).length : 0;
  // Oldest first; keep the last WEEKS weeks.
  const heatDays = stats ? stats.heatmap.slice(-WEEKS * 7) : [];
  const activeDays = heatDays.filter((n) => n > 0).length;
  const linesDone = (id: string) => stats?.inProgress.find((p) => p.matn.id === id)?.linesDone ?? 0;
  const accuracy = stats?.avgAccuracyPct != null ? `${Math.round(stats.avgAccuracyPct)}%` : "–";

  return (
    <>
      <Stack.Screen
        options={{ title: "Progress", ...settingsHeaderItem(() => router.push("/settings"), t.c.accent) }}
      />
      <ScrollView style={s.root} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={s.content}>
        {stats ? (
          <>
            <Hero>
              <Text style={s.kicker}>Your hifdh</Text>
              <View
                accessible
                accessibilityLabel={`${plural(stats.linesMemorized, "line")} memorised`}
              >
                <Text style={s.total}>{stats.linesMemorized}</Text>
                <Text style={s.caption}>lines memorised</Text>
              </View>
              <View style={s.figures}>
                <View
                  style={s.figure}
                  accessible
                  accessibilityLabel={`${plural(stats.minutesRecited, "minute")} recited`}
                >
                  <Text style={s.figureValue}>{stats.minutesRecited}</Text>
                  <Text style={s.figureLabel}>Minutes recited</Text>
                </View>
                <View
                  style={s.figure}
                  accessible
                  accessibilityLabel={`Average accuracy ${accuracy === "–" ? "not yet measured" : accuracy}`}
                >
                  <Text style={s.figureValue}>{accuracy}</Text>
                  <Text style={s.figureLabel}>Average accuracy</Text>
                </View>
              </View>
            </Hero>

            {/* The same block as Today's, so the rings read the same everywhere. */}
            <ListSection header="At a glance" style={s.sectionGap}>
              <View style={s.ringsRow}>
                <Rings
                  rings={[
                    {
                      value: paceFraction,
                      color: t.c.accent,
                      textColor: t.c.accentText,
                      label: "Pace",
                      detail: `${minutesToday} of ${stats.dailyGoalMin} min`,
                    },
                    {
                      value: daysThisWeek / 7,
                      color: t.c.gold,
                      textColor: t.c.goldText,
                      label: "This week",
                      detail: `${daysThisWeek} of 7 days`,
                    },
                  ]}
                />
              </View>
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

            <Text style={s.shelfTitle} accessibilityRole="header">
              Your mutoon
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.shelf}>
              {matns.map((m) => (
                <View key={m.id} style={s.shelfItem}>
                  <MatnCover
                    titleAr={m.titleAr}
                    title={m.title}
                    kind={m.category.toLowerCase() as "tajweed" | "aqeedah" | "hadith"}
                    progress={m.totalLines ? Math.min(1, linesDone(m.id) / m.totalLines) : 0}
                    onPress={() => router.push({ pathname: "/matn/[id]", params: { id: m.id } })}
                  />
                </View>
              ))}
            </ScrollView>
          </>
        ) : null}
      </ScrollView>
    </>
  );
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1, backgroundColor: t.c.bg },
  content: { paddingBottom: t.space.xxxl * 2 },
  kicker: { ...t.type.footnote, fontWeight: t.weight.semibold, color: t.c.gold },
  total: { ...t.type.largeTitle, color: t.c.onHero, fontVariant: ["tabular-nums"] },
  caption: { ...t.type.subhead, color: t.c.onHeroSecondary },
  figures: { flexDirection: "row", gap: t.space.lg, marginTop: t.space.xs },
  figure: { flex: 1, gap: 2 },
  figureValue: { ...t.type.title2, color: t.c.onHero, fontVariant: ["tabular-nums"] },
  figureLabel: { ...t.type.footnote, fontWeight: t.weight.semibold, color: t.c.gold },
  sectionGap: { marginTop: t.space.xl },
  ringsRow: { padding: t.space.md },
  blockInner: { padding: t.space.md },
  heatmap: { flexDirection: "row", gap: t.space.xxs },
  heatCol: { flex: 1, gap: t.space.xxs },
  heatCell: { aspectRatio: 1, borderRadius: t.radius.xs },
  shelfTitle: {
    ...t.type.title3,
    color: t.c.label,
    marginHorizontal: t.space.lg,
    marginBottom: t.space.sm,
  },
  shelf: { paddingHorizontal: t.space.md, gap: t.space.sm },
  shelfItem: { width: 132 },
}));
