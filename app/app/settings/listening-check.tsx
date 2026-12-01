import type { SFSymbol } from "expo-symbols";
import { useCallback, useEffect, useState } from "react";
import { AccessibilityInfo, ScrollView, Text, View } from "react-native";
import { runListeningCheck, type ListeningCheckResult } from "../../src/lib/recite/listeningCheck";
import { isListenerAvailable } from "../../src/lib/recite/nativeListener";
import { makeStyles, useTheme } from "../../src/theme/theme";
import { Button, Hero, Symbol } from "../../src/ui";

type Phase =
  | { kind: "running" }
  | { kind: "done"; result: ListeningCheckResult }
  | { kind: "failed"; message: string };

/** Settings → Check listening: proves the on-device engine works on this phone. */
export default function ListeningCheckScreen() {
  const t = useTheme();
  const s = useStyles();
  const [phase, setPhase] = useState<Phase>({ kind: "running" });

  const run = useCallback(() => {
    setPhase({ kind: "running" });
    if (!isListenerAvailable()) {
      setPhase({ kind: "failed", message: "Listening is not available on this device yet." });
      return;
    }
    runListeningCheck()
      .then((result) => {
        console.log(`[MutoonRecite] listeningCheck ${JSON.stringify(result)}`);
        setPhase({ kind: "done", result });
      })
      .catch((e) => {
        const message = e instanceof Error ? e.message : String(e);
        console.log(`[MutoonRecite] listeningCheck FAILED ${message}`);
        setPhase({ kind: "failed", message });
      });
  }, []);

  useEffect(run, [run]);

  let title = "Checking…";
  let body = "Playing a short test clip to the listener on this phone.";
  let icon: SFSymbol = "waveform";
  // On the Hero: gold marks a pass, white everything else (the title says which).
  let iconColor = t.c.onHero;
  if (phase.kind === "done") {
    title = phase.result.ok ? "Listening works" : "Listening needs attention";
    body = phase.result.ok
      ? `All ${phase.result.totalWords} words of the test clip were followed, ${phase.result.speed.toFixed(0)} times faster than real time.`
      : `Only ${phase.result.wordsHeard} of ${phase.result.totalWords} words of the test clip were followed.`;
    icon = phase.result.ok ? "checkmark.circle.fill" : "exclamationmark.triangle.fill";
    iconColor = phase.result.ok ? t.c.gold : t.c.onHero;
  } else if (phase.kind === "failed") {
    title = "Listening is not working";
    body = phase.message;
    icon = "xmark.octagon.fill";
    iconColor = t.c.onHero;
  }

  // VoiceOver hears the result when the check finishes.
  useEffect(() => {
    if (phase.kind !== "running") AccessibilityInfo.announceForAccessibility(`${title}. ${body}`);
  }, [phase, title, body]);

  return (
    <ScrollView style={s.root} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={s.content}>
      <Hero>
        <View style={s.status}>
          <Symbol name={icon} size={44} color={iconColor} />
          <Text
            style={s.title}
            testID="listening-check-title"
            accessibilityRole="header"
            accessibilityLiveRegion="polite"
          >
            {title}
          </Text>
          <Text style={s.body} testID="listening-check-body" accessibilityLiveRegion="polite">
            {body}
          </Text>
        </View>
      </Hero>
      <Text style={s.note}>Runs on this phone. Nothing is uploaded.</Text>
      {phase.kind !== "running" ? (
        <View style={s.footer}>
          <Button title="Run again" onPress={run} />
        </View>
      ) : null}
    </ScrollView>
  );
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1, backgroundColor: t.c.bg },
  content: { paddingBottom: t.space.xxxl },
  status: { alignItems: "center", gap: t.space.xs, paddingVertical: t.space.sm },
  title: { ...t.type.title2, color: t.c.onHero, textAlign: "center", marginTop: t.space.xxs },
  body: { ...t.type.body, color: t.c.onHeroSecondary, textAlign: "center" },
  // The same footnote a ListSection footer uses.
  note: {
    ...t.type.footnote,
    color: t.c.labelSecondary,
    marginHorizontal: t.space.md + t.space.md,
    marginTop: t.space.xs,
    marginBottom: t.space.xl,
  },
  footer: { marginHorizontal: t.space.md },
}));
