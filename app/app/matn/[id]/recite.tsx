import { useLocalSearchParams, useRouter } from "expo-router";
import type { SFSymbol } from "expo-symbols";
import * as Speech from "expo-speech";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Alert, AppState, Linking, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ReciteMushafView } from "../../../src/components/ReciteMushafView";
import { RECITE_TOOLBAR_CLEARANCE, ReciteToolbar } from "../../../src/components/ReciteToolbar";
import { flattenLines, getMatn } from "../../../src/lib/content/loader";
import { toMatnListItem } from "../../../src/lib/content/matnMeta";
import { getSettings } from "../../../src/lib/db/database";
import { getMicPermission } from "../../../src/lib/recite/audioCapture";
import { FilePcmSource } from "../../../src/lib/recite/filePcmSource";
import { loadCheckClip } from "../../../src/lib/recite/listeningCheck";
import { canReplayFileAudio, prepareListener } from "../../../src/lib/recite/nativeListener";
import { ReciteEngine } from "../../../src/lib/recite/reciteEngine";
import {
  planFromParams,
  saveSession,
  setLastSessionResult,
} from "../../../src/lib/recite/session";
import type { ReciteEngineState, Slip } from "../../../src/lib/recite/types";
import { getReciteBuildFingerprint } from "../../../src/lib/reciteBuildStamp";
import { reciteLog } from "../../../src/lib/reciteLog";
import { fonts } from "../../../src/theme/fonts";
import { haptic } from "../../../src/theme/haptics";
import { makeStyles, useTheme } from "../../../src/theme/theme";
import { scaleCap } from "../../../src/theme/tokens";
import { Button, GlassBar, Symbol } from "../../../src/ui";

/** A one-line notice under the header: a capsule with a symbol and a footnote. */
function Banner({
  icon,
  text,
  tone,
  onPress,
  children,
}: {
  icon: SFSymbol;
  text: string;
  tone: "accent" | "streak";
  onPress?: () => void;
  children?: ReactNode;
}) {
  const t = useTheme();
  const styles = useStyles();
  const fg = tone === "accent" ? t.c.accentText : t.c.streakText;
  const content = (
    <>
      <Symbol name={icon} size={15} color={fg} weight="semibold" />
      <Text style={[styles.bannerText, { color: fg }]}>{text}</Text>
      {children}
    </>
  );
  const style = [styles.banner, { backgroundColor: tone === "accent" ? t.c.accentFill : t.c.streakFill }];
  if (!onPress) {
    return (
      <View style={style} accessible>
        {content}
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [style, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={text}
    >
      {content}
    </Pressable>
  );
}

const NO_SLIPS: Slip[] = [];

export default function ReciteScreen() {
  const styles = useStyles();
  const t = useTheme();
  const params = useLocalSearchParams<{
    id: string;
    start?: string;
    end?: string;
    lines?: string;
    /** "1": the whole matn, and the engine finds where the reciter starts. */
    anywhere?: string;
    /** Dev builds and the simulator only: "clean" or "slip" replays a bundled test clip instead of the microphone. */
    replay?: string;
  }>();
  const { id } = params;
  const anywhere = params.anywhere === "1";
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const matn = getMatn(id);
  const matnItem = useMemo(() => toMatnListItem(matn), [matn]);
  const matnLineCount = useMemo(() => flattenLines(matn).length, [matn]);
  const plan = useMemo(
    () => planFromParams(matn, { id, start: params.start, end: params.end, lines: params.lines }),
    [matn, id, params.start, params.end, params.lines]
  );
  const sessionLines = plan.lines;
  const sessionKey = `${id}-${plan.mode}-${sessionLines.map((l) => l.globalIndex).join(".")}`;
  const totalWords = useMemo(
    () => sessionLines.reduce((n, l) => n + l.line.words.length, 0),
    [sessionLines]
  );
  const totalLines = sessionLines.length;

  const engine = useRef<ReciteEngine | null>(null);
  const [state, setState] = useState<ReciteEngineState | null>(null);
  const [hideUpcoming, setHideUpcoming] = useState(true);
  const [markLive, setMarkLive] = useState(true);
  const [peekWord, setPeekWord] = useState<string | null>(null);
  const [micDenied, setMicDenied] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [toastWord, setToastWord] = useState<string | null>(null);
  const [openSlip, setOpenSlip] = useState<Slip | null>(null);

  /** Seconds spent listening, across pauses (this is what counts toward the daily pace). */
  const listenedMs = useRef(0);
  const listenStartedAt = useRef<number | null>(null);
  const seenSlips = useRef<Set<number>>(new Set());
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const peekTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const finishing = useRef(false);

  const wordCursor = state?.wordCursor ?? 0;
  const startWord = state?.startWord ?? (anywhere ? -1 : 0);
  // Start anywhere: nothing to show until the engine has found the reciter's place.
  const finding = anywhere && startWord < 0;
  const lineIndex = state?.lineIndex ?? 0;
  const mistakes = state?.mistakes ?? NO_SLIPS;
  const listening = state?.isListening ?? false;
  const preparing = state?.isPreparing ?? false;

  useEffect(() => {
    let cancelled = false;
    void getSettings().then((s) => {
      if (cancelled) return;
      setHideUpcoming(s.hideTextDefault !== "0");
      setMarkLive(s.markSlipsLive !== "0");
    });
    // Load the model while the reciter gets ready, so the first tap on the mic is instant.
    prepareListener().catch(() => {
      /* surfaced when the mic is tapped */
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    let eng: ReciteEngine | null = null;
    let unsub: (() => void) | undefined;
    finishing.current = false;
    listenedMs.current = 0;
    listenStartedAt.current = null;
    seenSlips.current = new Set();
    setElapsedSec(0);
    setOpenSlip(null);

    void (async () => {
      await reciteLog.beginFileSession({
        matnId: id,
        asrMode: "on-device",
        startIdx: sessionLines[0]?.globalIndex ?? 0,
        endIdx: sessionLines[sessionLines.length - 1]?.globalIndex ?? 0,
        totalWords,
        lineCount: sessionLines.length,
      });
      if (cancelled) return;
      let source: FilePcmSource | undefined;
      if (params.replay && canReplayFileAudio()) {
        try {
          source = new FilePcmSource(await loadCheckClip(params.replay === "slip" ? "slip" : "clean"));
        } catch {
          source = undefined;
        }
        if (cancelled) return;
      }
      eng = new ReciteEngine(source ? { source } : {});
      engine.current = eng;
      reciteLog.session("build", getReciteBuildFingerprint());
      reciteLog.session("screen", { matnId: id, mode: plan.mode, totalWords, lineCount: sessionLines.length });
      eng.loadSession(sessionLines, { startAnywhere: anywhere });
      unsub = eng.subscribe(setState);
    })();

    return () => {
      cancelled = true;
      unsub?.();
      void eng?.stopListening();
      engine.current = null;
      void reciteLog.endFileSession();
    };
    // sessionKey identifies the session; the other values derive from it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionKey]);

  // "Slip caught" toast whenever a new slip lands.
  useEffect(() => {
    let newest: Slip | null = null;
    for (const m of mistakes) {
      if (!seenSlips.current.has(m.globalWordIndex)) {
        seenSlips.current.add(m.globalWordIndex);
        if (!newest || m.globalWordIndex > newest.globalWordIndex) newest = m;
      }
    }
    if (newest && markLive) {
      // A slip on the word still being tested must not hand over the answer.
      setToastWord(newest.globalWordIndex < wordCursor ? newest.expectedWord : "");
      haptic.warn();
      if (toastTimer.current) clearTimeout(toastTimer.current);
      toastTimer.current = setTimeout(() => setToastWord(null), 2600);
    }
    // Going back two lines drops the slips after that point: forget them here too.
    const live = new Set(mistakes.map((m) => m.globalWordIndex));
    for (const g of [...seenSlips.current]) if (!live.has(g)) seenSlips.current.delete(g);
    setOpenSlip((open) => (open && !live.has(open.globalWordIndex) ? null : open));
  }, [mistakes, markLive, wordCursor]);

  useEffect(() => {
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
      if (peekTimer.current) clearTimeout(peekTimer.current);
      Speech.stop();
    };
  }, []);

  // Listening clock: counts only while the mic is on.
  useEffect(() => {
    if (!listening) return;
    listenStartedAt.current = Date.now();
    const t = setInterval(() => {
      if (listenStartedAt.current) {
        setElapsedSec(Math.floor((listenedMs.current + Date.now() - listenStartedAt.current) / 1000));
      }
    }, 1000);
    return () => {
      clearInterval(t);
      if (listenStartedAt.current) {
        listenedMs.current += Date.now() - listenStartedAt.current;
        listenStartedAt.current = null;
      }
    };
  }, [listening]);

  // Leaving the app stops the mic: pause, and stop the clock before the async stop,
  // so time away is not counted as reciting.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (next) => {
      if (next !== "background") return;
      if (listenStartedAt.current) {
        listenedMs.current += Date.now() - listenStartedAt.current;
        listenStartedAt.current = null;
      }
      void engine.current?.stopListening();
    });
    return () => sub.remove();
  }, []);

  const done = totalWords > 0 && wordCursor >= totalWords;
  const progressPct = totalWords > 0 ? (Math.min(wordCursor, totalWords) / totalWords) * 100 : 0;
  const currentLine = sessionLines[Math.min(lineIndex, Math.max(0, totalLines - 1))];
  const currentLineNum = currentLine ? currentLine.globalIndex + 1 : 1;
  // A slip can sit on the word at the cursor (a wrong attempt): it counts as judged.
  const judgedWords = wordCursor + (mistakes.some((m) => m.globalWordIndex === wordCursor) ? 1 : 0);
  const accuracyPct =
    judgedWords > 0
      ? Math.max(0, Math.min(100, ((judgedWords - mistakes.length) / judgedWords) * 100))
      : 100;

  const toggleListen = useCallback(async () => {
    const eng = engine.current;
    if (!eng) return;
    try {
      if (eng.getState().isListening) {
        await eng.stopListening();
        return;
      }
      if ((await getMicPermission()) === "denied") {
        setMicDenied(true);
        return;
      }
      setMicDenied(false);
      await eng.startListening();
    } catch (e) {
      if ((await getMicPermission()) === "denied") {
        setMicDenied(true);
        return;
      }
      Alert.alert(
        "Listening could not start",
        e instanceof Error ? e.message : "Please try again."
      );
    }
  }, []);

  /** Stop, save, and return the summary. Uses the engine's final state, not this render's. */
  const stopAndSave = useCallback(async () => {
    const eng = engine.current;
    if (!eng) return null;
    const finalState = await eng.stopListening();
    const seconds =
      (listenedMs.current + (listenStartedAt.current ? Date.now() - listenStartedAt.current : 0)) / 1000;
    return saveSession(id, plan, finalState, seconds);
  }, [id, plan]);

  const finishToResults = useCallback(async () => {
    if (finishing.current) return;
    finishing.current = true;
    try {
      const result = await stopAndSave();
      setLastSessionResult(result);
      router.replace({ pathname: "/matn/[id]/results", params: { id } });
    } catch (e) {
      finishing.current = false;
      Alert.alert("Could not save the session", e instanceof Error ? e.message : "Please try again.");
    }
  }, [id, router, stopAndSave]);

  // Session complete → results.
  useEffect(() => {
    if (!done) return;
    const t = setTimeout(() => void finishToResults(), 700);
    return () => clearTimeout(t);
  }, [done, finishToResults]);

  const handleBack = () => {
    if (listening || mistakes.length > 0 || wordCursor > 0) {
      Alert.alert("Leave session?", "Your progress will be saved.", [
        { text: "Cancel", style: "cancel" },
        {
          text: "Leave",
          style: "destructive",
          onPress: () => {
            if (finishing.current) return;
            finishing.current = true;
            void stopAndSave()
              .catch(() => null)
              .then(() => router.back());
          },
        },
      ]);
      return;
    }
    router.back();
  };

  const handlePeek = () => {
    const w = engine.current?.peekNextWord() ?? null;
    setPeekWord(w);
    if (peekTimer.current) clearTimeout(peekTimer.current);
    peekTimer.current = setTimeout(() => setPeekWord(null), 2000);
  };

  const hearWord = async (word: string) => {
    // The open mic would hear the phone speak: pause listening first.
    if (engine.current?.getState().isListening) await engine.current.stopListening();
    Speech.stop();
    Speech.speak(word, { language: "ar" });
  };

  const shownMistakes = markLive ? mistakes : NO_SLIPS;
  const openSlipLine = openSlip ? sessionLines[openSlip.lineIndex] : null;

  // The toast and the slip pop-over sit just above the floating toolbar and its orb (8pt above the safe area).
  const overToolbar = insets.bottom + t.space.xs + RECITE_TOOLBAR_CLEARANCE + t.space.sm;

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <GlassBar style={styles.closeGlass}>
          <Pressable
            style={({ pressed }) => [styles.closeBtn, pressed && styles.pressed]}
            onPress={handleBack}
            accessibilityRole="button"
            accessibilityLabel="Close"
          >
            <Symbol name="xmark" size={17} weight="semibold" color={t.c.label} />
          </Pressable>
        </GlassBar>
        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle} numberOfLines={1} accessibilityRole="header">
            {plan.mode === "practice" ? "Practice slips" : matnItem.title}
          </Text>
          <Text style={styles.headerSub}>
            {finding ? "Finding your place" : `Line ${currentLineNum} of ${matnLineCount}`}
          </Text>
        </View>
        <View style={styles.onDeviceChip} accessible accessibilityLabel="Listening runs on this phone">
          <Symbol name="iphone" size={12} color={t.c.accentText} weight="semibold" />
          <Text style={styles.onDeviceText} maxFontSizeMultiplier={scaleCap.control}>
            On this phone
          </Text>
        </View>
      </View>

      <View
        style={styles.progressTrack}
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel="Session progress"
        accessibilityValue={{ min: 0, max: 100, now: Math.round(progressPct) }}
      >
        <View style={[styles.progressFill, { width: `${progressPct}%` }]} />
      </View>

      <View style={styles.banners}>
        {micDenied ? (
          <Banner
            icon="mic.slash.fill"
            tone="streak"
            text="Microphone is off for Mutoon. Tap to turn it on in Settings."
            onPress={() => void Linking.openSettings()}
          />
        ) : null}
        {preparing ? <Banner icon="hourglass" tone="accent" text="Getting ready to listen…" /> : null}
        {peekWord ? (
          <Banner icon="lightbulb.fill" tone="accent" text="Hint:">
            <Text style={styles.peekWord} maxFontSizeMultiplier={scaleCap.control}>
              {peekWord}
            </Text>
          </Banner>
        ) : null}
        {state?.asrError ? <Text style={styles.asrError}>{state.asrError}</Text> : null}
        {state?.stuckHint && listening ? (
          <Banner
            icon="arrow.uturn.backward"
            tone="streak"
            text="Stuck? Tap to go back 2 lines and try again"
            onPress={() => void engine.current?.rewindAndRetry(2)}
          />
        ) : null}
        {state?.lowInput && listening ? (
          <Banner icon="speaker.wave.1" tone="streak" text="Mic seems quiet. Move closer or speak up." />
        ) : null}
      </View>

      <ReciteMushafView
        lines={sessionLines}
        activeWordCursor={wordCursor}
        mistakes={shownMistakes}
        onPressMistake={(g) => setOpenSlip(mistakes.find((m) => m.globalWordIndex === g) ?? null)}
        hideUpcoming={hideUpcoming}
        listening={listening}
        startWord={Math.max(0, startWord)}
        finding={finding}
        style={[styles.mushaf, { paddingBottom: overToolbar }]}
      />

      {/* Slip toast */}
      <View
        style={[
          styles.toastWrap,
          { bottom: overToolbar },
          (toastWord == null || openSlip != null) && styles.toastHidden,
        ]}
        pointerEvents="none"
      >
        <View style={styles.toast}>
          <View style={styles.toastDot} />
          <Text style={styles.toastLabel} maxFontSizeMultiplier={scaleCap.control}>
            Slip caught
          </Text>
          {toastWord ? (
            <Text style={styles.toastWord} maxFontSizeMultiplier={scaleCap.control}>
              {toastWord}
            </Text>
          ) : null}
        </View>
      </View>

      {/* What was heard for a slipped word */}
      {openSlip && openSlipLine ? (
        <View style={[styles.slipCard, { bottom: overToolbar }]}>
          <Text style={styles.slipKicker}>
            Line {openSlipLine.globalIndex + 1} · {openSlip.kind === "skipped" ? "Skipped word" : "Wrong word"}
          </Text>
          <View style={styles.slipPair}>
            <View style={styles.slipCell}>
              <Text style={styles.slipCellLabel}>The matn says</Text>
              <Text style={styles.slipWord} maxFontSizeMultiplier={scaleCap.control}>
                {openSlip.expectedWord}
              </Text>
            </View>
            <View style={styles.slipCell}>
              <Text style={styles.slipCellLabel}>
                {openSlip.kind === "skipped" ? "You said" : "Sounded like"}
              </Text>
              {openSlip.kind === "skipped" || !openSlip.heard ? (
                <Text style={styles.slipNothing}>Nothing</Text>
              ) : (
                <Text style={[styles.slipWord, styles.slipWordBad]} maxFontSizeMultiplier={scaleCap.control}>
                  {openSlip.heard}
                </Text>
              )}
            </View>
          </View>
          <View style={styles.slipActions}>
            <Button
              variant="tinted"
              size="medium"
              icon="speaker.wave.2.fill"
              title="Hear it"
              onPress={() => void hearWord(openSlip.expectedWord)}
              style={styles.slipActionFlex}
            />
            <Button
              size="medium"
              title="Got it"
              onPress={() => setOpenSlip(null)}
              style={styles.slipActionFlex}
            />
          </View>
        </View>
      ) : null}

      <ReciteToolbar
        listening={listening}
        hideUpcoming={hideUpcoming}
        mistakeCount={mistakes.length}
        elapsedSec={elapsedSec}
        accuracyPct={accuracyPct}
        inputLevel={state?.inputLevel ?? 0}
        lowInput={state?.lowInput ?? false}
        canFinish={wordCursor > Math.max(0, startWord)}
        onToggleListen={() => void toggleListen()}
        onToggleHideText={() => setHideUpcoming((h) => !h)}
        onPeek={handlePeek}
        onFinish={() => void finishToResults()}
      />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1, backgroundColor: t.c.bg, direction: "ltr" },
  pressed: { opacity: 0.6 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: t.space.md,
    paddingTop: t.space.xxs,
    paddingBottom: t.space.xs,
    gap: t.space.xs,
  },
  closeGlass: { width: t.size.iconButton, height: t.size.iconButton },
  closeBtn: {
    width: t.size.iconButton,
    height: t.size.iconButton,
    alignItems: "center",
    justifyContent: "center",
  },
  headerCenter: { flex: 1, alignItems: "center", minWidth: 0 },
  headerTitle: { ...t.type.headline, color: t.c.label, textAlign: "center" },
  headerSub: {
    ...t.type.footnote,
    color: t.c.labelSecondary,
    textAlign: "center",
    fontVariant: ["tabular-nums"],
  },
  onDeviceChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: t.space.xxs,
    paddingVertical: t.space.xxs,
    paddingHorizontal: t.space.xs,
    borderRadius: t.radius.full,
    backgroundColor: t.c.accentFill,
  },
  onDeviceText: { ...t.type.caption, fontWeight: t.weight.semibold, color: t.c.accentText },
  progressTrack: {
    height: 3,
    backgroundColor: t.c.fill,
    marginHorizontal: t.space.md,
    borderRadius: t.radius.full,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    backgroundColor: t.c.accent,
    borderRadius: t.radius.full,
  },
  banners: { gap: t.space.xs, paddingTop: t.space.xs, paddingHorizontal: t.space.md },
  banner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: t.space.xs,
    minHeight: t.size.minTarget,
    paddingVertical: t.space.xs,
    paddingHorizontal: t.space.md,
    borderRadius: t.radius.full,
  },
  bannerText: { ...t.type.footnote, fontWeight: t.weight.semibold, flexShrink: 1, textAlign: "center" },
  peekWord: { ...t.arabic.inline, fontSize: 17, color: t.c.accentText, writingDirection: "rtl" },
  asrError: { ...t.type.footnote, color: t.c.dangerText, textAlign: "center" },
  mushaf: { flex: 1 },
  toastWrap: {
    position: "absolute",
    left: t.space.md,
    right: t.space.md,
    alignItems: "center",
  },
  toastHidden: { opacity: 0 },
  toast: {
    flexDirection: "row",
    alignItems: "center",
    gap: t.space.xs,
    paddingVertical: t.space.xs,
    paddingHorizontal: t.space.md,
    borderRadius: t.radius.full,
    backgroundColor: t.c.surfaceRaised,
    borderWidth: 0.5,
    borderColor: t.c.separator,
  },
  toastDot: { width: 7, height: 7, borderRadius: t.radius.full, backgroundColor: t.c.danger },
  toastLabel: { ...t.type.footnote, fontWeight: t.weight.semibold, color: t.c.label },
  toastWord: {
    fontFamily: fonts.arabic,
    fontSize: 15,
    color: t.c.dangerText,
    includeFontPadding: false,
  },
  slipCard: {
    position: "absolute",
    left: t.space.md,
    right: t.space.md,
    padding: t.space.md,
    borderRadius: t.radius.lg,
    backgroundColor: t.c.surfaceRaised,
    borderWidth: 0.5,
    borderColor: t.c.separator,
  },
  slipKicker: { ...t.type.footnote, fontWeight: t.weight.semibold, color: t.c.labelSecondary },
  slipPair: { flexDirection: "row", gap: t.space.xs, marginTop: t.space.xs },
  slipCell: {
    flex: 1,
    paddingVertical: t.space.xs,
    paddingHorizontal: t.space.sm,
    borderRadius: t.radius.md,
    backgroundColor: t.c.fill,
    alignItems: "center",
  },
  slipCellLabel: { ...t.type.caption, fontWeight: t.weight.semibold, color: t.c.labelSecondary },
  slipWord: {
    ...t.arabic.verse,
    fontFamily: t.arabic.recite.fontFamily,
    lineHeight: 38,
    color: t.c.accentText,
    includeFontPadding: false,
    writingDirection: "rtl",
  },
  slipWordBad: { color: t.c.dangerText },
  slipNothing: { ...t.type.subhead, fontWeight: t.weight.semibold, lineHeight: 38, color: t.c.dangerText },
  slipActions: { flexDirection: "row", gap: t.space.xs, marginTop: t.space.sm },
  slipActionFlex: { flex: 1 },
}));
