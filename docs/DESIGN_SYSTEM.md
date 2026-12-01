# Mutoon design system (v3, new app)

Raif's principles, in order: **user first, Apple's guidelines, consistency
across everything, the same components everywhere.**

## Identity (v3)

- Deep emerald and illuminated gold: the Hero panel (`src/ui/Hero.tsx`) is the
  one dark block per screen and holds the screen's single main thing. Gold
  (`t.c.gold`, text `t.c.goldText`) marks illumination: the Hero's kicker,
  milestones, the current word, cover titles and frames.
- The matn is the star: Arabic is set in **Amiri** through `ArabicLine`
  (`hero` 34 for the line you're on, `display` for titles, `line` in lists).
- A matn is always shown as a `MatnCover` (a bound book in its subject's
  colour) when it appears as an object; as a `ListRow` only inside lists.
- Progress for "today" is `Rings` (pace + this week). Record and play are the
  `Orb`. Floating controls sit on `GlassBar`.
- Signature pieces, used everywhere they apply and nowhere restyled:
  `Hero`, `ArabicLine`, `MatnCover`, `Rings`, `Orb`, plus the v2 pieces below.
  Reference screen: `app/app/(tabs)/today/index.tsx`.

---

(v2 rules below still apply.)


Raif's brief (2026-12-01): a radical revamp built the way Apple builds its own
apps, ignoring the previous look. **Consistency across pages is the one rule
that cannot be broken.** So every screen is assembled from the same few native
pieces; nothing is styled one-off.

## The pieces (and nothing else)

| Need | Use | Never |
|---|---|---|
| Navigation bar | The native stack header from `src/ui/stackOptions.ts`: large title on every tab root, inline title on pushed screens, teal back chevron, translucent bar. Set titles with `<Stack.Screen options={{ title }} />` inside the screen. | A hand-drawn header row |
| Tab bar | `NativeTabs` in `app/(tabs)/_layout.tsx` (system Liquid Glass bar, SF Symbols) | A custom bar |
| Scrolling page | `ScrollView` (or `FlatList`) with `contentInsetAdjustmentBehavior="automatic"` and `t.c.bg` background, so content runs under the translucent bars | Manual safe-area padding on tab/stack screens |
| Groups of things | `ListSection` + `ListRow` from `src/ui` (inset grouped, Settings style, radius 26, hairline separators, 52pt rows, SF Symbol icon wells, chevron, value, accessory) | Free-floating cards with shadows |
| A big one-off block (a hero, a ring) | A `View` styled exactly like a ListSection group: `t.c.surface`, `t.radius.lg`, `marginHorizontal: t.space.md`, padding `t.space.md`, **no shadow** | Gradients, shadows, borders |
| Buttons | `Button` from `src/ui`: capsule (iOS 26). `filled` = the one main action per screen; `tinted` = secondary; `plain` = tertiary. Sizes `large` (50) and `medium` (44) | Any other button shape |
| Icons | `Symbol` (SF Symbols via expo-symbols) | Ionicons, `MutoonIcons` |
| Floating controls over content (recite, listen) | `GlassBar` (Liquid Glass, blur fallback) | Opaque bars |
| Sheets | A route with `presentation: "formSheet"`, `sheetAllowedDetents`, `sheetGrabberVisible: true` | The old custom `BottomSheet` |
| Numbers in a row | `StatRow` + `Stat` | Hand-made stat cards |
| Progress | `Ring` (`src/components/ui/Ring.tsx`) with an `accessibilityLabel` | Other progress drawings |
| Switches | RN `Switch` with `trackColor={{ true: t.c.accent }}` inside a `ListRow` accessory | Custom toggles |
| Segmented choice | One shared `Segmented` (write it once in `src/ui/Segmented.tsx` if needed): `t.c.fill` track, radius full, selected item `t.c.surfaceRaised` (`t.c.fillStrong` in dark) | Per-screen copies |

## Type and colour

- UI text: the **system font** (SF Pro) through `t.type.*` (Apple's text
  styles: largeTitle 34, title1 28, title2 22, title3 20, headline 17,
  body 17, callout 16, subhead 15, footnote 13, caption 12, caption2 11).
  Change weight only with `fontWeight: t.weight.*`. Never set `fontFamily`
  for UI text; IBM Plex is gone from the UI.
- Arabic matn text: `t.arabic.*` (Noto Naskh). Brand wordmark only:
  `fonts.brand` (Gabarito), on onboarding.
- Colours: `t.c.*` only (iOS system neutrals + teal tint). Text uses
  `label` / `labelSecondary` / `accentText` / `dangerText` / `streakText`.
  `icon` is never text. Teal = action and progress, red = a slip, amber =
  the streak, blue/gold = a matn's subject. Nothing else is coloured.
- Spacing `t.space.*` (4pt scale; screen side margin `t.space.md` = 16, as
  inset-grouped lists use). Radii `t.radius.*`.
- Dynamic Type on everywhere; `maxFontSizeMultiplier={scaleCap.control}`
  only inside fixed shapes.
- Every tappable thing 44pt+, has a role and label. Haptics from
  `src/theme/haptics.ts` with their one meaning each.

## Information architecture

Tabs: **Today** (what to do now), **Library** (every matn), **Progress**.
Settings is a sheet opened from a toolbar button (gear) on Today.

| Route file | Path | Presented as | Title |
|---|---|---|---|
| `app/(tabs)/today/index.tsx` | `/today` | tab root | "Today" (large) |
| `app/(tabs)/today/review.tsx` | `/today/review` | push | "Review" |
| `app/(tabs)/library/index.tsx` | `/library` | tab root, native search bar | "Library" (large) |
| `app/(tabs)/library/[id]/index.tsx` | `/library/[id]` | push | English title (inline) |
| `app/(tabs)/library/[id]/section.tsx` | `/library/[id]/section?sec=` | formSheet, detents [0.45, 1] | section title |
| `app/(tabs)/library/[id]/start.tsx` | `/library/[id]/start?at=` | push | "Start from a line" |
| `app/(tabs)/library/[id]/listen.tsx` | `/library/[id]/listen?start=&end=` | push | "Listen" |
| `app/(tabs)/progress/index.tsx` | `/progress` | tab root | "Progress" (large) |
| `app/settings/index.tsx` | `/settings` | modal sheet with Done | "Settings" |
| `app/settings/listening-check.tsx` | `/settings/listening-check` | push in the sheet | "Check listening" |
| `app/matn/[id]/recite.tsx` | `/matn/[id]/recite` | full-screen modal | none (own close button) |
| `app/matn/[id]/results.tsx` | `/matn/[id]/results` | full-screen modal | none |
| `app/onboarding.tsx` | `/onboarding` | full screen | none |

Recite parameters are built by `reciteParams()` in `src/lib/recite/session.ts`;
keep using it.
