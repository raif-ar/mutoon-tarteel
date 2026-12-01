import { Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { makeStyles, useTheme } from "../theme/theme";
import { scaleCap } from "../theme/tokens";
import { GlassBar, Orb, Symbol } from "../ui";

/** The glass bar's height. */
const BAR_HEIGHT = 72;
/** The Orb's halo box (80 + 28) rises this far above the bar. */
const ORB_RISE = (80 + 28 - BAR_HEIGHT) / 2;
/** Height the toolbar takes above its bottom inset, for anything that must sit clear of it. */
export const RECITE_TOOLBAR_CLEARANCE = BAR_HEIGHT + ORB_RISE;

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
  const bottom = insets.bottom + t.space.xs;

  // Left group, a gap the width of the Orb, right group: the Orb sits at the
  // exact centre and never moves when the meter appears.
  return (
    <View style={[styles.wrap, { bottom }]}>
      {/* The glass is the background only, so the Orb can rise out of it. */}
      <GlassBar style={styles.glass}>{null}</GlassBar>
      <View style={styles.row}>
        <View style={styles.side}>
          {/* timer, with the record dot and live level under it */}
          <View style={styles.timerWrap}>
            <Text
              style={styles.timer}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
              maxFontSizeMultiplier={scaleCap.control}
            >
              {formatTime(elapsedSec)}
            </Text>
            <View style={styles.levelRow}>
              <View style={[styles.recDot, listening && styles.recDotLive]} />
              {listening ? <InputMeter rms={inputLevel} low={lowInput} /> : null}
            </View>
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
        </View>

        <View style={styles.orbGap} />

        <View style={[styles.side, styles.sideEnd]}>
          {/* accuracy */}
          <Text
            style={[styles.accuracy, elapsedSec === 0 && styles.accuracyIdle]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.75}
            maxFontSizeMultiplier={scaleCap.control}
            accessibilityLabel={`Accuracy ${accuracyPct.toFixed(1)} percent`}
          >
            {accuracyPct.toFixed(1)}%
          </Text>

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
        </View>
      </View>

      {/* The shared record orb, centred over the bar (it plays its own tap haptic). */}
      <View style={styles.orbLayer} pointerEvents="box-none">
        {/* An 80pt box: the halo draws past it but never takes a neighbour's touches. */}
        <View style={styles.orbBox}>
          <Orb
            size={80}
            icon="mic.fill"
            activeIcon="stop.fill"
            active={listening}
            onPress={onToggleListen}
            accessibilityLabel={listening ? "Stop listening" : "Start listening"}
          />
        </View>
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  wrap: {
    position: "absolute",
    left: t.space.md,
    right: t.space.md,
    height: BAR_HEIGHT,
  },
  glass: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 },
  row: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: t.space.xxs,
  },
  side: { flex: 1, flexDirection: "row", alignItems: "center", minWidth: 0 },
  sideEnd: { justifyContent: "flex-end", gap: t.space.sm, paddingRight: t.space.xs },
  orbGap: { width: 84 },
  orbLayer: {
    position: "absolute",
    left: 0,
    right: 0,
    top: -ORB_RISE,
    bottom: -ORB_RISE,
    alignItems: "center",
    justifyContent: "center",
  },
  orbBox: { width: 80, height: 80, alignItems: "center", justifyContent: "center", overflow: "visible" },
  pressed: { opacity: 0.6 },
  // Shrinks first, so the two buttons beside it keep their 44pt.
  timerWrap: { flex: 1, minWidth: 0, alignItems: "center", gap: 2 },
  levelRow: { flexDirection: "row", alignItems: "center", gap: t.space.xxs, height: 17 },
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
