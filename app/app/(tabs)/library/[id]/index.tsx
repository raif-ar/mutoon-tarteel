import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ArabicText } from "../../../src/components/ArabicText";
import { HeadsetIcon, MicIcon } from "../../../src/components/MutoonIcons";
import { SectionRow } from "../../../src/components/SectionRow";
import { SectionSheet } from "../../../src/components/SectionSheet";
import { Cta } from "../../../src/components/ui/Cta";
import { ScreenHeader } from "../../../src/components/ui/ScreenHeader";
import {
  getMatn,
  getSectionRanges,
  type SectionRange,
} from "../../../src/lib/content/loader";
import { toMatnListItem } from "../../../src/lib/content/matnMeta";
import { reciteParams } from "../../../src/lib/recite/session";
import {
  loadMatnCoverage,
  type MatnCoverage,
} from "../../../src/lib/stats/progressStats";
import { fonts } from "../../../src/theme/fonts";
import { makeStyles, useTheme } from "../../../src/theme/theme";

export default function MatnScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const t = useTheme();
  const s = useStyles();
  const matn = getMatn(id);
  const matnItem = useMemo(() => toMatnListItem(matn), [matn]);
  const sections = useMemo(() => getSectionRanges(matn), [matn]);

  // Which lines have been recited. Null only until the first load: coming back
  // from a session keeps the old numbers on screen until the new ones arrive.
  const [coverage, setCoverage] = useState<MatnCoverage | null>(null);
  const [openSection, setOpenSection] = useState<SectionRange | null>(null);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      loadMatnCoverage(id)
        .then((next) => {
          if (!cancelled) setCoverage(next);
        })
        // Without progress the page still lists the sections and opens them.
        .catch(() => {});
      return () => {
        cancelled = true;
      };
    }, [id])
  );

  const total = matnItem.totalLines;
  const lastLine = Math.max(0, total - 1);
  const done = coverage?.linesDone ?? 0;
  const nextLine = coverage?.nextLine ?? 0;
  const fraction = total > 0 ? Math.min(1, done / total) : 0;
  const pct = Math.round(fraction * 100);
  const categoryKey = matnItem.category.toLowerCase() as keyof typeof t.c.category;
  // "Continue" only makes sense between the first recited line and the last.
  const midway = done > 0 && nextLine < total;

  const continueReciting = () => {
    // A finished matn starts over from its first line.
    const from = nextLine >= total ? 0 : nextLine;
    router.push({
      pathname: "/matn/[id]/recite",
      // Spread into a plain object: route params need an index signature,
      // which the helper's interface type does not have.
      params: { ...reciteParams(id, from, lastLine) },
    });
  };

  const listen = () => {
    const line = Math.min(nextLine, lastLine);
    const section = sections.find((s) => line >= s.from && line <= s.to);
    if (!section) return;
    router.push({
      pathname: "/matn/[id]/listen",
      params: {
        id,
        start: String(section.from),
        end: String(section.to),
      },
    });
  };

  return (
    <View style={[s.root, { paddingTop: insets.top }]}>
      <ScreenHeader />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + t.space.xl }}
      >
        <View style={s.top}>
          <ArabicText size="title" inline style={s.titleAr}>
            {matnItem.titleAr}
          </ArabicText>
          <Text style={s.title} accessibilityRole="header">
            {matnItem.title}
          </Text>
          <Text style={s.by}>
            {matnItem.author} · {matnItem.category}
          </Text>
        </View>

        {/* Progress and the two actions depend on what has been recited. Until
            that has loaded they hold their place but stay out of sight, so
            the page never shows a zero that is not true. */}
        <View
          style={coverage ? undefined : s.pending}
          pointerEvents={coverage ? "auto" : "none"}
          accessibilityElementsHidden={!coverage}
          importantForAccessibility={coverage ? "auto" : "no-hide-descendants"}
        >
          <View style={s.progress}>
            <View style={s.progressRow}>
              <Text style={s.progressText}>
                <Text style={s.progressNum}>{done}</Text> of {total} lines
                recited
              </Text>
              <Text style={s.progressText}>{pct}%</Text>
            </View>
            <View
              style={s.bar}
              accessible
              accessibilityRole="progressbar"
              accessibilityLabel="Lines recited"
              accessibilityValue={{ min: 0, max: 100, now: pct }}
            >
              <View
                style={[s.barFill, { width: `${fraction * 100}%` }]}
              />
            </View>
          </View>

          <View style={s.actions}>
            <Cta
              size="sm"
              style={s.actionMain}
              icon={<MicIcon size={t.size.iconSm} />}
              label={
                midway ? `Continue · line ${nextLine + 1}` : "Start reciting"
              }
              onPress={continueReciting}
              disabled={total === 0}
            />
            <Cta
              size="sm"
              variant="ghost"
              style={s.actionSide}
              icon={<HeadsetIcon size={t.size.iconSm} />}
              label="Listen"
              onPress={listen}
              disabled={total === 0}
            />
          </View>
        </View>

        {sections.length > 0 ? (
          <>
            <Text style={s.sectionsLabel} accessibilityRole="header">
              Sections
            </Text>
            <View style={s.list}>
              {sections.map((section, i) => (
                <SectionRow
                  key={section.id}
                  titleAr={section.title_ar}
                  from={section.from}
                  to={section.to}
                  done={coverage?.sections[i]?.done}
                  color={t.c.category[categoryKey]}
                  textColor={t.c.categoryText[categoryKey]}
                  onPress={() => setOpenSection(section)}
                />
              ))}
            </View>
          </>
        ) : null}
      </ScrollView>

      <SectionSheet
        matnId={id}
        section={openSection}
        onClose={() => setOpenSection(null)}
      />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: {
    flex: 1,
    backgroundColor: t.c.bg,
    direction: "ltr",
  },
  top: {
    alignItems: "center",
    paddingTop: t.space.xxs,
    paddingHorizontal: t.space.gutter,
  },
  titleAr: {
    textAlign: "center",
  },
  title: {
    ...t.type.headline,
    fontFamily: fonts.uiBold,
    color: t.c.label,
    textAlign: "center",
  },
  by: {
    ...t.type.footnote,
    color: t.c.labelSecondary,
    marginTop: t.space.xxs,
    textAlign: "center",
  },
  pending: { opacity: 0 },
  progress: {
    marginTop: t.space.md,
    marginHorizontal: t.space.gutter,
    paddingVertical: t.space.sm,
    paddingHorizontal: t.space.md,
    borderRadius: t.radius.lg,
    backgroundColor: t.c.surface,
    ...t.shadow.card,
  },
  progressRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: t.space.sm,
  },
  progressText: {
    ...t.type.footnote,
    fontFamily: fonts.uiSemiBold,
    color: t.c.labelSecondary,
    fontVariant: ["tabular-nums"],
  },
  progressNum: {
    fontFamily: fonts.uiBold,
    color: t.c.label,
  },
  bar: {
    height: 6,
    borderRadius: t.radius.full,
    marginTop: t.space.xs,
    backgroundColor: t.c.accentFill,
    overflow: "hidden",
  },
  barFill: {
    height: "100%",
    borderRadius: t.radius.full,
    backgroundColor: t.c.accent,
  },
  actions: {
    flexDirection: "row",
    gap: t.space.xs,
    paddingTop: t.space.sm,
    paddingHorizontal: t.space.gutter,
  },
  actionMain: { flex: 1.6 },
  actionSide: { flex: 1 },
  // Rule 10: footnote semibold, sentence case, 8pt above the group.
  sectionsLabel: {
    ...t.type.footnote,
    fontFamily: fonts.uiSemiBold,
    color: t.c.labelSecondary,
    marginTop: t.space.xl,
    marginHorizontal: t.space.xl,
    marginBottom: t.space.xs,
  },
  list: {
    gap: t.space.xs,
    paddingHorizontal: t.space.gutter,
  },
}));
