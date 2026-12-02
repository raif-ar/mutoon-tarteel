import Constants from "expo-constants";
import { useFocusEffect, useRouter } from "expo-router";
import * as Sharing from "expo-sharing";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, AppState, Linking, ScrollView, Switch, Text, View } from "react-native";
import { getSettings, setSetting, type SettingKey } from "../../src/lib/db/database";
import {
  getMicPermission,
  requestMicPermission,
  type MicPermission,
} from "../../src/lib/recite/audioCapture";
import { reciteLog } from "../../src/lib/reciteLog";
import { loadDailyPace } from "../../src/lib/stats/progressStats";
import { fonts } from "../../src/theme/fonts";
import { makeStyles, useTheme } from "../../src/theme/theme";
import { Hero, ListRow, ListSection, Segmented } from "../../src/ui";

const GOALS = [5, 10, 20].map((minutes) => ({
  label: String(minutes),
  value: minutes,
  accessibilityLabel: `${minutes} minutes a day`,
}));

/** Daily pace, the two Recite switches, listening status and help. */
export default function SettingsScreen() {
  const router = useRouter();
  const t = useTheme();
  const s = useStyles();
  const switchTrack = { false: t.c.fillStrong, true: t.c.accent };

  // The controls wait for the stored values, so a switch never flips after it
  // has been drawn.
  const [ready, setReady] = useState(false);
  const [goalMin, setGoalMin] = useState(10);
  const [minutesToday, setMinutesToday] = useState(0);
  const [hideText, setHideText] = useState(true);
  const [markSlips, setMarkSlips] = useState(true);
  const [saveRecordings, setSaveRecordings] = useState(false);
  const [mic, setMic] = useState<MicPermission>("undetermined");
  const sharing = useRef(false);

  /** Minutes done today and the microphone permission: both change outside this screen. */
  const refreshLive = useCallback(async () => {
    const [pace, permission] = await Promise.all([
      loadDailyPace().catch(() => null),
      getMicPermission(),
    ]);
    if (pace) setMinutesToday(pace.minutesToday);
    setMic(permission);
  }, []);

  const load = useCallback(async () => {
    const [settings, pace, permission] = await Promise.all([
      getSettings().catch(() => null),
      loadDailyPace().catch(() => null),
      getMicPermission(),
    ]);
    if (settings) {
      setHideText(settings.hideTextDefault !== "0");
      setMarkSlips(settings.markSlipsLive !== "0");
      setSaveRecordings(settings.saveRecordings === "1");
    }
    if (pace) {
      setGoalMin(pace.goalMin);
      setMinutesToday(pace.minutesToday);
    }
    setMic(permission);
    setReady(true);
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  // The permission is changed in iOS Settings, so read it again on the way back.
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void refreshLive();
    });
    return () => subscription.remove();
  }, [refreshLive]);

  const save = useCallback(
    (key: SettingKey, value: string) => {
      // A failed write reloads what is stored, so no control shows a value
      // that was not saved.
      setSetting(key, value).catch(() => void load());
    },
    [load]
  );

  // Segmented plays the selection haptic itself.
  const chooseGoal = useCallback(
    (minutes: number) => {
      setGoalMin(minutes);
      save("dailyGoalMin", String(minutes));
    },
    [save]
  );

  const toggleHideText = useCallback(
    (on: boolean) => {
      setHideText(on);
      save("hideTextDefault", on ? "1" : "0");
    },
    [save]
  );

  const toggleSaveRecordings = useCallback(
    (on: boolean) => {
      setSaveRecordings(on);
      save("saveRecordings", on ? "1" : "0");
    },
    [save]
  );

  const toggleMarkSlips = useCallback(
    (on: boolean) => {
      setMarkSlips(on);
      save("markSlipsLive", on ? "1" : "0");
    },
    [save]
  );

  const askForMic = useCallback(() => {
    void requestMicPermission().then(setMic);
  }, []);

  const sendLog = useCallback(async () => {
    if (sharing.current) return;
    sharing.current = true;
    try {
      await reciteLog.flushFileLog();
      const uri = await reciteLog.getLatestLogFileUri();
      if (!uri) {
        Alert.alert("No log yet", "Recite once, then send the log from here.");
        return;
      }
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, {
          mimeType: "text/plain",
          dialogTitle: "Share recite log",
          UTI: "public.plain-text",
        });
      } else {
        Alert.alert("Sharing unavailable", uri);
      }
    } catch {
      /* the share sheet was dismissed */
    } finally {
      sharing.current = false;
    }
  }, []);

  const replayIntro = useCallback(() => {
    // The intro ends by replacing itself with the tabs, so it has to be the
    // only screen left: pushing it would stack a second tab shell.
    if (router.canDismiss()) router.dismissAll();
    router.replace("/onboarding");
  }, [router]);

  // iOS asks only once: after a refusal the switch lives in iOS Settings.
  let micSub = "Off. Reciting needs it.";
  let onMicPress: (() => void) | undefined;
  if (mic === "granted") {
    micSub = "Allowed";
  } else if (mic === "undetermined") {
    micSub = "Not asked yet";
    onMicPress = askForMic;
  } else if (mic === "denied") {
    onMicPress = () => void Linking.openSettings();
  }

  const version = Constants.expoConfig?.version;

  return (
    <ScrollView style={s.root} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={s.content}>
      {ready ? (
        <>
          <Hero style={s.hero}>
            <View accessible accessibilityLabel={version ? `Mutoon, version ${version}` : "Mutoon"}>
              {/* The wordmark is a logo, so it keeps its size under Dynamic Type. */}
              <Text style={s.wordmark} maxFontSizeMultiplier={1}>
                Mutoon
              </Text>
              {version ? <Text style={s.version}>Version {version}</Text> : null}
            </View>
          </Hero>

          <ListSection header="Daily pace">
            <ListRow
              title="Minutes a day"
              subtitle={`${minutesToday} of ${goalMin} min done today`}
              accessory={<Segmented options={GOALS} value={goalMin} onChange={chooseGoal} />}
            />
          </ListSection>

          <ListSection header="Reciting">
            {[
              <ListRow
                key="hide"
                title="Hide the text when I start"
                subtitle="Recite from memory. The eye button shows it again."
                accessory={
                  <Switch
                    value={hideText}
                    onValueChange={toggleHideText}
                    trackColor={switchTrack}
                    ios_backgroundColor={switchTrack.false}
                    accessibilityLabel="Hide the text when I start"
                  />
                }
              />,
              <ListRow
                key="slips"
                title="Mark slips as I recite"
                subtitle="Off: slips wait for the summary at the end."
                accessory={
                  <Switch
                    value={markSlips}
                    onValueChange={toggleMarkSlips}
                    trackColor={switchTrack}
                    ios_backgroundColor={switchTrack.false}
                    accessibilityLabel="Mark slips as I recite"
                  />
                }
              />,
              <ListRow
                key="recordings"
                title="Keep my recitations on this phone"
                subtitle="Keeps the audio of each session on this phone, to help improve listening. It is never uploaded."
                accessory={
                  <Switch
                    value={saveRecordings}
                    onValueChange={toggleSaveRecordings}
                    trackColor={switchTrack}
                    ios_backgroundColor={switchTrack.false}
                    accessibilityLabel="Keep my recitations on this phone"
                  />
                }
              />,
            ]}
          </ListSection>

          <ListSection header="Listening">
            {[
              <ListRow
                key="device"
                icon="lock.shield.fill"
                title="Runs on this phone"
                subtitle="No account and no internet needed. Your voice is not uploaded."
                accessibilityLabel="Runs on this phone. No account and no internet needed. Your voice is not uploaded."
              />,
              <ListRow
                key="mic"
                icon="mic.fill"
                title="Microphone"
                subtitle={micSub}
                value={mic === "granted" ? "On" : "Off"}
                onPress={onMicPress}
              />,
              <ListRow
                key="check"
                icon="waveform"
                title="Check listening"
                subtitle="Play a short test clip to the listener on this phone."
                onPress={() => router.push("/settings/listening-check")}
              />,
            ]}
          </ListSection>

          <ListSection header="Help">
            {[
              <ListRow
                key="log"
                icon="square.and.arrow.up"
                title="Send a recite log"
                subtitle="Share the last session's log when something looked wrong."
                onPress={() => void sendLog()}
                chevron={false}
              />,
              <ListRow
                key="intro"
                icon="arrow.counterclockwise"
                title="Replay the intro"
                onPress={replayIntro}
              />,
            ]}
          </ListSection>

          <ListSection
            header="Credits"
            footer="Tilawa (spliced-clean) by yazinsai, licensed CC BY 4.0. Built on tlog by Tarteel and Quranic Universal Ayahs by QUD Technologies, both CC-BY."
          >
            {[
              <ListRow
                key="model"
                title="Listening model"
                subtitle="Tilawa by yazinsai, CC BY 4.0"
                onPress={() => void Linking.openURL("https://github.com/yazinsai/tilawa")}
              />,
              <ListRow
                key="onnx"
                title="Runs on ONNX Runtime"
                subtitle="By Microsoft, MIT licence."
                accessibilityLabel="Runs on ONNX Runtime. By Microsoft, MIT licence."
              />,
            ]}
          </ListSection>
        </>
      ) : null}
    </ScrollView>
  );
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1, backgroundColor: t.c.bg },
  content: { paddingBottom: t.space.xxxl },
  hero: { marginBottom: t.space.xl },
  wordmark: {
    fontFamily: fonts.brand,
    fontSize: 34,
    letterSpacing: -0.5,
    color: t.c.onHero,
    includeFontPadding: false,
  },
  version: { ...t.type.subhead, color: t.c.onHeroSecondary, marginTop: t.space.xxs },
}));
