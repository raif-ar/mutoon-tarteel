import type { Stack } from "expo-router";
import type { ComponentProps } from "react";
import type { Theme } from "../theme/theme";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Options = Exclude<NonNullable<ComponentProps<typeof Stack>["screenOptions"]>, (...args: any[]) => any>;

/**
 * Every stack in the app uses these header options, so every screen gets the
 * same iOS navigation bar: a large title that collapses on scroll, a
 * translucent bar over the content, and the teal tint on the back button.
 */
export function stackOptions(t: Theme): Options {
  return {
    headerLargeTitle: true,
    headerTransparent: true,
    headerLargeTitleShadowVisible: false,
    headerShadowVisible: false,
    headerBlurEffect: t.dark ? "systemChromeMaterialDark" : "systemChromeMaterialLight",
    headerLargeStyle: { backgroundColor: "transparent" },
    headerTintColor: t.c.accentText,
    headerTitleStyle: { color: t.c.label },
    headerLargeTitleStyle: { color: t.c.label },
    headerBackButtonDisplayMode: "minimal",
    contentStyle: { backgroundColor: t.c.bg },
  };
}

/** A pushed detail screen: inline title, same bar. */
export function detailOptions(title: string): Options {
  return { title, headerLargeTitle: false };
}

/**
 * The Settings button every tab shows in its navigation bar: a native bar
 * button (SF Symbol gear), so it has the system's size, glass and hit area.
 */
export function settingsHeaderItem(open: () => void, tint?: string): Options {
  return {
    unstable_headerRightItems: () => [
      {
        type: "button",
        label: "Settings",
        icon: { type: "sfSymbol", name: "gearshape" },
        accessibilityLabel: "Settings",
        tintColor: tint,
        onPress: open,
      },
    ],
  };
}

/** A native "Done" bar button that closes a sheet. */
export function doneHeaderItem(close: () => void, tint?: string): Options {
  return {
    unstable_headerRightItems: () => [
      // The app's emerald, not the system blue, so it matches every other control.
      { type: "button", label: "Done", variant: "done", tintColor: tint, onPress: close },
    ],
  };
}
