import * as Haptics from "expo-haptics";

/**
 * The app's haptics, each used for one meaning only (HIG: playing haptics).
 * Haptics back up what is on screen; they never carry information alone.
 */
export const haptic = {
  /** A value or tab changed. */
  select: () => void Haptics.selectionAsync().catch(() => {}),
  /** Recording started or stopped. */
  tap: () =>
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}),
  /** A session finished. */
  success: () =>
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}),
  /** A slip was caught. */
  warn: () =>
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {}),
};
