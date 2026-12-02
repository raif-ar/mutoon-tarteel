/**
 * Streaming phoneme listener: filterbank, then the streaming Zipformer one
 * window at a time, then a greedy CTC decode into phoneme tokens.
 *
 * Ported from @tilawa/core 1.0.0-rc.1 (dist/runtime/listener.js), MIT License,
 * Copyright (c) 2026 yazinsai. Trimmed to what Recite needs (16 kHz input, no
 * posteriors) and typed; the decode itself is unchanged. The model weights
 * ("spliced-clean", CC BY 4.0) are fetched by scripts/fetch-listener-model.mjs.
 */
import { Fbank } from "./fbank";

export interface StateSpec {
  name: string;
  shape: number[];
  dtype: "float32" | "int64";
}

export interface ListenerManifest {
  /** Token `i + 1` is `tokens[i]`; 0 is the CTC blank. */
  tokens: string;
  /**
   * Model tokens renamed to the phoneme symbols the aligner uses ("" = treated as blank). Tilawa v2
   * writes vowels as a/i/u and long ones as A/I/U, has a word-boundary token and a foreign-sound token.
   */
  map?: Record<string, string>;
  sampleRate: number;
  /** Duration of one output frame. */
  frameMs: number;
  mels: number;
  padValue: number;
  /** Filterbank frames per model call, and frames to advance by. */
  window: number;
  shift: number;
  states: StateSpec[];
}

export interface Tensor {
  type: "float32" | "int64";
  data: Float32Array | BigInt64Array;
  dims: readonly number[];
}

/** One ONNX session, whatever the runtime (onnxruntime-react-native in the app, onnxruntime-node in the gate). */
export interface InferenceBackend {
  run(feeds: Record<string, Tensor>): Promise<Record<string, Tensor>>;
  release(): Promise<void>;
  /**
   * True when the backend keeps the model's recurrent state itself (the native
   * module does, to avoid moving ~1.8 MB across the bridge per step). The
   * listener then feeds only `x` and reads only `log_probs`.
   */
  readonly holdsState?: boolean;
  /** Zero the backend-held state. Required when `holdsState`. */
  reset?(): Promise<void>;
  /** Like `run`, but the backend-held state is left as it was (only for `holdsState` backends). */
  peek?(feeds: Record<string, Tensor>): Promise<Record<string, Tensor>>;
}

/** One decoded phoneme. `start`/`end` are output frames (inclusive) of its CTC spike run. */
export interface DecodedPhoneme {
  p: string;
  start: number;
  end: number;
  conf: number;
}

export interface Listener {
  /** 16 kHz float samples in [-1, 1]. Returns the phonemes that became final. */
  push(samples: Float32Array): Promise<DecodedPhoneme[]>;
  /** Pads and drains the stream: the rest of the phonemes. */
  end(): Promise<DecodedPhoneme[]>;
  /**
   * The phonemes in the audio not yet decoded (less than one model step), decoded from a
   * padded window without moving the stream on. Tentative: the real step may decode them
   * differently. Empty when the backend cannot run a step without committing it.
   */
  peek(): Promise<DecodedPhoneme[]>;
  /** Output frames decoded so far (the listener clock; one frame is `frameMs`). */
  readonly frames: number;
  /** Log-probability rows of decoded frames [from, to] (inclusive; the last LP_KEEP frames are kept). */
  logProbs(from: number, to: number): Float32Array[];
  /** The model's tokens as the aligner's symbols ("" = folded into the blank); index i is token id i + 1. */
  readonly symbols: string[];
}

const round4 = (x: number): number => Math.round(x * 1e4) / 1e4;

function freshStates(m: ListenerManifest): Record<string, Tensor> {
  const out: Record<string, Tensor> = {};
  for (const s of m.states) {
    const n = s.shape.reduce((a, b) => a * b, 1);
    out[s.name] = {
      type: s.dtype,
      data: s.dtype === "int64" ? new BigInt64Array(n) : new Float32Array(n),
      dims: s.shape,
    };
  }
  return out;
}

/** `keepFrames`: how many recent frames of log-probabilities to keep for `logProbs` (default 1500, 60 s). */
export function createListener(m: ListenerManifest, backend: InferenceBackend, options: { keepFrames?: number } = {}): Listener {
  const fbank = new Fbank();
  const vocab = m.tokens.length + 1;
  // Symbol of each token id; "" (and the blank, 0) emits nothing.
  const sym = ["", ...Array.from(m.tokens, (t) => (m.map && t in m.map ? m.map[t] : t))];
  /** Best token of output frame `t` of `lp`, with tokens that emit nothing folded into the blank. */
  const best = (lp: Float32Array, t: number): { id: number; p: number } => {
    let id = 0;
    let top = -Infinity;
    const base = t * vocab;
    for (let v = 0; v < vocab; v++) {
      const lpv = lp[base + v];
      if (lpv > top) { top = lpv; id = v; }
    }
    return { id: sym[id] === "" ? 0 : id, p: round4(Math.exp(top)) };
  };
  let states = backend.holdsState ? {} : freshStates(m);
  let feats: Float32Array[] = [];
  let consumed = 0;
  let fbankFrames = 0;
  let outFrames = 0;
  let prev = 0;
  let open: DecodedPhoneme | null = null;
  /** The run at the end of the previous window was emitted; its continuation is the same phoneme. */
  let carried = false;
  let done: DecodedPhoneme[] = [];
  /** Log-probabilities of recent decoded frames, by frame number, for checking a word before it goes red. */
  const lpRows = new Map<number, Float32Array>();
  const LP_KEEP = options.keepFrames ?? 1500;

  async function step(window: Float32Array[], keep: number): Promise<void> {
    const x = new Float32Array(m.window * m.mels);
    window.forEach((f, i) => x.set(f, i * m.mels));
    const out = await backend.run({ x: { type: "float32", data: x, dims: [1, m.window, m.mels] }, ...states });
    if (!backend.holdsState) {
      const next: Record<string, Tensor> = {};
      for (const s of m.states) next[s.name] = out[`new_${s.name}`];
      states = next;
    }
    const lp = out.log_probs.data as Float32Array;
    const n = Math.min(keep, lp.length / vocab);
    for (let t = 0; t < n; t++) {
      // Greedy: the best token of the frame.
      const { id, p } = best(lp, t);
      const frame = outFrames + t;
      if (id !== 0 && id === prev && open) {
        open.end = frame;
        open.conf = Math.max(open.conf, p);
      } else if (!(id !== 0 && id === prev && carried)) {
        if (open) done.push(open);
        open = id !== 0 ? { p: sym[id], start: frame, end: frame, conf: p } : null;
        carried = false;
      }
      if (id !== prev) carried = false;
      prev = id;
    }
    for (let t = 0; t < n; t++) lpRows.set(outFrames + t, lp.slice(t * vocab, (t + 1) * vocab));
    for (const f of lpRows.keys()) { if (f >= outFrames + n - LP_KEEP) break; lpRows.delete(f); }
    outFrames += n;
    // A run still open at the window's end goes out with it: continuing it in the next window can't change the token.
    if (open) {
      done.push(open);
      open = null;
      carried = true;
    }
  }

  function flush(): DecodedPhoneme[] {
    const out = done;
    done = [];
    return out;
  }

  const outputsFor = (frames: number): number => Math.floor((Math.floor((frames - 7) / 2) + 1) / 2);

  async function drain(): Promise<void> {
    while (feats.length - consumed >= m.window) {
      await step(feats.slice(consumed, consumed + m.window), Infinity);
      consumed += m.shift;
    }
    if (consumed > 4 * m.window) {
      feats = feats.slice(consumed);
      consumed = 0;
    }
  }

  /** A look-ahead is only worth a model run when it covers at least this many output frames (80 ms). */
  const MIN_PEEK_OUTPUTS = 2;

  async function peek(): Promise<DecodedPhoneme[]> {
    const real = feats.length - consumed;
    // One output frame per 4 filterbank frames of the 32 the step advances by.
    const n = Math.min(m.shift / 4, Math.floor(real / 4));
    if (n < MIN_PEEK_OUTPUTS) return [];
    if (backend.holdsState && !backend.peek) return [];
    const x = new Float32Array(m.window * m.mels).fill(m.padValue);
    for (let i = 0; i < real; i++) x.set(feats[consumed + i], i * m.mels);
    const feeds = { x: { type: "float32" as const, data: x, dims: [1, m.window, m.mels] }, ...states };
    const out = backend.holdsState ? await backend.peek!(feeds) : await backend.run(feeds);
    const lp = out.log_probs.data as Float32Array;
    // Same greedy decode as `step`, on copies of its state.
    const tokens: DecodedPhoneme[] = [];
    let pPrev = prev;
    let pCarried = carried;
    let pOpen: DecodedPhoneme | null = open ? { ...open } : null;
    for (let t = 0; t < n; t++) {
      const { id, p } = best(lp, t);
      const frame = outFrames + t;
      if (id !== 0 && id === pPrev && pOpen) {
        pOpen.end = frame;
        pOpen.conf = Math.max(pOpen.conf, p);
      } else if (!(id !== 0 && id === pPrev && pCarried)) {
        if (pOpen) tokens.push(pOpen);
        pOpen = id !== 0 ? { p: sym[id], start: frame, end: frame, conf: p } : null;
        pCarried = false;
      }
      if (id !== pPrev) pCarried = false;
      pPrev = id;
    }
    if (pOpen) tokens.push(pOpen);
    return tokens;
  }

  return {
    get frames() {
      return outFrames;
    },
    symbols: sym.slice(1),
    logProbs(from, to) {
      const out: Float32Array[] = [];
      for (let f = Math.max(0, from); f <= to; f++) { const r = lpRows.get(f); if (r) out.push(r); }
      return out;
    },
    peek,
    async push(samples) {
      const f = fbank.push(samples);
      fbankFrames += f.length;
      for (const frame of f) feats.push(frame);
      await drain();
      return flush();
    },
    async end() {
      const total = outputsFor(fbankFrames);
      const pad = new Float32Array(m.mels).fill(m.padValue);
      while (outFrames < total) {
        while (feats.length - consumed < m.window) feats.push(pad);
        await step(feats.slice(consumed, consumed + m.window), total - outFrames);
        consumed += m.shift;
      }
      if (open) {
        done.push(open);
        open = null;
      }
      return flush();
    },
  };
}
