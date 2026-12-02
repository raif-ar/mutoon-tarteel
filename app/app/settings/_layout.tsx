import { Stack, useRouter } from "expo-router";
import { useTheme } from "../../src/theme/theme";
import { doneHeaderItem, stackOptions } from "../../src/ui/stackOptions";

/** Settings opens as a sheet with its own navigation stack and a Done button. */
export default function SettingsStack() {
  const t = useTheme();
  const router = useRouter();
  return (
    <Stack
      screenOptions={{
        ...stackOptions(t),
        headerLargeTitle: false,
        contentStyle: { backgroundColor: t.c.bg },
      }}
    >
      <Stack.Screen
        name="index"
        options={{
          title: "Settings",
          ...doneHeaderItem(() => router.back(), t.c.accent),
        }}
      />
      <Stack.Screen name="listening-check" options={{ title: "Check listening" }} />
    </Stack>
  );
}
