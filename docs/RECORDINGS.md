# Recitation recordings (opt-in)

Settings > Reciting > "Keep my recitations on this phone" (setting `saveRecordings`, off by default).
When on, every listening run (mic on to mic off) is saved in the app's Documents/recordings:

- `<start time>_<matnId>.wav`: 16 kHz mono 16-bit PCM, what the listener heard (at most 20 minutes a run).
- `<same name>.json`: `matnId`, `lineIds` and `words` of the session, `fromWord`/`toWord` (where the run
  started and where the cursor ended), `heard` (the listener's phonemes) and `verdicts` (what the
  engine judged, with frames of 40 ms), and `strays` (phrases matched to another place of the matn,
  see `lib/recite/strays.ts`).

The phone keeps the newest 300. Nothing is uploaded. `lib/recite/recordingStore.ts` writes them; the
engine feeds it, so no screen depends on it.

## Getting them off the phone

`scripts/pull-recordings.sh <udid> [dest]` copies new recordings and recite logs over the cable
(`xcrun devicectl list devices` for the UDID). The default destination, `samples/recordings/`, is
gitignored: these are personal recordings.

## What they are for

1. A real-voice test set for the gate (`scripts/recite-phoneme-gate.mjs`), which today has 12 lines in
   one voice: needed before tuning the matching for Tilawa v2.
2. Training data for fine-tuning a listener on mutoon recitation.

Labels: the sidecar's text is what the reciter was asked to recite, not a transcript. Before using a
recording for training or as a test case, listen and mark real slips (the engine's verdicts are a
starting point, not ground truth).
