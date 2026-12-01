import { Stack, useRouter } from "expo-router";
import { Pressable, Text } from "react-native";
import { useTheme } from "../../src/theme/theme";
import { stackOptions } from "../../src/ui/stackOptions";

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
          headerRight: () => (
            <Pressable onPress={() => router.back()} hitSlop={12} accessibilityRole="button" accessibilityLabel="Done">
              <Text style={{ ...t.type.headline, color: t.c.accentText }}>Done</Text>
            </Pressable>
          ),
        }}
      />
      <Stack.Screen name="listening-check" options={{ title: "Check listening" }} />
    </Stack>
  );
}
