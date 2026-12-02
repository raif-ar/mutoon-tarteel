/**
 * Marked recordings: how well does the engine separate words said wrong on purpose from words said right?
 *
 * Input: one recording recited as written and one recited with a known list of wrong words (same lines),
 * both through the app's real listener and aligner as the gate does. Output: which marked words went red,
 * false reds on the clean pass, and for each candidate score (word error, wrong consonants, raw-score
 * penalty of the expected word) how many marked words it would catch at zero false reds on the clean pass.
 *
 * A change to the listener or the rules is better only if it catches more marked words at zero clean reds.
 * Lower error on both passes alike means looser detection, not better hearing.
 *
 * Usage: node scripts/recite-marked.mjs --clean=<wav> --wrong=<wav> --marks=<json> [--to-line=28]
 * marks json: { "swaps": [{ "line": 12, "word": "أَحْكَامٍ", "said": "أَقْسَامٍ" }], "cleanSlips": [], "otherSlips": [] }
 *   line = line number in the matn (1-based); cleanSlips / otherSlips = word indexes to leave out (unplanned slips).
 * Needs what the gate needs (onnxruntime-node, the model, ffmpeg). Recordings are personal: keep them out of git.
 */
import { createRequire } from "module";
import { execFileSync } from "child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { dirname, join } from "path";
import { fileURLToPath, pathToFileURL } from "url";

const root = "/Users/raif/IslamTech/mutoon-tarteel";
const appDir = join(root, "app");
const flags = new Set(process.argv.slice(2));
const flagVal = (name, dflt) => { const f = [...flags].find((x) => x.startsWith(`--${name}=`)); return f ? Number(f.split("=")[1]) : dflt; };
const VERBOSE = flags.has("--verbose");
const MAX_FALSE_REDS = flagVal("max-false-reds", 0);
const THRESHOLD = flagVal("threshold", undefined);
const STEP = 8; // frames per replay step (320 ms)
const PEEK = !flags.has("--no-peek"); // light words up from the listener's look-ahead too, as the app does (--no-peek: without it)
const FRAME_MS = 40;

// ---- load the shipped TypeScript ----
const require = createRequire(join(appDir, "package.json"));
const ts = require("typescript");
const outDir = mkdtempSync(join(tmpdir(), "recite-gate-"));
/** Transpile one app file (and its relative imports) to ESM in a temp dir and import it. */
function emitTs(rel) {
  // RECITE_SRC: judge with the recite code of another checkout (an app/ folder), to compare two versions.
  const src = readFileSync(join(process.env.RECITE_SRC ?? appDir, rel), "utf8");
  let js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  js = js.replace(/from "(\.\.?\/[^"]+)"/g, (_, spec) => {
    const dep = join(dirname(rel), spec) + ".ts";
    emitTs(dep);
    return `from "./${dep.replace(/[\/]/g, "_").replace(/\.ts$/, ".mjs")}"`;
  });
  const file = join(outDir, rel.replace(/[\/]/g, "_").replace(/\.ts$/, ".mjs"));
  writeFileSync(file, js);
  return file;
}
const loadTs = (rel) => import(pathToFileURL(emitTs(rel)).href);
const { lineWordPhonemes } = await loadTs("src/lib/recite/phonemize.ts");
const { PhonemeAligner, heardToArabic, fold } = await loadTs("src/lib/recite/phonemeAlign.ts");
const { makeGopVocab, bestPenalty } = await loadTs("src/lib/recite/gop.ts");
/** A slip stands only when the expected word scores this badly in the listener's raw frames (nats per sound). */
const GOP_MAX = flagVal("gop", 1.8);
/** A word that passed the rules with a consonant heard as another goes red above this (0 = check off). */
const SUSPECT_MIN = flagVal("suspect", 2.1);
const SURE_ABOVE = flagVal("sure", 3.0);
const MIN_CONF = flagVal("conf", 0.82);
const { createListener } = await loadTs("src/lib/recite/listener/listener.ts");

// ---- the listener: the app's own listener code on onnxruntime-node ----
// LISTENER_MANIFEST / LISTENER_MODEL: try another listener model (e.g. a Tilawa v2 tier) without switching the app.
const manifest0 = JSON.parse(readFileSync(process.env.LISTENER_MANIFEST ?? join(appDir, "src/lib/recite/listener/model.json"), "utf8"));
const modelPath = process.env.LISTENER_MODEL ?? join(appDir, "assets/models/listener.onnx");
if (!existsSync(modelPath)) { console.error("Model missing. Run: node scripts/fetch-listener-model.mjs"); process.exit(2); }
let ort;
try { ort = createRequire(join(root, "package.json"))("onnxruntime-node"); } catch { console.error("Run `npm install` in the repo root (onnxruntime-node)."); process.exit(2); }
const ortSession = await ort.InferenceSession.create(modelPath, { graphOptimizationLevel: "all", intraOpNumThreads: 1 });
const backend = {
  async run(feeds) {
    const input = {};
    for (const [k, t] of Object.entries(feeds)) input[k] = new ort.Tensor(t.type, t.data, t.dims);
    const out = await ortSession.run(input);
    const res = {};
    for (const [k, t] of Object.entries(out)) res[k] = { type: t.type, data: t.data, dims: t.dims };
    return res;
  },
  async release() { await ortSession.release?.(); },
};

/** Decode any audio file to 16 kHz mono float samples. */
function readAudio(file) {
  const raw = execFileSync("ffmpeg", ["-loglevel", "error", "-i", file, "-f", "f32le", "-ac", "1", "-ar", "16000", "-"], { maxBuffer: 1 << 30 });
  return new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength >> 2);
}
let cpuMs = 0, audioMs = 0;
async function hear(wav) {
  const samples = readAudio(wav);
  // Keeps every frame: the replay below asks for frames after the whole file was decoded.
  const listener = createListener(manifest0, backend, { keepFrames: 1e7 });
  const tokens = [];
  // What the app sees after each 100 ms of microphone audio: the phonemes decoded so far and the listener clock.
  const pushes = [];
  const t0 = performance.now();
  for (let i = 0; i < samples.length; i += 1600) {
    tokens.push(...(await listener.push(samples.subarray(i, i + 1600))));
    const peek = PEEK ? await listener.peek() : [];
    pushes.push({ audio: Math.min(samples.length, i + 1600) / 640, now: listener.frames, n: tokens.length, peek });
  }
  tokens.push(...(await listener.end()));
  cpuMs += performance.now() - t0; audioMs += (samples.length / 16000) * 1000;
  tokens.pushes = pushes;
  // The listener's raw frames, for the second opinion before a word goes red (as the app does).
  const gv = makeGopVocab(listener.symbols, fold);
  tokens.verify = (skel, from, to) => bestPenalty(listener.logProbs(from, to), skel, gv) > GOP_MAX;
  tokens.penalty = (skel, from, to) => bestPenalty(listener.logProbs(from, to), skel, gv);
  return { tokens, frames: Math.ceil((samples.length / 16000) * 1000 / FRAME_MS) };
}

// ---- content ----
const matn = JSON.parse(readFileSync(join(root, "content/mutoon/tuhfat_al_atfal.json"), "utf8"));
const lines = matn.sections.flatMap((s) => s.lines);
const lineById = Object.fromEntries(lines.map((l) => [l.id, l]));

function runSession(tokens, frames, lineIds, opts = {}) {
  const words = [], phon = [];
  for (const id of lineIds) { const l = lineById[id]; const ph = lineWordPhonemes(l.words); l.words.forEach((w, i) => { words.push({ w, line: id }); phon.push(ph[i]); }); }
  const al = new PhonemeAligner(phon, { ...(THRESHOLD ? { threshold: THRESHOLD } : {}), ...(flags.has("--no-evidence") ? { requireEvidence: false } : {}), ...(tokens.verify && !flags.has("--no-gop") ? { wordPenalty: tokens.penalty, clearBelow: GOP_MAX, suspectAbove: SUSPECT_MIN > 0 ? SUSPECT_MIN : Infinity, sureAbove: SUSPECT_MIN > 0 ? SURE_ABOVE : Infinity, minWrongConf: MIN_CONF, earlyOpen: !flags.has("--early-closed") } : {}), ...opts });
  if (process.env.DEBUG_ALIGN) al.debug = (d) => { if (d.mode !== "live") console.log("   ", JSON.stringify(d)); };
  const verdicts = [];
  /** Frame at which each word was first shown as recited (the on-screen cursor passed it). */
  const shownAt = [];
  let k = 0, cursor = 0;
  if (tokens.pushes) {
    // As the app runs: one aligner call per 100 ms of audio, with the phonemes the listener had decoded by then.
    // shownAt is then the audio time (in 40 ms frames) at which the word lit up, model delay included.
    for (const p of tokens.pushes) {
      const u = al.push(tokens.slice(k, p.n), p.now);
      k = p.n;
      verdicts.push(...u.verdicts); cursor = Math.max(cursor, u.cursor);
      if (p.peek?.length) cursor = Math.max(cursor, al.peekCursor(p.peek, p.now));
      while (shownAt.length < cursor) shownAt.push(p.audio);
    }
    // The microphone keeps delivering silence until the reciter taps stop.
    for (let extra = 1; extra <= 20; extra++) {
      const last = tokens.pushes[tokens.pushes.length - 1];
      const u = al.push(tokens.slice(k), last.now + Math.floor((extra * 2.5)));
      k = tokens.length;
      verdicts.push(...u.verdicts); cursor = u.cursor;
      while (shownAt.length < cursor) shownAt.push(last.audio + extra * 2.5);
    }
  } else {
    for (let now = STEP; now <= frames + STEP; now += STEP) {
      const batch = [];
      while (k < tokens.length && tokens[k].end <= now) batch.push(tokens[k++]);
      const u = al.push(batch, now);
      verdicts.push(...u.verdicts); cursor = u.cursor;
      while (shownAt.length < cursor) shownAt.push(now);
    }
  }
  const liveCursor = cursor;
  /** Audio time (40 ms frames) at which the listener delivered the phoneme ending at each frame: the floor for lighting up. */
  const deliveredAt = new Map();
  if (tokens.pushes) {
    let j = 0;
    for (const p of tokens.pushes) { for (; j < p.n; j++) if (!deliveredAt.has(tokens[j].end)) deliveredAt.set(tokens[j].end, p.audio); }
  }
  const u = al.finish(frames + STEP);
  verdicts.push(...u.verdicts);
  return { words, verdicts, cursor: u.cursor, liveCursor, shownAt, deliveredAt };
}

const arg = (n) => (process.argv.find((a) => a.startsWith(`--${n}=`)) ?? "").split("=").slice(1).join("=");
const marks = JSON.parse(readFileSync(arg("marks"), "utf8"));
const toLine = Number(arg("to-line") || lines.length);
const words = [], phon = [], lineStart = [];
lines.forEach((l) => { lineStart.push(words.length); const ph = lineWordPhonemes(l.words); l.words.forEach((w, i) => { words.push(w); phon.push(ph[i]); }); });
const lastWord = (lineStart[toLine] ?? words.length) - 1;
const strip = (w) => w.replace(/[\u064b-\u0652\u0670]/g, "");
const marked = new Map();
for (const s of marks.swaps ?? []) {
  const from = lineStart[s.line - 1], to = lineStart[s.line] ?? words.length;
  let at = -1;
  for (let i = from; i < to; i++) if (strip(words[i]) === strip(s.word)) at = i;
  if (at < 0) { console.error(`marks: "${s.word}" is not in line ${s.line}`); process.exit(2); }
  marked.set(at, s.said);
}
const isV = (c) => "\u064e\u064f\u0650".includes(c);
async function pass(wav, skip) {
  const h = await hear(wav);
  const ev = new Map();
  const al = new PhonemeAligner(phon, { findStart: true, wordPenalty: h.tokens.penalty, clearBelow: GOP_MAX, suspectAbove: SUSPECT_MIN > 0 ? SUSPECT_MIN : Infinity, sureAbove: SUSPECT_MIN > 0 ? SURE_ABOVE : Infinity, minWrongConf: MIN_CONF, earlyOpen: !flags.has("--early-closed") });
  al.debug = (d) => { for (let k = 0; k < d.commitCount; k++) { const w = d.words[k]; if (w) ev.set(w.index, w); } };
  let k = 0; const verdicts = [];
  /** Audio time (s) at which each word first showed red: early (lit, not judged yet) or by its verdict. */
  const redAt = new Map();
  /** Audio time (s) at which each word lit up. */
  const litAt = new Map();
  for (const p of h.tokens.pushes) {
    const u = al.push(h.tokens.slice(k, p.n), p.now); k = p.n; verdicts.push(...u.verdicts);
    // Lit as the app lights words: by the aligner's cursor, and ahead of it from the listener's look-ahead.
    let cur = u.cursor;
    if (p.peek?.length) cur = Math.max(cur, al.peekCursor(p.peek, p.now));
    for (let i = litAt.size ? Math.max(...litAt.keys()) + 1 : 0; i < cur; i++) litAt.set(i, p.audio * 0.04);
    for (const i of u.early) if (!redAt.has(i)) redAt.set(i, p.audio * 0.04);
    for (const v of u.verdicts) if (!v.ok && !redAt.has(v.index)) redAt.set(v.index, p.audio * 0.04);
  }
  verdicts.push(...al.finish(h.frames + 8).verdicts);
  const rows = new Map();
  for (const v of verdicts) {
    if (v.index > lastWord || skip.has(v.index)) continue;
    const e = ev.get(v.index);
    const from = e?.winStart ?? Math.max(0, v.startFrame - 3), to = e?.winEnd ?? v.endFrame + 3;
    const pen = v.startFrame >= 0 && to >= from ? h.tokens.penalty(al.skels[v.index], from, to) : NaN;
    const prev = rows.get(v.index);
    // A word that was red at any point counts as caught.
    rows.set(v.index, { i: v.index, ok: v.ok, conf: v.conf, err: v.err, consBad: v.consBad, cons: v.cons, heard: v.heard, pen, inkFor: !v.ok && redAt.has(v.index) && litAt.has(v.index) ? Math.max(0, redAt.get(v.index) - litAt.get(v.index)) : NaN, redAfter: !v.ok && redAt.has(v.index) && v.endFrame >= 0 ? redAt.get(v.index) - (v.endFrame + 1) * 0.04 : NaN, wasRed: !v.ok || prev?.wasRed === true, first: prev?.first ?? { ok: v.ok, heard: v.heard } });
  }
  // Words that showed red early and then got an ok verdict: a red flash on a word that was fine.
  rows.flashed = [...redAt.keys()].filter((i) => rows.get(i)?.ok && !rows.get(i)?.wasRed && i <= lastWord);
  return rows;
}
const clean = await pass(arg("clean"), new Set(marks.cleanSlips ?? []));
const wrong = await pass(arg("wrong"), new Set(marks.otherSlips ?? []));
const fmt = (r) => r ? `${r.ok ? "ok " : "RED"} err${r.err.toFixed(2)} cons${r.consBad.toFixed(1)}/${r.cons} pen${Number.isNaN(r.pen) ? "  - " : r.pen.toFixed(2)} conf${(r.conf ?? 0).toFixed(2)} heard=${heardToArabic(r.heard) || "(nothing)"}` : "not judged";
console.log("\nMarked words (said wrong on purpose)       wrong pass  |  clean pass");
let caught = 0;
for (const [i, said] of [...marked].sort((a, b) => a[0] - b[0])) {
  const w = wrong.get(i);
  if (w && w.wasRed) caught++;
  console.log(`${i} ${words[i]} -> ${said}\n    wrong: ${w && w.ok && w.wasRed ? `red first (heard ${heardToArabic(w.first.heard)}), then said again: ` : ""}${fmt(w)}\n    clean: ${fmt(clean.get(i))}`);
}
{
  const d = [...marked.keys()].map((i) => wrong.get(i)?.redAfter).filter((x) => x !== undefined && !Number.isNaN(x)).sort((x, y) => x - y);
  const f = [...marked.keys()].map((i) => wrong.get(i)?.inkFor).filter((x) => x !== undefined && !Number.isNaN(x)).sort((x, y) => x - y);
  if (f.length) console.log(`\nA marked word shows as recited before it turns red for: median ${f[Math.floor(f.length / 2)].toFixed(1)} s, longest ${f[f.length - 1].toFixed(1)} s; red at once: ${f.filter((x) => x === 0).length} of ${f.length}`);
  if (d.length) console.log(`\nA marked word turns red after it ended: median ${d[Math.floor(d.length / 2)].toFixed(1)} s, slowest ${d[d.length - 1].toFixed(1)} s (${d.length} words)`);
}
console.log(`Showed red early, then judged fine (a red flash): ${clean.flashed.length} on the clean pass${clean.flashed.length ? " (" + clean.flashed.map((i) => words[i]).join("، ") + ")" : ""}, ${wrong.flashed.length} on the wrong pass${wrong.flashed.length ? " (" + wrong.flashed.map((i) => words[i]).join("، ") + ")" : ""}`);
const cleanReds = [...clean.values()].filter((r) => !r.ok);
const otherReds = [...wrong.values()].filter((r) => !r.ok && !marked.has(r.i));
console.log(`\nWith today's rules: ${caught}/${marked.size} marked words red; false reds: ${cleanReds.length}/${clean.size} on the clean pass, ${otherReds.length} on unmarked words of the wrong pass`);
for (const r of [...cleanReds, ...otherReds]) console.log(`   false red ${r.i} ${words[r.i]} ${fmt(r)}`);
// For each score: the strictest line with zero reds on the clean pass, and what it would catch.
const scores = { "word error": (r) => r.err, "wrong consonants share": (r) => (r.cons ? r.consBad / r.cons : 0), "raw-score penalty": (r) => (Number.isNaN(r.pen) ? 0 : r.pen) };
console.log("\nSeparation (line set just above the worst clean word, so zero false reds on the clean pass):");
for (const [name, f] of Object.entries(scores)) {
  const worstClean = Math.max(0, ...[...clean.values()].map(f));
  const unmarked = [...wrong.values()].filter((r) => !marked.has(r.i));
  const hit = [...marked.keys()].filter((i) => wrong.has(i) && f(wrong.get(i)) > worstClean).length;
  const extra = unmarked.filter((r) => f(r) > worstClean).length;
  console.log(`   ${name}: line ${worstClean.toFixed(2)} catches ${hit}/${marked.size} marked, ${extra} unmarked words of the wrong pass`);
}
const listAt = Number(arg("list") || 0);
if (listAt > 0) {
  console.log(`\nWords with a raw-score penalty of ${listAt} or more:`);
  for (const [name, rows] of [["clean", clean], ["wrong", wrong]]) for (const r of [...rows.values()].sort((x, y) => x.i - y.i)) if (r.pen >= listAt) console.log(`   ${name} ${r.i} ${words[r.i]}${name === "wrong" && marked.has(r.i) ? " (marked)" : ""} ${fmt(r)}`);
}
await backend.release();
