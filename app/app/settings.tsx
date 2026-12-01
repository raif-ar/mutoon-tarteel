import Constants from "expo-constants";
import { useFocusEffect, useRouter } from "expo-router";
import * as Sharing from "expo-sharing";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  Alert,
  AppState,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  ChevronRightIcon,
  ShareIcon,
  ShieldCheckIcon,
} from "../src/components/MutoonIcons";
import { ScreenHeader } from "../src/components/ui/ScreenHeader";
import {
  getSettings,
  setSetting,
  type SettingKey,
} from "../src/lib/db/database";
import {
  getMicPermission,
  requestMicPermission,
  type MicPermission,
} from "../src/lib/recite/audioCapture";
import { reciteLog } from "../src/lib/reciteLog";
import { loadDailyPace } from "../src/lib/stats/progressStats";
import { haptic } from "../src/theme/haptics";
import { makeStyles, useTheme } from "../src/theme/theme";
import { scaleCap } from "../src/theme/tokens";

const GOALS = [5, 10, 20];

interface RowProps {
  title: string;
  sub?: string;
  /** Trailing value, shown in secondary text and read with the title. */
  value?: string;
  /** Trailing control or icon. */
  right?: ReactNode;
  /**
   * The row holds its own control (a switch, a segmented control), so the
   * row is not grouped into one accessibility element.
   */
  control?: boolean;
  /** Makes the whole row a button. */
  onPress?: () => void;
  /** The first row of a card has no divider above it. */
  first?: boolean;
}

function Row({ title, sub, value, right, control, onPress, first }: RowProps) {
  const s = useStyles();
  const label = [title, value].filter(Boolean).join(", ");
  const content = (
    <>
      <View style={s.rowBody}>
        <Text style={s.rowTitle}>{title}</Text>
        {sub ? <Text style={s.rowSub}>{sub}</Text> : null}
      </View>
      {value ? <Text style={s.value}>{value}</Text> : null}
      {right}
    </>
  );

  if (!onPress) {
    return (
      <View
        style={[s.row, !first && s.rowDivider]}
        accessible={!control}
        accessibilityLabel={control ? undefined : [label, sub].filter(Boolean).join(", ")}
      >
        {content}
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[label, sub].filter(Boolean).join(", ")}
      style={({ pressed }) => [
        s.row,
        !first && s.rowDivider,
        pressed && s.rowPressed,
      ]}
    >
      {content}
    </Pressable>
  );
}

function Group({ label, children }: { label?: string; children: ReactNode }) {
  const s = useStyles();
  return (
    <View style={s.group}>
      {label ? (
        <Text style={s.groupLabel} accessibilityRole="header">
          {label}
        </Text>
      ) : null}
      <View style={s.card}>{children}</View>
    </View>
  );
}

/** Daily pace, the two Recite switches, listening status and help. */
export default function SettingsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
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

  const chooseGoal = useCallback(
    (minutes: number) => {
      if (minutes !== goalMin) haptic.select();
      setGoalMin(minutes);
      save("dailyGoalMin", String(minutes));
    },
    [save, goalMin]
  );

  const toggleHideText = useCallback(
    (on: boolean) => {
      setHideText(on);
      save("hideTextDefault", on ? "1" : "0");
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

  const toggleSaveRecordings = useCallback(
    (on: boolean) => {
      setSaveRecordings(on);
      save("saveRecordings", on ? "1" : "0");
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
    <View style={[s.root, { paddingTop: insets.top }]}>
      <ScreenHeader title="Settings" />
      {ready ? (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            s.scroll,
            { paddingBottom: insets.bottom + t.space.xxxl },
          ]}
        >
          <Group label="Daily pace">
            <Row
              first
              control
              title="Minutes a day"
              sub={`${minutesToday} of ${goalMin} min done today`}
              right={
                <View style={s.seg} accessibilityRole="radiogroup">
                  {GOALS.map((minutes) => {
                    const selected = goalMin === minutes;
                    return (
                      <Pressable
                        key={minutes}
                        onPress={() => chooseGoal(minutes)}
                        accessibilityRole="radio"
                        accessibilityLabel={`${minutes} minutes a day`}
                        accessibilityState={{ selected }}
                        style={[s.segBtn, selected && s.segBtnOn]}
                      >
                        <Text
                          style={[s.segText, selected && s.segTextOn]}
                          maxFontSizeMultiplier={scaleCap.control}
                        >
                          {minutes}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              }
            />
          </Group>

          <Group label="Reciting">
            <Row
              first
              control
              title="Hide the text when I start"
              sub="Recite from memory. The eye button shows it again."
              right={
                <Switch
                  value={hideText}
                  onValueChange={toggleHideText}
                  trackColor={switchTrack}
                  ios_backgroundColor={switchTrack.false}
                  accessibilityLabel="Hide the text when I start"
                />
              }
            />
            <Row
              control
              title="Mark slips as I recite"
              sub="Off: slips wait for the summary at the end."
              right={
                <Switch
                  value={markSlips}
                  onValueChange={toggleMarkSlips}
                  trackColor={switchTrack}
                  ios_backgroundColor={switchTrack.false}
                  accessibilityLabel="Mark slips as I recite"
                />
              }
            />
            <Row
              control
              title="Keep my recitations on this phone"
              sub="Saves the audio of each session here, to help improve listening. Never uploaded."
              right={
                <Switch
                  value={saveRecordings}
                  onValueChange={toggleSaveRecordings}
                  trackColor={switchTrack}
                  ios_backgroundColor={switchTrack.false}
                  accessibilityLabel="Keep my recitations on this phone"
                />
              }
            />
          </Group>

          <Group label="Listening">
            <Row
              first
              title="Runs on this phone"
              sub="No account and no internet needed. Your voice is not uploaded."
              right={<ShieldCheckIcon size={t.size.icon} color={t.c.accent} />}
            />
            <Row
              title="Microphone"
              sub={micSub}
              onPress={onMicPress}
              value={mic === "granted" ? "On" : "Off"}
            />
            <Row
              title="Check listening"
              sub="Play a short test clip to the listener on this phone."
              onPress={() => router.push("/listening-check")}
              right={<ChevronRightIcon size={t.size.iconSm} color={t.c.icon} />}
            />
          </Group>

          <Group label="Help">
            <Row
              first
              title="Send a recite log"
              sub="Share the last session's log when something looked wrong."
              onPress={() => void sendLog()}
              right={<ShareIcon size={t.size.icon} color={t.c.icon} />}
            />
            <Row
              title="Replay the intro"
              onPress={replayIntro}
              right={<ChevronRightIcon size={t.size.iconSm} color={t.c.icon} />}
            />
          </Group>

          <Group label="Credits">
            <Row
              first
              title="Listening model"
              sub="Tilawa (spliced-clean) by yazinsai, licensed CC BY 4.0. Built on tlog by Tarteel and Quranic Universal Ayahs by QUD Technologies, both CC-BY."
              onPress={() => void Linking.openURL("https://github.com/yazinsai/tilawa")}
              right={<ChevronRightIcon size={t.size.iconSm} color={t.c.icon} />}
            />
            <Row
              title="Runs on ONNX Runtime"
              sub="By Microsoft, MIT licence."
            />
          </Group>

          <Group>
            <Row
              first
              title="Mutoon"
              sub={version ? `Version ${version}` : undefined}
            />
          </Group>
        </ScrollView>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1, backgroundColor: t.c.bg, direction: "ltr" },
  scroll: { paddingTop: t.space.xs },
  group: { marginHorizontal: t.space.gutter, marginBottom: t.space.xl },
  groupLabel: {
    ...t.type.footnote,
    fontFamily: t.type.callout.fontFamily,
    marginHorizontal: t.space.md,
    marginBottom: t.space.xs,
    color: t.c.labelSecondary,
  },
  card: {
    paddingLeft: t.space.md,
    borderRadius: t.radius.lg,
    backgroundColor: t.c.surface,
    ...t.shadow.card,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: t.space.sm,
    minHeight: t.size.row,
    paddingVertical: t.space.xs,
    paddingRight: t.space.md,
  },
  rowDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: t.c.separator,
  },
  rowPressed: { opacity: 0.55 },
  rowBody: { flex: 1, minWidth: 0 },
  rowTitle: { ...t.type.body, color: t.c.label },
  rowSub: { ...t.type.footnote, color: t.c.labelSecondary },
  value: { ...t.type.body, color: t.c.labelSecondary },
  seg: {
    flexDirection: "row",
    padding: t.space.xxs,
    gap: t.space.xxs,
    borderRadius: t.radius.md,
    backgroundColor: t.c.fill,
  },
  segBtn: {
    minHeight: t.size.minTarget,
    minWidth: t.size.minTarget,
    paddingHorizontal: t.space.sm,
    borderRadius: t.radius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  // In dark the raised surface is too close to the track; a stronger fill reads as selected.
  segBtnOn: { backgroundColor: t.dark ? t.c.fillStrong : t.c.surfaceRaised, ...t.shadow.card },
  segText: { ...t.type.callout, color: t.c.labelSecondary },
  segTextOn: { color: t.c.label },
}));
