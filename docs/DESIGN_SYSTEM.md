# Mutoon design system

One set of tokens for every screen, in `app/src/theme/tokens.ts`, read through
`useTheme()` / `makeStyles()` in `app/src/theme/theme.ts`. The app follows the
system appearance (light and dark, `userInterfaceStyle: automatic`).

## Rules (each is checkable)

1. **No raw colours in screens.** Every colour is a semantic token (`t.c.*`).
   Hex and rgba appear only in `tokens.ts`. Matn accent colours come from
   `t.c.category[...]` / `t.c.categoryText[...]`.
2. **Text colours meet contrast.** `label` and `labelSecondary` for text.
   `icon` is for icons and chevrons only, never text. Accent as text is
   `accentText`, red as text `dangerText`, amber as text `streakText`.
   Text on an accent fill is `onAccent`.
3. **Only the type ramp.** `t.type.{largeTitle 34, title1 28, title2 22,
   title3 20, headline 17, body 17, callout 16, subhead 15, footnote 13,
   caption 12, caption2 11}` (Apple's iOS text styles at Large) and
   `t.arabic.{display 30, verse 23, line 19, row 17, inline 15}`. Spread the
   style, then override `fontFamily` only to change weight
   (`fonts.uiBold`, `fonts.uiSemiBold`). Nothing under 11.
4. **Dynamic Type stays on.** Never `allowFontScaling={false}`. Text inside a
   fixed-size shape (ring, badge, button) gets
   `maxFontSizeMultiplier={scaleCap.control}`.
5. **Spacing on the 4pt scale:** `t.space.{xxs 4, xs 8, sm 12, md 16, lg 20,
   xl 24, xxl 32, xxxl 40, gutter 20}`.
6. **Radii:** `t.radius.{xs 6 badge, sm 10 chip/segment, md 14 button/row/
   field/icon tile, lg 20 card, xl 28 sheet/hero, full}`.
7. **44pt targets.** Every tappable thing is at least `t.size.minTarget`
   (44) in both directions, by size or `hitSlop`.
8. **Every tappable thing has a role and a label**; selected things expose
   `accessibilityState={{ selected }}`; progress exposes
   `accessibilityValue={{ min: 0, max: 100, now }}`; titles get
   `accessibilityRole="header"`.
9. **Shared components first:** `Cta` (buttons), `ScreenHeader` (pushed
   screens), `LineRow` (a matn line), `BottomSheet`, `Press`, `Ring`.
   Never copy one inline.
10. **Section labels** are `footnote` semibold, sentence case,
    `labelSecondary`, 8pt above the group. No uppercase tracked kickers.
11. **Cards:** `surface`, `radius.lg`, `shadow.card` (no shadow in dark).
12. **Haptics** (`app/src/theme/haptics.ts`): `select` when a value or tab
    changes, `tap` when recording starts or stops, `success` when a session
    finishes, `warn` when a slip is caught. Nothing else.
13. **Reduce Motion:** `Press` fades instead of scaling. Entrance animations
    check `useReducedMotion()` and skip.

## Colour roles

| Token | Light | Dark | Use |
|---|---|---|---|
| bg | #F5F7FA | #0D1211 | screen |
| surface | #FFFFFF | #171E1C | cards, rows |
| surfaceRaised | #FFFFFF | #1F2826 | sheets, pop-overs |
| label | #16211E | #ECF1EF | primary text (15.4:1 / 16.6:1) |
| labelSecondary | #5E6B66 | #A3AEA9 | secondary text (5.19:1 / 7.41:1) |
| icon | #8A9590 | #7F8A85 | icons, chevrons (3.1:1 / 4.74:1) |
| accent | #0C8C7E | #23B3A2 | fills: primary button, current item |
| onAccent | #FFFFFF | #04201C | text on accent (4.14:1 bold / 6.55:1) |
| accentText | #0A7A6E | #4CC9B8 | teal text (4.87:1 / 8.36:1) |
| danger / dangerText | #D94545 / #C23434 | #FF6B6B | slips |
| streak / streakText | #E0912A / #9A6410 | #F0A447 | the flame and streak |

Hue meanings: teal = the app's action and progress; red = a slip; amber =
the streak; blue and gold = a matn's subject (Aqeedah, Hadith). Nothing else
is coloured.
