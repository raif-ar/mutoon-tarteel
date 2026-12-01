import { useRouter } from "expo-router";
import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { makeStyles, useTheme } from "../../theme/theme";
import { ChevronLeftIcon } from "../MutoonIcons";

interface ScreenHeaderProps {
  /** Centered title, one line. Leave out for a header with only the back chevron. */
  title?: string;
  /**
   * Line under the title. It is rendered inside the subtitle text, so pass a
   * string or text with nested `<Text>` spans (no Views).
   */
  subtitle?: ReactNode;
  /** Defaults to going back one screen. */
  onBack?: () => void;
  /** Trailing slot, e.g. a small icon button. Keep it 44 wide. */
  right?: ReactNode;
}

/**
 * Header row of a pushed screen, laid out like an iOS navigation bar: a 44pt
 * back button tinted with the accent, a centered headline title and an
 * optional trailing control. The screen root still owns the top safe area.
 */
export function ScreenHeader({ title, subtitle, onBack, right }: ScreenHeaderProps) {
  const router = useRouter();
  const t = useTheme();
  const s = useStyles();
  const hasSubtitle = subtitle != null && subtitle !== false && subtitle !== "";

  return (
    <View style={s.row}>
      <Pressable
        style={({ pressed }) => [s.side, pressed && s.pressed]}
        onPress={onBack ?? (() => router.back())}
        accessibilityRole="button"
        accessibilityLabel="Back"
      >
        <ChevronLeftIcon size={t.size.icon} color={t.c.accentText} />
      </Pressable>
      <View style={s.center}>
        {title ? (
          <Text style={s.title} numberOfLines={1} accessibilityRole="header">
            {title}
          </Text>
        ) : null}
        {hasSubtitle ? (
          <Text style={s.subtitle} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {/* Same width as the back button even when empty, so the title stays centered. */}
      <View style={s.side}>{right}</View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  row: {
    flexDirection: "row",
    direction: "ltr",
    alignItems: "center",
    paddingHorizontal: t.space.xs,
    paddingBottom: t.space.xs,
    gap: t.space.xxs,
    minHeight: t.size.minTarget,
  },
  side: {
    minWidth: t.size.minTarget,
    height: t.size.minTarget,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  pressed: { opacity: 0.5 },
  center: { flex: 1, minWidth: 0, alignItems: "center" },
  title: { ...t.type.headline, color: t.c.label, textAlign: "center" },
  subtitle: {
    ...t.type.caption,
    fontFamily: t.type.footnote.fontFamily,
    // Room for an Arabic span (harakat) inside the subtitle.
    lineHeight: 22,
    color: t.c.labelSecondary,
    textAlign: "center",
  },
}));
