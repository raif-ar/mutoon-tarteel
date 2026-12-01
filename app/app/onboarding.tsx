import type { SFSymbol } from "expo-symbols";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, StatusBar, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  Easing,
  FadeInDown,
  useReducedMotion,
} from "react-native-reanimated";
import { AnimatedWhorlMark } from "../src/components/brand/WhorlMark";
import { flattenLines, getMatn } from "../src/lib/content/loader";
import { getSettings, setSetting } from "../src/lib/db/database";
import { requestMicPermission } from "../src/lib/recite/audioCapture";
import { fonts } from "../src/theme/fonts";
import { haptic } from "../src/theme/haptics";
import { makeStyles, useTheme } from "../src/theme/theme";
import { motion, scaleCap } from "../src/theme/tokens";
import { ArabicLine, Button, ListRow, ListSection, Symbol } from "../src/ui";

const EASE = Easing.bezier(...motion.ease);
const STEPS = 3;
/** The sample line on the welcome page: the opening of Tuhfat al-Atfal. */
const SAMPLE_MATN = "tuhfat_al_atfal";

const GOALS = [
  { minutes: 5, label: "Relaxed" },
  { minutes: 10, label: "Steady" },
  { minutes: 20, label: "Serious" },
];

const FEATURES: { icon: SFSymbol; title: string; sub: string }[] = [
  { icon: "waveform", title: "Real-time listening", sub: "Every word tracked as you recite" },
  { icon: "scope", title: "Word-level accuracy", sub: "Slips caught the moment they happen" },
  { icon: "flame", title: "A gentle streak", sub: "A few lines a day, kept warm" },
  {
    icon: "lock.shield",
    title: "Private, and works offline",
    sub: "Listening runs on your phone, with no internet needed.",
  },
];

/** Apple's "Welcome to…" pattern: welcome and features, daily pace, microphone. */
export default function OnboardingScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const t = useTheme();
  const s = useStyles();
  // Reduce Motion: no entrance animations and no sliding between steps.
  const reduceMotion = useReducedMotion();
  const enter = <A,>(animation: A): A | undefined => (reduceMotion ? undefined : animation);
  const [step, setStep] = useState(0);
  const [goal, setGoal] = useState(10);
  const [asking, setAsking] = useState(false);
  const onHero = step === 0;
  const sample = useMemo(() => {
    try {
      return flattenLines(getMatn(SAMPLE_MATN))[0]?.line.text_ar ?? null;
    } catch {
      return null;
    }
  }, []);
  const offset = useSharedValue(0);
  // The pace is saved the moment a row is tapped, so leaving early (Skip)
  // keeps a pick and never touches a pace that was not changed here.
  const goalPicked = useRef(false);
  const goalWrite = useRef<Promise<void> | null>(null);
  const finished = useRef(false);

  // Start from the saved pace, so replaying the intro shows the current one.
  useEffect(() => {
    let alive = true;
    void getSettings()
      .then((saved) => {
        const minutes = Number(saved.dailyGoalMin);
        if (alive && !goalPicked.current && Number.isFinite(minutes)) {
          setGoal(minutes);
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const trackStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: -offset.value }],
  }));

  const goTo = (next: number) => {
    setStep(next);
    offset.value = reduceMotion
      ? next * width
      : withTiming(next * width, { duration: 600, easing: EASE });
  };

  const pickGoal = (minutes: number) => {
    goalPicked.current = true;
    if (minutes !== goal) haptic.select();
    setGoal(minutes);
    // A failed save must not hold up leaving the intro.
    goalWrite.current = setSetting("dailyGoalMin", String(minutes)).catch(() => {});
  };

  const finish = () => {
    if (finished.current) return;
    finished.current = true;
    void Promise.all([setSetting("onboarded", "1"), goalWrite.current]).then(() =>
      router.replace("/library")
    );
  };

  // The system prompt shows the first time only; when the answer is already
  // known (or there is no microphone, as on web) this resolves straight away.
  // The intro ends whatever the answer, and on an error too.
  const askForMic = () => {
    setAsking(true);
    void requestMicPermission().then(finish, finish);
  };

  const next = () => (step < STEPS - 1 ? goTo(step + 1) : askForMic());

  return (
    <View style={[s.root, { paddingTop: insets.top, paddingBottom: Math.max(insets.bottom, t.space.lg) }]}>
      <StatusBar barStyle={onHero ? "light-content" : t.c.statusBar} animated />
      {/* The welcome page's emerald, edge to edge behind the bars and the
          footer. It slides away with page 1 (and jumps under Reduce Motion). */}
      <Animated.View style={[s.heroBg, { width }, trackStyle]} pointerEvents="none">
        <LinearGradient
          colors={[t.c.heroTop, t.c.heroBottom]}
          start={{ x: 0, y: 0 }}
          end={{ x: 0.4, y: 1 }}
          style={s.fill}
        />
      </Animated.View>
      <View style={s.trackClip}>
        <Animated.View style={[s.track, { width: width * STEPS }, trackStyle]}>
          {/* 1. Welcome, on the emerald, edge to edge. Scrolls on small phones and large text. */}
          <View style={{ width }}>
            <ScrollView
              contentContainerStyle={s.welcome}
              alwaysBounceVertical={false}
              showsVerticalScrollIndicator={false}
            >
              {step === 0 ? (
                <>
                  <Animated.View
                    entering={enter(FadeInDown.duration(600).easing(Easing.bezier(0.16, 1, 0.3, 1).factory()))}
                    style={s.brand}
                  >
                    {/* The mark writes itself, like the pen writing the م. */}
                    <AnimatedWhorlMark size={80} delay={500} color={t.c.gold} />
                    {/* The wordmark is a logo, so it keeps its size under Dynamic Type. */}
                    <Text style={s.wordmark} maxFontSizeMultiplier={1}>
                      Mutoon
                    </Text>
                  </Animated.View>
                  <Animated.Text
                    entering={enter(FadeInDown.delay(100).duration(550))}
                    style={s.welcomeTitle}
                    accessibilityRole="header"
                  >
                    Memorize the mutoon, line by line
                  </Animated.Text>
                  {sample ? (
                    <Animated.View entering={enter(FadeInDown.delay(160).duration(550))} style={s.sample}>
                      <ArabicLine size="hero" onHero>
                        {sample}
                      </ArabicLine>
                    </Animated.View>
                  ) : null}
                  <View style={s.features}>
                    {FEATURES.map(({ icon, title, sub }, i) => (
                      <Animated.View
                        key={title}
                        entering={enter(FadeInDown.delay(220 + i * 90).duration(550))}
                        style={s.feature}
                        accessible
                        accessibilityLabel={`${title}. ${sub}`}
                      >
                        <Symbol name={icon} size={28} color={t.c.gold} style={s.featureIcon} />
                        <View style={s.featureBody}>
                          <Text style={s.featureTitle}>{title}</Text>
                          <Text style={s.featureSub}>{sub}</Text>
                        </View>
                      </Animated.View>
                    ))}
                  </View>
                </>
              ) : null}
            </ScrollView>
          </View>

          {/* 2. Daily pace */}
          <ScrollView
            style={{ width }}
            contentContainerStyle={s.pace}
            alwaysBounceVertical={false}
            showsVerticalScrollIndicator={false}
          >
            {step === 1 ? (
              <>
                <Animated.Text
                  entering={enter(FadeInDown.duration(550))}
                  style={s.pageTitle}
                  accessibilityRole="header"
                >
                  Set your daily pace
                </Animated.Text>
                <Animated.Text entering={enter(FadeInDown.delay(80).duration(550))} style={s.pageSub}>
                  You can change this anytime.
                </Animated.Text>
                <Animated.View
                  entering={enter(FadeInDown.delay(140).duration(550))}
                  accessibilityRole="radiogroup"
                >
                  <ListSection>
                    {GOALS.map(({ minutes, label }) => {
                      const selected = goal === minutes;
                      return (
                        <Pressable
                          key={minutes}
                          onPress={() => pickGoal(minutes)}
                          accessibilityRole="radio"
                          accessibilityState={{ selected }}
                          accessibilityLabel={`${minutes} minutes a day, ${label}`}
                          style={({ pressed }) => pressed && s.rowPressed}
                        >
                          <ListRow
                            title={`${minutes} minutes`}
                            subtitle={label}
                            accessory={
                              selected ? (
                                <Symbol name="checkmark" size={17} weight="semibold" color={t.c.accent} />
                              ) : undefined
                            }
                          />
                        </Pressable>
                      );
                    })}
                  </ListSection>
                </Animated.View>
              </>
            ) : null}
          </ScrollView>

          {/* 3. Microphone */}
          <ScrollView
            style={{ width }}
            contentContainerStyle={s.mic}
            alwaysBounceVertical={false}
            showsVerticalScrollIndicator={false}
          >
            {step === 2 ? (
              <>
                <Animated.View entering={enter(FadeInDown.duration(550))}>
                  <Symbol name="mic.circle.fill" size={80} color={t.c.accent} />
                </Animated.View>
                <Animated.Text
                  entering={enter(FadeInDown.delay(80).duration(550))}
                  style={[s.pageTitle, s.center]}
                  accessibilityRole="header"
                >
                  Allow the microphone
                </Animated.Text>
                <Animated.Text
                  entering={enter(FadeInDown.delay(160).duration(550))}
                  style={[s.pageSub, s.center]}
                >
                  Mutoon listens only while you recite. Your voice stays on your phone and is never
                  uploaded.
                </Animated.Text>
              </>
            ) : null}
          </ScrollView>
        </Animated.View>
      </View>

      <View style={s.footer}>
        <View style={s.dots} accessible accessibilityLabel={`Step ${step + 1} of ${STEPS}`}>
          {Array.from({ length: STEPS }, (_, i) => (
            <View
              key={i}
              style={[
                s.dot,
                onHero && s.dotOnHero,
                i === step && (onHero ? s.dotActiveOnHero : s.dotActive),
              ]}
            />
          ))}
        </View>
        {/* HIG: the button before a permission prompt never says "Allow". */}
        <Button title="Continue" variant={onHero ? "hero" : "filled"} onPress={next} disabled={asking} />
        {step < STEPS - 1 ? (
          <Button
            variant={onHero ? "heroPlain" : "plain"}
            title="Skip"
            onPress={finish}
            accessibilityLabel="Skip the intro"
          />
        ) : null}
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1, backgroundColor: t.c.bg, direction: "ltr" },
  trackClip: { flex: 1, overflow: "hidden" },
  heroBg: { position: "absolute", top: 0, left: 0, bottom: 0 },
  track: { flex: 1, flexDirection: "row" },
  fill: { flex: 1 },
  welcome: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: t.space.xxl,
    paddingVertical: t.space.xl,
  },
  brand: { alignItems: "center", gap: t.space.xs },
  wordmark: {
    fontFamily: fonts.brand,
    fontSize: 34,
    letterSpacing: -0.5,
    color: t.c.onHero,
    includeFontPadding: false,
  },
  welcomeTitle: {
    ...t.type.title1,
    color: t.c.onHero,
    textAlign: "center",
    marginTop: t.space.md,
  },
  sample: { marginTop: t.space.lg },
  features: { gap: t.space.lg, marginTop: t.space.xl },
  feature: { flexDirection: "row", alignItems: "flex-start", gap: t.space.md },
  featureIcon: { marginTop: 2 },
  featureBody: { flex: 1, minWidth: 0 },
  featureTitle: { ...t.type.headline, color: t.c.onHero },
  featureSub: { ...t.type.subhead, color: t.c.onHeroSecondary },
  pace: { flexGrow: 1, justifyContent: "center", paddingVertical: t.space.xl },
  pageTitle: {
    ...t.type.title1,
    color: t.c.label,
    marginHorizontal: t.space.xxl,
  },
  pageSub: {
    ...t.type.body,
    color: t.c.labelSecondary,
    marginHorizontal: t.space.xxl,
    marginTop: t.space.xs,
    marginBottom: t.space.xl,
  },
  rowPressed: { backgroundColor: t.c.fill },
  mic: {
    flexGrow: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: t.space.md,
    paddingVertical: t.space.xl,
  },
  center: { textAlign: "center", marginBottom: 0, marginTop: 0 },
  footer: {
    paddingHorizontal: t.space.xl,
    paddingTop: t.space.md,
    gap: t.space.sm,
  },
  dots: { flexDirection: "row", gap: t.space.xs, alignSelf: "center", marginBottom: t.space.xs },
  dot: { width: 8, height: 8, borderRadius: t.radius.full, backgroundColor: t.c.fillStrong },
  dotActive: { backgroundColor: t.c.accent },
  // White-alpha only on the emerald.
  dotOnHero: { backgroundColor: "rgba(255,255,255,0.3)" },
  dotActiveOnHero: { backgroundColor: t.c.onHero },
  // Mirrors Button's large plain capsule.
  skip: {
    minHeight: t.size.buttonLg,
    borderRadius: t.radius.full,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: t.space.lg,
  },
  skipPressed: { opacity: 0.7 },
  skipLabel: { ...t.type.headline, color: t.c.onHeroSecondary },
}));
