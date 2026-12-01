import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Modal,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from "react-native";
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
} from "react-native-gesture-handler";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  runOnJS,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { makeStyles } from "../../theme/theme";
import { motion } from "../../theme/tokens";

interface BottomSheetProps {
  visible: boolean;
  /** Called on a scrim tap, the Android back button and the VoiceOver escape gesture. */
  onClose: () => void;
  children: ReactNode;
}

const EASE = Easing.bezier(...motion.ease);
const OPEN_MS = motion.enter;
const CLOSE_MS = motion.exit;

/**
 * Modal bottom sheet: dimmed scrim, grabber, content. Drag it down (or tap
 * the scrim) to close it, as with a system sheet. Slides up when `visible`
 * turns true and slides away before its content unmounts. Keep it mounted and
 * toggle `visible`; unmounting it while open skips the slide.
 *
 * The sheet owns its padding (10 top, 20 sides, safe area + 14 bottom), so
 * children start at the content itself.
 */
export function BottomSheet({ visible, onClose, children }: BottomSheetProps) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const reduceMotion = useReducedMotion();

  // The Modal outlives `visible` by the length of the close slide.
  const [mounted, setMounted] = useState(visible);
  if (visible && !mounted) setMounted(true);

  // Callers often clear the data behind the content in the same update that
  // hides the sheet. Hold on to the last open content so the sheet does not
  // go empty while it slides away.
  const shown = useRef<ReactNode>(children);
  if (visible) shown.current = children;

  /** 0 = closed, 1 = open. */
  const progress = useSharedValue(0);
  const sheetHeight = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      progress.value = reduceMotion
        ? 1
        : withTiming(1, { duration: OPEN_MS, easing: EASE });
      return;
    }
    const unmount = () => {
      // The next content may be taller, so it must be measured afresh.
      sheetHeight.value = 0;
      setMounted(false);
    };
    if (reduceMotion) {
      progress.value = 0;
      unmount();
      return;
    }
    progress.value = withTiming(0, { duration: CLOSE_MS, easing: EASE });
    // A little past the slide so the last frame is drawn before the unmount.
    const timer = setTimeout(unmount, CLOSE_MS + 40);
    return () => clearTimeout(timer);
  }, [visible, reduceMotion, progress, sheetHeight]);

  /** Finger drag, in points below the open position. */
  const drag = useSharedValue(0);
  const pan = Gesture.Pan()
    .activeOffsetY(8)
    .onUpdate((e) => {
      drag.value = Math.max(0, e.translationY);
    })
    .onEnd((e) => {
      const far = drag.value > Math.min(140, sheetHeight.value * 0.3);
      if (far || e.velocityY > 900) {
        runOnJS(onClose)();
      }
      drag.value = withTiming(0, { duration: CLOSE_MS, easing: EASE });
    });

  const scrimStyle = useAnimatedStyle(() => ({ opacity: progress.value }));
  const sheetStyle = useAnimatedStyle(() => ({
    transform: [
      {
        // Until the sheet has been measured, park it a full screen below.
        translateY:
          (1 - progress.value) * (sheetHeight.value || windowHeight) +
          drag.value,
      },
    ],
  }));

  if (!mounted) return null;

  return (
    <Modal
      visible
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      {/* No taps while it slides away, so a second tap cannot fire an option twice. */}
      <GestureHandlerRootView style={styles.root} pointerEvents={visible ? "auto" : "none"}>
        <Animated.View style={[StyleSheet.absoluteFill, scrimStyle]}>
          <Pressable
            style={styles.scrim}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Close"
          />
        </Animated.View>
        <GestureDetector gesture={pan}>
        <Animated.View
          style={[
            styles.sheet,
            {
              paddingBottom: insets.bottom + 14,
              maxHeight: windowHeight - insets.top - 12,
            },
            sheetStyle,
          ]}
          onLayout={(e) => {
            sheetHeight.value = e.nativeEvent.layout.height;
          }}
          accessibilityViewIsModal
          onAccessibilityEscape={onClose}
        >
          <View style={styles.grabber} />
          {shown.current}
        </Animated.View>
        </GestureDetector>
      </GestureHandlerRootView>
    </Modal>
  );
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1, direction: "ltr", justifyContent: "flex-end" },
  scrim: { flex: 1, backgroundColor: t.c.scrim },
  sheet: {
    paddingTop: t.space.xs,
    paddingHorizontal: t.space.gutter,
    borderTopLeftRadius: t.radius.xl,
    borderTopRightRadius: t.radius.xl,
    backgroundColor: t.dark ? t.c.surfaceRaised : t.c.bg,
    ...t.shadow.float,
  },
  grabber: {
    alignSelf: "center",
    width: 36,
    height: 5,
    borderRadius: t.radius.full,
    backgroundColor: t.c.fillStrong,
    marginBottom: t.space.md,
  },
}));
