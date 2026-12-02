/**
 * Opt-in recordings of recitation sessions, kept on this phone only.
 *
 * Off by default (setting `saveRecordings`). When on, each listening run is saved as a 16 kHz mono
 * WAV with a JSON sidecar: the matn and lines recited, the words, and what the engine decided. These
 * become the test set for tuning the listener and the training data for our own model. Nothing is
 * uploaded: the files are copied off the phone over a cable (see docs/RECORDINGS.md).
 *
 * Self-contained: the engine feeds it audio and verdicts; no screen needs to know about it.
 */
import type { FlatLineRef } from "../../types/content";
import { ASR_SAMPLE_RATE } from "./audioCapture";
import type { Stray } from "./strays";

const DIR = "recordings";
/** Runs shorter than this are not worth keeping (a tap on the mic and straight off). */
const MIN_SECONDS = 2;
/** At most this much audio per run is kept in memory (about 38 MB): the rest is dropped. */
const MAX_SECONDS = 20 * 60;
/** The phone keeps at most this many recordings; the oldest go first. */
const KEEP_FILES = 300;

interface Fs {
  documentDirectory: string | null;
  makeDirectoryAsync(uri: string, options?: { intermediates?: boolean }): Promise<void>;
  writeAsStringAsync(uri: string, contents: string, options?: { encoding?: string }): Promise<void>;
  readDirectoryAsync?(uri: string): Promise<string[]>;
  deleteAsync?(uri: string, options?: { idempotent?: boolean }): Promise<void>;
}

function loadFs(): Fs | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const mod = require("expo-file-system/legacy") as Partial<Fs>;
    return mod?.documentDirectory && typeof mod.writeAsStringAsync === "function" && typeof mod.makeDirectoryAsync === "function"
      ? (mod as Fs)
      : null;
  } catch {
    return null;
  }
}

/** What the engine decided about one word, stored next to the audio. */
export interface RecordedVerdict {
  index: number;
  ok: boolean;
  kind?: string;
  heard: string;
  startFrame: number;
  endFrame: number;
}

export class RecordingRun {
  private chunks: Int16Array[] = [];
  private samples = 0;
  private verdicts: RecordedVerdict[] = [];
  private heard = "";
  private strays: Stray[] = [];
  private readonly startedAt = new Date();

  /** `fromWord`: the session word the run started at (the engine's cursor). */
  constructor(private readonly lines: FlatLineRef[], private readonly fromWord: number) {}

  addAudio(pcm16: Int16Array): void {
    if (this.samples >= MAX_SECONDS * ASR_SAMPLE_RATE) return;
    this.chunks.push(pcm16.slice());
    this.samples += pcm16.length;
  }

  addPhonemes(text: string): void {
    this.heard += text;
  }

  addVerdicts(vs: RecordedVerdict[]): void {
    for (const v of vs) this.verdicts.push({ index: v.index, ok: v.ok, kind: v.kind, heard: v.heard, startFrame: v.startFrame, endFrame: v.endFrame });
  }

  addStrays(strays: Stray[]): void {
    this.strays.push(...strays);
  }

  /** Write the WAV and its sidecar. Never throws: a recording that cannot be saved is skipped. */
  async save(endCursor: number): Promise<string | null> {
    if (this.samples < MIN_SECONDS * ASR_SAMPLE_RATE || this.lines.length === 0) return null;
    const fs = loadFs();
    if (!fs?.documentDirectory) return null;
    try {
      const dir = `${fs.documentDirectory}${DIR}/`;
      await fs.makeDirectoryAsync(dir, { intermediates: true }).catch(() => undefined);
      const stamp = this.startedAt.toISOString().replace(/[:.]/g, "-");
      const base = `${dir}${stamp}_${this.lines[0].matnId.replace(/[^a-zA-Z0-9_-]/g, "_")}`;
      const words: { line: string; word: string }[] = [];
      for (const l of this.lines) for (const w of l.line.words) words.push({ line: l.line.id, word: w });
      const sidecar = {
        version: 1,
        startedAt: this.startedAt.toISOString(),
        seconds: Math.round((this.samples / ASR_SAMPLE_RATE) * 10) / 10,
        sampleRate: ASR_SAMPLE_RATE,
        matnId: this.lines[0].matnId,
        lineIds: this.lines.map((l) => l.line.id),
        fromWord: this.fromWord,
        toWord: endCursor,
        words,
        heard: this.heard,
        verdicts: this.verdicts,
        strays: this.strays,
      };
      await fs.writeAsStringAsync(`${base}.wav`, toBase64(wav(this.chunks, this.samples)), { encoding: "base64" });
      await fs.writeAsStringAsync(`${base}.json`, JSON.stringify(sidecar));
      await prune(fs, dir);
      return `${base}.wav`;
    } catch {
      return null;
    }
  }
}

async function prune(fs: Fs, dir: string): Promise<void> {
  if (!fs.readDirectoryAsync || !fs.deleteAsync) return;
  const names = (await fs.readDirectoryAsync(dir).catch(() => [] as string[])).filter((n) => n.endsWith(".wav")).sort();
  for (const name of names.slice(0, Math.max(0, names.length - KEEP_FILES))) {
    await fs.deleteAsync(`${dir}${name}`, { idempotent: true }).catch(() => undefined);
    await fs.deleteAsync(`${dir}${name.replace(/\.wav$/, ".json")}`, { idempotent: true }).catch(() => undefined);
  }
}

/** 16-bit mono PCM WAV. */
function wav(chunks: Int16Array[], samples: number): Uint8Array {
  const bytes = new Uint8Array(44 + samples * 2);
  const view = new DataView(bytes.buffer);
  const text = (at: number, s: string) => { for (let i = 0; i < s.length; i++) bytes[at + i] = s.charCodeAt(i); };
  text(0, "RIFF");
  view.setUint32(4, 36 + samples * 2, true);
  text(8, "WAVE");
  text(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, ASR_SAMPLE_RATE, true);
  view.setUint32(28, ASR_SAMPLE_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, samples * 2, true);
  let at = 44;
  for (const c of chunks) {
    for (let i = 0; i < c.length && at < bytes.length; i++, at += 2) view.setInt16(at, c[i], true);
  }
  return bytes;
}

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function toBase64(bytes: Uint8Array): string {
  const parts: string[] = [];
  const STEP = 3 * 8192;
  for (let start = 0; start < bytes.length; start += STEP) {
    const end = Math.min(bytes.length, start + STEP);
    let s = "";
    for (let i = start; i < end; i += 3) {
      const a = bytes[i];
      const b = i + 1 < end ? bytes[i + 1] : 0;
      const c = i + 2 < end ? bytes[i + 2] : 0;
      s += B64[a >> 2] + B64[((a & 3) << 4) | (b >> 4)] + (i + 1 < end ? B64[((b & 15) << 2) | (c >> 6)] : "=") + (i + 2 < end ? B64[c & 63] : "=");
    }
    parts.push(s);
  }
  return parts.join("");
}
