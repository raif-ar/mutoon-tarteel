import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import {
  ScrollView,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  ChevronRightIcon,
  FlameIcon,
  MicIcon,
  SearchIcon,
  SettingsIcon,
} from "../../src/components/MutoonIcons";
import { BrandLockup } from "../../src/components/brand/BrandLockup";
import { MatnCard } from "../../src/components/MatnCard";
import { PaceRing } from "../../src/components/ui/PaceRing";
import { Press } from "../../src/components/ui/Press";
import { Ring } from "../../src/components/ui/Ring";
import { SlipTile } from "../../src/components/ui/SlipTile";
import { listMatns } from "../../src/lib/content/loader";
import {
  MATN_CATEGORIES,
  toMatnListItem,
  type MatnCategory,
  type MatnListItem,
} from "../../src/lib/content/matnMeta";
import {
  getMatnProgressMap,
  getPracticeStreak,
  listRecentSessions,
  listSlips,
  type SlipRow,
} from "../../src/lib/db/database";
import { liveSlips } from "../../src/lib/recite/reviewSlips";
import { reciteParams } from "../../src/lib/recite/session";
import {
  loadDailyPace,
  loadMatnCoverage,
  type DailyPace,
  type MatnCoverage,
} from "../../src/lib/stats/progressStats";
import { fonts } from "../../src/theme/fonts";
import { haptic } from "../../src/theme/haptics";
import { makeStyles, useTheme } from "../../src/theme/theme";
import { alpha, scaleCap } from "../../src/theme/tokens";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export default function LibraryScreen() {
  const router = useRouter();
  const t = useTheme();
  const s = useStyles();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const matns = useMemo(() => listMatns().map(toMatnListItem), []);
  const [activeCategory, setActiveCategory] = useState<MatnCategory | "All">(
    "All"
  );
  const [query, setQuery] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const [progressMap, setProgressMap] = useState<Record<string, number>>({});
  const [streak, setStreak] = useState(0);
  const [pace, setPace] = useState<DailyPace | null>(null);
  const [slips, setSlips] = useState<SlipRow[]>([]);
  // The matn the hero continues, with its recited lines; set together so the
  // hero never shows one matn with another's progress.
  const [hero, setHero] = useState<{
    matnId: string;
    coverage: MatnCoverage;
  } | null>(null);

  useFocusEffect(
    useCallback(() => {
      // A load that finishes after the screen lost focus is dropped.
      let active = true;
      void getMatnProgressMap().then((map) => {
        if (active) setProgressMap(map);
      });
      void getPracticeStreak().then((days) => {
        if (active) setStreak(days);
      });
      void loadDailyPace().then((next) => {
        if (active) setPace(next);
      });
      void listSlips().then((rows) => {
        if (active) setSlips(rows);
      });
      void listRecentSessions(1)
        .then(async (rows) => {
          const last = rows[0]?.matn_id;
          // The last session may belong to a matn that is no longer bundled.
          const matnId = matns.some((m) => m.id === last)
            ? last
            : matns[0]?.id;
          if (!matnId) return null;
          return { matnId, coverage: await loadMatnCoverage(matnId) };
        })
        .then((next) => {
          if (active && next) setHero(next);
        });
      return () => {
        active = false;
      };
    }, [matns])
  );

  const filtered = useMemo(() => {
    let list = matns;
    if (activeCategory !== "All") {
      list = list.filter((m) => m.category === activeCategory);
    }
    const q = query.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (m) =>
          m.title.toLowerCase().includes(q) ||
          m.titleAr.includes(query.trim()) ||
          m.author.toLowerCase().includes(q)
      );
    }
    return list;
  }, [matns, activeCategory, query]);

  const continueMatn: MatnListItem | undefined =
    matns.find((m) => m.id === hero?.matnId) ?? matns[0];
  const coverage =
    hero != null && continueMatn != null && hero.matnId === continueMatn.id
      ? hero.coverage
      : null;
  // Lines recited at least once. Until the first load lands, the library
  // count stands in for it.
  const continueLines = !continueMatn
    ? 0
    : coverage
      ? coverage.linesDone
      : Math.min(progressMap[continueMatn.id] ?? 0, continueMatn.totalLines);
  const continueStarted = continueLines > 0 && continueMatn != null;
  // The line Continue starts from (lines can be recited out of order, so this
  // is a position, not the count).
  const heroLine =
    coverage && continueMatn
      ? Math.min(coverage.nextLine + 1, continueMatn.totalLines)
      : continueLines;
  const continuePct = continueMatn
    ? (continueLines / continueMatn.totalLines) * 100
    : 0;

  // Words still to review, across every matn. The newest slip names the card.
  const review = useMemo(() => {
    const titles = new Map(matns.map((m) => [m.id, m.title] as const));
    const known = liveSlips(slips).map((l) => l.slip);
    const first = known[0];
    if (!first) return null;
    return {
      word: first.expected_word,
      words: known.length,
      lines: new Set(known.map((k) => `${k.matn_id}:${k.line_id}`)).size,
      matnTitle: titles.get(first.matn_id) ?? "",
    };
  }, [slips, matns]);

  // Narrow phones cannot fit the full header on one row: the pace pill first
  // drops its unit, then its ring, and the lockup tightens.
  const showPaceUnit = width >= 380;
  const compactHeader = width < 345;

  const openMatn = (matnId: string) => {
    router.push({ pathname: "/matn/[id]", params: { id: matnId } });
  };

  const continueSession = async () => {
    if (!continueMatn) return;
    const { id, totalLines } = continueMatn;
    // The hero can be tapped before its first load lands.
    const { nextLine } = coverage ?? (await loadMatnCoverage(id));
    // Resume at the first line not yet recited; start over once the matn is
    // complete. The session runs to the end of the matn.
    const start = nextLine >= totalLines ? 0 : nextLine;
    router.push({
      pathname: "/matn/[id]/recite",
      params: { ...reciteParams(id, start, totalLines - 1) },
    });
  };


  const heroLabel = continueMatn
    ? continueStarted
      ? `Continue ${continueMatn.title}, line ${heroLine} of ${continueMatn.totalLines}`
      : `Start ${continueMatn.title}, ${continueMatn.totalLines} lines`
    : undefined;

  return (
    <View style={[s.root, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={[s.header, compactHeader && s.headerCompact]}>
        <View style={s.brand}>
          {/* The pills keep their size; the greeting gives way first. */}
          <Text
            style={s.greeting}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.8}
          >
            As-salamu alaykum
          </Text>
          <BrandLockup size={compactHeader ? 27 : 30} />
        </View>
        <View style={s.pills}>
          {pace ? (
            <Press
              onPress={() => router.navigate("/progress")}
              scale={0.96}
              style={s.pillTarget}
              accessibilityLabel={`Today's pace, ${pace.minutesToday} of ${pace.goalMin} minutes`}
            >
              <View style={s.pill}>
                {compactHeader ? null : (
                  <PaceRing fraction={pace.fraction} size={20} stroke={3} />
                )}
                <Text
                  style={s.pillCount}
                  numberOfLines={1}
                  maxFontSizeMultiplier={scaleCap.control}
                >
                  {pace.minutesToday}
                  <Text style={s.pillSmall}>
                    {` / ${pace.goalMin}${showPaceUnit ? " min" : ""}`}
                  </Text>
                </Text>
              </View>
            </Press>
          ) : null}
          <View
            style={s.pill}
            accessible
            accessibilityLabel={`${streak}-day streak`}
          >
            <FlameIcon size={t.size.iconSm} />
            <Text
              style={s.pillCount}
              numberOfLines={1}
              maxFontSizeMultiplier={scaleCap.control}
            >
              {streak}
            </Text>
          </View>
          <Press
            onPress={() => router.push("/settings")}
            scale={0.94}
            style={s.pillTarget}
            accessibilityLabel="Settings"
          >
            <View style={[s.pill, s.pillIcon]}>
              <SettingsIcon size={t.size.iconSm} color={t.c.labelSecondary} />
            </View>
          </Press>
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + 120 }}
        keyboardShouldPersistTaps="handled"
      >
        {/* Continue hero */}
        {continueMatn ? (
          <View style={s.heroWrap}>
            <Press
              onPress={() => void continueSession()}
              scale={0.98}
              accessibilityLabel={heroLabel}
            >
              <View style={s.hero}>
                <Text
                  style={s.heroWatermark}
                  maxFontSizeMultiplier={1}
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                >
                  {continueMatn.titleAr.charAt(0)}
                </Text>

                <Ring
                  size={58}
                  stroke={5}
                  pct={continuePct}
                  color={t.c.onAccent}
                  track={alpha(t.c.onAccent, 22)}
                >
                  <Text
                    style={s.heroRingLetter}
                    maxFontSizeMultiplier={scaleCap.control}
                  >
                    {continueMatn.titleAr.charAt(0)}
                  </Text>
                </Ring>

                <View style={s.heroBody}>
                  <Text style={s.heroKicker}>
                    {continueStarted ? "Continue" : "Start"}
                  </Text>
                  <Text style={s.heroTitle} numberOfLines={1}>
                    {continueMatn.title}
                  </Text>
                  <Text style={s.heroSub} numberOfLines={1}>
                    {continueStarted
                      ? `Line ${heroLine} of ${continueMatn.totalLines} · ${continueMatn.author}`
                      : `${continueMatn.totalLines} lines · ${continueMatn.author}`}
                  </Text>
                </View>

                <View style={s.heroMic}>
                  <MicIcon size={t.size.icon} color={t.c.accent} />
                </View>
              </View>
            </Press>
          </View>
        ) : null}

        {/* Words to review */}
        {review ? (
          <View style={s.reviewWrap}>
            <Press
              onPress={() => router.push("/review")}
              scale={0.98}
              accessibilityLabel={`${plural(review.words, "word")} to review, ${plural(review.lines, "line")}, ${review.matnTitle}`}
            >
              <View style={s.reviewCard}>
                <SlipTile word={review.word} />
                <View style={s.reviewBody}>
                  <Text style={s.reviewTitle} numberOfLines={1}>
                    {plural(review.words, "word")} to review
                  </Text>
                  <Text style={s.reviewSub} numberOfLines={1}>
                    {plural(review.lines, "line")} · {review.matnTitle}
                  </Text>
                </View>
                <ChevronRightIcon size={t.size.iconSm} color={t.c.icon} />
              </View>
            </Press>
          </View>
        ) : null}

        {/* Search */}
        <View style={s.searchWrap}>
          <View
            style={[s.searchBox, searchFocused && s.searchBoxFocused]}
          >
            <SearchIcon size={t.size.iconSm} color={t.c.icon} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search the mutoon…"
              placeholderTextColor={t.c.labelSecondary}
              accessibilityLabel="Search the mutoon"
              clearButtonMode="while-editing"
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setSearchFocused(false)}
              style={s.searchInput}
              autoCorrect={false}
            />
          </View>
        </View>

        {/* Category chips: scroll sideways so large text never overflows. */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={s.chips}
        >
          {MATN_CATEGORIES.map((cat) => {
            const active = activeCategory === cat;
            return (
              <Press
                key={cat}
                onPress={() => {
                  if (active) return;
                  haptic.select();
                  setActiveCategory(cat);
                }}
                scale={0.94}
                style={s.chipTarget}
                accessibilityLabel={cat}
                accessibilityState={{ selected: active }}
              >
                <View style={[s.chip, active && s.chipActive]}>
                  <Text
                    style={[s.chipText, active && s.chipTextActive]}
                    numberOfLines={1}
                  >
                    {cat}
                  </Text>
                </View>
              </Press>
            );
          })}
        </ScrollView>

        {/* Matn list */}
        <View style={s.list}>
          {filtered.map((matn) => (
            <MatnCard
              key={matn.id}
              matn={matn}
              progressLines={Math.min(
                progressMap[matn.id] ?? 0,
                matn.totalLines
              )}
              onPress={() => openMatn(matn.id)}
            />
          ))}
          {filtered.length === 0 ? (
            <Text style={s.empty}>No matn matches your search.</Text>
          ) : null}
        </View>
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
    flexDirection: "row",
    direction: "ltr",
    alignItems: "center",
    justifyContent: "space-between",
    gap: t.space.xs,
    paddingHorizontal: t.space.gutter,
    paddingTop: t.space.xxs,
    paddingBottom: t.space.sm,
  },
  headerCompact: {
    paddingHorizontal: t.space.sm,
  },
  brand: {
    gap: t.space.xxs,
    flexShrink: 1,
    minWidth: 0,
  },
  greeting: {
    ...t.type.footnote,
    fontFamily: fonts.uiSemiBold,
    color: t.c.labelSecondary,
  },
  pills: {
    flexDirection: "row",
    alignItems: "center",
    gap: t.space.xxs,
    flexShrink: 0,
  },
  // A 44pt touch area around the smaller visual pill.
  pillTarget: {
    minHeight: t.size.minTarget,
    minWidth: t.size.minTarget,
    alignItems: "center",
    justifyContent: "center",
  },
  // One shape for the pace pill, the streak pill and the settings button.
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: t.space.xxs,
    minHeight: 36,
    paddingHorizontal: t.space.xs,
    borderRadius: t.radius.full,
    backgroundColor: t.c.surface,
    ...t.shadow.card,
  },
  pillIcon: {
    width: 36,
    paddingHorizontal: 0,
    justifyContent: "center",
  },
  pillCount: {
    ...t.type.subhead,
    fontFamily: fonts.uiBold,
    color: t.c.label,
    fontVariant: ["tabular-nums"],
  },
  pillSmall: {
    ...t.type.caption,
    fontFamily: fonts.uiSemiBold,
    color: t.c.labelSecondary,
  },
  heroWrap: {
    paddingHorizontal: t.space.gutter,
    paddingBottom: t.space.md,
  },
  hero: {
    flexDirection: "row",
    alignItems: "center",
    gap: t.space.md,
    padding: t.space.lg,
    borderRadius: t.radius.xl,
    overflow: "hidden",
    backgroundColor: t.c.accent,
    ...t.shadow.card,
  },
  // Decorative letter behind the card's content; a logo-like size off the ramp.
  heroWatermark: {
    position: "absolute",
    right: -14,
    top: -28,
    fontFamily: t.arabic.display.fontFamily,
    fontSize: 130,
    color: alpha(t.c.onAccent, 8),
    includeFontPadding: false,
  },
  heroRingLetter: {
    ...t.arabic.verse,
    color: t.c.onAccent,
    includeFontPadding: false,
  },
  heroBody: { flex: 1, minWidth: 0 },
  heroKicker: {
    ...t.type.caption,
    fontFamily: fonts.uiSemiBold,
    color: t.c.onAccent,
  },
  heroTitle: {
    ...t.type.headline,
    fontFamily: fonts.uiBold,
    color: t.c.onAccent,
  },
  heroSub: {
    ...t.type.footnote,
    color: t.c.onAccent,
  },
  heroMic: {
    width: t.size.iconButton,
    height: t.size.iconButton,
    borderRadius: t.radius.full,
    flexShrink: 0,
    backgroundColor: t.c.onAccent,
    alignItems: "center",
    justifyContent: "center",
  },
  reviewWrap: {
    paddingHorizontal: t.space.gutter,
    paddingBottom: t.space.sm,
  },
  reviewCard: {
    flexDirection: "row",
    direction: "ltr",
    alignItems: "center",
    gap: t.space.sm,
    paddingVertical: t.space.sm,
    paddingHorizontal: t.space.md,
    borderRadius: t.radius.lg,
    backgroundColor: t.c.surface,
    ...t.shadow.card,
  },
  reviewBody: { flex: 1, minWidth: 0 },
  reviewTitle: {
    ...t.type.subhead,
    fontFamily: fonts.uiBold,
    color: t.c.label,
  },
  reviewSub: {
    ...t.type.footnote,
    color: t.c.labelSecondary,
  },
  searchWrap: {
    paddingHorizontal: t.space.gutter,
    paddingBottom: t.space.xs,
  },
  searchBox: {
    flexDirection: "row",
    direction: "ltr",
    alignItems: "center",
    gap: t.space.xs,
    minHeight: t.size.minTarget,
    paddingVertical: t.space.xs,
    paddingHorizontal: t.space.md,
    borderRadius: t.radius.md,
    backgroundColor: t.c.surface,
    borderWidth: 1.5,
    borderColor: "transparent",
    ...t.shadow.card,
  },
  searchBoxFocused: {
    borderColor: alpha(t.c.accent, 45),
  },
  searchInput: {
    flex: 1,
    fontFamily: t.type.subhead.fontFamily,
    fontSize: t.type.subhead.fontSize,
    color: t.c.label,
    padding: 0,
  },
  chips: {
    flexDirection: "row",
    direction: "ltr",
    gap: t.space.xs,
    paddingHorizontal: t.space.gutter,
    paddingBottom: t.space.xs,
  },
  // A 44pt touch area around the smaller visual chip.
  chipTarget: {
    minHeight: t.size.minTarget,
    justifyContent: "center",
  },
  chip: {
    paddingHorizontal: t.space.md,
    paddingVertical: t.space.xs,
    borderRadius: t.radius.full,
    backgroundColor: t.c.fill,
  },
  chipActive: {
    backgroundColor: t.c.label,
  },
  chipText: {
    ...t.type.footnote,
    fontFamily: fonts.uiBold,
    color: t.c.labelSecondary,
  },
  chipTextActive: {
    color: t.c.bg,
  },
  list: {
    paddingHorizontal: t.space.gutter,
    paddingTop: t.space.xxs,
    gap: t.space.xs,
  },
  empty: {
    ...t.type.subhead,
    color: t.c.labelSecondary,
    textAlign: "center",
    marginTop: t.space.xxl,
  },
}));
