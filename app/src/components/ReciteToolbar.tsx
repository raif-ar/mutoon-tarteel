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
  return `${m}:${String(s).padStart(2, "0")}`;
}



/** Floating Liquid Glass control bar pinned above the bottom safe area. */
export function ReciteToolbar({
  listening,
  hideUpcoming,
  mistakeCount,
  elapsedSec,
  // The live level now shows as the record orb's halo; the "mic seems
  // quiet" banner still covers low input.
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
          {/* elapsed time in one quiet capsule; the dot turns red while listening */}
          <View
            style={styles.timerPill}
            accessible
            accessibilityLabel={`${listening ? "Recording" : "Paused"}, ${formatTime(elapsedSec)}${
              mistakeCount ? `, ${mistakeCount} ${mistakeCount === 1 ? "slip" : "slips"}` : ""
            }`}
          >
            <View style={[styles.recDot, listening && styles.recDotLive]} />
            <Text style={styles.timer} numberOfLines={1} maxFontSizeMultiplier={scaleCap.control}>
              {formatTime(elapsedSec)}
            </Text>
            {/* Slips so far, in red, once there is one. */}
            {mistakeCount > 0 ? (
              <>
                <View style={styles.pillRule} />
                <Text style={styles.slipCount} numberOfLines={1} maxFontSizeMultiplier={scaleCap.control}>
                  {mistakeCount}
                </Text>
              </>
            ) : null}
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

        </View>

        <View style={styles.orbGap} />

        <View style={[styles.side, styles.sideEnd]}>
          {/* Accuracy lives on the summary; the bar keeps only what you use while reciting. */}
          <Pressable
            style={({ pressed }) => [styles.sideBtn, pressed && styles.pressed]}
            onPress={onPeek}
            accessibilityRole="button"
            accessibilityLabel="Hint next word"
          >
            <Symbol name="lightbulb" size={20} color={t.c.label} />
          </Pressable>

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
  side: { flex: 1, flexDirection: "row", alignItems: "center", minWidth: 0, gap: t.space.xxs, paddingLeft: t.space.xs },
  sideEnd: { justifyContent: "flex-end", gap: t.space.xs, paddingRight: t.space.xs },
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
  timerPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    height: 32,
    paddingHorizontal: 9,
    borderRadius: t.radius.full,
    backgroundColor: t.c.fill,
    flexShrink: 0,
  },
  pillRule: { width: 1, height: 14, backgroundColor: t.c.separator },
  slipCount: {
    ...t.type.footnote,
    fontWeight: t.weight.semibold,
    color: t.c.dangerText,
    fontVariant: ["tabular-nums"],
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
