# Mutoon: Apple HIG audit (2026-12-01)

Checked against `feat/on-device-recite` at 1fa89cf (the revamp is rebased onto a27c8cb), every route in
`app/app/` and every component in `app/src/components/`. HIG pages fetched
on 2026-12-01 from developer.apple.com/design/human-interface-guidelines/.

## App-wide findings

| # | Finding | Evidence | HIG page | Fix (branch `design/hig-revamp`) |
|---|---|---|---|---|
| 1 | 27 font sizes from 9 to 36 pt, including fractions (12.5, 14.5, 15.5) and four sizes under the 11 pt minimum | `grep fontSize` over app/ and src/components | typography | One ramp: Apple's iOS text styles at Large (34/28/22/20/17/16/15/13/12/11), plus 5 Arabic sizes |
| 2 | Secondary text fails contrast: textMuted #8891A5 is 2.95:1 on the background, faint #A9B4AF is 1.99:1 (used for tab labels, badges, placeholders) | `theme/colors.ts` | accessibility (4.5:1 up to 17 pt) | labelSecondary #5E6B66 (5.19:1); faint becomes icon-only |
| 3 | Teal, amber and red used as small text: accent 3.86:1, amber 2.54:1 | `colors.ts` accent, amber | accessibility | accentText, streakText, dangerText shades for text; fills unchanged |
| 4 | Light mode only: `userInterfaceStyle: light`, dark status bar and light blur hard-coded | `app.json:8`, `_layout.tsx:44`, three BlurViews | dark-mode ("follow the system setting") | Full dark token set; app follows the system |
| 5 | Dynamic Type switched off on the recite words, badges, rings and chips (`allowFontScaling={false}`) | `ReciteMushafView.tsx:138,170,179,234`, Library, Listen, Review | typography (test with accessibility sizes) | Scaling on everywhere; capped only inside fixed shapes |
| 6 | Touch targets under 44 pt: header back 34, recite side buttons 34, Skip ~32, chips ~33, pace segments 32, pills 36 | ScreenHeader, ReciteToolbar, onboarding, library, settings | accessibility / buttons (44x44) | Every tappable thing 44 pt by size or hit slop |
| 7 | No haptics anywhere | no expo-haptics | playing-haptics | Four, one meaning each: select, mic tap, session success, slip warning |
| 8 | Reduce Motion honoured only by the bottom sheet | `BottomSheet.tsx:41` | accessibility (replace motion with fades) | Press fades instead of scaling; entrances and ring draw-in skip |
| 9 | Sheet shows a grabber but cannot be dragged | `BottomSheet.tsx` | sheets ("allow swipe to dismiss") | Drag down to close |
| 10 | The pre-permission button says "Allow microphone" | `onboarding.tsx` | privacy ("don't call that button Allow") | Renamed "Continue"; it still opens the system prompt |
| 11 | VoiceOver gaps: onboarding pace rows, matn page, line picker, hero and matn cards, streak pill, rings and progress bars without values | per-screen table below | accessibility / VoiceOver | Roles, labels, selected states, progress values |
| 12 | 23 corner radii, 14 side paddings, two inks (#1A1F2E and #16211E), a red tint that is not the app's red | grep, `SlipTile.tsx:39` | color (consistency) | 6 radii, 4 pt spacing scale, one ink, one red |
| 13 | Seven header patterns, buttons built five ways, two line-badge styles, two section-label styles, two stat-card specs | per-screen table | consistency | Shared ScreenHeader, Cta, one line-badge style (Listen keeps it on the right of its right-to-left row), section label and stat card everywhere. Section rows keep their leading chevron on purpose: their titles read right to left |

## Per screen (main findings)

| Screen | Finding | Evidence |
|---|---|---|
| Onboarding | Inline copy of the button; Skip 32 pt; pace rows have no selected state for VoiceOver; slide titles lack header role | `onboarding.tsx:141, 251, 327, 569` |
| Tab bar | Inactive labels in faint (1.99:1) | `(tabs)/_layout.tsx:160` |
| Library | Chips do not scroll and overflow at large text; pills 42 pt; streak pill reads only a number; search has no label and a faint placeholder | `library.tsx:220-381, 351` |
| Matn page | Progress bar has no value; "SECTIONS" uppercase label | `matn/[id]/index.tsx:121, 260` |
| Section sheet | Grabber not draggable; hard-coded scrim | `BottomSheet.tsx:142,161` |
| Line picker | Opened from a section, it recites to the end of the matn, not the section (left as is: product call) | `start.tsx:53` |
| Recite | Words ignore Dynamic Type; side buttons 34 pt; toast not announced; six hard-coded colours | `ReciteMushafView.tsx`, `ReciteToolbar.tsx`, `recite.tsx:569-629` |
| Results | "SESSION COMPLETE" kicker; stat cards differ from Progress; ring has no value | `results.tsx:132, 295` |
| Review | Slip count at 11 pt with scaling off; group titles styled unlike other section labels | `review.tsx:78, 221` |
| Listen | Line badge differs from LineRow; Arabic at 21 instead of the shared size; 34 pt buttons | `listen.tsx:244-416` |
| Progress | 26 pt title with no header role; stat labels 10.5 pt in textMuted; heatmap unlabelled | `progress.tsx:63, 322, 149` |
| Settings | Pace segments 32 pt; rows unlabelled | `settings.tsx:259, 71` |
| Listening check | Hand-made header and button | `listening-check.tsx:58, 93` |

## Left for later

- The Library hero's small white text on teal is 4.14:1: fine for the bold title (bold needs 3:1), short of 4.5:1 for the 12-15 pt line under it. Fix: a darker teal fill for the hero only (#0A7A6E gives 5.22:1).

- Recite (`recite.tsx`, `ReciteMushafView.tsx`, `ReciteToolbar.tsx`) only got the
  token rename, dark mode, haptics and scaling, because the engine work on
  `feat/on-device-recite` is still changing those files. Its type sizes and
  inline pop-over buttons move onto the ramp and `Cta` after that work lands.
- Native tab bar (Liquid Glass) and native sheets: the custom floating bar and
  sheet now meet the HIG numbers; switching to the system components is a
  larger change with its own risk.
