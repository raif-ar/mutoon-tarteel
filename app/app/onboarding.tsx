import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ScrollView, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  Easing,
  FadeInDown,
  useReducedMotion,
} from "react-native-reanimated";
import {
  CheckIcon,
  EarIcon,
  FlameIcon,
  LockIcon,
  MicIcon,
  TargetIcon,
} from "../src/components/MutoonIcons";
import { BrandWordmark } from "../src/components/brand/BrandLockup";
import { AnimatedWhorlMark } from "../src/components/brand/WhorlMark";
import { Cta } from "../src/components/ui/Cta";
import { Press } from "../src/components/ui/Press";
import { getSettings, setSetting } from "../src/lib/db/database";
import { requestMicPermission } from "../src/lib/recite/audioCapture";
import { haptic } from "../src/theme/haptics";
import { makeStyles, useTheme } from "../src/theme/theme";
import { motion, scaleCap } from "../src/theme/tokens";

const EASE = Easing.bezier(...motion.ease);
const STEPS = 4;

const GOALS = [
  { minutes: 5, label: "Relaxed" },
  { minutes: 10, label: "Steady" },
  { minutes: 20, label: "Serious" },
];

const FEATURES = [
  {
    Icon: EarIcon,
    title: "Real-time listening",
    sub: "Every word tracked as you recite",
  },
  {
    Icon: TargetIcon,
    title: "Word-level accuracy",
    sub: "Slips caught the moment they happen",
  },
  {
    Icon: FlameIcon,
    title: "A gentle streak",
    sub: "A few lines a day, kept warm",
  },
  {
    Icon: LockIcon,
    title: "Private, and works offline",
    sub: "Listening runs on your phone, with no internet needed.",
  },
];

export default function OnboardingScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const t = useTheme();
  const s = useStyles();
  // Reduce Motion: no entrance animations and no sliding between steps.
  const reduceMotion = useReducedMotion();
  const enter = <A,>(animation: A): A | undefined =>
    reduceMotion ? undefined : animation;
  const [step, setStep] = useState(0);
  const [goal, setGoal] = useState(10);
  const [asking, setAsking] = useState(false);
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
    goalWrite.current = setSetting("dailyGoalMin", String(minutes)).catch(
      () => {}
    );
  };

  const finish = () => {
    if (finished.current) return;
    finished.current = true;
    void Promise.all([setSetting("onboarded", "1"), goalWrite.current]).then(
      () => router.replace("/library")
    );
  };

  // The system prompt shows the first time only; when the answer is already
  // known (or there is no microphone, as on web) this resolves straight away.
  // The intro ends whatever the answer, and on an error too.
  const askForMic = () => {
    setAsking(true);
    void requestMicPermission().then(finish, finish);
  };

  const next = () => (step < 3 ? goTo(step + 1) : askForMic());

  return (
    <View
      style={[
        s.root,
        {
          paddingTop: insets.top,
          paddingBottom: Math.max(insets.bottom, t.space.lg),
        },
      ]}
    >
      {/* Skip */}
      <View style={s.skipRow}>
        <Press
          onPress={finish}
          style={s.skipBtn}
          accessibilityLabel="Skip the intro"
        >
          <Text style={s.skipText} maxFontSizeMultiplier={scaleCap.control}>
            Skip
          </Text>
        </Press>
      </View>

      {/* Slide track */}
      <View style={s.trackClip}>
        <Animated.View
          style={[s.track, { width: width * STEPS }, trackStyle]}
        >
          {/* 1 — Welcome */}
          <View style={[s.slide, s.slideCenter, { width }]}>
            {step === 0 ? (
              <>
                <Animated.View
                  entering={enter(
                    FadeInDown.duration(600).easing(
                      Easing.bezier(0.16, 1, 0.3, 1).factory()
                    )
                  )}
                  style={s.logoTile}
                >
                  {/* The mark writes itself — like the pen writing the م. */}
                  <AnimatedWhorlMark size={64} delay={500} color={t.c.accent} />
                </Animated.View>
                <Animated.View entering={enter(FadeInDown.delay(60).duration(550))}>
                  <BrandWordmark size={26} />
                </Animated.View>
                <Animated.Text
                  entering={enter(FadeInDown.delay(100).duration(550))}
                  style={s.welcomeTitle}
                  accessibilityRole="header"
                >
                  Memorize the mutoon,{"\n"}line by line
                </Animated.Text>
                <Animated.Text
                  entering={enter(FadeInDown.delay(200).duration(550))}
                  style={s.welcomeSub}
                >
                  The classical texts of Tajweed, Aqeedah and Hadith — memorized
                  with your voice.
                </Animated.Text>
              </>
            ) : null}
          </View>

          {/* 2 — How it works */}
          {/* Scrolls when the four rows do not fit (small phones, large text). */}
          <ScrollView
            style={{ width }}
            contentContainerStyle={[s.slide, s.slideScroll]}
            alwaysBounceVertical={false}
            showsVerticalScrollIndicator={false}
          >
            {step === 1 ? (
              <>
                <Animated.Text
                  entering={enter(FadeInDown.duration(550))}
                  style={s.stepTitle}
                  accessibilityRole="header"
                >
                  Recite.{"\n"}We follow along.
                </Animated.Text>
                <Animated.Text
                  entering={enter(FadeInDown.delay(80).duration(550))}
                  style={s.stepSub}
                >
                  Recite from memory and watch each word light up as you go.
                </Animated.Text>
                <View style={s.featureList}>
                  {FEATURES.map(({ Icon, title, sub }, i) => (
                    <Animated.View
                      key={title}
                      entering={enter(FadeInDown.delay(150 + i * 90).duration(550))}
                      style={s.featureRow}
                      accessible
                      accessibilityLabel={`${title}. ${sub}`}
                    >
                      <View style={s.featureIcon}>
                        <Icon size={t.size.icon} color={t.c.accent} />
                      </View>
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

          {/* 3 — Daily goal */}
          <View style={[s.slide, { width }]}>
            {step === 2 ? (
              <>
                <Animated.Text
                  entering={enter(FadeInDown.duration(550))}
                  style={s.stepTitle}
                  accessibilityRole="header"
                >
                  Set your daily pace
                </Animated.Text>
                <Animated.Text
                  entering={enter(FadeInDown.delay(80).duration(550))}
                  style={s.stepSub}
                >
                  You can change this anytime.
                </Animated.Text>
                <View style={s.featureList} accessibilityRole="radiogroup">
                  {GOALS.map(({ minutes, label }, i) => {
                    const selected = goal === minutes;
                    return (
                      <Animated.View
                        key={minutes}
                        entering={enter(FadeInDown.delay(140 + i * 70).duration(550))}
                      >
                        <Press
                          onPress={() => pickGoal(minutes)}
                          scale={0.98}
                          accessibilityRole="radio"
                          accessibilityState={{ selected }}
                          accessibilityLabel={`${minutes} minutes a day, ${label}`}
                        >
                          <View
                            style={[
                              s.goalRow,
                              selected && s.goalRowSelected,
                            ]}
                          >
                            <View style={s.goalLeft}>
                              <Text style={s.goalMinutes}>
                                {minutes} min
                              </Text>
                              <Text style={s.goalPerDay}> / day</Text>
                            </View>
                            <View style={s.goalRight}>
                              <Text
                                style={[
                                  s.goalLabel,
                                  selected && s.goalLabelSelected,
                                ]}
                              >
                                {label}
                              </Text>
                              <View
                                style={[
                                  s.radio,
                                  selected && s.radioSelected,
                                ]}
                              >
                                {selected ? (
                                  <CheckIcon size={11} color={t.c.onAccent} />
                                ) : null}
                              </View>
                            </View>
                          </View>
                        </Press>
                      </Animated.View>
                    );
                  })}
                </View>
              </>
            ) : null}
          </View>

          {/* 4 — Microphone */}
          <View style={[s.slide, s.slideCenter, { width }]}>
            {step === 3 ? (
              <>
                <Animated.View
                  entering={enter(FadeInDown.duration(550))}
                  style={s.micHalo}
                >
                  <View style={s.micArt}>
                    <MicIcon size={46} color={t.c.accent} />
                  </View>
                </Animated.View>
                <Animated.Text
                  entering={enter(FadeInDown.delay(80).duration(550))}
                  style={[s.stepTitle, s.textCenter]}
                  accessibilityRole="header"
                >
                  Allow the microphone
                </Animated.Text>
                <Animated.Text
                  entering={enter(FadeInDown.delay(160).duration(550))}
                  style={[s.welcomeSub, s.micSub]}
                >
                  Mutoon listens only while you recite. Your voice stays on
                  your phone and is never uploaded.
                </Animated.Text>
              </>
            ) : null}
          </View>
        </Animated.View>
      </View>

      {/* Footer */}
      <View style={s.footer}>
        <View
          style={s.dots}
          accessible
          accessibilityLabel={`Step ${step + 1} of ${STEPS}`}
        >
          {Array.from({ length: STEPS }, (_, i) => (
            <View
              key={i}
              style={[s.dot, i === step && s.dotActive]}
            />
          ))}
        </View>
        {/* HIG: the button before a permission prompt never says "Allow". */}
        <Cta label="Continue" onPress={next} disabled={asking} size="lg" />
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
  skipRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    paddingHorizontal: t.space.sm,
  },
  skipBtn: {
    minHeight: t.size.minTarget,
    minWidth: t.size.minTarget,
    paddingHorizontal: t.space.xs,
    alignItems: "center",
    justifyContent: "center",
  },
  skipText: {
    ...t.type.subhead,
    fontFamily: t.type.callout.fontFamily,
    color: t.c.labelSecondary,
  },
  trackClip: {
    flex: 1,
    overflow: "hidden",
  },
  track: {
    flex: 1,
    flexDirection: "row",
  },
  slide: {
    justifyContent: "center",
    paddingHorizontal: t.space.xl,
  },
  slideScroll: {
    flexGrow: 1,
    paddingVertical: t.space.sm,
  },
  slideCenter: {
    alignItems: "center",
  },
  logoTile: {
    width: 96,
    height: 96,
    borderRadius: t.radius.xl,
    backgroundColor: t.c.accentFill,
    borderWidth: 1.5,
    borderColor: t.c.accentFillStrong,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: t.space.md,
  },
  welcomeTitle: {
    ...t.type.title1,
    marginTop: t.space.sm,
    color: t.c.label,
    textAlign: "center",
  },
  welcomeSub: {
    ...t.type.body,
    color: t.c.labelSecondary,
    marginTop: t.space.sm,
    maxWidth: 300,
    textAlign: "center",
  },
  stepTitle: {
    ...t.type.title1,
    color: t.c.label,
    marginBottom: t.space.xs,
  },
  stepSub: {
    ...t.type.body,
    color: t.c.labelSecondary,
    marginBottom: t.space.xl,
  },
  textCenter: {
    textAlign: "center",
  },
  // The halo is a border, not a second filled circle: two translucent fills
  // would add up under the inner disc and darken it.
  micHalo: {
    width: 140,
    height: 140,
    borderRadius: t.radius.full,
    borderWidth: 14,
    borderColor: t.c.accentFill,
    marginBottom: t.space.sm,
  },
  micArt: {
    flex: 1,
    borderRadius: t.radius.full,
    backgroundColor: t.c.accentFillStrong,
    alignItems: "center",
    justifyContent: "center",
  },
  micSub: {
    marginTop: 0,
  },
  featureList: {
    gap: t.space.xs,
  },
  featureRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: t.space.sm,
    paddingVertical: t.space.sm,
    paddingHorizontal: t.space.md,
    backgroundColor: t.c.surface,
    borderRadius: t.radius.lg,
    ...t.shadow.card,
  },
  featureIcon: {
    width: t.size.minTarget,
    height: t.size.minTarget,
    borderRadius: t.radius.md,
    flexShrink: 0,
    backgroundColor: t.c.accentFill,
    alignItems: "center",
    justifyContent: "center",
  },
  featureBody: { flex: 1 },
  featureTitle: {
    ...t.type.headline,
    color: t.c.label,
  },
  featureSub: {
    ...t.type.footnote,
    color: t.c.labelSecondary,
  },
  goalRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: t.size.row,
    paddingVertical: t.space.sm,
    paddingHorizontal: t.space.md,
    borderRadius: t.radius.lg,
    backgroundColor: t.c.surface,
    borderWidth: 1.5,
    borderColor: t.c.separator,
    ...t.shadow.card,
  },
  goalRowSelected: {
    borderColor: t.c.accent,
    backgroundColor: t.c.accentFill,
  },
  goalLeft: {
    flexDirection: "row",
    alignItems: "baseline",
  },
  goalMinutes: {
    ...t.type.headline,
    color: t.c.label,
  },
  goalPerDay: {
    ...t.type.footnote,
    color: t.c.labelSecondary,
    marginLeft: t.space.xxs,
  },
  goalRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: t.space.xs,
  },
  goalLabel: {
    ...t.type.footnote,
    fontFamily: t.type.callout.fontFamily,
    color: t.c.labelSecondary,
  },
  goalLabelSelected: {
    color: t.c.accentText,
  },
  radio: {
    width: 20,
    height: 20,
    borderRadius: t.radius.full,
    borderWidth: 1.5,
    borderColor: t.c.icon,
    alignItems: "center",
    justifyContent: "center",
  },
  radioSelected: {
    backgroundColor: t.c.accent,
    borderColor: t.c.accent,
  },
  footer: {
    paddingHorizontal: t.space.xl,
    paddingTop: t.space.md,
    gap: t.space.lg,
    alignItems: "center",
  },
  dots: {
    flexDirection: "row",
    gap: t.space.xxs,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: t.radius.full,
    backgroundColor: t.c.fillStrong,
  },
  dotActive: {
    width: t.space.xl,
    backgroundColor: t.c.accent,
  },
}));
