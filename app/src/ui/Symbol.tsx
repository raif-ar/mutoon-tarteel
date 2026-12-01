import { SymbolView, type SFSymbol } from "expo-symbols";
import type { ColorValue, StyleProp, ViewStyle } from "react-native";
import { useTheme } from "../theme/theme";

interface SymbolProps {
  /** An SF Symbol name, e.g. "mic.fill". */
  name: SFSymbol;
  size?: number;
  /** Defaults to the icon grey. */
  color?: ColorValue;
  weight?: "regular" | "medium" | "semibold" | "bold";
  style?: StyleProp<ViewStyle>;
}

/** An SF Symbol, the app's only icon set (HIG: SF Symbols match system type and weight). */
export function Symbol({ name, size = 20, color, weight = "regular", style }: SymbolProps) {
  const t = useTheme();
  return (
    <SymbolView
      name={name}
      size={size}
      tintColor={(color ?? t.c.icon) as string}
      weight={weight}
      resizeMode="scaleAspectFit"
      style={[{ width: size, height: size }, style]}
    />
  );
}
