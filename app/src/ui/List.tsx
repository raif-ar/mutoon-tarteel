import type { ReactNode } from "react";
import { Pressable, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { haptic } from "../theme/haptics";
import { makeStyles, useTheme } from "../theme/theme";
import type { SFSymbol } from "expo-symbols";
import { Symbol } from "./Symbol";

/**
 * Inset-grouped lists, as in iOS Settings: the one way the app shows a set of
 * things. A screen is a stack of `ListSection`s; every tappable thing in a
 * list is a `ListRow`.
 */
export function ListSection({
  header,
  footer,
  children,
  style,
}: {
  header?: string;
  footer?: string;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const s = useStyles();
  const rows = Array.isArray(children) ? children.filter(Boolean) : [children];
  return (
    <View style={[s.section, style]}>
      {header ? (
        <Text style={s.header} accessibilityRole="header">
          {header}
        </Text>
      ) : null}
      <View style={s.group}>
        {rows.map((row, i) => (
          <View key={i}>
            {i > 0 ? <View style={s.separator} /> : null}
            {row}
          </View>
        ))}
      </View>
      {footer ? <Text style={s.footer}>{footer}</Text> : null}
    </View>
  );
}

export interface ListRowProps {
  title: string;
  subtitle?: string;
  /** Leading SF Symbol, drawn in a tinted well. */
  icon?: SFSymbol;
  /** Colour of the icon well (defaults to the accent). */
  iconColor?: string;
  /** Replaces the icon well, e.g. a monogram or a ring. */
  leading?: ReactNode;
  /** Trailing grey value text. */
  value?: string;
  /** Trailing control, e.g. a Switch. Replaces the chevron. */
  accessory?: ReactNode;
  /** Shows a chevron (navigates). Defaults to true when onPress is set and there is no accessory. */
  chevron?: boolean;
  onPress?: () => void;
  /** Red title, for a destructive action. */
  destructive?: boolean;
  /** Right-to-left title (Arabic matn text). */
  rtl?: boolean;
  accessibilityLabel?: string;
}

export function ListRow({
  title,
  subtitle,
  icon,
  iconColor,
  leading,
  value,
  accessory,
  chevron,
  onPress,
  destructive,
  rtl,
  accessibilityLabel,
}: ListRowProps) {
  const t = useTheme();
  const s = useStyles();
  const showChevron = chevron ?? (!!onPress && !accessory);
  const body = (
    <>
      {leading ??
        (icon ? (
          <View style={[s.well, { backgroundColor: iconColor ?? t.c.accent }]}>
            <Symbol name={icon} size={17} color={t.c.onAccent} weight="medium" />
          </View>
        ) : null)}
      <View style={s.text}>
        <Text
          style={[s.title, destructive && s.destructive, rtl && s.titleRtl]}
          numberOfLines={rtl ? 1 : 2}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text style={[s.subtitle, rtl && s.subtitleRtl]} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {value ? <Text style={s.value}>{value}</Text> : null}
      {accessory}
      {showChevron ? <Symbol name="chevron.right" size={13} weight="semibold" color={t.c.icon} /> : null}
    </>
  );
  if (!onPress) {
    return (
      <View style={s.row} accessible={!accessory} accessibilityLabel={accessibilityLabel}>
        {body}
      </View>
    );
  }
  return (
    <Pressable
      onPress={() => {
        haptic.select();
        onPress();
      }}
      style={({ pressed }) => [s.row, pressed && s.pressed]}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? [title, subtitle, value].filter(Boolean).join(", ")}
    >
      {body}
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  section: { marginHorizontal: t.space.md, marginBottom: t.space.xl },
  header: {
    ...t.type.footnote,
    color: t.c.labelSecondary,
    marginHorizontal: t.space.md,
    marginBottom: t.space.xs,
    textTransform: "none",
  },
  footer: {
    ...t.type.footnote,
    color: t.c.labelSecondary,
    marginHorizontal: t.space.md,
    marginTop: t.space.xs,
  },
  group: { backgroundColor: t.c.surface, borderRadius: t.radius.lg, overflow: "hidden" },
  separator: { height: 0.5, backgroundColor: t.c.separator, marginLeft: t.space.md },
  row: {
    flexDirection: "row",
    direction: "ltr",
    alignItems: "center",
    gap: t.space.sm,
    minHeight: t.size.minTarget + 8,
    paddingHorizontal: t.space.md,
    paddingVertical: t.space.sm - 2,
  },
  pressed: { backgroundColor: t.c.fill },
  well: {
    width: 30,
    height: 30,
    borderRadius: t.radius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  text: { flex: 1, minWidth: 0 },
  title: { ...t.type.body, color: t.c.label },
  titleRtl: { ...t.arabic.row, color: t.c.label, textAlign: "right", writingDirection: "rtl" },
  destructive: { color: t.c.dangerText },
  subtitle: { ...t.type.subhead, color: t.c.labelSecondary, marginTop: 1 },
  subtitleRtl: { textAlign: "right" },
  value: { ...t.type.body, color: t.c.labelSecondary },
}));
