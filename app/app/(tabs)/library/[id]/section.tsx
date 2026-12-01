import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo } from "react";
import { ScrollView, Text } from "react-native";
import { getMatn, getSectionRanges } from "../../../../src/lib/content/loader";
import { reciteParams } from "../../../../src/lib/recite/session";
import { haptic } from "../../../../src/theme/haptics";
import { makeStyles } from "../../../../src/theme/theme";
import { ListRow, ListSection } from "../../../../src/ui";

/** A sheet with the ways into one section: recite it, listen to it, or pick a line. */
export default function SectionSheet() {
  const { id, sec } = useLocalSearchParams<{ id: string; sec: string }>();
  const router = useRouter();
  const s = useStyles();
  const sections = useMemo(() => getSectionRanges(getMatn(id)), [id]);
  const section = sections[Number(sec)];

  if (!section) return null;
  const { from, to } = section;
  const count = to - from + 1;

  // Recite is a full-screen modal on the root stack: close the sheet, then open it.
  const recite = () => {
    haptic.tap();
    router.back();
    router.push({ pathname: "/matn/[id]/recite", params: { ...reciteParams(id, from, to) } });
  };

  // Listen and the line picker live in this stack, so they take the sheet's place.
  const listen = () =>
    router.replace({
      pathname: "/library/[id]/listen",
      params: { id, start: String(from), end: String(to) },
    });

  const pickLine = () =>
    router.replace({ pathname: "/library/[id]/start", params: { id, at: String(from) } });

  return (
    <ScrollView style={s.root} contentContainerStyle={s.content}>
      <Text style={s.title} accessibilityRole="header">
        {section.title_ar}
      </Text>
      <Text style={s.sub}>
        Lines {from + 1}–{to + 1} · {count} {count === 1 ? "line" : "lines"}
      </Text>
      <ListSection>
        <ListRow
          icon="mic.fill"
          title="Recite this section"
          subtitle={`From line ${from + 1} to line ${to + 1}, then stop`}
          chevron={false}
          onPress={recite}
        />
        <ListRow
          icon="headphones"
          title="Listen to it first"
          subtitle="Hear each line, repeat as often as you like"
          chevron={false}
          onPress={listen}
        />
        <ListRow
          icon="text.alignright"
          title="Start from a line"
          subtitle="Pick the exact line to begin from"
          onPress={pickLine}
        />
      </ListSection>
    </ScrollView>
  );
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1, backgroundColor: t.c.bg },
  content: { paddingTop: t.space.xl },
  title: {
    ...t.arabic.display,
    color: t.c.label,
    textAlign: "center",
    writingDirection: "rtl",
    marginHorizontal: t.space.md,
  },
  sub: {
    ...t.type.subhead,
    color: t.c.labelSecondary,
    textAlign: "center",
    marginBottom: t.space.lg,
  },
}));
