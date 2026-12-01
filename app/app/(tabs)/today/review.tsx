import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MicIcon } from "../src/components/MutoonIcons";
import { Cta } from "../src/components/ui/Cta";
import { LineRow } from "../src/components/ui/LineRow";
import { ScreenHeader } from "../src/components/ui/ScreenHeader";
import { getMatn } from "../src/lib/content/loader";
import { toMatnListItem } from "../src/lib/content/matnMeta";
import { listSlips, type SlipRow } from "../src/lib/db/database";
import { liveSlips } from "../src/lib/recite/reviewSlips";
import { practiceParams } from "../src/lib/recite/session";
import { fonts } from "../src/theme/fonts";
import { makeStyles, useTheme } from "../src/theme/theme";
import { scaleCap } from "../src/theme/tokens";

/** A line with at least one word still to review. */
interface ReviewLine {
  /** Matn-wide index of the line as the content stands now. */
  lineIndex: number;
  text: string;
  /** Slipped words on this line. */
  words: number;
}

interface ReviewGroup {
  matnId: string;
  title: string;
  lines: ReviewLine[];
}

/**
 * Slips arrive newest first; the maps keep that order, so both the matns and
 * the lines inside each come out with the most recent slip on top.
 */
function buildGroups(slips: SlipRow[]): ReviewGroup[] {
  const titles = new Map<string, string>();
  const groups = new Map<string, { group: ReviewGroup; byLineId: Map<string, ReviewLine> }>();

  for (const { slip, line: ref } of liveSlips(slips)) {
    let entry = groups.get(slip.matn_id);
    if (!entry) {
      let title = titles.get(slip.matn_id);
      if (title === undefined) {
        title = toMatnListItem(getMatn(slip.matn_id)).title;
        titles.set(slip.matn_id, title);
      }
      entry = {
        group: { matnId: slip.matn_id, title, lines: [] },
        byLineId: new Map(),
      };
      groups.set(slip.matn_id, entry);
    }
    const line = entry.byLineId.get(slip.line_id);
    if (line) {
      line.words += 1;
    } else {
      const added: ReviewLine = {
        lineIndex: ref.globalIndex,
        text: ref.line.text_ar,
        words: 1,
      };
      entry.byLineId.set(slip.line_id, added);
      entry.group.lines.push(added);
    }
  }

  return [...groups.values()].map((entry) => entry.group);
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

function SlipCount({ n }: { n: number }) {
  const s = useStyles();
  return (
    <View style={s.count}>
      <Text style={s.countText} maxFontSizeMultiplier={scaleCap.control}>
        {n}
      </Text>
    </View>
  );
}

export default function ReviewScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const t = useTheme();
  const s = useStyles();
  // null until the first read finishes, so the empty message never flashes.
  const [groups, setGroups] = useState<ReviewGroup[] | null>(null);

  // A practice session changes the list, so it is read again on every return.
  useFocusEffect(
    useCallback(() => {
      let active = true;
      listSlips()
        .then((rows) => {
          if (active) setGroups(buildGroups(rows));
        })
        .catch(() => {
          // Keep what is on screen; on a first read show the empty state
          // rather than a blank page.
          if (active) setGroups((current) => current ?? []);
        });
      return () => {
        active = false;
      };
    }, [])
  );

  const practise = (matnId: string, lineIndices: number[]) => {
    router.push({
      pathname: "/matn/[id]/recite",
      // Spread into a plain object: the router's params type needs an index
      // signature, which the params interface does not carry.
      params: { ...practiceParams(matnId, lineIndices) },
    });
  };

  const lineCount = groups?.reduce((sum, g) => sum + g.lines.length, 0) ?? 0;
  const wordCount =
    groups?.reduce(
      (sum, g) => sum + g.lines.reduce((words, l) => words + l.words, 0),
      0
    ) ?? 0;
  const showTitles = (groups?.length ?? 0) > 1;

  return (
    <View style={[s.root, { paddingTop: insets.top }]}>
      <ScreenHeader
        title="Review"
        subtitle={
          lineCount > 0
            ? `${plural(wordCount, "word")} in ${plural(lineCount, "line")}`
            : undefined
        }
      />

      {groups == null ? null : lineCount === 0 ? (
        <Text style={s.empty}>
          Nothing to review.{"\n"}Words you miss while reciting collect here.
        </Text>
      ) : (
        <>
          <Text style={s.hint}>
            Lines where a word slipped. Recite a line cleanly and it leaves
            this list.
          </Text>
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={[
              s.list,
              { paddingBottom: insets.bottom + t.space.xl },
            ]}
          >
            {groups.map((group) => (
              <View key={group.matnId}>
                {showTitles ? (
                  <Text
                    style={s.groupTitle}
                    numberOfLines={1}
                    accessibilityRole="header"
                  >
                    {group.title}
                  </Text>
                ) : null}
                <View style={s.rows}>
                  {group.lines.map((line) => (
                    <LineRow
                      key={line.lineIndex}
                      number={line.lineIndex + 1}
                      text={line.text}
                      right={<SlipCount n={line.words} />}
                      accessibilityLabel={`Line ${line.lineIndex + 1}, ${plural(line.words, "slip")}`}
                      onPress={() => practise(group.matnId, [line.lineIndex])}
                    />
                  ))}
                </View>
                <View style={s.cta}>
                  <Cta
                    icon={<MicIcon size={t.size.iconSm} />}
                    label={
                      group.lines.length === 1
                        ? "Practice this line"
                        : `Practice all ${group.lines.length} lines`
                    }
                    onPress={() =>
                      practise(
                        group.matnId,
                        group.lines.map((l) => l.lineIndex)
                      )
                    }
                  />
                </View>
              </View>
            ))}
          </ScrollView>
        </>
      )}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: {
    flex: 1,
    direction: "ltr",
    backgroundColor: t.c.bg,
  },
  hint: {
    ...t.type.footnote,
    color: t.c.labelSecondary,
    paddingHorizontal: t.space.gutter,
    paddingBottom: t.space.sm,
  },
  list: {
    paddingHorizontal: t.space.md,
    gap: t.space.xxl,
  },
  // Rule 10: a section label, 8pt above its group.
  groupTitle: {
    ...t.type.footnote,
    fontFamily: fonts.uiSemiBold,
    color: t.c.labelSecondary,
    paddingHorizontal: t.space.xxs,
    marginBottom: t.space.xs,
  },
  rows: {
    gap: t.space.xs,
  },
  // The button sits 20 from the screen edge, 4 in from the rows.
  cta: {
    paddingTop: t.space.md,
    paddingHorizontal: t.space.xxs,
  },
  count: {
    flexShrink: 0,
    paddingVertical: t.space.xxs,
    paddingHorizontal: t.space.xs,
    borderRadius: t.radius.xs,
    backgroundColor: t.c.dangerFill,
  },
  countText: {
    ...t.type.caption2,
    color: t.c.dangerText,
    fontVariant: ["tabular-nums"],
  },
  empty: {
    ...t.type.subhead,
    color: t.c.labelSecondary,
    textAlign: "center",
    marginTop: t.space.xxl,
    marginHorizontal: t.space.gutter,
  },
}));
