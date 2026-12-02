import { Stack } from "expo-router";
import { useTheme } from "../../../src/theme/theme";
import { stackOptions } from "../../../src/ui/stackOptions";

/** The tab opens on its list, never on a detail screen. */
export const unstable_settings = { initialRouteName: "index" };

export default function LibraryStack() {
  const t = useTheme();
  return (
    <Stack screenOptions={stackOptions(t)}>
      <Stack.Screen name="index" />
    </Stack>
  );
}
