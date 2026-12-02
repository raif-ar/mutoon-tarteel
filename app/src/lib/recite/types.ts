/** Shared types of the on-device Recite engine. */

export type SlipKind = "wrong" | "skipped";

/** One word the reciter got wrong or left out. */
export interface Slip {
  kind: SlipKind;
  /** Index into the session's word list (not the matn). */
  globalWordIndex: number;
  /** Index into the session's lines. */
  lineIndex: number;
  /** Index of the word within its line. */
  wordIndex: number;
  expectedWord: string;
  /** Readable approximation of what was heard instead ("" when nothing was). */
  heard: string;
}

export interface ReciteEngineState {
  /** Words completed so far (0 … totalWords). */
  wordCursor: number;
  totalWords: number;
  /** Session line that holds the current word (lines.length when done). */
  lineIndex: number;
  wordIndex: number;
  mistakes: Slip[];
  isListening: boolean;
  /** The listener model is being loaded (first start only). */
  isPreparing: boolean;
  /** Last listening error, if any. */
  asrError: string | null;
  /** Listening for a while with no progress: the UI may offer to go back two lines. */
  stuckHint: boolean;
  /** Smoothed mic level 0..1 (RMS) while listening. */
  inputLevel: number;
  /** The mic has been very quiet for a long stretch (15 s): a pause to think is not that. */
  lowInput: boolean;
  /**
   * Session word the reciter started at. 0 for a session that starts at its first word; with
   * `startAnywhere`, -1 until the engine has found where the reciter is. Words before it were not
   * recited: "recited" means startWord <= i < wordCursor.
   */
  startWord: number;
  /**
   * Furthest word recited this session (>= wordCursor). After going back with the button
   * (rewindAndRetry) `wordCursor` moves back and the words wordCursor <= i < readThrough were read
   * before: they stay shown as read, and their slips stay (reciting a word again never clears a slip).
   */
  readThrough: number;
  /**
   * The word the reciter is on now: where the highlight belongs. Equal to `wordCursor`, except when
   * the reciter went back over earlier lines on their own (no button): then it is the earlier word
   * they have reached again, while `wordCursor` stays at the furthest word.
   */
  positionWord: number;
  /**
   * Words that are lit but not judged yet and would be called wrong if judged now (session word
   * indexes, below wordCursor). Draw them red at once: a wrong word otherwise shows as recited
   * for a second or two before its verdict. Not slips: do not count, announce or store them. About
   * a second later the word either appears in `mistakes` or simply leaves this list.
   */
  earlyWrong: number[];
}
