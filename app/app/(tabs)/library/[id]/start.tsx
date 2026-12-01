import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useHeaderHeight } from "expo-router/react-navigation";
import { forwardRef, useMemo, useRef } from "react";
import { Pressable, ScrollView, Text, View, type LayoutChangeEvent } from "react-native";
import { flattenLines, getMatn, getSectionRanges } from "../../../../src/lib/content/loader";
import { reciteParams } from "../../../../src/lib/recite/session";
import { haptic } from "../../../../src/theme/haptics";
import { makeStyles } from "../../../../src/theme/theme";
import { scaleCap } from "../../../../src/theme/tokens";
import { ListSection, VerseRow } from "../../../../src/ui";
import { detailOptions } from "../../../../src/ui/stackOptions";

/** Every line of the matn, one list section per matn section; tap a line to recite from it. */
export default function StartFromLineScreen() {
  const { id, at } = useLocalSearchParams<{ id: string; at?: string }>();
  const router = useRouter();
  const s = useStyles();
  const headerHeight = useHeaderHeight();
  const matn = getMatn(id);
  const lines = useMemo(() => flattenLines(matn), [matn]);
  const sections = useMemo(() => getSectionRanges(matn), [matn]);
  const lastLine = Math.max(0, lines.length - 1);

  // The line to open on (matn-wide index), e.g. the first line of a section.
  const openAt = useMemo(() => {
    const n = Number(at);
    if (at == null || at === "" || !Number.isInteger(n)) return 0;
    return Math.max(0, Math.min(lastLine, n));
  }, [at, lastLine]);

  const scrollRef = useRef<ScrollView>(null);
  const contentRef = useRef<View>(null);
  const targetRef = useRef<View>(null);
  const scrolled = useRef(false);
  const viewport = useRef(0);
  const contentHeight = useRef(0);

  // Once the opening line is laid out, bring it to just under the navigation bar.
  const scrollToOpenAt = () => {
    if (scrolled.current || openAt === 0) return;
    requestAnimationFrame(() => {
      const row = targetRef.current;
      const content = contentRef.current;
      if (!row || !content || scrolled.current) return;
      // Wait until the list and its viewport are measured, or the target clamps to the top.
      if (!contentHeight.current || !viewport.current) return;
      row.measureLayout(content, (_x, y) => {
        scrolled.current = true;
        const max = Math.max(-headerHeight, contentHeight.current - viewport.current);
        const target = Math.min(max, y - headerHeight - 8);
        scrollRef.current?.scrollTo({ y: target, animated: false });
      });
    });
  };

  const begin = (from: number) => {
    haptic.tap();
    // Leave the picker, so closing Recite returns to the matn page.
    router.back();
    router.push({ pathname: "/matn/[id]/recite", params: { ...reciteParams(id, from, lastLine) } });
  };

  return (
    <>
      <Stack.Screen options={detailOptions("Start from a line")} />
      <ScrollView
        ref={scrollRef}
        style={s.root}
        contentInsetAdjustmentBehavior="automatic"
        onLayout={(e: LayoutChangeEvent) => {
          viewport.current = e.nativeEvent.layout.height;
          scrollToOpenAt();
        }}
        onContentSizeChange={(_w, h) => {
          contentHeight.current = h;
          scrollToOpenAt();
        }}
      >
        <View ref={contentRef} collapsable={false}>
          <Text style={s.hint}>
            Tap the line you want to start from. You will recite from that line through the end of
            the matn.
          </Text>
          {sections.map((section) => (
            <ListSection key={section.id} header={section.title_ar}>
              {lines.slice(section.from, section.to + 1).map((l) => (
                <VerseRow
                  key={l.line.id}
                  ref={l.globalIndex === openAt ? targetRef : undefined}
                  onLayout={l.globalIndex === openAt ? scrollToOpenAt : undefined}
                  number={l.globalIndex + 1}
                  text={l.line.text_ar}
                  onPress={() => begin(l.globalIndex)}
                />
              ))}
            </ListSection>
          ))}
        </View>
      </ScrollView>
    </>
  );
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1, backgroundColor: t.c.bg },
  hint: {
    ...t.type.footnote,
    color: t.c.labelSecondary,
    marginHorizontal: t.space.xxl,
    marginTop: t.space.xs,
    marginBottom: t.space.md,
  },
}));
