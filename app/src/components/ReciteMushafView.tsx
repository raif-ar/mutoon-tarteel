import { memo, useCallback, useEffect, useMemo, useRef } from "react";
import {
  ScrollView,
  Text,
  View,
  type LayoutChangeEvent,
  type NativeSyntheticEvent,
  type StyleProp,
  type TextLayoutEventData,
  type ViewStyle,
} from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import type { FlatLineRef } from "../types/content";
import { Symbol } from "../ui/Symbol";
import { makeStyles, useTheme } from "../theme/theme";
import { alpha, scaleCap } from "../theme/tokens";

/**
 * Recite as one continuous page. The matn flows like a mushaf page, line after
 * line with a gold line number between them. With the text hidden, each word
 * appears in place the moment it is recited: the newest word in emerald, the
 * rest in ink, a slip in red. Nothing slides, swaps or re-centres.
 */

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
  /** Space the page keeps clear at the bottom (the floating toolbar). */
  bottomInset?: number;
  style?: StyleProp<ViewStyle>;
}

/** Lines shown past the current one while the text is visible. */
const LOOKAHEAD = 4;
/** When the page moves, the current row lands this far down the visible page. */
const FOCUS_AT = 0.22;
/** After the reciter scrolls by hand, the page stops following for this long. */
const HAND_SCROLL_MS = 5000;

const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";
const arabicNumber = (n: number) => String(n).replace(/\d/g, (d) => AR_DIGITS[Number(d)]);

type Tone = "ink" | "newest" | "upcoming" | "before" | "slip";

/** One matn line inside the page's paragraph: its words, then its number. */
const LineSpan = memo(function LineSpan({
  words,
  number,
  tones,
  caret,
  onPressWord,
}: {
  words: string[];
  number: number;
  /** One tone per word; null = not drawn yet. */
  tones: string;
  /** Index of the word under test when it shows as a placeholder (-1 = none); "s" suffix = a wrong attempt. */
  caret: string;
  onPressWord?: (wordIndex: number) => void;
}) {
  const s = useStyles();
  const toneOf = tones.split(",");
  const [caretAtRaw, caretKind] = caret.split(":");
  const caretAt = Number(caretAtRaw);
  const out: React.ReactNode[] = [];
  let lineComplete = true;
  for (let wi = 0; wi < words.length; wi++) {
    const tone = toneOf[wi] as Tone | "";
    if (wi === caretAt) {
      // The word being tested stays unrevealed: a short kashida marks its place.
      out.push(
        <Text key={`c${wi}`} style={caretKind === "s" ? s.caretSlip : s.caret}>
          {"ـــ "}
        </Text>,
      );
      lineComplete = false;
      continue;
    }
    if (!tone) {
      lineComplete = false;
      continue;
    }
    const slip = tone === "slip";
    out.push(
      <Text
        key={wi}
        style={s[tone]}
        onPress={slip && onPressWord ? () => onPressWord(wi) : undefined}
        accessibilityLabel={slip ? `${words[wi]}, slip` : undefined}
        accessibilityRole={slip && onPressWord ? "button" : undefined}
      >
        {words[wi]}
        {/* The last word holds on to its line number, so the number never wraps alone. */}
        {wi === words.length - 1 ? "\u00A0" : " "}
      </Text>,
    );
  }
  if (lineComplete) {
    out.push(
      <Text key="n" style={s.number} accessibilityLabel={`end of line ${number}`}>
        {`﴿${arabicNumber(number)}﴾ `}
      </Text>,
    );
  }
  return <>{out}</>;
});

/** Character length of what a LineSpan draws, to map the cursor onto laid-out text lines. */
function spanLength(words: string[], tones: string[], caretAt: number): number {
  let n = 0;
  let complete = true;
  for (let wi = 0; wi < words.length; wi++) {
    if (wi === caretAt) {
      n += 4;
      complete = false;
    } else if (tones[wi]) n += words[wi].length + 1;
    else complete = false;
  }
  return n;
}

export function ReciteMushafView({
  lines,
  activeWordCursor,
  mistakes,
  onPressMistake,
  hideUpcoming = false,
  listening = false,
  startWord = 0,
  finding = false,
  bottomInset = 0,
  style,
}: ReciteMushafViewProps) {
  const t = useTheme();
  const s = useStyles();
  const reduceMotion = useReducedMotion();

  const slips = useMemo(() => new Set(mistakes.map((m) => m.globalWordIndex)), [mistakes]);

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

  const lineOfWord = useCallback(
    (g: number) => {
      for (let li = 0; li < lines.length; li++) {
        if (g < lineStarts[li] + lines[li].line.words.length) return li;
      }
      return Math.max(0, lines.length - 1);
    },
    [lines, lineStarts],
  );

  const cursor = Math.max(activeWordCursor, startWord);
  const firstLine = lineOfWord(startWord);
  const activeLine = lineOfWord(cursor);
  const lastLine = Math.min(lines.length - 1, hideUpcoming ? activeLine : activeLine + LOOKAHEAD);

  /** Per line: the tone of each word ("" = not drawn) and where the placeholder sits. */
  const lineView = (li: number) => {
    const start = lineStarts[li];
    const words = lines[li].line.words;
    const tones: string[] = [];
    let caretAt = -1;
    let caretKind = "";
    for (let wi = 0; wi < words.length; wi++) {
      const g = start + wi;
      if (g < startWord) tones.push(hideUpcoming ? "" : "before");
      else if (g < cursor) tones.push(slips.has(g) ? "slip" : g === cursor - 1 ? "newest" : "ink");
      else if (g === cursor) {
        if (hideUpcoming) {
          tones.push("");
          if (listening || slips.has(g)) {
            caretAt = wi;
            caretKind = slips.has(g) ? "s" : "";
          }
        } else tones.push(slips.has(g) ? "slip" : "upcoming");
      } else tones.push(hideUpcoming ? "" : "upcoming");
    }
    return { tones, caretAt, caret: `${caretAt}:${caretKind}` };
  };

  // Sections that the drawn range touches, each one paragraph under its title.
  const blocks = useMemo(() => {
    const out: Array<{ key: string; title: string; from: number; to: number }> = [];
    for (let li = firstLine; li <= lastLine && li < lines.length; li++) {
      const prev = out[out.length - 1];
      if (prev && lines[li].sectionId === lines[prev.to].sectionId) prev.to = li;
      else out.push({ key: lines[li].sectionId, title: lines[li].sectionTitle, from: li, to: li });
    }
    return out;
  }, [firstLine, lastLine, lines]);

  // --- Following the reciter -------------------------------------------------
  const scroll = useRef<ScrollView>(null);
  const viewport = useRef(0);
  const scrollY = useRef(0);
  const handUntil = useRef(0);
  const blockY = useRef<Record<string, number>>({});
  const textY = useRef<Record<string, number>>({});
  const textLines = useRef<Record<string, Array<{ y: number; len: number; height: number }>>>({});

  /** Character offset of the cursor within its block's paragraph. */
  const cursorOffset = (blockFrom: number) => {
    let n = 0;
    for (let li = blockFrom; li < activeLine; li++) {
      const v = lineView(li);
      n += spanLength(lines[li].line.words, v.tones, v.caretAt);
      const complete = v.tones.every((x) => x) && v.caretAt < 0;
      if (complete) n += `﴿${arabicNumber(lines[li].globalIndex + 1)}﴾ `.length;
    }
    const v = lineView(activeLine);
    const words = lines[activeLine].line.words;
    const upTo = cursor - lineStarts[activeLine];
    for (let wi = 0; wi < Math.min(upTo, words.length); wi++) {
      if (wi === v.caretAt) n += 4;
      else if (v.tones[wi]) n += words[wi].length + 1;
    }
    return n;
  };

  const follow = () => {
    if (Date.now() < handUntil.current || !viewport.current) return;
    const block = blocks.find((b) => activeLine >= b.from && activeLine <= b.to);
    if (!block) return;
    const laid = textLines.current[block.key];
    const by = blockY.current[block.key];
    const ty = textY.current[block.key];
    if (laid == null || by == null || ty == null) return;
    const offset = cursorOffset(block.from);
    let acc = 0;
    let y = laid.length ? laid[laid.length - 1].y : 0;
    for (const l of laid) {
      if (offset <= acc + l.len) {
        y = l.y;
        break;
      }
      acc += l.len;
    }
    // The page fills downward and stays still, like turning to a fresh page: it
    // only moves once the reciter's row nears the toolbar (or is off the top).
    const rowTop = by + ty + y;
    const visibleTop = scrollY.current;
    const visibleBottom = scrollY.current + viewport.current - bottomInset;
    const rowHeight = 56;
    if (rowTop >= visibleTop && rowTop + rowHeight * 1.25 <= visibleBottom) return;
    const target = Math.max(0, rowTop - viewport.current * FOCUS_AT);
    scroll.current?.scrollTo({ y: target, animated: !reduceMotion });
  };

  // Re-follow whenever the cursor moves (forwards or back) or the view changes.
  useEffect(() => {
    follow();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cursor, hideUpcoming, startWord, finding]);

  const onTextLayout = (key: string) => (e: NativeSyntheticEvent<TextLayoutEventData>) => {
    textLines.current[key] = e.nativeEvent.lines.map((l) => ({ y: l.y, len: l.text.length, height: l.height }));
    follow();
  };

  if (finding) {
    return (
      <View style={[s.root, style]}>
        <View style={[s.finding, { paddingBottom: bottomInset }]} accessibilityLiveRegion="polite">
          <Symbol name="waveform" size={36} color={t.c.accent} />
          <Text style={s.findingTitle}>Start reciting anywhere</Text>
          <Text style={s.findingSub}>
            {listening
              ? "Begin at any line. Your place shows here as soon as it is found."
              : "Tap the mic, then begin at any line of the matn."}
          </Text>
        </View>
      </View>
    );
  }

  return (
    <ScrollView
      ref={scroll}
      style={[s.root, style]}
      contentContainerStyle={[s.page, { paddingBottom: bottomInset + 320 }]}
      onLayout={(e: LayoutChangeEvent) => (viewport.current = e.nativeEvent.layout.height)}
      onScroll={(e) => (scrollY.current = e.nativeEvent.contentOffset.y)}
      scrollEventThrottle={32}
      onScrollBeginDrag={() => (handUntil.current = Date.now() + HAND_SCROLL_MS)}
      showsVerticalScrollIndicator={false}
    >
      {blocks.map((b) => (
        <View
          key={b.key}
          style={s.block}
          onLayout={(e) => {
            blockY.current[b.key] = e.nativeEvent.layout.y;
          }}
        >
          <View style={s.heading} accessibilityRole="header">
            <View style={s.rule} />
            <Text style={s.headingText} numberOfLines={1} maxFontSizeMultiplier={scaleCap.control}>
              {b.title}
            </Text>
            <View style={s.rule} />
          </View>
          <Text
            style={s.paragraph}
            onTextLayout={onTextLayout(b.key)}
            onLayout={(e) => {
              textY.current[b.key] = e.nativeEvent.layout.y;
            }}
            maxFontSizeMultiplier={scaleCap.control}
          >
            {Array.from({ length: b.to - b.from + 1 }, (_, i) => {
              const li = b.from + i;
              const v = lineView(li);
              const start = lineStarts[li];
              return (
                <LineSpan
                  key={lines[li].line.id}
                  words={lines[li].line.words}
                  number={lines[li].globalIndex + 1}
                  tones={v.tones.join(",")}
                  caret={v.caret}
                  onPressWord={onPressMistake ? (wi) => onPressMistake(start + wi) : undefined}
                />
              );
            })}
          </Text>
        </View>
      ))}
    </ScrollView>
  );
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1 },
  page: { paddingHorizontal: t.space.lg, paddingTop: t.space.md },
  block: { marginBottom: t.space.xl },
  // A section opens like a surah: its title in gold calligraphy between two hairlines.
  heading: {
    flexDirection: "row",
    alignItems: "center",
    gap: t.space.sm,
    marginBottom: t.space.xs,
  },
  rule: { flex: 1, height: 1, backgroundColor: alpha(t.c.gold, 55) },
  headingText: {
    ...t.arabic.display,
    fontSize: 22,
    lineHeight: 40,
    color: t.c.goldText,
    writingDirection: "rtl",
    flexShrink: 1,
  },
  paragraph: {
    ...t.arabic.recite,
    fontSize: 26,
    lineHeight: 56,
    color: t.c.label,
    textAlign: "right",
    writingDirection: "rtl",
  },
  ink: { color: t.c.label },
  newest: { color: t.c.accentText },
  upcoming: { color: alpha(t.c.label, 30) },
  before: { color: alpha(t.c.label, 30) },
  slip: { color: t.c.dangerText },
  number: { color: t.c.goldText, fontSize: 18 },
  caret: { color: t.c.gold },
  caretSlip: { color: t.c.danger },
  finding: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: t.space.sm,
    paddingHorizontal: t.space.xxl,
  },
  findingTitle: { ...t.type.title3, color: t.c.label, textAlign: "center" },
  findingSub: { ...t.type.subhead, color: t.c.labelSecondary, textAlign: "center" },
}));
