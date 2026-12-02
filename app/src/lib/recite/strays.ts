/**
 * Words from somewhere else in the matn, said in the middle of the recitation.
 *
 * Mutoon repeat their phrasing: a reciter who knows "عند الباء" from one line can carry on with the
 * rest of a similar line ("عند الفاضل من الحروف واجب"). The aligner absorbs those sounds as extra or
 * leaves them between the words it judged, so nothing turns red. After a run, this looks at the
 * phrases nobody claimed and asks whether one of them is clearly another place of the session.
 *
 * Kept narrow on purpose:
 * - a phrase is a stretch of unclaimed sounds between pauses, with at least as many consonants as
 *   the start-anywhere search needs (about two words); short strays are missed;
 * - the match must be as close as for start-anywhere, and every place near where the reciter was
 *   must explain it clearly worse (the start-anywhere margin): going back to repeat a line, or a
 *   word the aligner placed on the wrong sound, lands near the reciter and is never a stray.
 *
 * Pure: heard tokens and verdict frames in, strays out.
 */
import {
  consonantCount,
  heardSkeleton,
  LOCATE_MARGIN,
  LOCATE_MAX_COST,
  LOCATE_MIN_CONSONANTS,
  LOCATE_SYMBOLS,
  matchPlaces,
  type HeardPhoneme,
} from "./phonemeAlign";

/** Unclaimed sounds further apart than this (frames of 40 ms) belong to separate phrases. */
const PAUSE_FRAMES = 8;
/** Matches from this many words before the reciter's place to this many after are repeats, not strays. */
// Behind is wide: the aligner does not follow a reciter who goes back over committed words, so a
// repeat of earlier lines is left unclaimed. About six lines back still counts as going back.
const BEHIND = 48;
const AHEAD = 8;

export interface Stray {
  /** Session word index the phrase matches (where that phrase starts). */
  word: number;
  /** Last word judged before the phrase: where the reciter was. -1 before any. */
  afterWord: number;
  fromFrame: number;
  toFrame: number;
  /** Skeleton symbols heard. */
  heard: string;
}

export interface JudgedSpan {
  index: number;
  startFrame: number;
  endFrame: number;
}

export function findStrays(tokens: HeardPhoneme[], judged: JudgedSpan[], skels: string[]): Stray[] {
  const spans = judged.filter((v) => v.startFrame >= 0).sort((a, b) => a.startFrame - b.startFrame);
  const claimed = (f: number) => spans.some((v) => f >= v.startFrame && f <= v.endFrame);
  // Where the reciter was: the word judged last before frame f (after a rewind, the rewound place).
  const placeAt = (f: number) => {
    let w = -1;
    let at = -1;
    for (const v of spans) if (v.endFrame < f && v.endFrame >= at) { at = v.endFrame; w = v.index; }
    return w;
  };
  // Phrases of unclaimed sounds.
  const phrases: HeardPhoneme[][] = [];
  let cur: HeardPhoneme[] = [];
  let curSymbols = 0;
  for (const t of tokens) {
    const free = !claimed(t.start);
    const prev = cur[cur.length - 1];
    // Long stretches are looked at in pieces of about two words, as start-anywhere does: a long run of
    // unclaimed sound (the reciter lost, other speech) stays cheap to check at stop.
    if (!free || (prev && t.start - prev.end > PAUSE_FRAMES) || curSymbols >= LOCATE_SYMBOLS) {
      if (cur.length) phrases.push(cur);
      cur = [];
      curSymbols = 0;
    }
    if (free) { cur.push(t); curSymbols += t.p.length; }
  }
  if (cur.length) phrases.push(cur);

  const out: Stray[] = [];
  for (const ph of phrases) {
    const h = heardSkeleton(ph);
    if (consonantCount(h) < LOCATE_MIN_CONSONANTS) continue;
    const m = h.length;
    const places = matchPlaces(h, skels);
    let word = -1;
    let cost = Infinity;
    for (const [w, c] of places) if (c < cost) { cost = c; word = w; }
    if (word < 0 || cost / m > LOCATE_MAX_COST) continue;
    const afterWord = placeAt(ph[0].start);
    if (afterWord < 0) continue; // nothing judged yet: no place to stray from
    const near = (w: number) => w >= afterWord - BEHIND && w <= afterWord + AHEAD;
    // Clearly not where the reciter was: every place near them explains the phrase much worse.
    // (Which far place it was may stay open: mutoon repeat phrases, and it does not matter here.)
    let nearBest = Infinity;
    for (const [w, c] of places) if (near(w) && c < nearBest) nearBest = c;
    if (near(word) || nearBest - cost < LOCATE_MARGIN * m) continue;
    out.push({ word, afterWord, fromFrame: ph[0].start, toFrame: ph[ph.length - 1].end, heard: h.join("") });
  }
  return out;
}
