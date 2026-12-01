import { Stack, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { listMatns } from "../../../src/lib/content/loader";
import {
  toMatnListItem,
  type MatnCategory,
  type MatnListItem,
} from "../../../src/lib/content/matnMeta";
import { getMatnProgressMap } from "../../../src/lib/db/database";
import { makeStyles, useTheme } from "../../../src/theme/theme";
import { scaleCap } from "../../../src/theme/tokens";
import { ListRow, ListSection } from "../../../src/ui";

const SUBJECTS: MatnCategory[] = ["Tajweed", "Aqeedah", "Hadith"];
const catKey = (c: MatnCategory) => c.toLowerCase() as "tajweed" | "aqeedah" | "hadith";

/** Every matn, grouped by subject, searchable from the navigation bar. */
export default function LibraryScreen() {
  const router = useRouter();
  const s = useStyles();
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

  return (
    <>
      <Stack.Screen
        options={{
          title: "Library",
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
        keyboardDismissMode="on-drag"
      >
        {SUBJECTS.map((subject) => {
          const items = shown.filter((m) => m.category === subject);
          if (!items.length) return null;
          return (
            <ListSection key={subject} header={subject}>
              {items.map((m) => (
                <MatnRow
                  key={m.id}
                  matn={m}
                  done={progress[m.id] ?? 0}
                  onPress={() => router.push({ pathname: "/library/[id]", params: { id: m.id } })}
                />
              ))}
            </ListSection>
          );
        })}
        {shown.length === 0 ? (
          <Text style={s.empty}>No matn matches “{query.trim()}”.</Text>
        ) : null}
      </ScrollView>
    </>
  );
}

function MatnRow({ matn, done, onPress }: { matn: MatnListItem; done: number; onPress: () => void }) {
  const t = useTheme();
  const s = useStyles();
  const key = catKey(matn.category);
  const pct = matn.totalLines ? Math.round((Math.min(done, matn.totalLines) / matn.totalLines) * 100) : 0;
  return (
    <ListRow
      title={matn.title}
      subtitle={`${matn.author} · ${matn.totalLines} lines`}
      value={done > 0 ? `${pct}%` : undefined}
      onPress={onPress}
      accessibilityLabel={`${matn.title}, ${matn.author}, ${matn.totalLines} lines${done > 0 ? `, ${pct}% recited` : ""}`}
      leading={
        <View style={[s.monogram, { backgroundColor: t.c.category[key] }]}>
          <Text style={[s.letter, { color: t.c.onAccent }]} maxFontSizeMultiplier={scaleCap.control}>
            {matn.titleAr.charAt(0)}
          </Text>
        </View>
      }
    />
  );
}

export const useStyles = makeStyles((t) => ({
  root: { flex: 1, backgroundColor: t.c.bg },
  monogram: {
    width: 40,
    height: 40,
    borderRadius: t.radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  letter: { ...t.arabic.row, lineHeight: 30, includeFontPadding: false },
  empty: { ...t.type.body, color: t.c.labelSecondary, textAlign: "center", marginTop: t.space.xxl },
}));
