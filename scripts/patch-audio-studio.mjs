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
} else {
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
}

/**
 * Second patch: say why the microphone did not start.
 *
 * The library answers every failed start with "Failed to start recording." and logs the reason only
 * in debug builds. On a TestFlight build that left nothing to go on (builds 22 and 23: the mic
 * refused to start on one phone, cause unknown). The reason iOS gave, and what the audio session
 * looked like, now travel with the error to the Recite screen and the recite log.
 */
{
  const dir = join(root, "app/node_modules/@siteed/audio-studio/ios");
  const mgrFile = join(dir, "AudioStreamManager.swift");
  const modFile = join(dir, "AudioStudioModule.swift");
  const MARK2 = "mutoonStartFailure";
  let mgr = readFileSync(mgrFile, "utf8");
  let mod = readFileSync(modFile, "utf8");
  if (mgr.includes(MARK2) && mod.includes(MARK2)) {
    console.log("audio-studio patch: start-failure reason already applied");
  } else {
    const swap = (src, from, to, name) => {
      if (!src.includes(from)) {
        console.error(`audio-studio patch: could not find "${name}"; the library changed, check the patch`);
        process.exit(1);
      }
      return src.split(from).join(to);
    };
    const why = (text) => `mutoonStartFailure = ${text} + mutoonSessionState()`;
    mgr = swap(
      mgr,
      "    private let audioEngine = AVAudioEngine()\n",
      `    private let audioEngine = AVAudioEngine()
    /// mutoon: why the last start failed (see scripts/patch-audio-studio.mjs)
    var mutoonStartFailure: String?
    private func mutoonSessionState() -> String {
        let s = AVAudioSession.sharedInstance()
        let ins = s.currentRoute.inputs.map { $0.portType.rawValue }.joined(separator: ",")
        let outs = s.currentRoute.outputs.map { $0.portType.rawValue }.joined(separator: ",")
        return " [category \\(s.category.rawValue), input available \\(s.isInputAvailable), other audio \\(s.isOtherAudioPlaying), silence hint \\(s.secondaryAudioShouldBeSilencedHint), in \\(ins), out \\(outs), permission \\(s.recordPermission.rawValue)]"
    }
    private func mutoonDescribe(_ error: Error) -> String {
        let e = error as NSError
        return "\\(e.localizedDescription) (\\(e.domain) \\(e.code))"
    }
`,
      "audioEngine property",
    );
    mgr = swap(
      mgr,
      `delegate?.audioStreamManager(self, didFailWithError: "Cannot prepare recording during an active phone call")`,
      `${why('"Looks like a call: other audio is playing through the earpiece."')}
            delegate?.audioStreamManager(self, didFailWithError: "Cannot prepare recording during an active phone call")`,
      "phone call check (prepare)",
    );
    mgr = swap(
      mgr,
      `delegate?.audioStreamManager(self, didFailWithError: "Cannot start recording during an active phone call")`,
      `${why('"Looks like a call: other audio is playing through the earpiece."')}
            delegate?.audioStreamManager(self, didFailWithError: "Cannot start recording during an active phone call")`,
      "phone call check (start)",
    );
    mgr = swap(
      mgr,
      `Logger.debug("AudioStreamManager", "Error: Failed to set up audio session with preferred settings: \\(error.localizedDescription)")`,
      `${why('"Audio session: " + mutoonDescribe(error)')}`,
      "audio session catch",
    );
    mgr = swap(
      mgr,
      `Logger.debug("Recording already in progress")`,
      `${why('"A recording is already running."')}`,
      "already recording guard",
    );
    mgr = swap(
      mgr,
      `Logger.debug("Error starting audio engine: \\(error.localizedDescription)")`,
      `${why('"Audio engine: " + mutoonDescribe(error)')}`,
      "engine start catch",
    );
    mgr = swap(
      mgr,
      `    func startRecording(settings: RecordingSettings) -> StartRecordingResult? {\n`,
      `    func startRecording(settings: RecordingSettings) -> StartRecordingResult? {\n        mutoonStartFailure = nil\n`,
      "startRecording",
    );
    mod = swap(
      mod,
      `promise.reject("ERROR", "Failed to start recording.")`,
      `promise.reject("ERROR", "Failed to start recording. " + (self.streamManager.mutoonStartFailure ?? "No reason given."))`,
      "start rejection",
    );
    writeFileSync(mgrFile, mgr);
    writeFileSync(modFile, mod);
    console.log("audio-studio patch: a failed start now says why");
  }
}
