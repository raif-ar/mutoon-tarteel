import { Stack, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { Ring } from "../../../src/components/ui/Ring";
import { getMatn, getSectionRanges, listMatns } from "../../../src/lib/content/loader";
import { toMatnListItem, type MatnListItem } from "../../../src/lib/content/matnMeta";
import {
  getBestStreak,
  getMatnProgressMap,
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
import { Button, ListRow, ListSection, Symbol } from "../../../src/ui";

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
      params: { ...reciteParams(next.matn.id, startLine, next.matn.totalLines - 1) },
    });
  };

  const listenFirst = () => {
    if (!next) return;
    const section = getSectionRanges(getMatn(next.matn.id)).find((r) => startLine >= r.from && startLine <= r.to);
    if (!section) return;
    router.push({
      pathname: "/library/[id]/listen",
      params: { id: next.matn.id, start: String(section.from), end: String(section.to) },
    });
  };

  const minutesLeft = pace ? Math.max(0, pace.goalMin - pace.minutesToday) : 0;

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
              <Symbol name="gearshape" size={22} color={t.c.accent} />
            </Pressable>
          ),
        }}
      />
      <ScrollView style={s.root} contentInsetAdjustmentBehavior="automatic">
        {next ? (
          <View style={s.block}>
            <View style={s.blockHead}>
              <View style={s.blockText}>
                <Text style={s.blockTitle} numberOfLines={2}>
                  {next.matn.title}
                </Text>
                <Text style={s.blockSub} numberOfLines={2}>
                  {`Line ${startLine + 1} of ${next.matn.totalLines} · ${next.matn.author}`}
                </Text>
              </View>
              <Ring size={44} stroke={5} pct={pct} accessibilityLabel={`${next.matn.title} progress`} />
            </View>
            <Button
              title={started ? "Continue reciting" : "Start reciting"}
              icon="mic.fill"
              onPress={continueReciting}
              accessibilityLabel={`${started ? "Continue" : "Start"} reciting ${next.matn.title} from line ${startLine + 1}`}
            />
            <Button title="Listen first" variant="tinted" size="medium" onPress={listenFirst} />
          </View>
        ) : null}

        {pace || streak ? (
          <ListSection header="Today's pace">
            {pace ? (
              <ListRow
                title={`${pace.minutesToday} of ${pace.goalMin} min`}
                subtitle={minutesLeft > 0 ? `${minutesLeft} min to go` : "Pace reached"}
                leading={<Ring size={30} stroke={4} pct={pace.fraction * 100} />}
                accessibilityLabel={`${pace.minutesToday} of ${pace.goalMin} minutes today, ${
                  minutesLeft > 0 ? `${minutesLeft} minutes to go` : "pace reached"
                }`}
              />
            ) : null}
            {streak ? (
              <ListRow
                title={`${streak.days}-day streak`}
                subtitle={`Best ${streak.best}`}
                icon="flame.fill"
                iconColor={t.c.streak}
                accessibilityLabel={`${streak.days}-day streak, best ${streak.best}`}
              />
            ) : null}
          </ListSection>
        ) : null}

        {review ? (
          <ListSection header="Review">
            <ListRow
              title={`${plural(review.words, "word")} to review`}
              subtitle={`${plural(review.lines, "line")} · ${review.matnTitle}`}
              icon="arrow.uturn.backward"
              iconColor={t.c.danger}
              onPress={() => router.push("/today/review")}
            />
          </ListSection>
        ) : null}
      </ScrollView>
    </>
  );
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1, backgroundColor: t.c.bg },
  gear: {
    width: t.size.iconButton,
    height: t.size.iconButton,
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: { opacity: 0.6 },
  // Styled exactly like a ListSection group.
  block: {
    backgroundColor: t.c.surface,
    borderRadius: t.radius.lg,
    marginHorizontal: t.space.md,
    marginBottom: t.space.xl,
    padding: t.space.md,
    gap: t.space.sm,
  },
  blockHead: { flexDirection: "row", alignItems: "center", gap: t.space.sm, marginBottom: t.space.xxs },
  blockText: { flex: 1, minWidth: 0 },
  blockTitle: { ...t.type.title3, color: t.c.label },
  blockSub: { ...t.type.subhead, color: t.c.labelSecondary, marginTop: 2 },
}));
