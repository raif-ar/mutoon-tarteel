import { Stack, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { flattenLines, getMatn, getSectionRanges, listMatns } from "../../../src/lib/content/loader";
import { toMatnListItem, type MatnListItem } from "../../../src/lib/content/matnMeta";
import {
  getBestStreak,
  getMatnProgressMap,
  getDailyActivity,
  getPracticeStreak,
  listRecentSessions,
  listSlips,
  type SlipRow,
} from "../../../src/lib/db/database";
import { liveSlips } from "../../../src/lib/recite/reviewSlips";
import { reciteParams } from "../../../src/lib/recite/session";
import {
  loadDailyPace,
  loadMatnCoverage,
  type DailyPace,
  type MatnCoverage,
} from "../../../src/lib/stats/progressStats";
import { haptic } from "../../../src/theme/haptics";
import { makeStyles, useTheme } from "../../../src/theme/theme";
import {
  ArabicLine,
  Button,
  Hero,
  ListRow,
  ListSection,
  MatnCover,
  Rings,
  Symbol,
} from "../../../src/ui";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** What to do now: the next line to recite, today's pace, the streak and words to review. */
export default function TodayScreen() {
  const router = useRouter();
  const t = useTheme();
  const s = useStyles();
  const matns = useMemo(() => listMatns().map(toMatnListItem), []);
  const [pace, setPace] = useState<DailyPace | null>(null);
  const [streak, setStreak] = useState<{ days: number; best: number } | null>(null);
  const [slips, setSlips] = useState<SlipRow[]>([]);
  const [week, setWeek] = useState<number[]>([]);
  const [progress, setProgress] = useState<Record<string, number>>({});
  // The matn Up next continues, with its coverage; set together so the block
  // never shows one matn with another's progress.
  const [next, setNext] = useState<{ matn: MatnListItem; coverage: MatnCoverage } | null>(null);

  useFocusEffect(
    useCallback(() => {
      // A load that finishes after the screen lost focus is dropped.
      let live = true;
      void loadDailyPace().then((p) => live && setPace(p));
      void Promise.all([getPracticeStreak(), getBestStreak()]).then(
        ([days, best]) => live && setStreak({ days, best }),
      );
      void listSlips().then((rows) => live && setSlips(rows));
      void getDailyActivity(7).then((d) => live && setWeek(d));
      void getMatnProgressMap().then((m) => live && setProgress(m));
      void Promise.all([listRecentSessions(1), getMatnProgressMap()])
        .then(async ([rows, progress]) => {
          // The last session's matn (it may no longer be bundled), else the
          // most progressed, else the first.
          const last = matns.find((m) => m.id === rows[0]?.matn_id);
          const most = [...matns]
            .filter((m) => (progress[m.id] ?? 0) > 0)
            .sort((a, b) => (progress[b.id] ?? 0) / b.totalLines - (progress[a.id] ?? 0) / a.totalLines)[0];
          const matn = last ?? most ?? matns[0];
          if (!matn) return null;
          return { matn, coverage: await loadMatnCoverage(matn.id) };
        })
        .then((n) => live && n && setNext(n));
      return () => {
        live = false;
      };
    }, [matns]),
  );

  // Words still to review across every matn; the newest slip names the matn.
  const review = useMemo(() => {
    const known = liveSlips(slips).map((l) => l.slip);
    const first = known[0];
    if (!first) return null;
    return {
      words: known.length,
      lines: new Set(known.map((k) => `${k.matn_id}:${k.line_id}`)).size,
      matnTitle: matns.find((m) => m.id === first.matn_id)?.title ?? "",
    };
  }, [slips, matns]);

  // Resume at the first line not yet recited; start over once the matn is
  // complete. The session runs to the end of the matn.
  const startLine = next ? (next.coverage.nextLine >= next.matn.totalLines ? 0 : next.coverage.nextLine) : 0;
  const started = (next?.coverage.linesDone ?? 0) > 0;
  const pct = next && next.matn.totalLines ? (next.coverage.linesDone / next.matn.totalLines) * 100 : 0;

  const continueReciting = () => {
    if (!next) return;
    haptic.tap();
    router.push({
      pathname: "/matn/[id]/recite",
      // The whole matn, from wherever the reciter begins: the engine finds the
      // place, so a session never has to start at the suggested line.
      params: { ...reciteParams(next.matn.id, 0, next.matn.totalLines - 1), anywhere: "1" },
    });
  };

  const listenFirst = () => {
    if (!next) return;
    const section = getSectionRanges(getMatn(next.matn.id)).find((r) => startLine >= r.from && startLine <= r.to);
    if (!section) return;
    router.push({
      pathname: "/matn/[id]/listen",
      params: { id: next.matn.id, start: String(section.from), end: String(section.to) },
    });
  };

  const minutesLeft = pace ? Math.max(0, pace.goalMin - pace.minutesToday) : 0;
  const daysThisWeek = week.filter((d) => d > 0).length;

  // The line you are about to learn, shown in full on the Hero.
  const portion = useMemo(() => {
    if (!next) return null;
    const doc = getMatn(next.matn.id);
    const lines = flattenLines(doc);
    const ref = lines[startLine];
    const section = getSectionRanges(doc).find((r) => startLine >= r.from && startLine <= r.to);
    return ref ? { text: ref.line.text_ar, section: section?.title_ar ?? "" } : null;
  }, [next, startLine]);

  const greeting = (() => {
    const h = new Date().getHours();
    return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
  })();

  return (
    <>
      <Stack.Screen
        options={{
          title: "Today",
          headerRight: () => (
            <Pressable
              onPress={() => router.push("/settings")}
              style={({ pressed }) => [s.gear, pressed && s.pressed]}
              accessibilityRole="button"
              accessibilityLabel="Settings"
              hitSlop={4}
            >
              <Symbol name="gearshape" size={22} color={t.c.accentText} />
            </Pressable>
          ),
        }}
      />
      <ScrollView style={s.root} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={s.content}>
        <Text style={s.greeting}>{greeting}</Text>

        {next && portion ? (
          <Hero>
            <Text style={s.kicker}>
              {started ? "Your next line" : "Begin here"} · {next.matn.title}
            </Text>
            <ArabicLine size="hero" onHero>
              {portion.text}
            </ArabicLine>
            <Text style={s.heroMeta}>
              Line {startLine + 1} of {next.matn.totalLines}
              {portion.section ? ` · ${portion.section}` : ""}
            </Text>
            <View style={s.heroActions}>
              <Button
                title={started ? "Continue reciting" : "Start reciting"}
                icon="mic.fill"
                variant="hero"
                onPress={continueReciting}
              />
              <Button title="Listen first" icon="headphones" variant="heroTinted" onPress={listenFirst} />
            </View>
          </Hero>
        ) : null}

        <ListSection header="At a glance" style={s.sectionGap}>
          <View style={s.ringsRow}>
            <Rings
              rings={[
                {
                  value: pace?.fraction ?? 0,
                  color: t.c.accent,
                  textColor: t.c.accentText,
                  label: "Pace",
                  detail: pace ? `${pace.minutesToday} of ${pace.goalMin} min` : "–",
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
          {streak ? (
            <ListRow
              title={plural(streak.days, "day") + " in a row"}
              subtitle={minutesLeft > 0 ? `${minutesLeft} min to keep it going today` : "Today's pace reached"}
              icon="flame.fill"
              iconColor={t.c.streak}
              value={streak.best > streak.days ? `Best ${streak.best}` : undefined}
            />
          ) : null}
        </ListSection>

        {review ? (
          <ListSection header="To review">
            <ListRow
              title={plural(review.words, "word") + " to polish"}
              subtitle={`${plural(review.lines, "line")} · ${review.matnTitle}`}
              icon="arrow.uturn.backward"
              iconColor={t.c.danger}
              onPress={() => router.push("/review")}
            />
          </ListSection>
        ) : null}

        <Text style={s.shelfTitle}>Your mutoon</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.shelf}>
          {matns.map((m) => (
            <View key={m.id} style={s.shelfItem}>
              <MatnCover
                titleAr={m.titleAr}
                title={m.title}
                kind={m.category.toLowerCase() as "tajweed" | "aqeedah" | "hadith"}
                progress={m.totalLines ? Math.min(1, (progress[m.id] ?? 0) / m.totalLines) : 0}
                onPress={() => router.push({ pathname: "/matn/[id]", params: { id: m.id } })}
              />
            </View>
          ))}
        </ScrollView>
      </ScrollView>
    </>
  );
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1, backgroundColor: t.c.bg },
  content: { paddingBottom: t.space.xxxl * 2 },
  greeting: {
    ...t.type.subhead,
    color: t.c.labelSecondary,
    marginHorizontal: t.space.lg,
    marginBottom: t.space.sm,
  },
  gear: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  pressed: { opacity: 0.5 },
  kicker: { ...t.type.footnote, fontWeight: t.weight.semibold, color: t.c.gold },
  heroMeta: { ...t.type.footnote, color: t.c.onHeroSecondary, textAlign: "center" },
  heroActions: { gap: t.space.xs, marginTop: t.space.xs },
  sectionGap: { marginTop: t.space.xl },
  ringsRow: { padding: t.space.md },
  shelfTitle: {
    ...t.type.title3,
    color: t.c.label,
    marginHorizontal: t.space.lg,
    marginBottom: t.space.sm,
  },
  shelf: { paddingHorizontal: t.space.md, gap: t.space.sm },
  shelfItem: { width: 132 },
}));
