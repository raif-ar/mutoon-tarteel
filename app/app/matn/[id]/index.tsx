import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { Ring } from "../../../src/components/ui/Ring";
import { getMatn, getSectionRanges } from "../../../src/lib/content/loader";
import { toMatnListItem } from "../../../src/lib/content/matnMeta";
import { reciteParams } from "../../../src/lib/recite/session";
import { loadMatnCoverage, type MatnCoverage } from "../../../src/lib/stats/progressStats";
import { haptic } from "../../../src/theme/haptics";
import { makeStyles, useTheme } from "../../../src/theme/theme";
import { scaleCap } from "../../../src/theme/tokens";
import { ArabicLine, Button, Hero, ListRow, ListSection, Symbol } from "../../../src/ui";
import { detailOptions } from "../../../src/ui/stackOptions";

/** One matn: how far it is recited, the two ways in, and its sections. */
export default function MatnScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const t = useTheme();
  const s = useStyles();
  const matn = getMatn(id);
  const item = useMemo(() => toMatnListItem(matn), [matn]);
  const sections = useMemo(() => getSectionRanges(matn), [matn]);

  // Null only until the first load: coming back from a session keeps the old
  // numbers on screen until the new ones arrive.
  const [coverage, setCoverage] = useState<MatnCoverage | null>(null);

  useFocusEffect(
    useCallback(() => {
      let live = true;
      loadMatnCoverage(id)
        .then((next) => live && setCoverage(next))
        // Without progress the page still lists the sections and opens them.
        .catch(() => {});
      return () => {
        live = false;
      };
    }, [id]),
  );

  const total = item.totalLines;
  const lastLine = Math.max(0, total - 1);
  const done = coverage?.linesDone ?? 0;
  const nextLine = coverage?.nextLine ?? 0;
  const fraction = total > 0 ? Math.min(1, done / total) : 0;
  const pct = Math.round(fraction * 100);
  const key = item.category.toLowerCase() as keyof typeof t.c.category;
  // "Continue" only makes sense between the first recited line and the last.
  const midway = done > 0 && nextLine < total;

  const startReciting = () => {
    haptic.tap();
    // A finished matn starts over from its first line.
    const from = nextLine >= total ? 0 : nextLine;
    router.push({ pathname: "/matn/[id]/recite", params: { ...reciteParams(id, from, lastLine) } });
  };

  // The whole matn: start at any line and the engine finds where you are.
  const reciteAnywhere = () => {
    haptic.tap();
    router.push({
      pathname: "/matn/[id]/recite",
      params: { ...reciteParams(id, 0, lastLine), anywhere: "1" },
    });
  };

  const listen = () => {
    const line = Math.min(nextLine, lastLine);
    const section = sections.find((x) => line >= x.from && line <= x.to);
    if (!section) return;
    router.push({
      pathname: "/matn/[id]/listen",
      params: { id, start: String(section.from), end: String(section.to) },
    });
  };

  return (
    <>
      <Stack.Screen options={detailOptions(item.title)} />
      <ScrollView style={s.root} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={s.content}>
        <Hero>
          <Text style={s.kicker}>
            {item.category} · {item.author}
          </Text>
          <ArabicLine size="display" onHero>
            {item.titleAr}
          </ArabicLine>
          <Text style={s.title} accessibilityRole="header">
            {item.title}
          </Text>

          {/* Until progress has loaded the rule holds its place out of sight,
              so the page never shows a zero that is not true. */}
          <View
            style={[s.progress, !coverage && s.pending]}
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel="Lines recited"
            accessibilityValue={{ min: 0, max: 100, now: pct, text: `${done} of ${total} lines, ${pct}%` }}
            accessibilityElementsHidden={!coverage}
            importantForAccessibility={coverage ? "auto" : "no-hide-descendants"}
          >
            <View style={s.track}>
              <View style={[s.fill, { width: `${fraction * 100}%` }]} />
            </View>
            <Text style={s.progressText}>
              {done} of {total} lines · {pct}%
            </Text>
          </View>

          <View style={s.actions}>
            <Button
              variant="hero"
              icon="mic.fill"
              title="Recite from anywhere"
              onPress={reciteAnywhere}
              disabled={total === 0}
              accessibilityLabel="Recite from anywhere. Start at any line; Mutoon finds your place."
            />
            <View style={s.actionRow}>
              <Button
                variant="heroTinted"
                size="medium"
                icon="arrow.right"
                title={midway ? `Line ${nextLine + 1}` : "Line 1"}
                accessibilityLabel={midway ? `Continue from line ${nextLine + 1}` : "Start from line 1"}
                onPress={startReciting}
                disabled={total === 0 || !coverage}
                style={s.half}
              />
              <Button
                variant="heroTinted"
                size="medium"
                icon="headphones"
                title="Listen"
                onPress={listen}
                disabled={total === 0 || !coverage}
                style={s.half}
              />
            </View>
          </View>
        </Hero>

        {sections.length > 0 ? (
          <ListSection header="Sections" style={s.sectionGap}>
            {sections.map((section, i) => {
              const count = section.to - section.from + 1;
              const sectionDone = coverage?.sections[i]?.done;
              const partial = sectionDone != null && sectionDone > 0 && sectionDone < count;
              const complete = sectionDone != null && sectionDone >= count;
              const subtitle = `Lines ${section.from + 1}–${section.to + 1}${
                partial ? ` · ${sectionDone} of ${count} done` : ""
              }`;
              return (
                <ListRow
                  key={section.id}
                  rtl
                  title={section.title_ar}
                  subtitle={subtitle}
                  accessibilityLabel={`${section.title_ar}, ${subtitle}${complete ? ", done" : ""}`}
                  onPress={() =>
                    router.push({
                      pathname: "/matn/[id]/section",
                      params: { id, sec: String(i) },
                    })
                  }
                  leading={
                    <View style={s.state}>
                      {sectionDone == null ? null : complete ? (
                        <Symbol name="checkmark.circle.fill" size={28} color={t.c.accent} />
                      ) : partial ? (
                        <Ring
                          size={30}
                          stroke={3}
                          pct={(sectionDone / count) * 100}
                          color={t.c.category[key]}
                          track={t.c.fill}
                        >
                          <Text
                            style={[s.count, { color: t.c.categoryText[key] }]}
                            maxFontSizeMultiplier={scaleCap.control}
                          >
                            {sectionDone}
                          </Text>
                        </Ring>
                      ) : (
                        <Symbol name="circle" size={28} color={t.c.icon} />
                      )}
                    </View>
                  }
                />
              );
            })}
          </ListSection>
        ) : null}
      </ScrollView>
    </>
  );
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1, backgroundColor: t.c.bg },
  content: { paddingTop: t.space.xs, paddingBottom: t.space.xxxl },
  kicker: { ...t.type.footnote, fontWeight: t.weight.semibold, color: t.c.gold },
  title: { ...t.type.title3, color: t.c.onHero, textAlign: "center" },
  pending: { opacity: 0 },
  progress: { gap: t.space.xs, marginTop: t.space.xs },
  // The thin gold rule a MatnCover carries along its foot, at hero width.
  track: {
    height: 3,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.15)",
    overflow: "hidden",
  },
  fill: { height: 3, backgroundColor: t.c.gold },
  progressText: {
    ...t.type.footnote,
    color: t.c.onHeroSecondary,
    textAlign: "center",
    fontVariant: ["tabular-nums"],
  },
  actions: { gap: t.space.xs, marginTop: t.space.xs },
  actionRow: { flexDirection: "row", gap: t.space.xs },
  half: { flex: 1 },
  sectionGap: { marginTop: t.space.xl },
  state: { width: 30, height: 30, alignItems: "center", justifyContent: "center" },
  count: { ...t.type.caption2, fontWeight: t.weight.semibold, fontVariant: ["tabular-nums"] },
}));
