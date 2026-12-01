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
import { Button, Hero, LineBadge, ListRow, ListSection, Symbol } from "../../../src/ui";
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
  const totals = groups
    ? {
        words: groups.reduce((n, g) => n + g.lines.reduce((m, l) => m + l.words, 0), 0),
        lines: groups.reduce((n, g) => n + g.lines.length, 0),
      }
    : null;
  // The Hero's button practises one matn (a session is one matn): every line
  // when there is one, else the matn with the newest slip; with several, each
  // matn also keeps its own button under its list.
  const first = groups?.[0];

  return (
    <>
      <Stack.Screen options={detailOptions("Review")} />
      <ScrollView
        style={s.root}
        contentContainerStyle={s.content}
        contentInsetAdjustmentBehavior="automatic"
      >
        {groups == null ? null : groups.length === 0 || !first || !totals ? (
          <Hero>
            <View style={s.emptyInner}>
              <Symbol name="checkmark.seal.fill" size={44} color={t.c.gold} />
              <Text style={s.heroTitle} accessibilityRole="header">
                All clear
              </Text>
              <Text style={s.heroSub}>Words you miss while reciting collect here.</Text>
            </View>
          </Hero>
        ) : (
          <>
            <Hero style={s.hero}>
              <Text style={s.kicker}>To review</Text>
              <Text style={s.heroTitle} accessibilityRole="header">
                {plural(totals.words, "word")} in {plural(totals.lines, "line")}
              </Text>
              <Button
                title={single ? "Practice all" : `Practice all · ${first.title}`}
                icon="mic.fill"
                variant="hero"
                style={s.heroButton}
                accessibilityLabel={`Practice ${plural(first.lines.length, "line")} of ${first.title}`}
                onPress={() => practise(first.matnId, first.lines.map((l) => l.lineIndex))}
              />
            </Hero>
            {groups.map((group, gi) => (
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
                      leading={<LineBadge number={line.lineIndex + 1} />}
                      accessibilityLabel={`Line ${line.lineIndex + 1}, ${plural(line.words, "slipped word")}. Practise this line`}
                      onPress={() => practise(group.matnId, [line.lineIndex])}
                    />
                  ))}
                </ListSection>
                {/* With several matns each keeps its own tinted button; the Hero covers the newest. */}
                {!single ? (
                  <Button
                    title={group.lines.length === 1 ? "Practice this line" : `Practice all ${group.lines.length} lines`}
                    icon="mic.fill"
                    variant="tinted"
                    size="medium"
                    style={s.button}
                    accessibilityLabel={`Practice ${plural(group.lines.length, "line")} of ${group.title}`}
                    onPress={() => practise(group.matnId, group.lines.map((l) => l.lineIndex))}
                  />
                ) : null}
              </View>
            ))}
          </>
        )}
      </ScrollView>
    </>
  );
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1, backgroundColor: t.c.bg },
  content: { paddingTop: t.space.xs, paddingBottom: t.space.xl },
  hero: { marginBottom: t.space.xl },
  kicker: { ...t.type.footnote, fontWeight: t.weight.semibold, color: t.c.gold },
  heroTitle: { ...t.type.title2, color: t.c.onHero },
  heroSub: { ...t.type.subhead, color: t.c.onHeroSecondary, textAlign: "center" },
  heroButton: { marginTop: t.space.xs },
  emptyInner: { alignItems: "center", gap: t.space.xs, paddingVertical: t.space.md },
  section: { marginBottom: t.space.md },
  button: { marginHorizontal: t.space.md, marginBottom: t.space.xl },
}));
