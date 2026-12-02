import { Stack, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { ScrollView, Text, View, useWindowDimensions } from "react-native";
import { listMatns } from "../../../src/lib/content/loader";
import { toMatnListItem, type MatnCategory } from "../../../src/lib/content/matnMeta";
import { getMatnProgressMap } from "../../../src/lib/db/database";
import { makeStyles, useTheme } from "../../../src/theme/theme";
import { MatnCover, Symbol, type CoverKind } from "../../../src/ui";
import { settingsHeaderItem } from "../../../src/ui/stackOptions";

const SUBJECTS: MatnCategory[] = ["Tajweed", "Aqeedah", "Hadith"];

/** Every matn as a bound book, shelved by subject, searchable from the navigation bar. */
export default function LibraryScreen() {
  const router = useRouter();
  const t = useTheme();
  const s = useStyles();
  const { width } = useWindowDimensions();
  const matns = useMemo(() => listMatns().map(toMatnListItem), []);
  const [query, setQuery] = useState("");
  const [progress, setProgress] = useState<Record<string, number>>({});

  useFocusEffect(
    useCallback(() => {
      let live = true;
      void getMatnProgressMap().then((map) => live && setProgress(map));
      return () => {
        live = false;
      };
    }, []),
  );

  const q = query.trim().toLowerCase();
  const shown = matns.filter(
    (m) =>
      !q ||
      m.title.toLowerCase().includes(q) ||
      m.author.toLowerCase().includes(q) ||
      m.titleAr.includes(query.trim()),
  );

  // Two covers a row, with the list's side margin and the same gap between them.
  const coverWidth = (width - t.space.md * 3) / 2;

  return (
    <>
      <Stack.Screen
        options={{
          title: "Library",
          ...settingsHeaderItem(() => router.push("/settings"), t.c.accent),
          headerSearchBarOptions: {
            placeholder: "Search the mutoon",
            onChangeText: (e) => setQuery(e.nativeEvent.text),
            onCancelButtonPress: () => setQuery(""),
          },
        }}
      />
      <ScrollView
        style={s.root}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={s.content}
        keyboardDismissMode="on-drag"
      >
        {SUBJECTS.map((subject) => {
          const items = shown.filter((m) => m.category === subject);
          if (!items.length) return null;
          return (
            <View key={subject} style={s.shelf}>
              <Text style={s.subject} accessibilityRole="header">
                {subject}
              </Text>
              <View style={s.grid}>
                {items.map((m) => (
                  <View key={m.id} style={{ width: coverWidth }}>
                    <MatnCover
                      titleAr={m.titleAr}
                      title={m.title}
                      kind={m.category.toLowerCase() as CoverKind}
                      progress={m.totalLines ? Math.min(1, (progress[m.id] ?? 0) / m.totalLines) : 0}
                      onPress={() => router.push({ pathname: "/matn/[id]", params: { id: m.id } })}
                    />
                  </View>
                ))}
              </View>
            </View>
          );
        })}
        {shown.length === 0 ? (
          <View style={s.empty} accessible accessibilityLabel={`No results for ${query.trim()}`}>
            <Symbol name="magnifyingglass" size={40} color={t.c.icon} />
            <Text style={s.emptyTitle}>No Results</Text>
            <Text style={s.emptySub}>
              Nothing matches “{query.trim()}”. Try a title, an author or the Arabic name.
            </Text>
          </View>
        ) : null}
      </ScrollView>
    </>
  );
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1, backgroundColor: t.c.bg },
  content: { paddingBottom: t.space.xxxl },
  shelf: { marginBottom: t.space.xl },
  // The same shelf heading as "Your mutoon" on Today.
  subject: {
    ...t.type.title3,
    color: t.c.label,
    marginHorizontal: t.space.lg,
    marginBottom: t.space.sm,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: t.space.md,
    marginHorizontal: t.space.md,
  },
  empty: {
    alignItems: "center",
    gap: t.space.xs,
    marginTop: t.space.xxxl * 2,
    marginHorizontal: t.space.xxl,
  },
  emptyTitle: { ...t.type.title3, fontWeight: t.weight.semibold, color: t.c.label, textAlign: "center" },
  emptySub: { ...t.type.subhead, color: t.c.labelSecondary, textAlign: "center" },
}));
