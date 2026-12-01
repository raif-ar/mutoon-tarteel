import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, {
  FadeInDown,
  ZoomIn,
  useReducedMotion,
} from "react-native-reanimated";
import { FlameIcon } from "../../../src/components/MutoonIcons";
import { CountUp } from "../../../src/components/ui/CountUp";
import { Cta } from "../../../src/components/ui/Cta";
import { Ring } from "../../../src/components/ui/Ring";
import { SlipTile } from "../../../src/components/ui/SlipTile";
import { WeekRow } from "../../../src/components/ui/WeekRow";
import {
  getDailyActivity,
  getPracticeStreak,
} from "../../../src/lib/db/database";
import {
  getLastSessionResult,
  practiceParams,
  setLastSessionResult,
  type SessionSlip,
} from "../../../src/lib/recite/session";
import { fonts } from "../../../src/theme/fonts";
import { haptic } from "../../../src/theme/haptics";
import { makeStyles, useTheme } from "../../../src/theme/theme";
import { scaleCap } from "../../../src/theme/tokens";

function fmtDuration(sec: number): string {
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}

/** What was heard in place of the word, in plain words for VoiceOver and the row. */
function slipNote(slip: SessionSlip): string {
  if (slip.kind === "skipped") return "Skipped";
  // The engine hears sounds, not spelled words; with nothing usable it only knows the word was wrong.
  return slip.heard ? `Sounded like ${slip.heard}` : "Wrong word";
}

function SlipRow({ slip }: { slip: SessionSlip }) {
  const s = useStyles();
  const showHeard = slip.kind === "wrong" && slip.heard !== "";
  return (
    <View
      style={s.slipRow}
      accessible
      accessibilityLabel={`Line ${slip.lineNumber}, ${slip.expectedWord}. ${slipNote(slip)}`}
    >
      <SlipTile word={slip.expectedWord} />
      <View style={s.slipBody}>
        <Text style={s.slipLine}>Line {slip.lineNumber}</Text>
        {showHeard ? (
          <Text style={s.slipSub}>
            Sounded like <Text style={s.slipHeard}>{slip.heard}</Text>
          </Text>
        ) : (
          <Text style={s.slipSub}>{slipNote(slip)}</Text>
        )}
      </View>
    </View>
  );
}

export default function ResultsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const t = useTheme();
  const s = useStyles();
  // Rule 13: entrance animations are skipped under Reduce Motion.
  const reduceMotion = useReducedMotion();
  const enter = <T,>(animation: T): T | undefined =>
    reduceMotion ? undefined : animation;

  // Read once: Continue and Practice clear the stored result while this screen
  // is still on its way out, and it must keep showing what it has.
  const [result] = useState(() => {
    const last = getLastSessionResult();
    return last && last.matnId === id ? last : null;
  });

  const [streak, setStreak] = useState(0);
  const [week, setWeek] = useState<number[]>([]);

  useEffect(() => {
    void getPracticeStreak().then(setStreak);
    void getDailyActivity(7).then(setWeek);
  }, []);

  // Rule 12: a finished session gets one success haptic.
  const hasResult = result != null;
  useEffect(() => {
    if (hasResult) haptic.success();
  }, [hasResult]);

  // Opened without a session behind it (e.g. a cold deep link): nothing to show.
  if (!result) return <Redirect href="/(tabs)/library" />;

  const { accuracy, slips } = result;
  const slipCount = slips.length;

  const headline = result.cleared
    ? "Slips cleared"
    : accuracy >= 95
      ? "Beautiful recitation"
      : accuracy >= 85
        ? "Strong session"
        : "Keep at it";

  const stats = [
    { label: "Lines", value: String(result.linesPassed) },
    { label: "Duration", value: fmtDuration(result.seconds) },
    { label: "Slips", value: String(slipCount) },
  ];

  const finish = () => {
    setLastSessionResult(null);
    // Opened without a screen behind it (a link straight into Recite): go home.
    if (router.canGoBack()) router.back();
    else router.replace("/library");
  };

  const practice = () => {
    setLastSessionResult(null);
    router.replace({
      pathname: "/matn/[id]/recite",
      // Spread into a plain object: route params need an index signature,
      // which the helper's interface type does not have.
      params: {
        ...practiceParams(
          result.matnId,
          slips.map((s) => s.lineIndex)
        ),
      },
    });
  };

  return (
    <View style={[s.root, { paddingTop: insets.top }]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={s.scroll}
      >
        <Animated.Text
          entering={enter(FadeInDown.duration(550))}
          style={s.kicker}
        >
          Session complete
        </Animated.Text>
        <Animated.Text
          entering={enter(FadeInDown.delay(60).duration(550))}
          style={s.headline}
          accessibilityRole="header"
        >
          {headline}
        </Animated.Text>

        {/* Accuracy ring */}
        <Animated.View
          entering={enter(ZoomIn.delay(150).duration(500))}
          style={s.ringWrap}
        >
          <Ring
            size={158}
            stroke={11}
            pct={accuracy}
            delay={350}
            color={t.c.accent}
            track={t.c.accentFill}
            accessibilityLabel="Accuracy"
          >
            <View style={{ alignItems: "center" }}>
              <CountUp
                to={accuracy}
                decimals={1}
                duration={1400}
                delay={450}
                style={s.ringValue}
                maxFontSizeMultiplier={scaleCap.control}
              />
              <Text style={s.ringLabel} maxFontSizeMultiplier={scaleCap.control}>
                accuracy
              </Text>
            </View>
          </Ring>
        </Animated.View>

        {/* Stats */}
        <View style={s.statRow}>
          {stats.map((stat, i) => (
            <Animated.View
              key={stat.label}
              entering={enter(FadeInDown.delay(450 + i * 80).duration(550))}
              style={s.statCard}
              accessible
              accessibilityLabel={`${stat.label}, ${stat.value}`}
            >
              <Text style={s.statValue}>{stat.value}</Text>
              <Text style={s.statLabel}>{stat.label}</Text>
            </Animated.View>
          ))}
        </View>

        {/* Every slip of the session */}
        {slipCount > 0 ? (
          <Animated.View
            entering={enter(FadeInDown.delay(700).duration(550))}
            style={s.slipCard}
          >
            <Text style={s.slipTitle} accessibilityRole="header">
              {slipCount === 1
                ? "1 word to review"
                : `${slipCount} words to review`}
            </Text>
            {slips.map((slip, i) => (
              <SlipRow
                key={`${slip.lineId}:${slip.wordIndex}:${i}`}
                slip={slip}
              />
            ))}
          </Animated.View>
        ) : null}

        {/* Streak */}
        <Animated.View
          entering={enter(FadeInDown.delay(850).duration(550))}
          style={s.streakCard}
        >
          <View style={s.streakHead}>
            <FlameIcon size={22} />
            <Text style={s.streakTitle}>
              <CountUp
                to={streak}
                duration={800}
                delay={1100}
                style={s.streakTitle}
              />
              -day streak
            </Text>
            <Text style={s.streakHint}>Keep it warm</Text>
          </View>
          <WeekRow week={week} />
        </Animated.View>
      </ScrollView>

      {/* CTA */}
      <View
        style={[
          s.footer,
          { paddingBottom: Math.max(insets.bottom, t.space.gutter) + t.space.sm },
        ]}
      >
        {slipCount > 0 ? (
          <>
            <Cta
              label={slipCount === 1 ? "Practice this line" : "Practice these lines"}
              onPress={practice}
            />
            <Cta variant="ghost" label="Continue" onPress={finish} />
          </>
        ) : (
          <Cta label="Continue" onPress={finish} />
        )}
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: {
    flex: 1,
    backgroundColor: t.c.bg,
    direction: "ltr",
  },
  scroll: {
    paddingHorizontal: t.space.xl,
    paddingTop: t.space.lg,
    // Room for the last card's shadow above the footer once the slip list makes the page scroll.
    paddingBottom: t.space.lg,
    alignItems: "center",
  },
  kicker: {
    ...t.type.footnote,
    fontFamily: fonts.uiSemiBold,
    color: t.c.accentText,
  },
  headline: {
    ...t.type.title1,
    color: t.c.label,
    marginTop: t.space.xxs,
    textAlign: "center",
  },
  ringWrap: {
    marginTop: t.space.xl,
    marginBottom: t.space.xs,
  },
  ringValue: {
    ...t.type.largeTitle,
    color: t.c.label,
  },
  ringLabel: {
    ...t.type.caption,
    fontFamily: fonts.uiSemiBold,
    color: t.c.labelSecondary,
  },
  statRow: {
    flexDirection: "row",
    gap: t.space.xs,
    width: "100%",
    marginTop: t.space.lg,
  },
  statCard: {
    flex: 1,
    paddingVertical: t.space.sm,
    paddingHorizontal: t.space.xs,
    borderRadius: t.radius.lg,
    backgroundColor: t.c.surface,
    alignItems: "center",
    gap: t.space.xxs,
    ...t.shadow.card,
  },
  statValue: {
    ...t.type.title2,
    fontFamily: fonts.uiBold,
    color: t.c.label,
    fontVariant: ["tabular-nums"],
  },
  statLabel: {
    ...t.type.caption,
    color: t.c.labelSecondary,
  },
  slipCard: {
    width: "100%",
    marginTop: t.space.sm,
    paddingTop: t.space.sm,
    paddingHorizontal: t.space.md,
    paddingBottom: t.space.xxs,
    borderRadius: t.radius.lg,
    backgroundColor: t.c.surface,
    ...t.shadow.card,
  },
  // Rule 10: a section label.
  slipTitle: {
    ...t.type.footnote,
    fontFamily: fonts.uiSemiBold,
    color: t.c.labelSecondary,
    marginBottom: t.space.xs,
  },
  slipRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: t.space.sm,
    paddingVertical: t.space.xs,
    borderTopWidth: 1,
    borderTopColor: t.c.separator,
  },
  slipBody: {
    flex: 1,
    minWidth: 0,
  },
  slipLine: {
    ...t.type.footnote,
    fontFamily: fonts.uiSemiBold,
    color: t.c.label,
  },
  slipSub: {
    ...t.type.caption,
    fontFamily: fonts.ui,
    color: t.c.labelSecondary,
    writingDirection: "ltr",
  },
  slipHeard: {
    ...t.arabic.inline,
    color: t.c.dangerText,
  },
  streakCard: {
    width: "100%",
    marginTop: t.space.sm,
    paddingVertical: t.space.md,
    paddingHorizontal: t.space.md,
    borderRadius: t.radius.lg,
    backgroundColor: t.c.surface,
    ...t.shadow.card,
  },
  streakHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: t.space.xs,
    marginBottom: t.space.sm,
  },
  streakTitle: {
    ...t.type.callout,
    fontFamily: fonts.uiBold,
    color: t.c.label,
  },
  streakHint: {
    ...t.type.caption,
    fontFamily: fonts.uiSemiBold,
    marginLeft: "auto",
    color: t.c.labelSecondary,
  },
  footer: {
    paddingHorizontal: t.space.xl,
    paddingTop: t.space.sm,
    gap: t.space.xs,
  },
}));
