import { Redirect } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { getSetting } from "../src/lib/db/database";
import { useTheme } from "../src/theme/theme";

/** Entry gate: onboarding on first launch, the tabbed app afterwards. */
export default function IndexGate() {
  const t = useTheme();
  const [onboarded, setOnboarded] = useState<boolean | null>(null);

  useEffect(() => {
    getSetting("onboarded")
      .then((v) => setOnboarded(v === "1"))
      .catch(() => setOnboarded(false));
  }, []);

  if (onboarded === null) {
    return <View style={{ flex: 1, backgroundColor: t.c.bg }} />;
  }
  return <Redirect href={onboarded ? "/library" : "/onboarding"} />;
}
