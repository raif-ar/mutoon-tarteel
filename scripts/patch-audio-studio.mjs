/**
 * Patch @siteed/audio-studio (iOS) so the microphone honours the `interval` the app asks for.
 *
 * Its settings parser reads whole numbers with `dict["interval"] as? Int`. Numbers arrive from JS as
 * Swift Doubles, and a Double never casts to Int, so `interval: 100` was dropped and the library fell
 * back to 1000 ms: audio reached Recite in one-second batches and words lit up late on real phones
 * (seen on build 1.0.2 (4): 36 chunks for 38 s of audio).
 *
 * Runs on `npm install` in app/ (see package.json postinstall). Idempotent; fails loudly if the
 * library's code no longer matches, so an upgrade cannot silently undo it.
 *
 * Usage: node scripts/patch-audio-studio.mjs
 */
import { existsSync, readFileSync, writeFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const file = join(root, "app/node_modules/@siteed/audio-studio/ios/RecordingSettings.swift");
const MARK = "// mutoon: numbers from JS arrive as Double";
const FIELDS = ["channels", "bitDepth", "interval", "intervalAnalysis", "segmentDurationMs"];

if (!existsSync(file)) {
  console.log("audio-studio patch: library not installed, skipped");
  process.exit(0);
}
let src = readFileSync(file, "utf8");
if (src.includes(MARK) || src.includes(`((dict["interval"] as? NSNumber)?.intValue)`)) {
  console.log("audio-studio patch: already applied");
  process.exit(0);
}
let changed = 0;
for (const key of FIELDS) {
  const re = new RegExp(`dict\\["${key}"\\] as\\? Int`, "g");
  const before = src;
  src = src.replace(re, `((dict["${key}"] as? NSNumber)?.intValue)`);
  if (src !== before) changed++;
}
if (changed < 3) {
  console.error(`audio-studio patch: expected the interval fields in ${file}; the library changed, check the patch`);
  process.exit(1);
}
src = src.replace("import AVFoundation", `import AVFoundation\n${MARK}, which \`as? Int\` drops (see scripts/patch-audio-studio.mjs)`);
writeFileSync(file, src);
console.log(`audio-studio patch: ${changed} fields now read as numbers`);
