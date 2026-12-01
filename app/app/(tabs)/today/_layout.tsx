import { Stack } from "expo-router";
import { useTheme } from "../../../src/theme/theme";
import { stackOptions } from "../../../src/ui/stackOptions";

export default function TodayStack() {
  const t = useTheme();
  return <Stack screenOptions={stackOptions(t)} />;
}
