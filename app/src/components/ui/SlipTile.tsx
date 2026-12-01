import { Text, View } from "react-native";
import { makeStyles } from "../../theme/theme";
import { scaleCap } from "../../theme/tokens";

interface SlipTileProps {
  /** The Arabic word that slipped. */
  word: string;
  /** Width and height of the tile. */
  size?: number;
}

/** Small red tile showing a slipped word. */
export function SlipTile({ word, size = 40 }: SlipTileProps) {
  const s = useStyles();
  return (
    <View style={[s.tile, { width: size, height: size }]}>
      {/* Longer words are wider than the tile at full size, so they scale down to fit. */}
      <Text
        style={s.word}
        maxFontSizeMultiplier={scaleCap.control}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.6}
      >
        {word}
      </Text>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  tile: {
    flexShrink: 0,
    paddingHorizontal: t.space.xxs,
    borderRadius: t.radius.md,
    backgroundColor: t.c.dangerFill,
    alignItems: "center",
    justifyContent: "center",
  },
  word: {
    ...t.arabic.inline,
    color: t.c.dangerText,
    textAlign: "center",
    writingDirection: "rtl",
    includeFontPadding: false,
  },
}));
