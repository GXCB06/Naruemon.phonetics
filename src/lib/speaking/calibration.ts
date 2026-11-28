// Calibration: comparing Melobi's verdicts with a teacher's, before trusting the thresholds.
//
// The bands in phonemes.ts (80 / 60), the coverage gate (0.5) and the conversation weights are first guesses. This
// module turns a folder of teacher-rated takes into the numbers needed to replace them: agreement, Cohen's kappa, and
// a precision/recall sweep over word-accuracy thresholds.
//
// Pure: no DOM, no network, no file access. The command-line harness is tools/calibrate-speaking.ts.

import type { WordStatus } from "./types.ts";

/** What a teacher wrote next to one word. */
export type TeacherWord = "clear" | "unclear" | "missing";

/** One word of one rated take, with Melobi's verdict and the teacher's. */
export interface WordRating {
  word: string;
  /** Azure's word accuracy, 0–100, or null when the word was not scored. */
  accuracy: number | null;
  predicted: WordStatus;
  teacher: TeacherWord;
}

export interface RatedTake {
  id: string;
  words: WordRating[];
}

export interface Agreement {
  /** How many labels were compared. */
  n: number;
  /** Share of labels that agree, 0..1. */
  agreement: number;
  /** Cohen's kappa: agreement above what chance alone would give, -1..1. */
  kappa: number;
}

/** Cohen's kappa for two label sequences of the same length. Perfect agreement is 1, chance is 0. */
export function cohenKappa(predicted: readonly string[], truth: readonly string[]): number {
  if (predicted.length !== truth.length) throw new Error("cohenKappa needs two lists of the same length");
  const n = predicted.length;
  if (n === 0) return 0;
  const labels = new Set([...predicted, ...truth]);
  let observed = 0;
  for (let i = 0; i < n; i++) if (predicted[i] === truth[i]) observed++;
  let expected = 0;
  for (const label of labels) {
    const p = predicted.filter((x) => x === label).length / n;
    const t = truth.filter((x) => x === label).length / n;
    expected += p * t;
  }
  const po = observed / n;
  // Every label identical in both lists: kappa is undefined; report perfect agreement.
  if (expected >= 1) return po >= 1 ? 1 : 0;
  return (po - expected) / (1 - expected);
}

/** A word counts as "clear" for the teacher and for Melobi unless it is flagged. */
export function isClear(rating: Pick<WordRating, "predicted" | "teacher">): boolean {
  return rating.teacher === "clear" && (rating.predicted === "good" || rating.predicted === "fair");
}

/** Agreement and kappa over clear-vs-not-clear, the decision the learner actually acts on. */
export function wordAgreement(takes: readonly RatedTake[]): Agreement {
  const ratings = takes.flatMap((t) => t.words);
  const predicted = ratings.map((r) => (isClear(r) ? "clear" : "flagged"));
  const truth = ratings.map((r) => (r.teacher === "clear" ? "clear" : "flagged"));
  const n = ratings.length;
  const agreement = n === 0 ? 0 : predicted.filter((p, i) => p === truth[i]).length / n;
  return { n, agreement, kappa: cohenKappa(predicted, truth) };
}

export interface ThresholdPoint {
  /** A word is flagged when its accuracy is below this value. */
  threshold: number;
  truePositives: number;
  falsePositives: number;
  falseNegatives: number;
  trueNegatives: number;
  /** Of the words Melobi flagged, the share the teacher also flagged. */
  precision: number;
  /** Of the words the teacher flagged, the share Melobi caught. */
  recall: number;
  f1: number;
  accuracy: number;
}

/**
 * Sweep word-accuracy thresholds against the teacher's clear / not-clear labels. Ratings with no accuracy are skipped:
 * a threshold cannot be calibrated on a missing number.
 */
export function sweepThreshold(
  takes: readonly RatedTake[],
  thresholds: readonly number[] = [50, 55, 60, 65, 70, 75, 80, 85, 90],
): ThresholdPoint[] {
  const samples = takes
    .flatMap((t) => t.words)
    .filter((w): w is WordRating & { accuracy: number } => w.accuracy !== null && Number.isFinite(w.accuracy));

  return thresholds.map((threshold) => {
    let truePositives = 0;
    let falsePositives = 0;
    let falseNegatives = 0;
    let trueNegatives = 0;
    for (const s of samples) {
      const flagged = s.accuracy < threshold;
      const bad = s.teacher !== "clear";
      if (flagged && bad) truePositives++;
      else if (flagged) falsePositives++;
      else if (bad) falseNegatives++;
      else trueNegatives++;
    }
    const precision = truePositives + falsePositives > 0 ? truePositives / (truePositives + falsePositives) : 0;
    const recall = truePositives + falseNegatives > 0 ? truePositives / (truePositives + falseNegatives) : 0;
    const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
    const accuracy = samples.length > 0 ? (truePositives + trueNegatives) / samples.length : 0;
    return { threshold, truePositives, falsePositives, falseNegatives, trueNegatives, precision, recall, f1, accuracy };
  });
}

export interface Disagreement {
  takeId: string;
  word: string;
  accuracy: number | null;
  predicted: WordStatus;
  teacher: TeacherWord;
  /** What Melobi said, in words, for the teacher to check. */
  reason: "flagged-but-clear" | "clear-but-flagged";
}

export interface CalibrationReport {
  takes: number;
  words: number;
  agreement: Agreement;
  sweep: ThresholdPoint[];
  /** The threshold with the best F1, or null when there is nothing to sweep. */
  best: ThresholdPoint | null;
  /** Up to 20 mismatches, hardest first (lowest accuracy among misses). */
  disagreements: Disagreement[];
}

/**
 * The whole report. `best` is chosen by F1 because a missed weak word (false negative) costs the learner more than a
 * false alarm; once real data exists, revisit this if precision matters more for the product.
 */
export function calibrationReport(takes: readonly RatedTake[]): CalibrationReport {
  const words = takes.flatMap((t) => t.words);
  const sweep = sweepThreshold(takes);
  const scored = sweep.filter((s) => s.truePositives + s.falsePositives + s.falseNegatives > 0);
  const best = scored.length > 0 ? scored.reduce((a, b) => (b.f1 > a.f1 ? b : a)) : null;

  const disagreements: Disagreement[] = [];
  for (const take of takes) {
    for (const word of take.words) {
      const melobiFlagged = word.predicted !== "good" && word.predicted !== "fair";
      const teacherFlagged = word.teacher !== "clear";
      if (melobiFlagged === teacherFlagged) continue;
      disagreements.push({
        takeId: take.id,
        word: word.word,
        accuracy: word.accuracy,
        predicted: word.predicted,
        teacher: word.teacher,
        reason: melobiFlagged ? "flagged-but-clear" : "clear-but-flagged",
      });
    }
  }
  disagreements.sort((a, b) => (a.accuracy ?? 101) - (b.accuracy ?? 101));

  return {
    takes: takes.length,
    words: words.length,
    agreement: wordAgreement(takes),
    sweep,
    best,
    disagreements: disagreements.slice(0, 20),
  };
}
