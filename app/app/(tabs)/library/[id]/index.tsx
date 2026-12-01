import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { Ring } from "../../../../src/components/ui/Ring";
import { getMatn, getSectionRanges } from "../../../../src/lib/content/loader";
import { toMatnListItem } from "../../../../src/lib/content/matnMeta";
import { reciteParams } from "../../../../src/lib/recite/session";
import { loadMatnCoverage, type MatnCoverage } from "../../../../src/lib/stats/progressStats";
import { haptic } from "../../../../src/theme/haptics";
import { makeStyles, useTheme } from "../../../../src/theme/theme";
import { scaleCap } from "../../../../src/theme/tokens";
import { Button, ListRow, ListSection, Symbol } from "../../../../src/ui";
import { detailOptions } from "../../../../src/ui/stackOptions";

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

  const listen = () => {
    const line = Math.min(nextLine, lastLine);
    const section = sections.find((x) => line >= x.from && line <= x.to);
    if (!section) return;
    router.push({
      pathname: "/library/[id]/listen",
      params: { id, start: String(section.from), end: String(section.to) },
    });
  };

  return (
    <>
      <Stack.Screen options={detailOptions(item.title)} />
      <ScrollView style={s.root} contentInsetAdjustmentBehavior="automatic">
        <View style={s.top}>
          <Text style={s.titleAr} accessibilityRole="header">
            {item.titleAr}
          </Text>
          <Text style={s.by}>
            {item.author} · {item.category}
          </Text>

          {/* Until progress has loaded the bar holds its place out of sight,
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
              <View style={[s.fill, { width: `${fraction * 100}%`, backgroundColor: t.c.category[key] }]} />
            </View>
            <View style={s.progressRow}>
              <Text style={s.progressText}>
                {done} of {total} lines recited
              </Text>
              <Text style={s.progressText}>{pct}%</Text>
            </View>
          </View>
        </View>

        <View style={s.actions}>
          <Button
            variant="filled"
            size="large"
            icon="mic.fill"
            title={midway ? `Continue · line ${nextLine + 1}` : "Start reciting"}
            onPress={startReciting}
            disabled={total === 0 || !coverage}
            style={s.actionMain}
          />
          <Button
            variant="tinted"
            size="large"
            icon="headphones"
            title="Listen"
            onPress={listen}
            disabled={total === 0 || !coverage}
            style={s.actionSide}
          />
        </View>

        {sections.length > 0 ? (
          <ListSection header="Sections">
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
                      pathname: "/library/[id]/section",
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
  top: {
    backgroundColor: t.c.surface,
    borderRadius: t.radius.lg,
    margin: t.space.md,
    padding: t.space.md,
    alignItems: "center",
  },
  titleAr: {
    ...t.arabic.display,
    color: t.c.label,
    textAlign: "center",
    writingDirection: "rtl",
  },
  by: { ...t.type.subhead, color: t.c.labelSecondary, textAlign: "center" },
  pending: { opacity: 0 },
  progress: { alignSelf: "stretch", marginTop: t.space.md },
  track: {
    height: 6,
    borderRadius: t.radius.full,
    backgroundColor: t.c.fill,
    overflow: "hidden",
  },
  fill: { height: "100%", borderRadius: t.radius.full },
  progressRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: t.space.sm,
    marginTop: t.space.xs,
  },
  progressText: {
    ...t.type.footnote,
    color: t.c.labelSecondary,
    fontVariant: ["tabular-nums"],
  },
  actions: {
    flexDirection: "row",
    gap: t.space.xs,
    marginHorizontal: t.space.md,
    marginBottom: t.space.xl,
  },
  actionMain: { flex: 1.6 },
  actionSide: { flex: 1 },
  state: { width: 30, height: 30, alignItems: "center", justifyContent: "center" },
  count: { ...t.type.caption2, fontWeight: t.weight.semibold, fontVariant: ["tabular-nums"] },
}));
