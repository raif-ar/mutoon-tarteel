import { useCallback, useEffect, useState } from "react";
import { AccessibilityInfo, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Cta } from "../src/components/ui/Cta";
import { ScreenHeader } from "../src/components/ui/ScreenHeader";
import { runListeningCheck, type ListeningCheckResult } from "../src/lib/recite/listeningCheck";
import { isListenerAvailable } from "../src/lib/recite/nativeListener";
import { makeStyles } from "../src/theme/theme";

type Phase =
  | { kind: "running" }
  | { kind: "done"; result: ListeningCheckResult }
  | { kind: "failed"; message: string };

/** Settings → Check listening: proves the on-device engine works on this phone. */
export default function ListeningCheckScreen() {
  const insets = useSafeAreaInsets();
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
  if (phase.kind === "done") {
    title = phase.result.ok ? "Listening works" : "Listening needs attention";
    body = phase.result.ok
      ? `All ${phase.result.totalWords} words of the test clip were followed, ${phase.result.speed.toFixed(0)} times faster than real time.`
      : `Only ${phase.result.wordsHeard} of ${phase.result.totalWords} words of the test clip were followed.`;
  } else if (phase.kind === "failed") {
    title = "Listening is not working";
    body = phase.message;
  }

  // VoiceOver hears the result when the check finishes.
  useEffect(() => {
    if (phase.kind !== "running") AccessibilityInfo.announceForAccessibility(`${title}. ${body}`);
  }, [phase, title, body]);

  return (
    <View style={[s.root, { paddingTop: insets.top }]}>
      <ScreenHeader title="Check listening" />
      <View style={s.card}>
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
        <Text style={s.note}>Runs on this phone. Nothing is uploaded.</Text>
      </View>
      {phase.kind !== "running" ? (
        <View style={s.footer}>
          <Cta label="Run again" onPress={run} size="lg" />
        </View>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1, backgroundColor: t.c.bg, direction: "ltr" },
  card: {
    marginHorizontal: t.space.gutter,
    marginTop: t.space.xs,
    padding: t.space.lg,
    borderRadius: t.radius.lg,
    backgroundColor: t.c.surface,
    gap: t.space.xs,
    ...t.shadow.card,
  },
  title: { ...t.type.title3, color: t.c.label },
  body: { ...t.type.subhead, color: t.c.label },
  note: { ...t.type.footnote, color: t.c.labelSecondary, marginTop: t.space.xxs },
  footer: { paddingHorizontal: t.space.gutter, paddingTop: t.space.md },
}));
