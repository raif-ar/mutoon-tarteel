import { ArefRuqaa_400Regular, ArefRuqaa_700Bold } from "@expo-google-fonts/aref-ruqaa";
import { Mirza_400Regular, Mirza_600SemiBold } from "@expo-google-fonts/mirza";
import { Gabarito_800ExtraBold } from "@expo-google-fonts/gabarito";
import {
  NotoNaskhArabic_400Regular,
  NotoNaskhArabic_700Bold,
} from "@expo-google-fonts/noto-naskh-arabic";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect } from "react";
import { StatusBar } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { useTheme } from "../src/theme/theme";
import { stackOptions } from "../src/ui/stackOptions";

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const t = useTheme();
  const [loaded] = useFonts({
    NotoNaskhArabic_400Regular,
    NotoNaskhArabic_700Bold,
    Gabarito_800ExtraBold,
    ArefRuqaa_400Regular,
    ArefRuqaa_700Bold,
    Mirza_400Regular,
    Mirza_600SemiBold,
  });

  useEffect(() => {
    if (loaded) {
      SplashScreen.hideAsync();
    }
  }, [loaded]);

  if (!loaded) {
    return null;
  }

  const detail = { ...stackOptions(t), headerShown: true, headerLargeTitle: false };

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: t.c.bg }}>
      <StatusBar barStyle={t.c.statusBar} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: t.c.bg },
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="onboarding" options={{ gestureEnabled: false }} />
        <Stack.Screen name="(tabs)" />
        {/*
          Detail screens live on the root stack, above the tabs. Pushed inside a
          native tab's own stack they stopped receiving taps after the first
          push (react-native-screens with native tabs), which froze the app.
        */}
        <Stack.Screen name="matn/[id]/index" options={{ ...detail, title: "" }} />
        <Stack.Screen name="matn/[id]/start" options={{ ...detail, title: "Start from a line" }} />
        <Stack.Screen name="matn/[id]/listen" options={{ ...detail, title: "Listen" }} />
        <Stack.Screen name="review" options={{ ...detail, title: "Review" }} />
        <Stack.Screen
          name="matn/[id]/section"
          options={{
            presentation: "formSheet",
            sheetAllowedDetents: [0.5, 1],
            sheetGrabberVisible: true,
            contentStyle: { backgroundColor: t.c.bg },
          }}
        />
        {/* Settings is a sheet over the app, with its own stack inside. */}
        <Stack.Screen name="settings" options={{ presentation: "modal" }} />
        {/* Reciting takes the whole screen; leaving goes through its close button. */}
        <Stack.Screen
          name="matn/[id]/recite"
          // A root-stack push, not a full-screen modal: presenting a modal from a
          // screen pushed inside a tab's stack froze the app (react-native-screens
          // with native tabs). The push still covers the tab bar.
          options={{ animation: "slide_from_bottom", gestureEnabled: false }}
        />
        <Stack.Screen
          name="matn/[id]/results"
          options={{ gestureEnabled: false, animation: "fade" }}
        />
      </Stack>
    </GestureHandlerRootView>
  );
}
