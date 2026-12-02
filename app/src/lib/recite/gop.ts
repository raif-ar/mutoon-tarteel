/**
 * How likely the expected word still is in the listener's raw scores ("goodness of pronunciation").
 *
 * The aligner judges words from the listener's single best guess per frame. On a phone mic that
 * guess is often a near miss while the right word still scores well. Before a word goes red, the
 * engine asks this: force the word's sounds through the frames around it (CTC-style Viterbi, with
 * free frames before and after) and compare with the best sound of each frame. A small penalty per
 * sound means the reciter most likely said the word and the guess was wrong.
 *
 * Pure: frames in, number out. Symbols are skeleton symbols (see phonemeAlign `skeleton`).
 */

/** Token ids (1-based, 0 = blank) whose skeleton symbol is `s`, and the ids that count as nothing. */
export interface GopVocab {
  idsOf(symbol: string): number[];
  /** Blank plus tokens the skeleton drops (tajweed marks): any of them may fill a frame. */
  nothing: number[];
}

export function makeGopVocab(tokenSymbols: string[], foldSymbol: (s: string) => string): GopVocab {
  const by = new Map<string, number[]>();
  const nothing = [0];
  tokenSymbols.forEach((t, i) => {
    const id = i + 1;
    if (!t) { nothing.push(id); return; }
    const f = foldSymbol(t);
    if (!f) { nothing.push(id); return; }
    const list = by.get(f) ?? [];
    list.push(id);
    by.set(f, list);
  });
  return { idsOf: (s) => by.get(s) ?? [], nothing };
}

const NEG = -1e9;

/**
 * Average penalty per sound (nats, >= 0) of saying `symbols` somewhere in `frames` (each a row of
 * log-probabilities), relative to the best sound of every frame. Infinity when it cannot fit.
 */
export function wordPenalty(frames: Float32Array[], symbols: string[], vocab: GopVocab): number {
  const L = symbols.length;
  const T = frames.length;
  if (L === 0) return 0;
  if (T < 1) return Infinity;
  const ids = symbols.map((s) => vocab.idsOf(s));
  if (ids.some((x) => x.length === 0)) return Infinity;
  // Per frame: best of all tokens, best "nothing", best of each label.
  const best = new Float64Array(T);
  const none = new Float64Array(T);
  const lab = Array.from({ length: L }, () => new Float64Array(T));
  for (let t = 0; t < T; t++) {
    const row = frames[t];
    let mx = NEG;
    for (let v = 0; v < row.length; v++) if (row[v] > mx) mx = row[v];
    best[t] = mx;
    let n = NEG;
    for (const id of vocab.nothing) if (row[id] > n) n = row[id];
    none[t] = n - mx;
    for (let l = 0; l < L; l++) {
      let b = NEG;
      for (const id of ids[l]) if (row[id] > b) b = row[id];
      lab[l][t] = b - mx;
    }
  }
  // States: 0 = before the word (free), then for each label: on the label (2l+1), after it in
  // "nothing" (2l+2); the last "after" state is the free tail.
  const S = 2 * L + 1;
  let prev = new Float64Array(S).fill(NEG);
  prev[0] = 0;
  prev[1] = lab[0][0];
  for (let t = 1; t < T; t++) {
    const cur = new Float64Array(S).fill(NEG);
    cur[0] = prev[0];
    for (let l = 0; l < L; l++) {
      const on = 2 * l + 1;
      const after = on + 1;
      // Reach label l from: itself, the state before it (free head or the previous label's "nothing"),
      // or straight from the previous label (different symbols, no blank needed).
      let come = Math.max(prev[on], prev[on - 1]);
      if (l > 0) come = Math.max(come, prev[on - 2]);
      cur[on] = come + lab[l][t];
      const last = l === L - 1;
      // After the last label the tail is free; between labels, "nothing" frames cost their penalty.
      cur[after] = Math.max(prev[after], prev[on]) + (last ? 0 : none[t]);
    }
    prev = cur;
  }
  const total = Math.max(prev[S - 1], prev[S - 2]);
  return total <= NEG / 2 ? Infinity : -total / L;
}

const SHORT = new Set(["َ", "ُ", "ِ"]);

/**
 * The word as it may be said: connected (as written in the session), or stopped on (a pause drops
 * the case ending and tanween, and ta marbuta becomes ha). Reciters pause mid-line freely.
 */
export function sayings(skeleton: string): string[][] {
  const s = Array.from(skeleton);
  const out = [s];
  let stop = s.slice();
  if (stop.length > 2 && stop[stop.length - 1] === "ن" && SHORT.has(stop[stop.length - 2])) stop = stop.slice(0, -2);
  if (stop.length > 1 && SHORT.has(stop[stop.length - 1])) stop = stop.slice(0, -1);
  if (stop.length !== s.length) out.push(stop);
  if (stop.length > 1 && stop[stop.length - 1] === "ت") out.push([...stop.slice(0, -1), "ه"]);
  return out;
}

/** Smallest penalty over the ways the word may be said. */
export function bestPenalty(frames: Float32Array[], skeleton: string, vocab: GopVocab): number {
  let best = Infinity;
  for (const sy of sayings(skeleton)) best = Math.min(best, wordPenalty(frames, sy, vocab));
  return best;
}
