import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useHeaderHeight } from "expo-router/react-navigation";
import * as Speech from "expo-speech";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getMatn } from "../../../src/lib/content/loader";
import { toMatnListItem } from "../../../src/lib/content/matnMeta";
import { planFromParams, reciteParams } from "../../../src/lib/recite/session";
import { haptic } from "../../../src/theme/haptics";
import { makeStyles, useTheme } from "../../../src/theme/theme";
import { scaleCap } from "../../../src/theme/tokens";
import { ArabicLine, GlassBar, Hero, ListSection, Orb, Symbol, VerseRow } from "../../../src/ui";
import { detailOptions } from "../../../src/ui/stackOptions";

/** Tall enough for the 64pt Orb with 8pt of glass around it. */
const BAR_HEIGHT = 80;
const ORB = 64;
/** The Orb draws its halo 14pt beyond the button, outside the glass. */
const HALO = 14;

/** Hear a run of lines spoken one at a time, each repeated as often as wanted. */
export default function ListenScreen() {
  const { id, start, end } = useLocalSearchParams<{ id: string; start?: string; end?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const { width, fontScale } = useWindowDimensions();
  const t = useTheme();
  const s = useStyles();
  const matn = getMatn(id);
  const item = useMemo(() => toMatnListItem(matn), [matn]);
  // Same clamping as Recite, so "Recite" from here covers exactly these lines.
  const lines = useMemo(() => planFromParams(matn, { id, start, end }).lines, [matn, id, start, end]);
  const first = lines[0];
  const last = lines[lines.length - 1];
  const empty = lines.length === 0;

  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [repeat, setRepeat] = useState(1);
  // Where the Orb's slot sits in the bar, so the Orb (drawn above the glass,
  // whose clipping would cut its halo) lines up with it.
  const [orbX, setOrbX] = useState<number | null>(null);

  // Speech callbacks fire long after the render that started them, so playback
  // reads and writes this ref; the state above only mirrors it for drawing.
  // `run` changes whenever speech is started or cut off, which lets a callback
  // from an earlier utterance see that it is out of date and do nothing.
  const live = useRef({ index: 0, count: 0, repeat: 1, playing: false, run: 0 });

  const scrollRef = useRef<ScrollView>(null);
  const contentRef = useRef<View>(null);
  const rowRefs = useRef<Array<View | null>>([]);
  const scrollY = useRef(-headerHeight);
  const viewport = useRef(0);

  // Keep the line being spoken in view. Scroll only once it leaves the space
  // between the navigation bar and the glass bar, so the Hero above the list
  // stays on screen while the first lines play.
  useEffect(() => {
    const row = rowRefs.current[index];
    const content = contentRef.current;
    if (!row || !content) return;
    row.measureLayout(content, (_x, y, _w, h) => {
      // Before the viewport is measured every row looks out of view.
      if (!viewport.current) return;
      const top = scrollY.current + headerHeight;
      const bottom = scrollY.current + viewport.current - (BAR_HEIGHT + insets.bottom + 16);
      if (y >= top && y + h <= bottom) return;
      scrollRef.current?.scrollTo({ y: Math.max(-headerHeight, y - headerHeight - 120), animated: true });
    });
  }, [index, headerHeight, insets.bottom]);

  const halt = () => {
    live.current.run += 1;
    Speech.stop();
  };

  const setPlayingBoth = (value: boolean) => {
    live.current.playing = value;
    setPlaying(value);
  };

  // Stop speaking as soon as the screen loses focus (back, or Recite opening).
  useFocusEffect(
    useCallback(
      () => () => {
        live.current.run += 1;
        live.current.playing = false;
        Speech.stop();
        setPlaying(false);
      },
      [],
    ),
  );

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
    // The Orb gives its own tap haptic.
    setPlayingBoth(true);
    speak(live.current.index);
  };

  const cycleRepeat = () => {
    const state = live.current;
    state.repeat = state.repeat === 1 ? 3 : state.repeat === 3 ? 5 : 1;
    setRepeat(state.repeat);
    haptic.select();
  };

  const recite = () => {
    if (!first || !last) return;
    halt();
    setPlayingBoth(false);
    haptic.tap();
    // Leave Listen, so closing Recite returns to the page underneath.
    router.back();
    router.push({
      pathname: "/matn/[id]/recite",
      // From the first line heard, on to the end of the matn.
      params: { ...reciteParams(id, first.globalIndex, item.totalLines - 1) },
    });
  };

  const barBottom = insets.bottom + 8;
  // The Recite label fits at the default text size from 345pt; larger text needs a wide phone.
  const showReciteLabel = fontScale <= 1 ? width >= 345 : width >= 430;
  const repeating = repeat > 1;
  const current = lines[index];
  const header =
    first && last
      ? // A leading left-to-right mark keeps the Arabic title first.
        `‎${first.sectionTitle} · lines ${first.globalIndex + 1}–${last.globalIndex + 1}`
      : undefined;

  return (
    <>
      <Stack.Screen options={detailOptions("Listen")} />
      <ScrollView
        ref={scrollRef}
        style={s.root}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: BAR_HEIGHT + 8 + t.space.xl }}
        onLayout={(e) => {
          viewport.current = e.nativeEvent.layout.height;
        }}
        onScroll={(e) => {
          scrollY.current = e.nativeEvent.contentOffset.y;
        }}
        scrollEventThrottle={32}
      >
        <View ref={contentRef} collapsable={false}>
          {current ? (
            <Hero style={s.hero}>
              <Text style={s.kicker}>
                {playing ? "Now playing" : "Ready"} · {item.title}
              </Text>
              <ArabicLine size="hero" onHero>
                {current.line.text_ar}
              </ArabicLine>
              <Text style={s.heroMeta}>
                Line {current.globalIndex + 1}
              </Text>
            </Hero>
          ) : null}
          <ListSection header={header}>
            {lines.map((ref, i) => (
              <VerseRow
                key={ref.line.id}
                ref={(el) => {
                  rowRefs.current[i] = el;
                }}
                number={ref.globalIndex + 1}
                text={ref.line.text_ar}
                active={i === index}
                onPress={() => jump(i)}
              />
            ))}
          </ListSection>
        </View>
      </ScrollView>

      <GlassBar style={[s.bar, { bottom: barBottom }]}>
        <Pressable
          style={({ pressed }) => [s.chip, repeating && s.chipOn, pressed && s.pressed]}
          onPress={cycleRepeat}
          accessibilityRole="button"
          accessibilityLabel="Repeat each line"
          accessibilityValue={{ text: `${repeat} times` }}
        >
          <Symbol name="repeat" size={17} weight="semibold" color={repeating ? t.c.accentText : t.c.label} />
          <Text style={[s.chipText, repeating && s.chipTextOn]} maxFontSizeMultiplier={scaleCap.control}>
            ×{repeat}
          </Text>
        </Pressable>

        <Pressable
          style={({ pressed }) => [s.icon, pressed && s.pressed]}
          onPress={() => jump(live.current.index - 1)}
          disabled={empty}
          accessibilityRole="button"
          accessibilityLabel="Previous line"
        >
          <Symbol name="backward.fill" size={20} color={t.c.label} />
        </Pressable>

        <View style={s.orbSlot} onLayout={(e) => setOrbX(e.nativeEvent.layout.x)} />

        <Pressable
          style={({ pressed }) => [s.icon, pressed && s.pressed]}
          onPress={() => jump(live.current.index + 1)}
          disabled={empty}
          accessibilityRole="button"
          accessibilityLabel="Next line"
        >
          <Symbol name="forward.fill" size={20} color={t.c.label} />
        </Pressable>

        <Pressable
          style={({ pressed }) => [s.chip, pressed && s.pressed]}
          onPress={recite}
          disabled={empty}
          accessibilityRole="button"
          accessibilityLabel="Recite these lines"
        >
          <Symbol name="mic.fill" size={17} weight="semibold" color={t.c.accentText} />
          {showReciteLabel ? (
            <Text style={[s.chipText, s.chipTextOn]} maxFontSizeMultiplier={scaleCap.control}>
              Recite
            </Text>
          ) : null}
        </Pressable>
      </GlassBar>
      {orbX != null ? (
        <View
          pointerEvents="box-none"
          style={[s.orb, { left: t.space.md + orbX - HALO, bottom: barBottom + (BAR_HEIGHT - ORB) / 2 - HALO }]}
        >
          <Orb
              kind="play"
            size={ORB}
            icon="play.fill"
            activeIcon="pause.fill"
            active={playing}
            onPress={togglePlay}
            accessibilityLabel={playing ? "Pause" : "Play"}
          />
        </View>
      ) : null}
    </>
  );
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1, backgroundColor: t.c.bg },
  bar: {
    position: "absolute",
    left: t.space.md,
    right: t.space.md,
    height: BAR_HEIGHT,
    justifyContent: "space-between",
    paddingHorizontal: t.space.xs,
  },
  chip: {
    minWidth: t.size.minTarget,
    minHeight: t.size.minTarget,
    paddingHorizontal: t.space.sm,
    borderRadius: t.radius.full,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: t.space.xxs,
  },
  chipOn: { backgroundColor: t.c.accentFill },
  chipText: {
    ...t.type.subhead,
    fontWeight: t.weight.semibold,
    color: t.c.label,
    fontVariant: ["tabular-nums"],
  },
  chipTextOn: { color: t.c.accentText },
  icon: {
    width: t.size.minTarget,
    height: t.size.minTarget,
    borderRadius: t.radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: { backgroundColor: t.c.fill },
  orbSlot: { width: ORB, height: ORB },
  orb: { position: "absolute" },
  hero: { marginBottom: t.space.xl },
  kicker: { ...t.type.footnote, fontWeight: t.weight.semibold, color: t.c.gold },
  heroMeta: { ...t.type.footnote, color: t.c.onHeroSecondary, textAlign: "center", fontVariant: ["tabular-nums"] },
}));
