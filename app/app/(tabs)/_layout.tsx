import { Tabs } from "expo-router";
// Expo Router 6 vendors react-navigation; this deep import is type-only.
import type { BottomTabBarProps } from "expo-router/build/react-navigation/bottom-tabs";
import { BlurView } from "expo-blur";
import { Platform, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BookIcon, ChartIcon } from "../../src/components/MutoonIcons";
import { Press } from "../../src/components/ui/Press";
import { fonts } from "../../src/theme/fonts";
import { haptic } from "../../src/theme/haptics";
import { makeStyles, useTheme } from "../../src/theme/theme";
import { scaleCap } from "../../src/theme/tokens";

const TAB_META: Record<
  string,
  { label: string; Icon: typeof BookIcon }
> = {
  library: { label: "Library", Icon: BookIcon },
  progress: { label: "Progress", Icon: ChartIcon },
};

function TabItem({
  label,
  Icon,
  active,
  onPress,
}: {
  label: string;
  Icon: typeof BookIcon;
  active: boolean;
  onPress: () => void;
}) {
  const t = useTheme();
  const s = useStyles();
  const tone = active ? t.c.accentText : t.c.labelSecondary;

  return (
    <Press
      style={s.tabPressable}
      onPress={onPress}
      scale={0.95}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      accessibilityLabel={label}
    >
      <View style={[s.tabItem, active && s.tabItemActive]}>
        <Icon size={t.size.icon} color={tone} />
        <Text
          style={[s.tabLabel, { color: tone }]}
          numberOfLines={1}
          maxFontSizeMultiplier={scaleCap.control}
        >
          {label}
        </Text>
      </View>
    </Press>
  );
}

function FloatingTabBar({ state, navigation }: BottomTabBarProps) {
  const t = useTheme();
  const s = useStyles();
  const insets = useSafeAreaInsets();
  const bottom = Math.max(insets.bottom, 14) + 10;

  return (
    <View style={[s.bar, { bottom }]} pointerEvents="box-none">
      {Platform.OS === "ios" ? (
        <BlurView intensity={40} tint={t.c.blurTint} style={StyleSheet.absoluteFill} />
      ) : null}
      <View style={s.barRow} accessibilityRole="tablist">
        {state.routes.map((route, index) => {
          const meta = TAB_META[route.name];
          if (!meta) return null;
          const active = state.index === index;
          return (
            <TabItem
              key={route.key}
              label={meta.label}
              Icon={meta.Icon}
              active={active}
              onPress={() => {
                const event = navigation.emit({
                  type: "tabPress",
                  target: route.key,
                  canPreventDefault: true,
                });
                if (!active && !event.defaultPrevented) {
                  haptic.select();
                  navigation.navigate(route.name);
                }
              }}
            />
          );
        })}
      </View>
    </View>
  );
}

export default function TabsLayout() {
  const t = useTheme();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: t.c.bg },
      }}
      tabBar={(props) => <FloatingTabBar {...props} />}
    >
      <Tabs.Screen name="library" />
      <Tabs.Screen name="progress" />
    </Tabs>
  );
}

const useStyles = makeStyles((t) => ({
  bar: {
    position: "absolute",
    left: t.space.md,
    right: t.space.md,
    height: t.size.tabBar,
    borderRadius: t.radius.full,
    backgroundColor: t.c.bar,
    borderWidth: 1,
    borderColor: t.c.barBorder,
    overflow: Platform.OS === "ios" ? "hidden" : "visible",
    ...t.shadow.float,
  },
  barRow: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: t.space.xs,
    gap: t.space.xxs,
  },
  tabPressable: {
    flex: 1,
  },
  tabItem: {
    minHeight: 48,
    borderRadius: t.radius.full,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: t.space.xs,
    paddingHorizontal: t.space.xs,
  },
  tabItemActive: {
    backgroundColor: t.c.accentFill,
  },
  tabLabel: {
    ...t.type.caption,
    fontFamily: fonts.uiSemiBold,
  },
}));
