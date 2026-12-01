import { Stack, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { getMatn } from "../../../src/lib/content/loader";
import { toMatnListItem } from "../../../src/lib/content/matnMeta";
import { listSlips, type SlipRow } from "../../../src/lib/db/database";
import { liveSlips } from "../../../src/lib/recite/reviewSlips";
import { practiceParams } from "../../../src/lib/recite/session";
import { haptic } from "../../../src/theme/haptics";
import { makeStyles, useTheme } from "../../../src/theme/theme";
import { scaleCap } from "../../../src/theme/tokens";
import { Button, ListRow, ListSection, Symbol } from "../../../src/ui";
import { detailOptions } from "../../../src/ui/stackOptions";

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
  const groups = new Map<string, { group: ReviewGroup; byLineId: Map<string, ReviewLine> }>();
  for (const { slip, line: ref } of liveSlips(slips)) {
    let entry = groups.get(slip.matn_id);
    if (!entry) {
      entry = {
        group: { matnId: slip.matn_id, title: toMatnListItem(getMatn(slip.matn_id)).title, lines: [] },
        byLineId: new Map(),
      };
      groups.set(slip.matn_id, entry);
    }
    const line = entry.byLineId.get(slip.line_id);
    if (line) {
      line.words += 1;
    } else {
      const added: ReviewLine = { lineIndex: ref.globalIndex, text: ref.line.text_ar, words: 1 };
      entry.byLineId.set(slip.line_id, added);
      entry.group.lines.push(added);
    }
  }
  return [...groups.values()].map((entry) => entry.group);
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Lines where a word slipped, grouped by matn; tap one to practise it. */
export default function ReviewScreen() {
  const router = useRouter();
  const t = useTheme();
  const s = useStyles();
  // null until the first read finishes, so the empty state never flashes.
  const [groups, setGroups] = useState<ReviewGroup[] | null>(null);

  // A practice session changes the list, so it is read again on every return.
  useFocusEffect(
    useCallback(() => {
      let live = true;
      listSlips()
        .then((rows) => live && setGroups(buildGroups(rows)))
        .catch(() => live && setGroups((current) => current ?? []));
      return () => {
        live = false;
      };
    }, []),
  );

  const practise = (matnId: string, lineIndices: number[]) => {
    haptic.tap();
    router.push({
      pathname: "/matn/[id]/recite",
      // Spread into a plain object: the router's params type needs an index signature.
      params: { ...practiceParams(matnId, lineIndices) },
    });
  };

  const single = groups?.length === 1;

  return (
    <>
      <Stack.Screen options={detailOptions("Review")} />
      <ScrollView
        style={s.root}
        contentContainerStyle={s.content}
        contentInsetAdjustmentBehavior="automatic"
      >
        {groups == null ? null : groups.length === 0 ? (
          <View style={s.empty}>
            <Symbol name="checkmark.circle" size={48} color={t.c.accent} />
            <Text style={s.emptyTitle} accessibilityRole="header">
              Nothing to review
            </Text>
            <Text style={s.emptyBody}>Words you miss while reciting collect here.</Text>
          </View>
        ) : (
          groups.map((group, gi) => (
            <View key={group.matnId}>
              <ListSection
                header={group.title}
                footer={gi === groups.length - 1 ? "Recite a line cleanly and it leaves this list." : undefined}
                style={s.section}
              >
                {group.lines.map((line) => (
                  <ListRow
                    key={line.lineIndex}
                    rtl
                    title={line.text}
                    subtitle={`Line ${line.lineIndex + 1} · ${plural(line.words, "slipped word")}`}
                    leading={<LineBadge n={line.lineIndex + 1} />}
                    accessibilityLabel={`Line ${line.lineIndex + 1}, ${plural(line.words, "slipped word")}. Practise this line`}
                    onPress={() => practise(group.matnId, [line.lineIndex])}
                  />
                ))}
              </ListSection>
              {/* One filled action per screen: with several matns each gets a tinted one. */}
              <Button
                title={group.lines.length === 1 ? "Practice this line" : `Practice all ${group.lines.length} lines`}
                icon="mic.fill"
                variant={single ? "filled" : "tinted"}
                size={single ? "large" : "medium"}
                style={s.button}
                accessibilityLabel={`Practice ${plural(group.lines.length, "line")} of ${group.title}`}
                onPress={() => practise(group.matnId, group.lines.map((l) => l.lineIndex))}
              />
            </View>
          ))
        )}
      </ScrollView>
    </>
  );
}

function LineBadge({ n }: { n: number }) {
  const s = useStyles();
  return (
    <View style={s.badge}>
      <Text style={s.badgeText} maxFontSizeMultiplier={scaleCap.control} numberOfLines={1} adjustsFontSizeToFit>
        {n}
      </Text>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1, backgroundColor: t.c.bg },
  content: { paddingBottom: t.space.xl },
  section: { marginBottom: t.space.md },
  button: { marginHorizontal: t.space.md, marginBottom: t.space.xl },
  badge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: t.c.accentFill,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: {
    ...t.type.caption,
    fontWeight: t.weight.semibold,
    color: t.c.accentText,
    fontVariant: ["tabular-nums"],
  },
  empty: { alignItems: "center", marginTop: t.space.xxxl * 2, marginHorizontal: t.space.xl, gap: t.space.xs },
  emptyTitle: { ...t.type.title3, color: t.c.label, marginTop: t.space.xs },
  emptyBody: { ...t.type.body, color: t.c.labelSecondary, textAlign: "center" },
}));
