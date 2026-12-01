import { Pressable, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { haptic } from "../theme/haptics";
import { makeStyles, useTheme } from "../theme/theme";
import { scaleCap } from "../theme/tokens";
import { GlassBar, Symbol } from "../ui";

interface ReciteToolbarProps {
  listening: boolean;
  hideUpcoming: boolean;
  mistakeCount: number;
  elapsedSec: number;
  accuracyPct: number;
  /** Smoothed mic RMS 0..1 while listening (speech peaks land ~0.02–0.2). */
  inputLevel?: number;
  lowInput?: boolean;
  canFinish?: boolean;
  onToggleListen: () => void;
  onToggleHideText: () => void;
  onPeek: () => void;
  onFinish?: () => void;
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

const METER_BARS = 5;

/**
 * Map RMS to lit bars on a log-ish scale: normal recitation should light 2–4
 * bars; 0–1 bars sustained means the mic is too far / too quiet.
 */
function litBars(rms: number): number {
  if (rms <= 0.004) return 0;
  if (rms <= 0.01) return 1;
  if (rms <= 0.025) return 2;
  if (rms <= 0.06) return 3;
  if (rms <= 0.12) return 4;
  return 5;
}

function InputMeter({ rms, low }: { rms: number; low: boolean }) {
  const styles = useStyles();
  const lit = litBars(rms);
  return (
    <View style={styles.meterWrap} accessibilityLabel="Microphone input level">
      {Array.from({ length: METER_BARS }, (_, i) => (
        <View
          key={i}
          style={[
            styles.meterBar,
            { height: 5 + i * 3 },
            i < lit && (low ? styles.meterBarLow : styles.meterBarLit),
          ]}
        />
      ))}
    </View>
  );
}

/** Floating Liquid Glass control bar pinned above the bottom safe area. */
export function ReciteToolbar({
  listening,
  hideUpcoming,
  elapsedSec,
  accuracyPct,
  inputLevel = 0,
  lowInput = false,
  canFinish = false,
  onToggleListen,
  onToggleHideText,
  onPeek,
  onFinish,
}: ReciteToolbarProps) {
  const styles = useStyles();
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const bottom = insets.bottom + t.space.xs;
  // While listening the level meter joins the row. On narrower phones the
  // accuracy figure steps aside for it (it is on the summary anyway), so
  // Finish is never pushed off the edge.
  const showAccuracy = !(listening && width < 420);

  return (
    <GlassBar style={[styles.bar, { bottom }]}>
      {/* timer + live level */}
      <View style={styles.timerWrap}>
        <View style={[styles.recDot, listening && styles.recDotLive]} />
        <Text style={styles.timer} maxFontSizeMultiplier={scaleCap.control}>
          {formatTime(elapsedSec)}
        </Text>
        {listening ? <InputMeter rms={inputLevel} low={lowInput} /> : null}
      </View>

      <Pressable
        style={({ pressed }) => [styles.sideBtn, !hideUpcoming && styles.sideBtnActive, pressed && styles.pressed]}
        onPress={onToggleHideText}
        accessibilityRole="button"
        accessibilityLabel={hideUpcoming ? "Show text" : "Hide text"}
      >
        <Symbol
          name={hideUpcoming ? "eye.slash" : "eye"}
          size={20}
          color={hideUpcoming ? t.c.label : t.c.accentText}
        />
      </Pressable>

      <Pressable
        style={({ pressed }) => [styles.sideBtn, pressed && styles.pressed]}
        onPress={onPeek}
        accessibilityRole="button"
        accessibilityLabel="Hint next word"
      >
        <Symbol name="lightbulb" size={20} color={t.c.label} />
      </Pressable>

      {/* mic */}
      <Pressable
        onPress={() => {
          haptic.tap();
          onToggleListen();
        }}
        accessibilityRole="button"
        accessibilityLabel={listening ? "Stop listening" : "Start listening"}
        style={({ pressed }) => [styles.micBtn, listening && styles.micBtnActive, pressed && styles.pressed]}
      >
        <Symbol
          name={listening ? "stop.fill" : "mic.fill"}
          size={listening ? 22 : 26}
          color={t.c.onAccent}
          weight="semibold"
        />
      </Pressable>

      {/* accuracy */}
      {showAccuracy ? (
        <Text
          style={[styles.accuracy, elapsedSec === 0 && styles.accuracyIdle]}
          maxFontSizeMultiplier={scaleCap.control}
          accessibilityLabel={`Accuracy ${accuracyPct.toFixed(1)} percent`}
        >
          {accuracyPct.toFixed(1)}%
        </Text>
      ) : null}

      {/* finish */}
      <Pressable
        onPress={canFinish ? onFinish : undefined}
        disabled={!canFinish}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel="Finish session"
        accessibilityState={{ disabled: !canFinish }}
        style={({ pressed }) => [styles.finishBtn, pressed && styles.pressed]}
      >
        <Text
          style={[styles.finishText, !canFinish && styles.finishTextDisabled]}
          maxFontSizeMultiplier={scaleCap.control}
        >
          Finish
        </Text>
      </Pressable>
    </GlassBar>
  );
}

const useStyles = makeStyles((t) => ({
  bar: {
    position: "absolute",
    left: t.space.md,
    right: t.space.md,
    height: 72,
    justifyContent: "space-between",
    paddingHorizontal: t.space.sm,
    gap: t.space.xxs,
  },
  pressed: { opacity: 0.6 },
  timerWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: t.space.xxs,
  },
  recDot: {
    width: 7,
    height: 7,
    borderRadius: t.radius.full,
    backgroundColor: t.c.icon,
  },
  recDotLive: { backgroundColor: t.c.danger },
  timer: {
    ...t.type.footnote,
    fontWeight: t.weight.semibold,
    color: t.c.label,
    fontVariant: ["tabular-nums"],
  },
  meterWrap: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 2,
    marginLeft: 2,
    height: 17,
  },
  meterBar: {
    width: 3,
    borderRadius: 1.5,
    backgroundColor: t.c.fillStrong,
  },
  meterBarLit: { backgroundColor: t.c.accent },
  meterBarLow: { backgroundColor: t.c.streak },
  sideBtn: {
    width: t.size.iconButton,
    height: t.size.iconButton,
    borderRadius: t.radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  sideBtnActive: { backgroundColor: t.c.accentFill },
  micBtn: {
    width: 64,
    height: 64,
    borderRadius: t.radius.full,
    backgroundColor: t.c.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  micBtnActive: { backgroundColor: t.c.danger },
  accuracy: {
    ...t.type.footnote,
    fontWeight: t.weight.semibold,
    color: t.c.accentText,
    fontVariant: ["tabular-nums"],
  },
  accuracyIdle: { opacity: 0.4 },
  finishBtn: {
    minHeight: t.size.minTarget,
    justifyContent: "center",
  },
  finishText: { ...t.type.headline, color: t.c.accentText },
  finishTextDisabled: { color: t.c.labelSecondary },
}));
