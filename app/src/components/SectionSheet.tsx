import { useRouter } from "expo-router";
import type { ReactNode } from "react";
import { Text, View } from "react-native";
import type { SectionRange } from "../lib/content/loader";
import { reciteParams } from "../lib/recite/session";
import { fonts } from "../theme/fonts";
import { makeStyles, useTheme } from "../theme/theme";
import {
  ChevronRightIcon,
  HeadsetIcon,
  MicIcon,
  TextIcon,
} from "./MutoonIcons";
import { BottomSheet } from "./ui/BottomSheet";
import { Press } from "./ui/Press";

interface SectionSheetProps {
  matnId: string;
  /** The section to offer; null keeps the sheet closed. */
  section: SectionRange | null;
  /** Called when the sheet should close. The parent then clears `section`. */
  onClose: () => void;
}

/** The ways into one section of a matn: recite it, listen to it, or pick a line. */
export function SectionSheet({ matnId, section, onClose }: SectionSheetProps) {
  const router = useRouter();
  const t = useTheme();
  const s = useStyles();

  // Each option closes the sheet first, so it is already sliding away when
  // the next screen comes in.
  const recite = () => {
    if (!section) return;
    onClose();
    router.push({
      pathname: "/matn/[id]/recite",
      // Spread into a plain object: route params need an index signature,
      // which the helper's interface type does not have.
      params: { ...reciteParams(matnId, section.from, section.to) },
    });
  };

  const listen = () => {
    if (!section) return;
    onClose();
    router.push({
      pathname: "/matn/[id]/listen",
      params: {
        id: matnId,
        start: String(section.from),
        end: String(section.to),
      },
    });
  };

  const pickLine = () => {
    if (!section) return;
    onClose();
    router.push({
      pathname: "/matn/[id]/start",
      params: { id: matnId, at: String(section.from) },
    });
  };

  const count = section ? section.to - section.from + 1 : 0;

  return (
    <BottomSheet visible={section != null} onClose={onClose}>
      {section ? (
        <View>
          <Text style={s.title} accessibilityRole="header">
            {section.title_ar}
          </Text>
          <Text style={s.sub}>
            Lines {section.from + 1}–{section.to + 1} · {count}{" "}
            {count === 1 ? "line" : "lines"}
          </Text>

          <View style={s.options}>
            <Option
              icon={<MicIcon size={t.size.iconSm} color={t.c.accentText} />}
              title="Recite this section"
              sub={`From line ${section.from + 1} to line ${
                section.to + 1
              }, then stop`}
              onPress={recite}
            />
            <Option
              icon={<HeadsetIcon size={t.size.iconSm} color={t.c.accentText} />}
              title="Listen to it first"
              sub="Hear each line, repeat as often as you like"
              onPress={listen}
            />
            <Option
              icon={<TextIcon size={t.size.iconSm} color={t.c.accentText} />}
              title="Start from a line"
              sub="Pick the exact line to begin from"
              onPress={pickLine}
              chevron
            />
          </View>
        </View>
      ) : null}
    </BottomSheet>
  );
}

interface OptionProps {
  icon: ReactNode;
  title: string;
  sub: string;
  onPress: () => void;
  /** Marks an option that opens a further screen to choose on. */
  chevron?: boolean;
}

function Option({ icon, title, sub, onPress, chevron = false }: OptionProps) {
  const t = useTheme();
  const s = useStyles();
  return (
    <Press onPress={onPress} scale={0.98} accessibilityLabel={`${title}. ${sub}`}>
      <View style={s.option}>
        <View style={s.optionIcon}>{icon}</View>
        <View style={s.optionBody}>
          <Text style={s.optionTitle}>{title}</Text>
          <Text style={s.optionSub}>{sub}</Text>
        </View>
        {chevron ? <ChevronRightIcon size={15} color={t.c.icon} /> : null}
      </View>
    </Press>
  );
}

const useStyles = makeStyles((t) => ({
  title: {
    ...t.arabic.verse,
    fontFamily: t.arabic.display.fontFamily,
    color: t.c.label,
    textAlign: "center",
    writingDirection: "rtl",
    includeFontPadding: false,
  },
  sub: {
    ...t.type.footnote,
    color: t.c.labelSecondary,
    textAlign: "center",
    marginBottom: t.space.md,
  },
  options: { gap: t.space.xs },
  // Rule 11: a card.
  option: {
    flexDirection: "row",
    direction: "ltr",
    alignItems: "center",
    gap: t.space.sm,
    minHeight: t.size.row,
    paddingVertical: t.space.sm,
    paddingHorizontal: t.space.md,
    borderRadius: t.radius.lg,
    backgroundColor: t.c.surface,
    ...t.shadow.card,
  },
  optionIcon: {
    width: 38,
    height: 38,
    borderRadius: t.radius.md,
    flexShrink: 0,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: t.c.accentFill,
  },
  optionBody: { flex: 1, minWidth: 0 },
  optionTitle: {
    ...t.type.subhead,
    fontFamily: fonts.uiBold,
    color: t.c.label,
  },
  optionSub: {
    ...t.type.footnote,
    color: t.c.labelSecondary,
  },
}));
