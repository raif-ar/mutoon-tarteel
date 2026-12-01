import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, { FadeInDown, ZoomIn, useReducedMotion } from "react-native-reanimated";
import { CountUp } from "../../../src/components/ui/CountUp";
import { Ring } from "../../../src/components/ui/Ring";
import { SlipTile } from "../../../src/components/ui/SlipTile";
import { WeekRow } from "../../../src/components/ui/WeekRow";
import { getDailyActivity, getPracticeStreak } from "../../../src/lib/db/database";
import {
  getLastSessionResult,
  practiceParams,
  setLastSessionResult,
  type SessionSlip,
} from "../../../src/lib/recite/session";
import { haptic } from "../../../src/theme/haptics";
import { makeStyles, useTheme } from "../../../src/theme/theme";
import { scaleCap } from "../../../src/theme/tokens";
import { Button, ListRow, ListSection, Stat, StatRow, Symbol } from "../../../src/ui";

function fmtDuration(sec: number): string {
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}

/** What was heard in place of the word, in plain words for VoiceOver and the row. */
function slipNote(slip: SessionSlip): string {
  if (slip.kind === "skipped") return "Skipped";
  // The engine hears sounds, not spelled words; with nothing usable it only knows the word was wrong.
  return slip.heard ? `Sounded like ${slip.heard}` : "Wrong word";
}

export default function ResultsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const t = useTheme();
  const s = useStyles();
  // Entrance animations are skipped under Reduce Motion.
  const reduceMotion = useReducedMotion();
  const enter = <T,>(animation: T): T | undefined => (reduceMotion ? undefined : animation);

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

  // A finished session gets one success haptic.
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
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.scroll}>
        <View style={s.hero}>
          <Animated.Text entering={enter(FadeInDown.duration(550))} style={s.kicker}>
            Session complete
          </Animated.Text>
          <Animated.Text
            entering={enter(FadeInDown.delay(60).duration(550))}
            style={s.headline}
            accessibilityRole="header"
          >
            {headline}
          </Animated.Text>

          <Animated.View entering={enter(ZoomIn.delay(150).duration(500))} style={s.ringWrap}>
            <Ring
              size={160}
              stroke={11}
              pct={accuracy}
              delay={350}
              color={t.c.accent}
              track={t.c.accentFill}
              accessibilityLabel="Accuracy"
            >
              <View style={s.ringCenter}>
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
        </View>

        <View style={s.stats}>
          <StatRow>
            <Stat label="Lines" value={String(result.linesPassed)} />
            <Stat label="Duration" value={fmtDuration(result.seconds)} />
            <Stat label="Slips" value={String(slipCount)} />
          </StatRow>
        </View>

        {/* Every slip of the session */}
        {slipCount > 0 ? (
          <ListSection header={slipCount === 1 ? "1 word to review" : `${slipCount} words to review`}>
            {slips.map((slip, i) => (
              <ListRow
                key={`${slip.lineId}:${slip.wordIndex}:${i}`}
                leading={<SlipTile word={slip.expectedWord} />}
                title={`Line ${slip.lineNumber}`}
                subtitle={slipNote(slip)}
                accessibilityLabel={`Line ${slip.lineNumber}, ${slip.expectedWord}. ${slipNote(slip)}`}
              />
            ))}
          </ListSection>
        ) : null}

        {/* Streak */}
        <View style={s.streak}>
          <View
            style={s.streakHead}
            accessible
            accessibilityLabel={`${streak}-day streak. Keep it warm`}
          >
            <Symbol name="flame.fill" size={22} color={t.c.streak} />
            <Text style={s.streakTitle}>
              <CountUp to={streak} duration={800} delay={1100} style={s.streakTitle} />
              -day streak
            </Text>
            <Text style={s.streakHint}>Keep it warm</Text>
          </View>
          <WeekRow week={week} />
        </View>
      </ScrollView>

      <View style={[s.footer, { paddingBottom: Math.max(insets.bottom, t.space.md) }]}>
        {slipCount > 0 ? (
          <>
            <Button
              title={slipCount === 1 ? "Practice this line" : "Practice these lines"}
              onPress={practice}
            />
            <Button variant="tinted" title="Continue" onPress={finish} />
          </>
        ) : (
          <Button title="Continue" onPress={finish} />
        )}
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1, backgroundColor: t.c.bg, direction: "ltr" },
  scroll: { paddingTop: t.space.xl, paddingBottom: t.space.md },
  hero: { alignItems: "center", paddingHorizontal: t.space.md, marginBottom: t.space.xl },
  kicker: { ...t.type.footnote, fontWeight: t.weight.semibold, color: t.c.accentText },
  headline: { ...t.type.title1, color: t.c.label, marginTop: t.space.xxs, textAlign: "center" },
  ringWrap: { marginTop: t.space.xl },
  ringCenter: { alignItems: "center" },
  ringValue: { ...t.type.largeTitle, color: t.c.label, fontVariant: ["tabular-nums"] },
  ringLabel: { ...t.type.caption, fontWeight: t.weight.semibold, color: t.c.labelSecondary },
  stats: { marginHorizontal: t.space.md, marginBottom: t.space.xl },
  streak: {
    backgroundColor: t.c.surface,
    borderRadius: t.radius.lg,
    marginHorizontal: t.space.md,
    padding: t.space.md,
  },
  streakHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: t.space.xs,
    marginBottom: t.space.sm,
  },
  streakTitle: { ...t.type.headline, color: t.c.label, fontVariant: ["tabular-nums"] },
  streakHint: { ...t.type.footnote, marginLeft: "auto", color: t.c.labelSecondary },
  footer: {
    paddingHorizontal: t.space.md,
    paddingTop: t.space.sm,
    gap: t.space.xs,
  },
}));
