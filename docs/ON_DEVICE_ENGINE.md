# On-device Recite engine (2026-11-25)

Recite runs on the phone. No server, no API key, no audio stored or uploaded.

```
mic (16 kHz PCM) -> listener model (phonemes) -> live aligner -> word cursor + slips
                    ONNX Runtime, native          app/src/lib/recite/phonemeAlign.ts
```

## Why this engine

Deepgram needed a key inside the app and a network. Two on-device options were tested on the same audio
(12 recorded lines of Tuhfat al-Atfal, 61 words, plus 5 synthetic clips with planted mistakes):

| | Deepgram (before) | Tilawa model + our aligner | Whisper small (prompted) |
|---|---|---|---|
| Correct recitation | 9.5% WER | 0 false reds on the 61 recorded words | 2.1% WER (41.5% unprompted) |
| Planted mistakes | 3/5 live, 5/5 after stop (device session) | 4/4 | 4/4 visible in transcript |
| Repeats, restarts, a left-out line | not tested | repeat a line: 0 reds; go back two lines: 0 reds; leave a line out: its 4 words flagged, 0 elsewhere | not tested |
| Live | yes, ~1 s behind | yes, verdict ~1.2 s after the word (p90 1.8 s) | no (re-transcribes chunks) |
| Size | none | 68 MB | 190-490 MB |

The rows are not like for like (WER vs. words marked wrong), and the Tilawa column is `npm run recite:gate`.
The gate judges the same 61 words three ways (each line alone, all lines stitched into one session, and beside
planted mistakes: 188 verdicts) and each of the 4 planted mistakes twice (alone and inside a session).
Tilawa's own tracker and checker are tuned for Quran recitation and lost the start and end of passages on mutoon;
its acoustic model is not tied to Quran text, so we use only the model and align against the matn ourselves.
The 25 MB lite model gave 1 false red on the gate, so the full model ships.

## Pieces

| Piece | Where | Notes |
|---|---|---|
| Phonemizer | `app/src/lib/recite/phonemize.ts` | vocalized matn text -> phonemes, connected speech within a line, pause form at line end |
| Listener | `app/src/lib/recite/listener/` | filterbank + streaming Zipformer + greedy CTC. Ported from `@tilawa/core` 1.0.0-rc.1 (MIT) |
| Model | `app/assets/models/listener.onnx` (gitignored) | Tilawa `spliced-clean@1-int8`, CC BY 4.0. `scripts/fetch-listener-model.mjs`, sha-checked |
| Native runner | `app/modules/recite-listener/` | local Expo module, ONNX Runtime C++ API, keeps the ~1.8 MB model state native. iOS only |
| ONNX Runtime | `app/modules/recite-listener/ios/Frameworks/` (gitignored) | 1.31.1 from the official NuGet package, `scripts/fetch-onnxruntime-ios.mjs`, sha-checked |
| Aligner | `app/src/lib/recite/phonemeAlign.ts` | sliding dynamic program on a length-free phoneme skeleton; commits words behind the front |
| Engine | `app/src/lib/recite/reciteEngine.ts` | mic -> listener -> aligner -> state for the Recite screen |
| Gate | `scripts/recite-phoneme-gate.mjs` | recorded audio through the shipped listener, phonemizer and aligner on onnxruntime-node |

Both fetch scripts run on `npm install` in `app/`.

## Aligner rules (all in phonemeAlign.ts)

- Compare on a skeleton: long vowels fold to short, doubled sounds collapse, tajweed-only tokens drop. Chanting
  stretches vowels freely.
- The alignment front is the expected prefix that best explains everything heard, with a small reward per
  expected phoneme so "stop here, the rest is junk" does not tie with "carry on with one error".
- A word is committed once the front is 6 phonemes past it, or after 1.2 s of silence, or at stop.
- Slip = mostly wrong consonants, or cost per phoneme above 0.55. The first word after a start is lenient (the
  mic and the model clip it). One-consonant words are only flagged when completely missing.
- A word with nothing decoded is a skip only if its neighbours are tight in time; otherwise the listener
  dropped it or the reciter paused, and it is not flagged.
- A "wrong" word smeared over far more audio than it needs is a garbled stretch, not flagged.
- Going back: the path may return once to the start of an earlier word (up to 18 words behind the committed
  point) and carry on from there. Without this, a repeated line was forced onto the following words as
  mistakes (14 false reds in the restart test).
- Skipping ahead: a flat-cost jump to a later word start. A left-out line is then flagged word for word
  instead of smearing errors over its neighbours.
- A run of 3 or more undecoded words is a skipped passage even when there was time for them.
- At stop, leftover sounds that match nothing (not the next word, not earlier words) mark the next word wrong
  without moving past it.

- Evidence first. Speech that is not the recitation (someone talking nearby, other lines, another language)
  still lines up with the expected words at a mediocre cost, about 0.3 to 0.7 per phoneme, and the lenient
  rules above passed half of it as recited. Over a long expected text it also hits some words well by chance,
  but it brings its own sounds along. So a word is "clearly heard" when its cost is 0.25 or less, it has two
  consonants or more with most of them right, at most one extra sound was heard inside it, and it is not
  spread thin over time: 84% of real recited words are, under 3% of other speech is.
  - A word is shown or judged only up to a clearly heard word that has a second one within two words of it,
    or that follows at most two unclear words while three of the last four judged words were clear.
  - At a pause, a batch that is mostly clear goes through; otherwise one unclear word, on the strength of the
    words before it. At stop, and on the last words of the session (no later word can vouch for them), two.
  - While the reciter is clearly followed, one passable word may light up early (shown, not judged). It gets
    its verdict at stop at the latest, so nothing on screen counts as recited without a verdict.
  - A session starts unlocked, so the first words light up together about a second later. The lock is kept
    across pause, resume and rewind (dropping it left too few words to lock again near the end of a session).
    It is dropped when 48 sounds have piled up with no word released, unless those sounds are well
    explained (the reciter going back over earlier lines for a run-up).
  - A wrong attempt at stop ("the next word was said wrong") is reported only on the word the reciter is on,
    when every word before it is released.
- A word is only called wrong when two consonants were heard in its place. One stray sound is not a word.
- An undecided (dropped or paused) word right before a word that was certainly skipped is skipped too.
- Pause and resume: `resetTo(word)` also restarts the aligner's clock, because the listener's frame counter
  starts again from zero on every start. Without that, the first words after a resume were timed against the
  old session and could be forgiven or flagged wrongly.

The bar is zero false reds on clean audio, and nothing shown as recited when the audio is not the
recitation; catching every slip comes second. The gate checks both, on: silence and noise, other lines and
English against long expected texts (0 of 585 words shown), other speech before the recitation, other speech
after the reciter was followed (1 of 96 words shown), a pause before the last words (22 of 22 lines still
finish), a run-up of one to three lines before the last word (6 of 6), talk 15 dB under the recitation (61 of
61 words followed), and one-line sessions finishing by themselves (12 of 12). `--no-evidence` shows what the
rule stops.

## Lighting words sooner on a phone mic (2026-12-02)

Raif's build 20 session (144 words): half the words lit within 0.3 s, but one in ten took 2.2 s or more,
in runs, and the line stalled at "في لام وراء" (heard "في نام ورا"), so he restarted it three times. Cause:
muffled words pass but are not "clear", and nothing lit until the next clear word. Changes, all in `release`
and `subCost`:
- For showing only: two clear words among the last four (was three), and the clear word may follow up to
  three unclear ones (was two). Judging is unchanged.
- At a pause, for showing only: up to three passable pending words light while the reciter is followed.
  They get their verdict at stop on the slip rules alone.
- An expected ل heard as ن costs 0.7 (was 1), one way only.
Result on that recording: p90 2200 ms to 1240 ms, the stall is gone, and the one red (وللتنوين, heard with
ن for ل) is gone. Gate unchanged: 0 false reds, 8/8 planted, 0 of 585 shown for non-recitation, 2 of 96
shown after other speech starts (at most one per case). Tried and dropped: counting a word as clear from
the raw scores (GOP), 2200 to 2100 ms only.

### Round two: the shown cursor runs ahead (same day)

Raif on build 21: "it stalls at some points, then catches up quickly; it should be seamless". While the
reciter is followed (two clear words of the last four), the shown cursor now runs up to three passable
words ahead of the evidence (`SHOW_AHEAD`), hopping over one failing word when the next passes. His build
20 session: p90 1240 ms to 820 ms; his earlier session 860 to 520 ms; the slow words left are single
words, not runs. Price, measured by the gate: when other speech follows the reciter directly, up to three
expected words light and pass (7 of 96 over three cases, was 2). Un-lighting them at stop instead was
tried and dropped: it also took back muffled words the reciter had really said, and a resume then marked
them skipped (blind review finding).

## Words from elsewhere (strays.ts, 2026-12-02)

Mutoon repeat their phrasing, so a reciter can carry a similar line on ("عند الباء" ... "من الحروف واجب",
from another line). The aligner absorbs those sounds and nothing turns red. At stop, `findStrays` takes the
run's heard phonemes that no judged word claimed, splits them at pauses, and matches each phrase against
the whole session. A phrase is flagged when it has at least 7 consonants, matches somewhere at 0.22 or
less per symbol (the start-anywhere limits), and every place from 48 words behind to 8 words ahead of the
reciter (the aligner does not follow a reciter back over committed words, so going back up to about six
lines is left unclaimed and must not count) explains it at least 0.12 per symbol worse. Going back to repeat a line lands near the reciter and
is never flagged. Short strays (two words or less) are missed, and so is a stray from more than 48 words back being told
apart from going back that far. Phrases are looked at in pieces of 36 symbols, so stop stays cheap.
It runs at stop, before the final state is sent.

A stray turns the word the reciter should have said next red (kind "wrong"), with what they said
instead as "heard" (Raif's call, 2026-12-02). It is also logged (`listen.strays`) and saved in the
recording sidecar. Strays are found at stop, so these words go red when the mic turns off. Gate: no false flags (including going back four lines), 3 of 3 planted lines flagged. Raif's session of
2026-12-02: 2 flagged, both real (من الحروف واجب after عند الباء; واحذر لدى واو, a later line, after
إدغاما), and 2 real ones missed (بمثلها أتى for بستة أتت; عند الفاضل).

## Close wrong words, and going back (2026-12-02)

Measured on a scripted pair from the phone (not in git, they are personal recordings): lines 1 to 32 recited
as written, then again with 13 planned close mistakes (أحكام as أقسام, ست as سبع, فلا as فما, لام as ميم...).
Run it with `node scripts/recite-marked.mjs --clean=<wav> --wrong=<wav> --marks=<json>`.

- **What it showed.** The listener heard most of the wrong words as they were said. The slip rules let them
  pass: a word is a slip only when over half of it is off or most consonants are wrong, so one swapped
  consonant in a longer word passes. The rules alone caught 3 of 13.
- **The second opinion (`wordPenalty`, `stands` in phonemeAlign.ts).** The aligner asks how badly the
  expected word fits the listener's raw frames (`gop.ts`, nats per sound) and decides:
  - a slip by the rules is cleared when the expected word still fits (`clearBelow` 1.8);
  - a "wrong" verdict needs sounds the listener was sure of (`minWrongConf` 0.82, mean confidence of the
    word's heard sounds) or a very bad fit (`sureAbove` 3.0). Rushed or mumbled words come out garbled at low
    confidence (تدغم as تطع, إدغام as دن: 0.55 to 0.80); a different word said clearly scores 0.84 and up;
  - a word that passed the rules, in which a consonant was heard as another consonant (near misses between
    two consonants count, ل heard as ن does not) or a consonant was heard that belongs to no expected sound,
    is a slip above `suspectAbove` 2.1 with sure sounds, or above `sureAbove` regardless.
  Not for the first word after a (re)start, an undecoded word, or the last word at stop with nothing heard
  after it (cut short).
- **Red at once (`update.early`, `state.earlyWrong`).** A wrong word used to light as recited and turn red
  one to two seconds later, at its verdict. Words that are lit, not judged yet, and would be called wrong now
  are reported on every pass; the engine lists them in `state.earlyWrong`, apart from `mistakes`. On the 40-line pass half the caught
  words are red the moment they light, the rest within 0.5 s. An early red can go away again (0 to 2
  words a session on the recordings so far). The list is emptied at stop and they are never counted or stored.
- **Results (2026-12-02, one voice, phone mic).**

  | Recording | Marked caught | Wrong reds on unmarked words |
  |---|---|---|
  | Pair 1: 13 swaps, lines 12 to 27 (rules were tuned on this) | 11 of 13 | clean pass 0 of 144 |
  | Pair 2: 19 swaps, lines 12 to 40 (not tuned on) | 14 of 19, 2 of the misses heard exactly as written | clean pass 2 of 180 (أن and وراء swallowed in fast recitation, shown as skipped), 1 on the marked pass (إن, same) |
  | Clean session, build 27 | | 0 of 144 |
  | Older unlabelled session | | 2 of 144 (الكمال heard كرل, كررنه heard كثرنه, both at high confidence) |

  Before any of this the rules alone caught 3 of 13 on pair 1. Real misses: عين as غين (the listener does not
  tell them apart), تلا as كان on pair 1 (heard تنا), أقسام on pair 2 (confidence 0.74, fit 2.3), الفاطم on
  pair 2 (fit 2.0). Gate unchanged: 0 false reds in 188, 8 of 8 planted.
- **Small sets.** Two pairs, one voice, one evening. Re-run the script on every new marked pair before
  moving a threshold. The marks files sit beside the recordings (gitignored).

Going back:

- **On their own.** When the alignment explains the recent sounds as a repeat of earlier words (layer 1) and
  `BACK_SYMBOLS` (12, about three words) of them matched there, `update.position` is the earlier word the
  reciter is on; `cursor` stays at the furthest word. The engine exposes it as `state.positionWord`
  (<= `wordCursor`), for the highlight. Only within `BACK_WORDS` (18) of the committed point.
- **A slip said again stays a slip.** Going back is for momentum, not for fixing a red word (Raif,
  2026-12-02): the first verdict on a word stands, by voice and with the button. (A first version cleared a
  slipped word that was repeated clearly; removed the same day.)
- **With the button (`rewindAndRetry`).** `wordCursor` moves back; `state.readThrough` keeps the furthest
  word, and the words between keep their slips.
  The screen should ink `startWord <= i < readThrough` and count slips against `readThrough`.
- **Trust history.** One-consonant words are left out of it (they can never be clear): a run of short words
  at the end of a session ("زد في تقى ضع ظالما") used it up and the last word never lit.
- **Low input.** `state.lowInput` now needs 15 s of quiet (was 3 s: a pause to think triggered it).

## What a session stores (src/lib/recite/session.ts)

- Accuracy is over judged words only (green or red). Words the reciter never reached do not count.
- A session is saved as one row per unbroken run of recited lines, all with the same timestamp, so a line that
  was left out is not logged as recited. Totals count distinct timestamps, so the runs are still one session.
- Slips are stored only for lines inside a logged run. A line recited cleanly later removes its slips, in
  normal and practice sessions.
- Time counts listening only. Going to the background stops listening.

## Speed (2026-12-01)

How late a word lights up after the reciter finishes it, as Raif's phone measured it (recite log
`litAfterWordMs`, median/p90): build 4, 580/1100 ms; build 5, 260/480 ms. The gate replays audio the way
the app does (100 ms pushes, the listener's own clock) and reports the same measure.

- **Microphone batches.** `@siteed/audio-studio` (iOS) read the requested `interval` with `as? Int`;
  numbers from JS arrive as Double, so it fell back to 1 s batches. `scripts/patch-audio-studio.mjs`
  (postinstall) fixes the parse; the app asks for 50 ms and iOS taps about every 100 ms.
- **Look-ahead.** The model's input is fixed at 45 filterbank frames, 32 new per step (320 ms). After
  every chunk the app also runs the model on the audio already in hand, padded, without committing its
  state (`OrtRunner peekWithInput`, `Listener.peek`), and moves only the cursor from it
  (`PhonemeAligner.peekCursor` restores every bit of state). Verdicts come from real steps only. Skipped
  while audio is waiting.
- **Opening word.** Released alone when heard almost exactly (cost 0.1 or less) right at the start.
- **Held final vowel.** A word ending in a vowel lights up once everything before that vowel is heard.

## Tilawa v2 (released 2026-12-01): not switched yet

v2 (`tilawa-v2-full-c16-l128-int8`, 68 MB, and lite, 25 MB) has the same 320 ms steps, so no speed gain.
Its tokens differ (a/i/u, A/I/U long, a word-boundary and a foreign-sound token); the listener maps them
with the manifest's `map`. Try it with `LISTENER_MANIFEST=<v2 manifest> LISTENER_MODEL=<v2 onnx> npm run
recite:gate`. With today's rules, v2 full: 0 false reds in 185 clean verdicts and 0 of 585 words of other
speech shown, but 6 of 8 planted slips caught, 2 false reds on short words when a line is repeated or
talk is mixed in (also without the evidence rule, so the model mishears them), and two synthetic
single-line clips never judged. Separation of clearly heard words: full 83% of recited vs 1.4% of other
speech (v1: 86% vs 3.5%), lite 75% vs 0.8%. The real-voice set is 12 lines in one voice, too small to
tune further without fitting that voice; the opt-in recordings (docs/RECORDINGS.md) are for that.
No float checkpoint is published (only int8 ONNX); the training scripts are in the Tilawa repo's
`modal/` folder (cloud GPU), with no fine-tuning recipe.

## Not verified

- A real iPhone. Verified so far: Release build on the iOS simulator, where Settings > Check listening runs a
  bundled clip through the native model (all 4 words followed, 20x real time on the Mac's CPU).
- The live microphone path with a real reciter. On the simulator the microphone starts, audio arrives at the
  right rate (20.0 s of audio in 20.1 s; the log's `audioSec` / `clockSec` at stop show it on a phone too),
  room sound lights nothing, and the session saves. One try at playing a recorded line through the Mac's
  speakers at its low volume into the simulator came out garbled and lit nothing; the same clip mixed
  digitally at that level is followed, so that try failed on the speaker and microphone path, not on level.
  The microphone start settings are the same as in the build that shipped with the cloud engine.
- Tuning set. Every rule is tuned on one real voice and one synthetic voice, clean recordings of one matn
  (61 recorded words), plus 585 expected words of other speech. Other voices, rooms and the prose mutoon may
  need the thresholds moved; the log now records what was heard so a bad session can be replayed.
- Noise. With talk 15 dB under the recitation every word is still followed (first words of a stretch light up
  up to a second later). At 10 dB under and louder, the listener itself starts to mishear: one false red in
  61 words, with or without the evidence rule.
- Background speech on a real phone, after the reciter was followed: one unrecited word of 96 was shown (not
  judged) in the gate; a long stretch of talk can still by chance produce two clear words close together.
- Audio interruptions (a phone call, Siri) while listening. Going to the background is handled; the
  interruption event itself is not.
- Android. The native runner is iOS only; Recite reports that listening is not available there.
- Tilawa is a release candidate. The listener code is vendored, so an upstream change cannot break the app,
  but model updates must be pulled in by hand.

## Upstream state to know about (2026-11-25)

`github.com/microsoft/onnxruntime` returned 404 and the CocoaPods archive host for `onnxruntime-c` served a wrong
TLS certificate, so `onnxruntime-react-native` could not be installed. NuGet still publishes the official
packages (1.32.0 on 2026-11-13), which is where the framework comes from. If that changes, the fallbacks are a
sherpa-onnx binding (bundles its own runtime; needs a metadata-patched model) or on-device Whisper.

## Attribution (shown in Settings > Credits)

- Listener model: Tilawa `spliced-clean` by yazinsai, CC BY 4.0, built on tlog (Tarteel, CC-BY) and Quranic
  Universal Ayahs (QUD Technologies, CC-BY), distilled from `obadx/muaalem-model-v3_2` (MIT), architecture from
  k2-fsa icefall (Apache-2.0).
- Listener code: `@tilawa/core` (MIT, Copyright (c) 2026 yazinsai).
- ONNX Runtime (MIT, Microsoft).
