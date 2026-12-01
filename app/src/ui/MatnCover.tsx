import { LinearGradient } from "expo-linear-gradient";
import { Pressable, Text, View } from "react-native";
import { haptic } from "../theme/haptics";
import { makeStyles, useTheme } from "../theme/theme";
import { scaleCap } from "../theme/tokens";

const COVERS = {
  tajweed: ["#0F4C43", "#0B2B26"],
  aqeedah: ["#1F2F5C", "#121B38"],
  hadith: ["#5A3B1A", "#33210E"],
} as const;

export type CoverKind = keyof typeof COVERS;

/**
 * A matn as a bound book: a deep cover in its subject's colour, the Arabic
 * title in Aref Ruqaa gold inside a thin illuminated frame, and how much is
 * memorised as a gold rule along the foot. Used wherever a matn is shown as
 * an object (Library, Today, Progress), always at one of two sizes.
 */
export function MatnCover({
  titleAr,
  title,
  kind,
  progress,
  size = "regular",
  onPress,
}: {
  titleAr: string;
  title: string;
  kind: CoverKind;
  /** 0..1 */
  progress: number;
  size?: "regular" | "small";
  onPress?: () => void;
}) {
  const t = useTheme();
  const s = useStyles();
  const small = size === "small";
  const pct = Math.round(Math.max(0, Math.min(1, progress)) * 100);
  const body = (
    <LinearGradient colors={[...COVERS[kind]]} style={[s.cover, small && s.coverSmall]}>
      <View style={[s.frame, small && s.frameSmall]}>
        <Text
          style={[s.title, small && s.titleSmall]}
          numberOfLines={2}
          adjustsFontSizeToFit
          minimumFontScale={0.6}
          maxFontSizeMultiplier={scaleCap.control}
        >
          {titleAr}
        </Text>
      </View>
      <View style={s.foot}>
        <View style={[s.bar, { width: `${pct}%` }]} />
      </View>
    </LinearGradient>
  );
  if (!onPress) return body;
  return (
    <Pressable
      onPress={() => {
        haptic.select();
        onPress();
      }}
      style={({ pressed }) => [pressed && { transform: [{ scale: 0.97 }] }]}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${pct}% memorised`}
    >
      {body}
      {!small ? (
        <View style={s.caption}>
          <Text style={s.captionTitle} numberOfLines={1}>
            {title}
          </Text>
          <Text style={s.captionSub}>{pct > 0 ? `${pct}% memorised` : "Not started"}</Text>
        </View>
      ) : null}
    </Pressable>
  );
  void t;
}

const useStyles = makeStyles((t) => ({
  cover: {
    aspectRatio: 0.74,
    borderRadius: t.radius.md,
    padding: t.space.sm,
    justifyContent: "space-between",
    overflow: "hidden",
  },
  coverSmall: { width: 64, padding: 6, borderRadius: t.radius.sm },
  frame: {
    flex: 1,
    borderWidth: 1,
    borderColor: t.c.gold,
    borderRadius: t.radius.sm,
    alignItems: "center",
    justifyContent: "center",
    padding: t.space.xs,
    opacity: 0.95,
  },
  frameSmall: { borderRadius: 4, padding: 2 },
  title: {
    ...t.arabic.display,
    fontSize: 28,
    lineHeight: 46,
    color: t.c.gold,
    textAlign: "center",
    writingDirection: "rtl",
  },
  titleSmall: { fontSize: 13, lineHeight: 22 },
  foot: {
    height: 3,
    borderRadius: 2,
    marginTop: t.space.xs,
    backgroundColor: "rgba(255,255,255,0.15)",
    overflow: "hidden",
  },
  bar: { height: 3, backgroundColor: t.c.gold },
  caption: { marginTop: t.space.xs, gap: 1 },
  captionTitle: { ...t.type.subhead, fontWeight: t.weight.semibold, color: t.c.label },
  captionSub: { ...t.type.footnote, color: t.c.labelSecondary },
}));
