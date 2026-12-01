import { Stack } from "expo-router";
import { useTheme } from "../../../src/theme/theme";
import { stackOptions } from "../../../src/ui/stackOptions";

export default function LibraryStack() {
  const t = useTheme();
  return (
    <Stack screenOptions={stackOptions(t)}>
      <Stack.Screen
        name="[id]/section"
        options={{
          presentation: "formSheet",
          sheetAllowedDetents: [0.5, 1],
          sheetGrabberVisible: true,
          headerShown: false,
          contentStyle: { backgroundColor: t.c.bg },
        }}
      />
    </Stack>
  );
}
