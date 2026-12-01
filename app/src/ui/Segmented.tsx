import { Pressable, Text, View } from "react-native";
import { haptic } from "../theme/haptics";
import { makeStyles } from "../theme/theme";
import { scaleCap } from "../theme/tokens";

export interface SegmentedOption<T extends string | number> {
  label: string;
  value: T;
  /** What VoiceOver reads, when the label alone is too short (e.g. "5" → "5 minutes a day"). */
  accessibilityLabel?: string;
}

/** The app's one segmented control: a capsule track with the selected item raised. */
export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
}: {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
}) {
  const s = useStyles();
  return (
    <View style={s.track} accessibilityRole="radiogroup">
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={String(o.value)}
            onPress={() => {
              if (selected) return;
              haptic.select();
              onChange(o.value);
            }}
            hitSlop={{ top: 6, bottom: 6 }}
            accessibilityRole="radio"
            accessibilityLabel={o.accessibilityLabel ?? o.label}
            accessibilityState={{ selected }}
            style={[s.item, selected && s.itemOn]}
          >
            <Text style={[s.label, selected && s.labelOn]} maxFontSizeMultiplier={scaleCap.control}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  track: {
    flexDirection: "row",
    padding: 2,
    minHeight: 36,
    borderRadius: t.radius.full,
    backgroundColor: t.c.fill,
  },
  item: {
    minWidth: t.size.minTarget,
    minHeight: 32,
    paddingHorizontal: t.space.sm,
    borderRadius: t.radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  // In dark the raised surface is too close to the track; a stronger fill reads as selected.
  itemOn: { backgroundColor: t.dark ? t.c.fillStrong : t.c.surfaceRaised },
  label: { ...t.type.subhead, fontWeight: t.weight.semibold, color: t.c.labelSecondary },
  labelOn: { color: t.c.label },
}));
