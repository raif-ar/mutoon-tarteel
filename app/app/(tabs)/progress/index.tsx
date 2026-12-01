import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { categoryKey } from "../../src/components/MatnCard";
import { FlameIcon } from "../../src/components/MutoonIcons";
import { CountUp } from "../../src/components/ui/CountUp";
import { PaceRing } from "../../src/components/ui/PaceRing";
import { Press } from "../../src/components/ui/Press";
import { Ring } from "../../src/components/ui/Ring";
import { WeekRow } from "../../src/components/ui/WeekRow";
import {
  loadProgressStats,
  type ProgressStats,
} from "../../src/lib/stats/progressStats";
import { fonts } from "../../src/theme/fonts";
import { useTheme, makeStyles, type Theme } from "../../src/theme/theme";
import { alpha, scaleCap } from "../../src/theme/tokens";

function heatColor(t: Theme, count: number): string {
  if (count <= 0) return t.c.fill;
  if (count === 1) return alpha(t.c.accent, 22);
  if (count === 2) return alpha(t.c.accent, 52);
  return t.c.accent;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export default function ProgressScreen() {
  const router = useRouter();
  const t = useTheme();
  const s = useStyles();
  const insets = useSafeAreaInsets();
  const [stats, setStats] = useState<ProgressStats | null>(null);

  useFocusEffect(
    useCallback(() => {
      void loadProgressStats().then(setStats);
    }, [])
  );

  if (!stats) {
    return <View style={[s.root, { paddingTop: insets.top }]} />;
  }

  const minutesToday = Math.floor(stats.secondsToday / 60);
  const minutesLeft = Math.max(0, stats.dailyGoalMin - minutesToday);
  const paceFraction = Math.min(
    1,
    stats.secondsToday / (stats.dailyGoalMin * 60)
  );
  // Rounded down so the ring reads 100% only once the pace is reached, never
  // beside "1 min to reach today's pace".
  const pacePct = Math.floor(paceFraction * 100);
  const statCards = [
    { value: stats.linesMemorized, label: "Lines memorized" },
    { value: stats.minutesRecited, label: "Minutes recited" },
    {
      value:
        stats.avgAccuracyPct != null
          ? `${Math.round(stats.avgAccuracyPct)}%`
          : "—",
      label: "Avg accuracy",
    },
  ];
  const heatDays = stats.heatmap.slice(0, stats.heatmapWeeks * 7);
  const activeDays = heatDays.filter((n) => n > 0).length;

  return (
    <View style={[s.root, { paddingTop: insets.top }]}>
      <View style={s.header}>
        <Text style={s.title} accessibilityRole="header">
          Progress
        </Text>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: t.space.gutter,
          paddingBottom: insets.bottom + 120,
        }}
      >
        {/* Today's pace */}
        <View
          style={s.paceCard}
          accessible
          accessibilityLabel={`${minutesToday} of ${stats.dailyGoalMin} minutes today. ${
            minutesLeft > 0
              ? `${minutesLeft} minutes to reach today's pace`
              : "Today's pace reached"
          }`}
          accessibilityValue={{ min: 0, max: 100, now: pacePct }}
        >
          <PaceRing fraction={paceFraction}>
            <Text
              style={s.pacePct}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              maxFontSizeMultiplier={scaleCap.control}
            >
              {pacePct}%
            </Text>
          </PaceRing>
          <View style={s.paceBody}>
            <Text style={s.paceTitle} numberOfLines={1}>
              {minutesToday} of {stats.dailyGoalMin} min today
            </Text>
            <Text style={s.paceSub} numberOfLines={1}>
              {minutesLeft > 0
                ? `${minutesLeft} min to reach today's pace`
                : "Today's pace reached"}
            </Text>
          </View>
        </View>

        {/* Streak hero */}
        <View style={s.card}>
          <View
            style={s.streakRow}
            accessible
            accessibilityLabel={`${plural(stats.streak, "day")} current streak${
              stats.bestStreak > 0 ? `, best ${stats.bestStreak}` : ""
            }`}
          >
            <View style={s.flameTile}>
              <FlameIcon size={26} />
            </View>
            <View>
              <Text style={s.streakBig}>
                <CountUp
                  to={stats.streak}
                  duration={900}
                  delay={300}
                  style={s.streakBig}
                />{" "}
                {stats.streak === 1 ? "day" : "days"}
              </Text>
              <Text style={s.streakSub}>
                Current streak
                {stats.bestStreak > 0 ? ` · best ${stats.bestStreak}` : ""}
              </Text>
            </View>
          </View>
          <WeekRow week={stats.week} dotSize={30} />
        </View>

        {/* Stat cards */}
        <View style={s.statRow}>
          {statCards.map((card) => (
            <View
              key={card.label}
              style={s.statCard}
              accessible
              accessibilityLabel={`${card.label}, ${card.value}`}
            >
              {typeof card.value === "number" ? (
                <CountUp
                  to={card.value}
                  duration={1000}
                  delay={350}
                  style={s.statValue}
                />
              ) : (
                <Text style={s.statValue}>{card.value}</Text>
              )}
              <Text style={s.statLabel}>{card.label}</Text>
            </View>
          ))}
        </View>

        {/* Activity heatmap */}
        <View
          style={[s.card, s.heatCard]}
          accessible
          accessibilityLabel={`Last ${stats.heatmapWeeks} weeks: practiced on ${plural(activeDays, "day")}`}
        >
          <Text style={s.cardTitle}>
            Last {stats.heatmapWeeks} weeks
          </Text>
          <View style={s.heatmap}>
            {Array.from({ length: stats.heatmapWeeks }, (_, w) => (
              <View key={w} style={s.heatCol}>
                {Array.from({ length: 7 }, (_, d) => {
                  const idx = w * 7 + d;
                  return (
                    <View
                      key={d}
                      style={[
                        s.heatCell,
                        { backgroundColor: heatColor(t, stats.heatmap[idx] ?? 0) },
                      ]}
                    />
                  );
                })}
              </View>
            ))}
          </View>
        </View>

        {/* Per-matn progress */}
        {stats.inProgress.length > 0 ? (
          <>
            <Text style={s.sectionTitle} accessibilityRole="header">
              In progress
            </Text>
            <View style={s.matnList}>
              {stats.inProgress.map((p, i) => {
                const key = categoryKey(p.matn.category);
                const pct = Math.round(p.pct);
                return (
                  <Press
                    key={p.matn.id}
                    scale={0.98}
                    onPress={() =>
                      router.push({
                        pathname: "/matn/[id]",
                        params: { id: p.matn.id },
                      })
                    }
                    accessibilityLabel={`${p.matn.title}, ${p.linesDone} of ${p.matn.totalLines} lines, ${pct}%`}
                  >
                    <View style={s.matnRow}>
                      <Ring
                        size={44}
                        stroke={4}
                        pct={p.pct}
                        color={t.c.category[key]}
                        delay={400 + i * 120}
                      >
                        <Text
                          style={[
                            s.matnRingLetter,
                            { color: t.c.categoryText[key] },
                          ]}
                          maxFontSizeMultiplier={scaleCap.control}
                        >
                          {p.matn.titleAr.charAt(0)}
                        </Text>
                      </Ring>
                      <View style={s.matnBody}>
                        <Text style={s.matnTitle} numberOfLines={1}>
                          {p.matn.title}
                        </Text>
                        <Text style={s.matnSub} numberOfLines={1}>
                          {p.linesDone} of {p.matn.totalLines} lines
                        </Text>
                      </View>
                      <Text
                        style={[s.matnPct, { color: t.c.categoryText[key] }]}
                        maxFontSizeMultiplier={scaleCap.control}
                      >
                        {pct}%
                      </Text>
                    </View>
                  </Press>
                );
              })}
            </View>
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: {
    flex: 1,
    backgroundColor: t.c.bg,
    direction: "ltr",
  },
  header: {
    paddingHorizontal: t.space.gutter,
    paddingTop: t.space.xxs,
    paddingBottom: t.space.md,
  },
  title: {
    ...t.type.largeTitle,
    color: t.c.label,
  },
  card: {
    padding: t.space.lg,
    borderRadius: t.radius.lg,
    backgroundColor: t.c.surface,
    ...t.shadow.card,
  },
  heatCard: { marginTop: t.space.sm },
  cardTitle: {
    ...t.type.subhead,
    fontFamily: fonts.uiBold,
    color: t.c.label,
    marginBottom: t.space.sm,
  },
  paceCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: t.space.md,
    paddingVertical: t.space.md,
    paddingHorizontal: t.space.md,
    marginBottom: t.space.sm,
    borderRadius: t.radius.lg,
    backgroundColor: t.c.surface,
    ...t.shadow.card,
  },
  pacePct: {
    ...t.type.caption,
    fontFamily: fonts.uiBold,
    color: t.c.accentText,
    fontVariant: ["tabular-nums"],
  },
  paceBody: {
    flex: 1,
    minWidth: 0,
  },
  paceTitle: {
    ...t.type.subhead,
    fontFamily: fonts.uiBold,
    color: t.c.label,
  },
  paceSub: {
    ...t.type.footnote,
    color: t.c.labelSecondary,
  },
  streakRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: t.space.md,
    marginBottom: t.space.md,
  },
  flameTile: {
    width: 52,
    height: 52,
    borderRadius: t.radius.md,
    backgroundColor: t.c.streakFill,
    alignItems: "center",
    justifyContent: "center",
  },
  streakBig: {
    ...t.type.title2,
    color: t.c.label,
  },
  streakSub: {
    ...t.type.footnote,
    color: t.c.labelSecondary,
  },
  statRow: {
    flexDirection: "row",
    gap: t.space.xs,
    marginTop: t.space.sm,
  },
  // Shared spec with the Results screen: value title2, label caption.
  statCard: {
    flex: 1,
    paddingVertical: t.space.sm,
    paddingHorizontal: t.space.xs,
    borderRadius: t.radius.lg,
    backgroundColor: t.c.surface,
    alignItems: "center",
    ...t.shadow.card,
  },
  statValue: {
    ...t.type.title2,
    color: t.c.label,
    fontVariant: ["tabular-nums"],
  },
  statLabel: {
    ...t.type.caption,
    color: t.c.labelSecondary,
    marginTop: t.space.xxs,
    textAlign: "center",
  },
  heatmap: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: t.space.xxs,
  },
  heatCol: {
    gap: t.space.xxs,
    flex: 1,
  },
  heatCell: {
    aspectRatio: 1,
    borderRadius: t.radius.xs,
  },
  sectionTitle: {
    ...t.type.footnote,
    fontFamily: fonts.uiSemiBold,
    color: t.c.labelSecondary,
    marginTop: t.space.lg,
    marginBottom: t.space.xs,
  },
  matnList: { gap: t.space.xs },
  matnRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: t.space.sm,
    minHeight: t.size.row,
    paddingVertical: t.space.sm,
    paddingHorizontal: t.space.md,
    borderRadius: t.radius.lg,
    backgroundColor: t.c.surface,
    ...t.shadow.card,
  },
  matnRingLetter: {
    ...t.arabic.row,
    fontFamily: fonts.arabic,
    includeFontPadding: false,
  },
  matnBody: { flex: 1, minWidth: 0 },
  matnTitle: {
    ...t.type.subhead,
    fontFamily: fonts.uiBold,
    color: t.c.label,
  },
  matnSub: {
    ...t.type.footnote,
    color: t.c.labelSecondary,
  },
  matnPct: {
    ...t.type.footnote,
    fontFamily: fonts.uiBold,
    fontVariant: ["tabular-nums"],
  },
}));
