// Words, alignment and fluency — the text side of speaking assessment.
//
// Pure: no DOM, no React, no SDK. Used by utterance.ts (expected vs heard), passage.ts (coverage across a read)
// and conversation.ts (did the answer contain the key phrases?).
//
// Alignment is a plain Levenshtein edit distance with deterministic tie-breaking: match first, then substitute,
// then missing, then extra. That order matters for the UI: "I need a pen" heard as "I need a pan" should read as
// one substituted word, not one missing plus one extra.

import type { FluencyReport } from "./types.ts";

/** A gap at least this long counts as a pause. */
export const PAUSE_MIN_SEC = 0.3;

/** Filled pauses we can recognise from a transcript. "like" is deliberately absent: it is too often a real word. */
export const FILLERS: readonly string[] = ["um", "uh", "erm", "er", "ah", "hmm", "mmm"];

export interface WordToken {
  /** The word as written, without surrounding punctuation. */
  text: string;
  /** Lower-case letters and digits only, used for matching. */
  key: string;
}

/** Lower-case, drop apostrophes and every non-alphanumeric character: "Isn't," → "isnt". */
export function keyOf(text: string): string {
  return text
    .normalize("NFC")
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/[^a-z0-9]/g, "");
}

/** Split text into words, keeping a display form and a match key. Punctuation-only tokens are dropped. */
export function words(text: string): WordToken[] {
  return text
    .trim()
    .split(/\s+/)
    .map((raw) => raw.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""))
    .filter((text) => text.length > 0)
    .map((text) => ({ text, key: keyOf(text) }))
    .filter((token) => token.key.length > 0);
}

export type AlignKind = "match" | "substitute" | "missing" | "extra";

export interface WordAlign {
  kind: AlignKind;
  /** Index into the expected words, or null for an extra word. */
  expectedIndex: number | null;
  /** Index into the heard words, or null for a missing word. */
  heardIndex: number | null;
}

/**
 * Align expected words to heard words. `missing` means an expected word was not heard; `extra` means the
 * speaker said a word that is not in the expected text. Both inputs are compared by `keyOf`, so punctuation and
 * capitalisation never create a false error.
 */
export function alignWords(expected: readonly string[], heard: readonly string[]): WordAlign[] {
  const a = expected.map(keyOf);
  const b = heard.map(keyOf);
  const n = a.length;
  const m = b.length;

  // cost[i][j] = edits needed to turn a[i..] into b[j..]
  const cost: number[][] = Array.from({ length: n + 1 }, () => Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) cost[i][m] = n - i;
  for (let j = m - 1; j >= 0; j--) cost[n][j] = m - j;
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      cost[i][j] =
        a[i] === b[j] ? cost[i + 1][j + 1] : 1 + Math.min(cost[i + 1][j + 1], cost[i + 1][j], cost[i][j + 1]);
    }
  }

  const out: WordAlign[] = [];
  let i = 0;
  let j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && a[i] === b[j] && cost[i][j] === cost[i + 1][j + 1]) {
      out.push({ kind: "match", expectedIndex: i, heardIndex: j });
      i++;
      j++;
    } else if (i < n && j < m && cost[i][j] === 1 + cost[i + 1][j + 1]) {
      out.push({ kind: "substitute", expectedIndex: i, heardIndex: j });
      i++;
      j++;
    } else if (i < n && cost[i][j] === 1 + cost[i + 1][j]) {
      out.push({ kind: "missing", expectedIndex: i, heardIndex: null });
      i++;
    } else {
      out.push({ kind: "extra", expectedIndex: null, heardIndex: j });
      j++;
    }
  }
  return out;
}

/**
 * How much of the expected text was heard: a match counts 1, a substitution ½ (the learner said *a* word there),
 * a missing word 0. Always 0..1.
 */
export function coverageOf(aligned: readonly WordAlign[], expectedCount: number): number {
  if (expectedCount <= 0) return 0;
  let heard = 0;
  for (const a of aligned) {
    if (a.kind === "match") heard += 1;
    else if (a.kind === "substitute") heard += 0.5;
  }
  return Math.max(0, Math.min(1, heard / expectedCount));
}

/** Words with timings, the input for fluency. */
export interface TimedWord {
  text: string;
  startSec: number;
  endSec: number;
}

/**
 * Timing summary of a spoken answer. `wordsPerMinute` uses the whole span (pauses included), `articulationRate`
 * uses only the time spent speaking — the two together separate "slow speaker" from "long pauses".
 */
export function fluencyFromWords(input: readonly TimedWord[]): FluencyReport {
  const ws = [...input].filter((w) => Number.isFinite(w.startSec) && Number.isFinite(w.endSec)).sort((x, y) => x.startSec - y.startSec);
  if (ws.length === 0) {
    return {
      words: 0,
      durationSec: 0,
      speechSec: 0,
      wordsPerMinute: 0,
      articulationRate: 0,
      pauses: 0,
      longestPauseSec: 0,
      fillers: 0,
      repetitions: 0,
    };
  }

  const start = ws[0].startSec;
  const end = Math.max(...ws.map((w) => w.endSec));
  const durationSec = Math.max(0, end - start);
  const speechSec = ws.reduce((sum, w) => sum + Math.max(0, w.endSec - w.startSec), 0);

  let pauses = 0;
  let longestPauseSec = 0;
  for (let i = 1; i < ws.length; i++) {
    const gap = ws[i].startSec - ws[i - 1].endSec;
    longestPauseSec = Math.max(longestPauseSec, gap);
    if (gap >= PAUSE_MIN_SEC) pauses++;
  }

  let fillers = 0;
  let repetitions = 0;
  ws.forEach((w, i) => {
    const key = keyOf(w.text);
    if (FILLERS.includes(key)) fillers++;
    if (i > 0 && key !== "" && key === keyOf(ws[i - 1].text)) repetitions++;
  });

  return {
    words: ws.length,
    durationSec,
    speechSec,
    wordsPerMinute: durationSec > 0 ? (ws.length / durationSec) * 60 : 0,
    articulationRate: speechSec > 0 ? (ws.length / speechSec) * 60 : 0,
    pauses,
    longestPauseSec: Math.max(0, longestPauseSec),
    fillers,
    repetitions,
  };
}

/** Join words for display, keeping the order they were said. */
export function transcriptOf(input: readonly { text: string }[]): string {
  return input.map((w) => w.text).join(" ").trim();
}

/** True when `phrase` appears as a contiguous run of words in `heard` (both are plain text). */
export function containsPhrase(heard: string, phrase: string): boolean {
  const h = words(heard).map((w) => w.key);
  const p = words(phrase).map((w) => w.key);
  if (p.length === 0) return true;
  for (let i = 0; i + p.length <= h.length; i++) {
    if (p.every((key, k) => h[i + k] === key)) return true;
  }
  return false;
}
