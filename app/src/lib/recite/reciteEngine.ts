/**
 * On-device Recite engine.
 *
 * mic PCM -> listener model (phonemes) -> live aligner (word cursor + slips).
 * Nothing leaves the phone and nothing is recorded: audio is turned into
 * phonemes and dropped.
 *
 * Public surface mirrors what the Recite screen needs: loadSession, subscribe,
 * startListening, stopListening (resolves with the final state), peekNextWord,
 * rewindAndRetry.
 */
import type { FlatLineRef } from "../../types/content";
import { flattenSessionWords, type SessionWordRef } from "../content/loader";
import { getSettings } from "../db/database";
import { reciteLog } from "../reciteLog";
import { RecordingRun } from "./recordingStore";
import { createPcmAudioSource, rmsOfPcm16, type PcmAudioSource } from "./audioCapture";
import type { Listener } from "./listener/listener";
import { LISTENER_FRAME_MS, openListener } from "./nativeListener";
import { bestPenalty, makeGopVocab, type GopVocab } from "./gop";
import { fold, heardToArabic, PhonemeAligner, skeleton, type AlignerUpdate, type HeardPhoneme } from "./phonemeAlign";
import { findStrays, type JudgedSpan } from "./strays";
import { lineWordPhonemes } from "./phonemize";
import type { ReciteEngineState, Slip } from "./types";

/** No progress for this long while the reciter is audible: offer to go back. */
const STUCK_HINT_MS = 8000;
const REWIND_LINES = 2;
/** Mic level below this for LOW_INPUT_AFTER_MS means the mic is too far or too quiet. */
const LOW_INPUT_RMS = 0.01;
const LOW_INPUT_AFTER_MS = 15000;
/** Quiet for this long is a pause: the "stuck" hint waits for sound (was the low-input time, 3 s). */
const QUIET_AFTER_MS = 3000;
const EMIT_DEBOUNCE_MS = 50;
const TICK_MS = 500;
const HEARD_LOG_EVERY_MS = 4000;
/**
 * A word goes red only if the expected word also scores badly in the listener's raw frames: more
 * than this penalty per sound (see gop.ts). On Raif's 3-minute session with deliberate mistakes it
 * cleared 3 of 5 likely mishearings and kept both likely real slips (2.2, 2.3); planted slips in the
 * gate score 4.9 and 6.5.
 */
const GOP_MAX = 1.8;
/**
 * A word that passed the slip rules but had a consonant heard as a different one goes red when the
 * expected word scores worse than this in the raw frames. On Raif's scripted pair (2026-12-02: one
 * clean pass, one with 13 planned close mistakes) the rules alone caught 3 of 13; with this, see
 * docs/ON_DEVICE_ENGINE.md for the count and the false reds it costs.
 */
const SUSPECT_MIN = 2.1;

export interface ReciteEngineDeps {
  /** Audio source (the microphone by default; a file source in dev). */
  source?: PcmAudioSource;
  /** Opens the phoneme listener (the native model by default). */
  openListener?: () => Promise<Listener>;
}

export type ReciteEngineListener = (state: ReciteEngineState) => void;

export class ReciteEngine {
  private readonly source: PcmAudioSource;
  private readonly open: () => Promise<Listener>;
  private lines: FlatLineRef[] = [];
  private words: SessionWordRef[] = [];
  private aligner: PhonemeAligner | null = null;
  /** Skeletons of the session words, for finding words said from elsewhere (see strays.ts). */
  private skels: string[] = [];
  /** This listening run's heard phonemes and judged words, looked over at stop for words from elsewhere. */
  private runTokens: HeardPhoneme[] = [];
  private runSpans: JudgedSpan[] = [];
  private listener: Listener | null = null;
  private listeners = new Set<ReciteEngineListener>();
  /** Serializes model work: frames are pushed strictly in arrival order. */
  private chain: Promise<void> = Promise.resolve();
  /** Bumped on every start/stop so stale async work is ignored. */
  private run = 0;
  private emitTimer: ReturnType<typeof setTimeout> | null = null;
  private tickTimer: ReturnType<typeof setInterval> | null = null;
  private lastAdvanceMs = 0;
  private lastLoudMs = 0;
  /** Furthest word read before the reciter last went back with the button (see state.readThrough). */
  private readFloor = 0;
  /** Slips on words the reciter went back over with the button: recited again, they are judged again. */
  private redo = new Set<number>();
  private smoothedRms = 0;
  /** Phonemes heard since the last "heard" log line, and when that line was written. */
  private heardSinceLog = "";
  private heardLoggedMs = 0;
  /** Samples received and when listening began: the log compares audio time with clock time. */
  private samplesIn = 0;
  private listenStartMs = 0;
  /** Timing of this listening run, summed up in the log at stop (see perfSummary). */
  private perf = newPerf();
  /** Audio time (ms since listening began) at which each word lit up in this run. */
  private shownAtMs = new Map<number, number>();
  /** Microphone chunks waiting to be processed: the look-ahead is skipped while the model is behind. */
  private pending = 0;
  /** Token groups of the listener model, for the second opinion before a word goes red. */
  private gopVocab: GopVocab | null = null;
  /** This run's opt-in recording (setting saveRecordings), or null. */
  private recording: RecordingRun | null = null;
  private starting: Promise<void> | null = null;
  private stopping: Promise<ReciteEngineState> | null = null;

  private state: ReciteEngineState = {
    wordCursor: 0,
    totalWords: 0,
    lineIndex: 0,
    wordIndex: 0,
    mistakes: [],
    isListening: false,
    isPreparing: false,
    asrError: null,
    stuckHint: false,
    inputLevel: 0,
    lowInput: false,
    startWord: 0,
    readThrough: 0,
    positionWord: 0,
  };

  constructor(deps: ReciteEngineDeps = {}) {
    this.source = deps.source ?? createPcmAudioSource();
    this.open = deps.openListener ?? openListener;
  }

  /** Lines of the session, in order. They need not be contiguous in the matn. */
  /**
   * `startAnywhere`: the reciter may begin at any word of the session (a whole matn); the engine
   * finds where from what it hears, and `state.startWord` stays -1 until then.
   */
  loadSession(lines: FlatLineRef[], options: { startAnywhere?: boolean } = {}): void {
    this.lines = lines;
    this.words = flattenSessionWords(lines);
    const phonemes: string[] = [];
    for (const l of lines) phonemes.push(...lineWordPhonemes(l.line.words));
    this.skels = phonemes.map((p) => skeleton(p));
    this.aligner = new PhonemeAligner(phonemes, {
      findStart: options.startAnywhere === true,
      verifySlip: (skeleton, from, to) => {
        const listener = this.listener;
        if (!listener) return true;
        if (!this.gopVocab) this.gopVocab = makeGopVocab(listener.symbols, fold);
        const penalty = bestPenalty(listener.logProbs(from, to), skeleton, this.gopVocab);
        if (penalty <= GOP_MAX) reciteLog.listen("cleared", { skeleton, penalty: Number(penalty.toFixed(2)) });
        return penalty > GOP_MAX;
      },
      suspectSlip: (skeleton, from, to) => {
        const listener = this.listener;
        if (!listener) return false;
        this.gopVocab ??= makeGopVocab(listener.symbols, fold);
        const penalty = bestPenalty(listener.logProbs(from, to), skeleton, this.gopVocab);
        if (penalty > SUSPECT_MIN) reciteLog.listen("caught", { skeleton, penalty: Number(penalty.toFixed(2)) });
        return penalty > SUSPECT_MIN;
      },
    });
    this.readFloor = 0;
    this.redo = new Set();
    this.state = {
      ...this.state,
      startWord: options.startAnywhere ? -1 : 0,
      wordCursor: 0,
      readThrough: 0,
      positionWord: 0,
      totalWords: this.words.length,
      lineIndex: 0,
      wordIndex: 0,
      mistakes: [],
      asrError: null,
      stuckHint: false,
    };
    reciteLog.session("load", { lines: lines.length, words: this.words.length, engine: "on-device" });
    this.emitNow();
  }

  getState(): ReciteEngineState {
    return this.state;
  }

  subscribe(listener: ReciteEngineListener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => this.listeners.delete(listener);
  }

  get isComplete(): boolean {
    return this.state.totalWords > 0 && this.state.wordCursor >= this.state.totalWords;
  }

  async startListening(): Promise<void> {
    if (this.stopping) await this.stopping;
    if (this.state.isListening) return;
    if (this.starting) return this.starting;
    if (!this.aligner || this.isComplete) return;
    this.starting = this.doStart().finally(() => {
      this.starting = null;
    });
    return this.starting;
  }

  private async doStart(): Promise<void> {
    const aligner = this.aligner;
    if (!aligner) return;
    const run = ++this.run;
    this.patch({ isPreparing: true, asrError: null, stuckHint: false });
    this.emitNow();
    try {
      this.listener = await this.open();
      if (run !== this.run) return;
      aligner.resetTo(this.state.wordCursor);
      this.runTokens = [];
      this.runSpans = [];
      const save = await getSettings().then((s) => s.saveRecordings === "1").catch(() => false);
      this.recording = save ? new RecordingRun(this.lines, this.state.wordCursor) : null;
      const now = Date.now();
      this.lastAdvanceMs = now;
      this.lastLoudMs = now;
      this.smoothedRms = 0;
      this.chain = Promise.resolve();
      await this.source.start(
        (frame) => this.onFrame(run, frame.pcm16),
        (e) => this.fail(run, e)
      );
      if (run !== this.run) {
        await this.source.stop();
        return;
      }
      // Starting the mic can wait on the permission prompt: the quiet and stuck clocks begin now.
      this.lastAdvanceMs = this.lastLoudMs = this.heardLoggedMs = this.listenStartMs = Date.now();
      this.heardSinceLog = "";
      this.samplesIn = 0;
      this.perf = newPerf();
      this.shownAtMs.clear();
      this.patch({ isListening: true, isPreparing: false, inputLevel: 0, lowInput: false });
      this.tickTimer = setInterval(() => this.tick(run), TICK_MS);
      reciteLog.listen("start", { fromWord: this.state.wordCursor });
      this.emitNow();
    } catch (e) {
      if (run === this.run) {
        this.listener = null;
        this.patch({ isListening: false, isPreparing: false });
        this.emitNow();
      }
      throw e instanceof Error ? e : new Error(String(e));
    }
  }

  /** Stops the mic, drains the model and settles every word reached. Resolves with the final state. */
  async stopListening(): Promise<ReciteEngineState> {
    // Pause, Finish and the auto-finish can all ask at once: drain the model only once.
    if (this.stopping) return this.stopping;
    this.stopping = this.doStop().finally(() => {
      this.stopping = null;
    });
    return this.stopping;
  }

  private async doStop(): Promise<ReciteEngineState> {
    if (this.starting) {
      try {
        await this.starting;
      } catch {
        /* start failed: nothing to stop */
      }
    }
    if (!this.state.isListening) return this.state;
    const run = this.run;
    const listener = this.listener;
    const aligner = this.aligner;
    if (this.tickTimer) clearInterval(this.tickTimer);
    this.tickTimer = null;
    try {
      await this.source.stop();
    } catch {
      /* already stopped */
    }
    await this.chain; // frames delivered before the stop, including the tail
    if (run === this.run && listener && aligner) {
      try {
        const rest = await listener.end();
        for (const t of rest) this.heardSinceLog += t.p;
        this.runTokens.push(...rest);
        this.recording?.addPhonemes(rest.map((t) => t.p).join(""));
        this.apply(aligner.push(rest, listener.frames));
        const final = aligner.finish(listener.frames);
        this.apply(final);
        // The look-ahead may have lit words the real decode then did not reach. They have no verdict,
        // so they go back to unlit: only judged words may count as recited (and resume from there).
        if (this.state.wordCursor > final.cursor) {
          reciteLog.cursor("unlit", { from: this.state.wordCursor, to: final.cursor });
          for (let i = final.cursor; i < this.state.wordCursor; i++) this.shownAtMs.delete(i);
          this.state = { ...this.state, wordCursor: final.cursor, ...this.position(final.cursor) };
        }
        this.markStrays();
      } catch (e) {
        reciteLog.error("listen.drain", { message: e instanceof Error ? e.message : String(e) });
      }
    }
    this.run++;
    this.listener = null;
    this.runTokens = [];
    this.runSpans = [];
    if (this.recording) {
      const recording = this.recording;
      this.recording = null;
      // Written in the background: stopping must not wait for a large file.
      void recording.save(this.state.wordCursor).then((uri) => {
        if (uri) reciteLog.session("recording", { file: uri.split("/").pop() });
      });
    }
    this.patch({ isListening: false, isPreparing: false, stuckHint: false, inputLevel: 0, lowInput: false });
    if (this.heardSinceLog) {
      // The sounds since the last "heard" line, so a short attempt is in the log too.
      reciteLog.listen("heard", { p: this.heardSinceLog, cursor: this.state.wordCursor });
      this.heardSinceLog = "";
    }
    // Audio seconds should equal clock seconds: a mismatch means the mic is not delivering 16 kHz.
    reciteLog.listen("stop", {
      wordCursor: this.state.wordCursor,
      slips: this.state.mistakes.length,
      audioSec: Number((this.samplesIn / this.source.sampleRate).toFixed(1)),
      clockSec: Number(((Date.now() - this.listenStartMs) / 1000).toFixed(1)),
      perf: perfSummary(this.perf),
    });
    this.emitNow();
    return this.state;
  }

  peekNextWord(): string | null {
    return this.words[this.state.wordCursor]?.word ?? null;
  }

  /** Go back to the start of the line `linesBack` before the current one and listen again from there. */
  async rewindAndRetry(linesBack = REWIND_LINES): Promise<void> {
    if (!this.aligner || this.words.length === 0) return;
    const at = Math.min(this.state.wordCursor, this.words.length - 1);
    const line = Math.max(0, this.words[at].lineIndex - linesBack);
    const target = this.words.findIndex((w) => w.lineIndex === line);
    await this.chain;
    this.aligner.resetTo(target);
    // What was read stays read: the words from here to the furthest one keep their place on the
    // page and their slips. Reciting a slipped word again gives it a new verdict (see apply).
    this.readFloor = Math.max(this.readFloor, this.state.readThrough);
    this.redo = new Set(this.state.mistakes.filter((m) => m.globalWordIndex >= target).map((m) => m.globalWordIndex));
    this.state = {
      ...this.state,
      wordCursor: target,
      ...this.position(target),
      stuckHint: false,
    };
    this.lastAdvanceMs = Date.now();
    reciteLog.cursor("rewind", { toWord: target, toLine: line });
    this.emitNow();
  }

  // ---- audio path ----

  private onFrame(run: number, pcm16: Int16Array): void {
    if (run !== this.run) return;
    this.samplesIn += pcm16.length;
    this.recording?.addAudio(pcm16);
    const rms = rmsOfPcm16(pcm16);
    this.smoothedRms = this.smoothedRms * 0.7 + rms * 0.3;
    if (rms >= LOW_INPUT_RMS) this.lastLoudMs = Date.now();
    const samples = new Float32Array(pcm16.length);
    for (let i = 0; i < pcm16.length; i++) samples[i] = pcm16[i] / 0x8000;
    const arrived = Date.now();
    this.pending++;
    this.chain = this.chain.then(() => this.process(run, samples, arrived)).finally(() => {
      this.pending--;
    });
  }

  private async process(run: number, samples: Float32Array, arrived: number): Promise<void> {
    const listener = this.listener;
    const aligner = this.aligner;
    if (run !== this.run || !listener || !aligner) return;
    try {
      const t0 = Date.now();
      const tokens = await listener.push(samples);
      if (run !== this.run) return;
      const t1 = Date.now();
      for (const t of tokens) this.heardSinceLog += t.p;
      this.runTokens.push(...tokens);
      this.recording?.addPhonemes(tokens.map((t) => t.p).join(""));
      this.apply(aligner.push(tokens, listener.frames));
      const t2 = Date.now();
      // The model hears in 320 ms steps. Between steps, decode the audio already in hand from a
      // look-ahead and light words up from it: about 200 ms sooner. Nothing is committed from it.
      let peekMs = 0;
      if (this.pending <= 1 && this.state.startWord >= 0) {
        const ahead = await listener.peek();
        if (run !== this.run) return;
        if (ahead.length > 0) this.advanceTo(aligner.peekCursor(ahead, listener.frames));
        peekMs = Date.now() - t2;
      }
      addPerf(this.perf, t0 - arrived, t1 - t0, t2 - t1, peekMs);
    } catch (e) {
      this.fail(run, e);
    }
  }

  /** Light words up to `cursor` (never back). */
  private advanceTo(cursor: number): void {
    if (cursor <= this.state.wordCursor) return;
    this.lastAdvanceMs = Date.now();
    const audioMs = (this.samplesIn / this.source.sampleRate) * 1000;
    for (let i = this.state.wordCursor; i < cursor; i++) if (!this.shownAtMs.has(i)) this.shownAtMs.set(i, audioMs);
    this.state = { ...this.state, wordCursor: cursor, ...this.position(cursor), stuckHint: false };
    this.emitNow();
  }

  /**
   * Words from another place of the matn said in between (a similar line carried on, see strays.ts).
   * The word the reciter should have said next goes red, with what they said instead as "heard".
   */
  private markStrays(): void {
    const strays = findStrays(this.runTokens, this.runSpans, this.skels);
    if (strays.length === 0) return;
    reciteLog.listen("strays", {
      s: strays.map((x) => `${x.afterWord}>${x.word}:${heardToArabic(x.heard)}@${x.fromFrame * LISTENER_FRAME_MS}ms`),
    });
    this.recording?.addStrays(strays);
    let { mistakes } = this.state;
    for (const x of strays) {
      const index = x.afterWord + 1;
      const w = this.words[index];
      if (!w || index >= this.state.wordCursor || mistakes.some((m) => m.globalWordIndex === index)) continue;
      const slip: Slip = { kind: "wrong", globalWordIndex: index, lineIndex: w.lineIndex, wordIndex: w.wordIndex, expectedWord: w.word, heard: heardToArabic(x.heard) };
      mistakes = [...mistakes, slip].sort((a, b) => a.globalWordIndex - b.globalWordIndex);
      reciteLog.mistake({ word: index, kind: slip.kind, expected: slip.expectedWord, heard: slip.heard, err: 1, atMs: x.fromFrame * LISTENER_FRAME_MS });
    }
    if (mistakes !== this.state.mistakes) this.state = { ...this.state, mistakes };
  }

  private apply(update: AlignerUpdate): void {
    this.recording?.addVerdicts(update.verdicts);
    // A retaken word is not where the reciter moved on from: the place for "words from elsewhere"
    // stays the furthest judged word, or the rest of the repeat would look like another place.
    for (const v of update.verdicts) if (!v.redo) this.runSpans.push({ index: v.index, startFrame: v.startFrame, endFrame: v.endFrame });
    if (this.listenStartMs > 0) {
      for (const v of update.verdicts) {
        const shown = this.shownAtMs.get(v.index);
        // From the end of the word's last sound to the moment it lit up, as the reciter saw it.
        if (shown !== undefined && v.endFrame >= 0 && !v.redo) this.perf.lit.push(shown - (v.endFrame + 1) * LISTENER_FRAME_MS);
      }
    }
    if (update.verdicts.length > 0) {
      // What was heard for every judged word: the only way to see later why a word went red or green.
      reciteLog.listen("words", { cursor: update.cursor, v: update.verdicts.map((v) => `${v.index}:${v.ok ? "ok" : v.kind ?? "wrong"}:${v.err.toFixed(2)}:${v.heard}`) });
    }
    let { mistakes } = this.state;
    for (const v of update.verdicts) {
      // A slipped word recited again: right this time takes the slip back (the reciter went back on
      // their own and said it clearly, or went back with the button and it passed); wrong again keeps it.
      if (v.ok && (v.redo || this.redo.has(v.index)) && mistakes.some((m) => m.globalWordIndex === v.index)) {
        mistakes = mistakes.filter((m) => m.globalWordIndex !== v.index);
        reciteLog.listen("retaken", { word: v.index });
      }
      this.redo.delete(v.index);
      if (v.ok || mistakes.some((m) => m.globalWordIndex === v.index)) continue;
      const w = this.words[v.index];
      if (!w) continue;
      const slip: Slip = {
        kind: v.kind ?? "wrong",
        globalWordIndex: v.index,
        lineIndex: w.lineIndex,
        wordIndex: w.wordIndex,
        expectedWord: w.word,
        heard: v.kind === "skipped" ? "" : heardToArabic(v.heard),
      };
      mistakes = [...mistakes, slip].sort((a, b) => a.globalWordIndex - b.globalWordIndex);
      reciteLog.mistake({ word: v.index, kind: slip.kind, expected: slip.expectedWord, heard: slip.heard, err: Number(v.err.toFixed(2)), atMs: v.atFrame * LISTENER_FRAME_MS });
    }
    if (update.startWord !== this.state.startWord && update.startWord >= 0) {
      // Found where the reciter started: the cursor jumps there (words before it stay unrecited).
      reciteLog.cursor("start", { word: update.startWord });
      this.state = { ...this.state, startWord: update.startWord, wordCursor: Math.max(this.state.wordCursor, update.startWord), ...this.position(Math.max(this.state.wordCursor, update.startWord)) };
      this.lastAdvanceMs = Date.now();
      this.emitNow();
    }
    const cursor = Math.max(this.state.wordCursor, update.cursor);
    // The reciter went back over earlier lines on their own: the highlight follows them there.
    const positionWord = Math.min(cursor, Math.max(Math.max(0, this.state.startWord), update.position));
    if (positionWord !== this.state.positionWord && positionWord < cursor) reciteLog.cursor("back", { word: positionWord, cursor });
    if (cursor === this.state.wordCursor && mistakes === this.state.mistakes && positionWord === this.state.positionWord) return;
    const advanced = cursor !== this.state.wordCursor;
    if (advanced) {
      this.lastAdvanceMs = Date.now();
      // Audio time, not clock time: the delay measured is the listener's and the aligner's, and it
      // holds even when the audio source drifts from the clock (the simulator's file replay does).
      const audioMs = (this.samplesIn / this.source.sampleRate) * 1000;
      for (let i = this.state.wordCursor; i < cursor; i++) if (!this.shownAtMs.has(i)) this.shownAtMs.set(i, audioMs);
    }
    this.state = {
      ...this.state,
      wordCursor: cursor,
      ...this.position(cursor),
      positionWord,
      mistakes,
      stuckHint: advanced ? false : this.state.stuckHint,
    };
    // A word lighting up goes to the screen at once; only slip-only changes wait for the debounce.
    if (advanced) this.emitNow();
    else this.emitSoon();
  }

  private tick(run: number): void {
    if (run !== this.run || !this.state.isListening) return;
    const now = Date.now();
    const lowInput = now - this.lastLoudMs >= LOW_INPUT_AFTER_MS;
    // Only when the reciter is audible: silence is a pause, not being stuck.
    const quiet = now - this.lastLoudMs >= QUIET_AFTER_MS;
    const stuckHint = !this.isComplete && !quiet && now - this.lastAdvanceMs >= STUCK_HINT_MS;
    const inputLevel = this.smoothedRms;
    if (now - this.heardLoggedMs >= HEARD_LOG_EVERY_MS) {
      // The raw sounds, also when no word moved: shows what the listener made of talk or noise.
      if (this.heardSinceLog) reciteLog.listen("heard", { p: this.heardSinceLog, cursor: this.state.wordCursor, level: Number(inputLevel.toFixed(4)) });
      this.heardSinceLog = "";
      this.heardLoggedMs = now;
    }
    if (lowInput !== this.state.lowInput || stuckHint !== this.state.stuckHint || Math.abs(inputLevel - this.state.inputLevel) > 0.002) {
      this.patch({ lowInput, stuckHint, inputLevel });
      this.emitNow();
    }
  }

  private fail(run: number, e: unknown): void {
    if (run !== this.run) return;
    const message = e instanceof Error ? e.message : String(e);
    reciteLog.error("listen", { message });
    this.patch({ asrError: message });
    this.emitNow();
    void this.stopListening();
  }

  // ---- state ----

  /** State that follows the cursor: its line, the furthest word read, and where the reciter is. */
  private position(cursor: number): { lineIndex: number; wordIndex: number; readThrough: number; positionWord: number } {
    const read = { readThrough: Math.max(this.readFloor, cursor), positionWord: cursor };
    const w = this.words[cursor];
    if (w) return { lineIndex: w.lineIndex, wordIndex: w.wordIndex, ...read };
    return { lineIndex: this.lines.length, wordIndex: 0, ...read };
  }

  private patch(p: Partial<ReciteEngineState>): void {
    this.state = { ...this.state, ...p };
  }

  private emitSoon(): void {
    if (this.emitTimer) return;
    this.emitTimer = setTimeout(() => {
      this.emitTimer = null;
      this.emitNow();
    }, EMIT_DEBOUNCE_MS);
  }

  private emitNow(): void {
    if (this.emitTimer) {
      clearTimeout(this.emitTimer);
      this.emitTimer = null;
    }
    for (const l of this.listeners) l(this.state);
  }
}

/** Per-run timing: how long audio waited, the listener (filterbank and model) and the aligner took, and how late words lit up. */
interface Perf {
  chunks: number;
  wait: number[];
  listen: number[];
  align: number[];
  peek: number[];
  lit: number[];
}

function newPerf(): Perf {
  return { chunks: 0, wait: [], listen: [], align: [], peek: [], lit: [] };
}

function addPerf(p: Perf, wait: number, listen: number, align: number, peek: number): void {
  p.chunks++;
  // Kept small: a long session must not grow these without bound.
  if (p.wait.length < 3000) {
    p.wait.push(wait);
    p.listen.push(listen);
    p.align.push(align);
    p.peek.push(peek);
  }
}

function stats(xs: number[]): string {
  if (xs.length === 0) return "-";
  const s = [...xs].sort((a, b) => a - b);
  const at = (q: number) => Math.round(s[Math.min(s.length - 1, Math.floor(s.length * q))]);
  return `${at(0.5)}/${at(0.9)}/${Math.round(s[s.length - 1])}`;
}

/** Median/p90/max in ms of each measure, for the log. */
function perfSummary(p: Perf): Record<string, string | number> {
  return { chunks: p.chunks, waitMs: stats(p.wait), listenMs: stats(p.listen), alignMs: stats(p.align), peekMs: stats(p.peek), litAfterWordMs: stats(p.lit), words: p.lit.length };
}
