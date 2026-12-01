import { BlurView } from "expo-blur";
import { useLocalSearchParams, useRouter } from "expo-router";
import * as Speech from "expo-speech";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  MicIcon,
  PauseIcon,
  PlayIcon,
  RepeatIcon,
} from "../../../src/components/MutoonIcons";
import { ArabicText } from "../../../src/components/ArabicText";
import { LineBadge } from "../../../src/components/ui/LineRow";
import { Press } from "../../../src/components/ui/Press";
import { ScreenHeader } from "../../../src/components/ui/ScreenHeader";
import { getMatn } from "../../../src/lib/content/loader";
import { planFromParams, reciteParams } from "../../../src/lib/recite/session";
import { fonts } from "../../../src/theme/fonts";
import { makeStyles, useTheme } from "../../../src/theme/theme";
import { scaleCap } from "../../../src/theme/tokens";

const CAPSULE_HEIGHT = 72;

export default function ListenScreen() {
  const { id, start, end } = useLocalSearchParams<{
    id: string;
    start?: string;
    end?: string;
  }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const t = useTheme();
  const s = useStyles();
  const matn = getMatn(id);
  // Same clamping as Recite, so "Recite" from here covers exactly these lines.
  const lines = useMemo(
    () => planFromParams(matn, { id, start, end }).lines,
    [matn, id, start, end]
  );
  const first = lines[0];
  const last = lines[lines.length - 1];
  const empty = lines.length === 0;

  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [repeat, setRepeat] = useState(1);

  // Speech callbacks fire long after the render that started them, so playback
  // reads and writes this ref; the state above only mirrors it for drawing.
  // `run` changes whenever speech is started or cut off, which lets a callback
  // from an earlier utterance see that it is out of date and do nothing.
  const live = useRef({ index: 0, count: 0, repeat: 1, playing: false, run: 0 });

  const scrollRef = useRef<ScrollView>(null);
  const lineOffsets = useRef<number[]>([]);

  useEffect(() => {
    const y = lineOffsets.current[index];
    if (y != null) {
      scrollRef.current?.scrollTo({ y: Math.max(0, y - 150), animated: true });
    }
  }, [index]);

  useEffect(() => {
    const state = live.current;
    return () => {
      state.run += 1;
      Speech.stop();
    };
  }, []);

  const halt = () => {
    live.current.run += 1;
    Speech.stop();
  };

  const setPlayingBoth = (value: boolean) => {
    live.current.playing = value;
    setPlaying(value);
  };

  const select = (i: number) => {
    live.current.index = i;
    live.current.count = 0;
    setIndex(i);
  };

  const speak = (i: number) => {
    const state = live.current;
    const ref = lines[i];
    if (!ref) return;
    state.run += 1;
    const run = state.run;
    // speak() queues behind whatever is still being said, so cut that off first.
    Speech.stop();
    Speech.speak(ref.line.text_ar, {
      language: "ar",
      onDone: () => {
        if (state.run !== run) return;
        state.count += 1;
        if (state.count < state.repeat) {
          speak(i);
        } else if (i < lines.length - 1) {
          select(i + 1);
          speak(i + 1);
        } else {
          state.count = 0;
          setPlayingBoth(false);
        }
      },
      onError: () => {
        if (state.run !== run) return;
        setPlayingBoth(false);
      },
    });
  };

  const jump = (i: number) => {
    if (empty) return;
    const target = Math.max(0, Math.min(lines.length - 1, i));
    select(target);
    if (live.current.playing) speak(target);
  };

  const togglePlay = () => {
    if (live.current.playing) {
      halt();
      setPlayingBoth(false);
      return;
    }
    if (empty) return;
    setPlayingBoth(true);
    speak(live.current.index);
  };

  const cycleRepeat = () => {
    const state = live.current;
    state.repeat = state.repeat === 1 ? 3 : state.repeat === 3 ? 5 : 1;
    setRepeat(state.repeat);
  };

  const recite = () => {
    if (!first || !last) return;
    halt();
    setPlayingBoth(false);
    router.replace({
      pathname: "/matn/[id]/recite",
      params: reciteParams(id, first.globalIndex, last.globalIndex),
    });
  };

  // The screen stays mounted while it slides away, so stop before leaving.
  const goBack = () => {
    halt();
    setPlayingBoth(false);
    router.back();
  };

  const capsuleBottom = Math.max(insets.bottom, t.space.sm) + t.space.xs;
  // Five 44pt controls do not fit a 375pt phone at the full gap.
  const gap = width < 390 ? t.space.xs : t.space.sm;
  // The Recite label fits at the default text size from 345pt; larger text needs a wide phone.
  const showReciteLabel = fontScale <= 1 ? width >= 345 : width >= 430;
  const repeating = repeat > 1;

  return (
    <View style={[s.root, { paddingTop: insets.top }]}>
      <ScreenHeader
        title="Listen"
        onBack={goBack}
        subtitle={
          first && last ? (
            <>
              {/* A leading left-to-right mark keeps the Arabic title first. */}
              {"‎"}
              <Text style={s.subtitleAr}>{first.sectionTitle}</Text>
              {` · lines ${first.globalIndex + 1}–${last.globalIndex + 1}`}
            </>
          ) : undefined
        }
      />

      <ScrollView
        ref={scrollRef}
        style={s.scroll}
        contentContainerStyle={{
          paddingTop: t.space.xs,
          paddingBottom: capsuleBottom + CAPSULE_HEIGHT + t.space.xl,
        }}
        showsVerticalScrollIndicator={false}
      >
        {lines.map((ref, i) => {
          const active = i === index;
          const lineNum = ref.globalIndex + 1;
          return (
            <Pressable
              key={ref.line.id}
              style={[s.line, active && s.lineActive]}
              onPress={() => jump(i)}
              onLayout={(e) => {
                lineOffsets.current[i] = e.nativeEvent.layout.y;
              }}
              accessibilityRole="button"
              accessibilityLabel={`Line ${lineNum}, ${ref.line.text_ar}`}
              accessibilityState={{ selected: active }}
            >
              <LineBadge number={lineNum} />
              <ArabicText
                size="line"
                style={[s.lineText, active && s.lineTextActive]}
              >
                {ref.line.text_ar}
              </ArabicText>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={[s.capsule, { bottom: capsuleBottom }]}>
        {Platform.OS === "ios" ? (
          <BlurView intensity={40} tint={t.c.blurTint} style={StyleSheet.absoluteFill} />
        ) : null}
        <View style={[s.capsuleRow, { gap }]}>
          <Pressable
            style={[s.chip, repeating && s.chipOn]}
            onPress={cycleRepeat}
            accessibilityRole="button"
            accessibilityLabel="Repeat each line"
            accessibilityValue={{ text: String(repeat) }}
          >
            <RepeatIcon
              size={15}
              color={repeating ? t.c.accentText : t.c.labelSecondary}
            />
            <Text
              style={[s.chipText, repeating && s.chipTextOn]}
              maxFontSizeMultiplier={scaleCap.control}
            >
              ×{repeat}
            </Text>
          </Pressable>

          <Pressable
            style={s.sideBtn}
            onPress={() => jump(live.current.index - 1)}
            disabled={empty}
            accessibilityRole="button"
            accessibilityLabel="Previous line"
          >
            <View style={s.sideRing}>
              <ChevronLeftIcon size={t.size.iconSm} color={t.c.label} />
            </View>
          </Pressable>

          <Press
            onPress={togglePlay}
            scale={0.9}
            disabled={empty}
            accessibilityLabel={playing ? "Pause" : "Play"}
          >
            <View style={s.playBtn}>
              {playing ? (
                <PauseIcon size={t.size.icon} color={t.c.onAccent} />
              ) : (
                <PlayIcon size={t.size.icon} color={t.c.onAccent} />
              )}
            </View>
          </Press>

          <Pressable
            style={s.sideBtn}
            onPress={() => jump(live.current.index + 1)}
            disabled={empty}
            accessibilityRole="button"
            accessibilityLabel="Next line"
          >
            <View style={s.sideRing}>
              <ChevronRightIcon size={t.size.iconSm} color={t.c.label} />
            </View>
          </Pressable>

          <Pressable
            style={s.chip}
            onPress={recite}
            disabled={empty}
            accessibilityRole="button"
            accessibilityLabel="Recite these lines"
          >
            <MicIcon size={15} color={t.c.labelSecondary} />
            {showReciteLabel ? (
              <Text style={s.chipText} maxFontSizeMultiplier={scaleCap.control}>
                Recite
              </Text>
            ) : null}
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: {
    flex: 1,
    direction: "ltr",
    backgroundColor: t.c.bg,
  },
  // Nested in the header's subtitle line, so only the face and size change.
  subtitleAr: {
    fontFamily: t.arabic.inline.fontFamily,
    fontSize: t.arabic.inline.fontSize,
  },
  scroll: { flex: 1 },
  line: {
    flexDirection: "row-reverse",
    direction: "ltr",
    alignItems: "center",
    gap: t.space.sm,
    minHeight: t.size.minTarget,
    marginHorizontal: t.space.md,
    marginVertical: t.space.xxs,
    paddingVertical: t.space.sm,
    paddingHorizontal: t.space.md,
    borderRadius: t.radius.md,
    // Always there, so a row does not shift when it becomes the current one.
    borderWidth: 1.5,
    borderColor: "transparent",
  },
  lineActive: {
    backgroundColor: t.c.accentFill,
    borderColor: t.c.accentFillStrong,
    ...t.shadow.card,
  },
  lineText: {
    flex: 1,
    minWidth: 0,
    textAlign: "right",
  },
  lineTextActive: {
    color: t.c.accentText,
  },
  capsule: {
    position: "absolute",
    left: t.space.md,
    right: t.space.md,
    height: CAPSULE_HEIGHT,
    borderRadius: t.radius.full,
    backgroundColor: t.c.bar,
    borderWidth: 1,
    borderColor: t.c.barBorder,
    overflow: Platform.OS === "ios" ? "hidden" : "visible",
    ...t.shadow.float,
  },
  capsuleRow: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: t.space.xs,
  },
  chip: {
    minHeight: t.size.minTarget,
    paddingHorizontal: t.space.sm,
    borderRadius: t.radius.sm,
    flexDirection: "row",
    alignItems: "center",
    gap: t.space.xxs,
    backgroundColor: t.c.fill,
  },
  chipOn: {
    backgroundColor: t.c.accentFill,
  },
  chipText: {
    ...t.type.footnote,
    fontFamily: fonts.uiBold,
    color: t.c.labelSecondary,
    fontVariant: ["tabular-nums"],
  },
  chipTextOn: {
    color: t.c.accentText,
  },
  // A 44pt target around the visible ring.
  sideBtn: {
    width: t.size.minTarget,
    height: t.size.minTarget,
    alignItems: "center",
    justifyContent: "center",
  },
  sideRing: {
    width: 36,
    height: 36,
    borderRadius: t.radius.full,
    borderWidth: 1.5,
    borderColor: t.c.separator,
    alignItems: "center",
    justifyContent: "center",
  },
  playBtn: {
    width: 54,
    height: 54,
    borderRadius: t.radius.full,
    backgroundColor: t.c.accent,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: t.c.accent,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35 * t.c.shadowOpacity,
    shadowRadius: 9,
    elevation: t.c.shadowOpacity ? 5 : 0,
  },
}));
