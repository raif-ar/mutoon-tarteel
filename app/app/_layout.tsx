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
        {/* Settings is a sheet over the app, with its own stack inside. */}
        <Stack.Screen name="settings" options={{ presentation: "modal" }} />
        {/* Reciting takes the whole screen; leaving goes through its close button. */}
        <Stack.Screen
          name="matn/[id]/recite"
          options={{ presentation: "fullScreenModal", gestureEnabled: false }}
        />
        <Stack.Screen
          name="matn/[id]/results"
          options={{ presentation: "fullScreenModal", gestureEnabled: false, animation: "fade" }}
        />
      </Stack>
    </GestureHandlerRootView>
  );
}
