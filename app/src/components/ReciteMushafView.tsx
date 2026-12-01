import { useEffect, useMemo, useRef } from "react";
import {
  ScrollView,
  Text,
  View,
  type ViewStyle,
} from "react-native";
import type { FlatLineRef } from "../types/content";
import { arabicWordStyle } from "./ArabicText";
import { Waveform } from "./ui/Waveform";
import { makeStyles, useTheme } from "../theme/theme";
import { fonts } from "../theme/fonts";
import { alpha, scaleCap } from "../theme/tokens";
import { Symbol } from "../ui";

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
  mistakeGlobalIndices: Set<number>
): WordState {
  const slipped = mistakeGlobalIndices.has(globalIndex);
  if (globalIndex < activeWordCursor) return slipped ? "mistake" : "recited";
  if (globalIndex === activeWordCursor) {
    // A wrong attempt at the word being tested: flag it without revealing it.
    if (slipped) return "mistakeCurrent";
    // Hide mode must hide the word being tested too — revealing it here would
    // hand the reciter the answer. It renders as an accented dot so the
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
  style?: ViewStyle;
}

export function ReciteMushafView({
  lines,
  activeWordCursor,
  mistakes,
  onPressMistake,
  hideUpcoming = false,
  listening = false,
  style,
}: ReciteMushafViewProps) {
  const t = useTheme();
  const styles = useStyles();
  const scrollRef = useRef<ScrollView>(null);
  const lineOffsets = useRef<number[]>([]);

  const mistakeGlobalIndices = useMemo(() => {
    const set = new Set<number>();
    for (const m of mistakes) set.add(m.globalWordIndex);
    return set;
  }, [mistakes]);

  const activeLineIndex = useMemo(() => {
    let g = 0;
    for (let li = 0; li < lines.length; li++) {
      const count = lines[li].line.words.length;
      if (activeWordCursor < g + count) return li;
      g += count;
    }
    return lines.length;
  }, [lines, activeWordCursor]);

  useEffect(() => {
    const y = lineOffsets.current[activeLineIndex];
    if (y != null) {
      scrollRef.current?.scrollTo({ y: Math.max(0, y - 150), animated: true });
    }
  }, [activeLineIndex]);

  let runningGlobal = 0;

  return (
    <ScrollView
      ref={scrollRef}
      style={[styles.scroll, style]}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {lines.map((ref, lineIndex) => {
        const lineWordStart = runningGlobal;
        const wordCount = ref.line.words.length;
        const lineEnd = lineWordStart + wordCount;
        const isActiveLine =
          activeWordCursor >= lineWordStart && activeWordCursor < lineEnd;
        const isDoneLine = activeWordCursor >= lineEnd;
        const lineHasMistake = ref.line.words.some((_, wi) =>
          mistakeGlobalIndices.has(lineWordStart + wi)
        );
        // The matn's own line number, so it matches the header and the review list.
        const lineNum = ref.globalIndex + 1;
        const showSection =
          lineIndex === 0 ||
          lines[lineIndex - 1].sectionTitle !== ref.sectionTitle;
        // Each section's lines form one inset-grouped list, as on Listen.
        const lastInSection =
          lineIndex === lines.length - 1 ||
          lines[lineIndex + 1].sectionTitle !== ref.sectionTitle;

        const lineEl = (
          <View
            key={ref.line.id}
            style={[
              styles.verseCard,
              showSection && styles.verseFirst,
              lastInSection && styles.verseLast,
              isActiveLine && styles.verseCardActive,
            ]}
          >
            {/* badge */}
            <View
              style={[
                styles.badge,
                isActiveLine && styles.badgeActive,
                isDoneLine && styles.badgeDone,
              ]}
            >
              {isDoneLine ? (
                <Symbol
                  name="checkmark"
                  size={13}
                  weight="bold"
                  color={lineHasMistake ? t.c.dangerText : t.c.accentText}
                />
              ) : (
                <Text
                  style={[styles.badgeNum, isActiveLine && styles.badgeNumActive]}
                  maxFontSizeMultiplier={scaleCap.control}
                >
                  {String(lineNum)}
                </Text>
              )}
            </View>

            {/* text */}
            <View style={styles.lineTextWrap}>
              <View style={styles.wordRow}>
                {ref.line.words.map((word, wordIndex) => {
                  const globalIndex = runningGlobal;
                  runningGlobal += 1;
                  const state = wordState(
                    globalIndex,
                    activeWordCursor,
                    hideUpcoming,
                    mistakeGlobalIndices
                  );
                  if (
                    state === "hidden" ||
                    state === "hiddenCurrent" ||
                    (state === "mistakeCurrent" && hideUpcoming)
                  ) {
                    return (
                      <Text
                        key={`${ref.line.id}-${wordIndex}`}
                        style={arabicWordStyle([
                          styles.hiddenWord,
                          state === "hiddenCurrent" && styles.hiddenCurrentWord,
                          state === "mistakeCurrent" && styles.hiddenSlipWord,
                        ])}
                        maxFontSizeMultiplier={scaleCap.control}
                      >
                        •
                      </Text>
                    );
                  }
                  return (
                    <Text
                      key={`${ref.line.id}-${wordIndex}`}
                      maxFontSizeMultiplier={scaleCap.control}
                      style={arabicWordStyle([
                        styles.word,
                        state === "upcoming" &&
                          (isActiveLine
                            ? styles.upcomingActiveLineWord
                            : styles.upcomingWord),
                        state === "recited" &&
                          (isDoneLine ? styles.doneLineWord : styles.recitedWord),
                        state === "current" && styles.currentWord,
                        (state === "mistake" || state === "mistakeCurrent") &&
                          styles.mistakeWord,
                      ])}
                      onPress={
                        state === "mistake" && onPressMistake
                          ? () => onPressMistake(globalIndex)
                          : undefined
                      }
                      suppressHighlighting
                      accessibilityRole={state === "mistake" && onPressMistake ? "button" : undefined}
                      accessibilityLabel={state === "mistake" ? `${word}, slip` : undefined}
                    >
                      {word}
                    </Text>
                  );
                })}
              </View>
            </View>

            {isActiveLine && listening ? (
              <View style={styles.waveWrap}>
                <Waveform
                  active
                  bars={3}
                  height={11}
                  width={2.5}
                  color={t.tint(60)}
                />
              </View>
            ) : null}
          </View>
        );

        return (
          <View
            key={`block-${ref.line.id}`}
            onLayout={(e) => {
              // Y relative to ScrollView content (block is a direct child), not the inner verse row.
              lineOffsets.current[lineIndex] = e.nativeEvent.layout.y;
            }}
          >
            {showSection && ref.sectionTitle ? (
              <Text style={styles.sectionLabel} accessibilityRole="header" maxFontSizeMultiplier={scaleCap.control}>
                {ref.sectionTitle}
              </Text>
            ) : null}
            {lineEl}
          </View>
        );
      })}
      <View style={{ height: 140 }} />
    </ScrollView>
  );
}

const useStyles = makeStyles((t) => ({
  scroll: { flex: 1 },
  // The lines sit in one inset-grouped list, like Listen and the line
  // picker; section names are its section headers.
  content: {
    paddingTop: t.space.sm,
    paddingBottom: t.space.xl,
  },
  sectionLabel: {
    ...t.type.footnote,
    fontWeight: t.weight.semibold,
    color: t.c.labelSecondary,
    textAlign: "right",
    writingDirection: "rtl",
    marginHorizontal: t.space.xl,
    marginTop: t.space.lg,
    marginBottom: t.space.xs,
  },
  verseCard: {
    position: "relative",
    marginHorizontal: t.space.md,
    paddingVertical: t.space.sm,
    paddingHorizontal: t.space.md,
    backgroundColor: t.c.surface,
    borderBottomWidth: 0.5,
    borderBottomColor: t.c.separator,
    flexDirection: "row-reverse",
    direction: "ltr",
    alignItems: "flex-start",
    gap: t.space.sm,
  },
  verseFirst: { borderTopLeftRadius: t.radius.lg, borderTopRightRadius: t.radius.lg },
  verseLast: {
    borderBottomLeftRadius: t.radius.lg,
    borderBottomRightRadius: t.radius.lg,
    borderBottomWidth: 0,
  },
  verseCardActive: {
    backgroundColor: t.c.accentFill,
  },
  waveWrap: {
    position: "absolute",
    top: t.space.sm,
    left: t.space.sm,
  },
  badge: {
    width: 28,
    height: 28,
    borderRadius: t.radius.full,
    flexShrink: 0,
    marginTop: 6,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: t.c.accentFill,
  },
  badgeActive: {
    backgroundColor: t.c.accent,
  },
  badgeDone: {
    backgroundColor: t.c.accentFill,
  },
  badgeNum: {
    ...t.type.caption,
    fontWeight: t.weight.semibold,
    color: t.c.accentText,
    textAlign: "center",
    includeFontPadding: false,
    fontVariant: ["tabular-nums"],
  },
  badgeNumActive: {
    color: t.c.onAccent,
  },
  lineTextWrap: {
    flex: 1,
    flexGrow: 1,
    minWidth: 0,
    marginTop: t.space.xxs,
    direction: "ltr",
  },
  wordRow: {
    width: "100%",
    flexDirection: "row-reverse",
    flexWrap: "wrap",
    justifyContent: "flex-start",
    alignItems: "center",
    columnGap: 6,
    rowGap: t.space.xxs,
    direction: "ltr",
  },
  word: {
    ...t.arabic.verse,
    color: t.c.label,
    textAlign: "right",
    writingDirection: "rtl",
    includeFontPadding: false,
  },
  /** Words on lines not yet reached. */
  upcomingWord: {
    color: alpha(t.c.label, 80),
  },
  /** Words still to come on the active line. */
  upcomingActiveLineWord: {
    color: alpha(t.c.label, 32),
  },
  recitedWord: {
    color: t.c.accentText,
  },
  doneLineWord: {
    color: t.c.labelSecondary,
  },
  currentWord: {
    color: t.c.accentText,
    backgroundColor: t.c.accentFill,
    borderRadius: t.radius.xs,
  },
  mistakeWord: {
    color: t.c.dangerText,
    textDecorationLine: "underline",
    fontFamily: fonts.arabicBold,
  },
  hiddenWord: {
    color: t.c.labelSecondary,
    fontSize: 14,
    lineHeight: t.arabic.verse.lineHeight,
    paddingHorizontal: 2,
  },
  hiddenCurrentWord: {
    color: t.c.accentText,
    fontSize: 18,
    backgroundColor: t.c.accentFill,
    borderRadius: t.radius.xs,
  },
  hiddenSlipWord: {
    color: t.c.dangerText,
    fontSize: 18,
    backgroundColor: t.c.dangerFill,
    borderRadius: t.radius.xs,
  },
}));
