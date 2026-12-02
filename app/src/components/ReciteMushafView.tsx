import { useMemo } from "react";
import { Pressable, Text, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { FadeIn, FadeInDown, useReducedMotion } from "react-native-reanimated";
import type { FlatLineRef } from "../types/content";
import { Symbol } from "../ui/Symbol";
import { Waveform } from "./ui/Waveform";
import { makeStyles, useTheme } from "../theme/theme";
import { fonts } from "../theme/fonts";
import { alpha, scaleCap } from "../theme/tokens";

type WordState =
  | "hidden"
  | "hiddenCurrent"
  | "upcoming"
  | "current"
  | "recited"
  | "mistake"
  | "mistakeCurrent";

function wordState(
  globalIndex: number,
  activeWordCursor: number,
  hideUpcoming: boolean,
  mistakeGlobalIndices: Set<number>,
  startWord = 0,
): WordState {
  const slipped = mistakeGlobalIndices.has(globalIndex);
  // Words before where the reciter started were never recited: show them neutral.
  if (globalIndex < startWord) return hideUpcoming ? "hidden" : "upcoming";
  if (globalIndex < activeWordCursor) return slipped ? "mistake" : "recited";
  if (globalIndex === activeWordCursor) {
    // A wrong attempt at the word being tested: flag it without revealing it.
    if (slipped) return "mistakeCurrent";
    // Hide mode must hide the word being tested too — revealing it here would
    // hand the reciter the answer. It renders as a dot with the gold bar so the
    // position is still visible; Peek is the deliberate escape hatch.
    return hideUpcoming ? "hiddenCurrent" : "current";
  }
  return hideUpcoming ? "hidden" : "upcoming";
}

interface ReciteMushafViewProps {
  lines: FlatLineRef[];
  activeWordCursor: number;
  /** Slipped words, by index into the session's word list. */
  mistakes: Array<{ globalWordIndex: number }>;
  /** Tapping a slipped word (index into the session's word list). */
  onPressMistake?: (globalWordIndex: number) => void;
  hideUpcoming?: boolean;
  listening?: boolean;
  /** Start-anywhere sessions: the word the reciter began at (words before it are not recited). */
  startWord?: number;
  /** Start-anywhere sessions: true until the engine has found where the reciter is. */
  finding?: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * Focus mode: the line being recited, large and centred in Amiri, with the two
 * lines just finished above it and the next line below, small and dimmed.
 */
export function ReciteMushafView({
  lines,
  activeWordCursor,
  mistakes,
  onPressMistake,
  hideUpcoming = false,
  listening = false,
  startWord = 0,
  finding = false,
  style,
}: ReciteMushafViewProps) {
  const t = useTheme();
  const s = useStyles();
  const reduceMotion = useReducedMotion();

  const mistakeGlobalIndices = useMemo(() => {
    const set = new Set<number>();
    for (const m of mistakes) set.add(m.globalWordIndex);
    return set;
  }, [mistakes]);

  /** Index of each line's first word in the session's word list. */
  const lineStarts = useMemo(() => {
    const starts: number[] = [];
    let g = 0;
    for (const ref of lines) {
      starts.push(g);
      g += ref.line.words.length;
    }
    return starts;
  }, [lines]);

  // Past the last word (the moment before Results) the last line stays in
  // focus, fully recited.
  const activeLineIndex = useMemo(() => {
    for (let li = 0; li < lines.length; li++) {
      if (activeWordCursor < lineStarts[li] + lines[li].line.words.length) return li;
    }
    return Math.max(0, lines.length - 1);
  }, [lines, lineStarts, activeWordCursor]);

  const active = lines[activeLineIndex];
  if (!active) return <View style={[s.root, style]} />;

  // Only lines from where the reciter started count as "just finished".
  const startLineIndex = Math.max(0, lineStarts.findIndex((ls, li) => startWord < ls + lines[li].line.words.length));
  const previous = [activeLineIndex - 2, activeLineIndex - 1].filter((i) => i >= startLineIndex);
  const nextIndex = activeLineIndex + 1 < lines.length ? activeLineIndex + 1 : null;

  /** One line's words, right to left, in the given size. */
  const renderWords = (lineIndex: number, size: "hero" | "small") => {
    const ref = lines[lineIndex];
    const start = lineStarts[lineIndex];
    const hero = size === "hero";
    return ref.line.words.map((word, wi) => {
      const g = start + wi;
      const state = wordState(g, activeWordCursor, hideUpcoming, mistakeGlobalIndices, startWord);
      const key = `${ref.line.id}-${wi}`;
      const fontStyle = hero ? s.wordHero : s.wordSmall;

      if (state === "hidden" || state === "hiddenCurrent" || (state === "mistakeCurrent" && hideUpcoming)) {
        return (
          <View key={key} style={s.wordCell} accessibilityElementsHidden importantForAccessibility="no">
            <Text
              style={[
                fontStyle,
                s.dot,
                state === "mistakeCurrent" && s.dotSlip,
                state === "hiddenCurrent" && s.dotCurrent,
              ]}
              maxFontSizeMultiplier={scaleCap.control}
            >
              •
            </Text>
            {state === "hiddenCurrent" || state === "mistakeCurrent" ? (
              <View style={[s.bar, state === "mistakeCurrent" && s.barSlip]} />
            ) : null}
          </View>
        );
      }

      const text = (
        <Text
          maxFontSizeMultiplier={scaleCap.control}
          style={[
            fontStyle,
            state === "upcoming" && (hero ? s.upcomingHero : s.dim),
            state === "recited" && (hero ? s.recited : s.dim),
            state === "current" && s.current,
            (state === "mistake" || state === "mistakeCurrent") && s.mistake,
          ]}
        >
          {word}
        </Text>
      );

      if (state === "mistake" && onPressMistake) {
        return (
          <Pressable
            key={key}
            onPress={() => onPressMistake(g)}
            hitSlop={hero ? 6 : 12}
            style={({ pressed }) => [s.wordCell, pressed && s.pressed]}
            accessibilityRole="button"
            accessibilityLabel={`${word}, slip`}
            accessibilityHint="Shows what was heard"
          >
            {text}
          </Pressable>
        );
      }
      return (
        <View
          key={key}
          style={s.wordCell}
          accessibilityLabel={state === "mistake" ? `${word}, slip` : undefined}
        >
          {text}
          {state === "current" ? <View style={s.bar} /> : null}
        </View>
      );
    });
  };

  const lineLabel = `Line ${active.globalIndex + 1}${active.sectionTitle ? ` · ${active.sectionTitle}` : ""}`;

  if (finding) {
    return (
      <View style={[s.root, style]}>
        <View style={s.finding} accessibilityLiveRegion="polite">
          <Symbol name="waveform" size={44} color={t.c.accent} />
          <Text style={s.findingTitle}>Start reciting anywhere</Text>
          <Text style={s.findingSub}>
            {listening
              ? "Begin at any line. Mutoon finds your place in a few seconds."
              : "Tap the mic, then begin at any line of the matn."}
          </Text>
          {listening ? <Waveform active bars={5} height={18} width={3} color={t.c.accent} /> : null}
        </View>
      </View>
    );
  }

  return (
    <View style={[s.root, style]}>
      {/* The two lines just finished, small and dimmed, anchored above the active line. */}
      <View style={s.above}>
        {previous.map((li) => (
          <Animated.View
            key={lines[li].line.id}
            entering={reduceMotion ? undefined : FadeIn.duration(280)}
            style={s.smallLine}
          >
            {renderWords(li, "small")}
          </Animated.View>
        ))}
      </View>

      {/* The line being recited. */}
      <Animated.View
        key={active.line.id}
        entering={reduceMotion ? undefined : FadeInDown.duration(360)}
        style={s.activeBlock}
      >
        <View style={s.labelRow}>
          <Text style={s.label} maxFontSizeMultiplier={scaleCap.control} numberOfLines={1}>
            {lineLabel}
          </Text>
          {listening ? (
            <Waveform active bars={3} height={11} width={2.5} color={t.c.accent} />
          ) : null}
        </View>
        <View style={s.heroLine}>{renderWords(activeLineIndex, "hero")}</View>
      </Animated.View>

      {/* The line after, small and dimmed (dots while the text is hidden). */}
      <View style={s.below}>
        {nextIndex != null ? (
          <Animated.View
            key={lines[nextIndex].line.id}
            entering={reduceMotion ? undefined : FadeIn.duration(280)}
            style={s.smallLine}
          >
            {renderWords(nextIndex, "small")}
          </Animated.View>
        ) : null}
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  finding: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: t.space.sm,
    paddingHorizontal: t.space.xxl,
  },
  findingTitle: { ...t.type.title2, color: t.c.label, textAlign: "center" },
  findingSub: { ...t.type.body, color: t.c.labelSecondary, textAlign: "center" },
  root: { flex: 1, paddingHorizontal: t.space.lg, direction: "ltr" },
  // Equal flex above and below puts the active line in the upper middle once
  // the screen reserves room for the toolbar at the bottom.
  above: {
    flex: 1,
    justifyContent: "flex-end",
    overflow: "hidden",
    gap: t.space.xs,
    paddingBottom: t.space.lg,
  },
  below: { flex: 1, overflow: "hidden", paddingTop: t.space.lg },
  activeBlock: { alignItems: "center", gap: t.space.xs },
  labelRow: { flexDirection: "row", alignItems: "center", gap: t.space.xs },
  label: {
    ...t.type.footnote,
    fontWeight: t.weight.semibold,
    color: t.c.labelSecondary,
    fontVariant: ["tabular-nums"],
  },
  heroLine: {
    width: "100%",
    flexDirection: "row-reverse",
    flexWrap: "wrap",
    justifyContent: "center",
    alignItems: "flex-start",
    columnGap: t.space.xs,
    direction: "ltr",
  },
  smallLine: {
    width: "100%",
    flexDirection: "row-reverse",
    flexWrap: "wrap",
    justifyContent: "center",
    alignItems: "flex-start",
    columnGap: 6,
    direction: "ltr",
  },
  wordCell: { alignItems: "center" },
  pressed: { opacity: 0.6 },
  wordHero: {
    ...t.arabic.recite,
    color: t.c.label,
    textAlign: "center",
    writingDirection: "rtl",
    includeFontPadding: false,
  },
  wordSmall: {
    ...t.arabic.reciteSmall,
    color: t.c.labelSecondary,
    textAlign: "center",
    writingDirection: "rtl",
    includeFontPadding: false,
  },
  /** Words still to come on the active line, when the text is shown. */
  upcomingHero: { color: alpha(t.c.label, 35) },
  dim: { color: t.c.labelSecondary },
  recited: { color: t.c.accentText },
  current: { color: t.c.label },
  mistake: {
    color: t.c.dangerText,
    textDecorationLine: "underline",
    textDecorationColor: t.c.dangerText,
    fontFamily: fonts.arabicBold,
  },
  dot: { color: alpha(t.c.label, 35), paddingHorizontal: 2 },
  dotCurrent: { color: t.c.goldText },
  dotSlip: { color: t.c.dangerText },
  /** The gold bar under the word being recited. */
  bar: {
    height: 3,
    alignSelf: "stretch",
    minWidth: 14,
    marginTop: -t.space.xs,
    borderRadius: t.radius.full,
    backgroundColor: t.c.gold,
  },
  barSlip: { backgroundColor: t.c.danger },
}));
