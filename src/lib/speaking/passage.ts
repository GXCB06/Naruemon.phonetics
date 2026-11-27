// A longer read: plan the passage into sentences, group them into recordable chunks, and merge the per-sentence
// reports into one verdict.
//
// Why sentences and not one blob: Azure's single-shot pronunciation assessment stops at about 30 seconds, and a
// single score over a paragraph cannot tell the learner which sentence to rehearse. The UI can record chunk by
// chunk (chunkPassage) and call mergePassage when the learner stops.
//
// Pure: no DOM, no React, no SDK.

import type { Bilingual } from "../intonation/types.ts";
import { aggregateWeakSounds, MAX_HINTS, topSoundFixes } from "./phonemes.ts";
import { words as tokenize } from "./transcript.ts";
import type {
  PassageChunk,
  PassageFeedback,
  PassagePlan,
  PassageSentence,
  PassageSentenceResult,
  Reliability,
  UtteranceFeedback,
} from "./types.ts";

/** Words that end in a full stop without ending the sentence. */
const ABBREVIATIONS = new Set([
  "mr",
  "mrs",
  "ms",
  "dr",
  "prof",
  "st",
  "mt",
  "vs",
  "etc",
  "jr",
  "sr",
  "no",
  "fig",
  "approx",
  "dept",
  "est",
  "eg",
  "ie",
  "us",
  "uk",
]);

const CLOSING_QUOTES = /["'”’]/;

function isAbbreviationDot(text: string, dotIndex: number): boolean {
  const before = text.slice(0, dotIndex);
  const match = before.match(/([A-Za-z.]+)$/);
  if (!match) return false;
  const token = match[1].toLowerCase().replace(/\./g, "");
  // A single initial ("J. K. Rowling") is not a sentence end either.
  return ABBREVIATIONS.has(token) || /^[a-z]$/.test(token);
}

/** Split a passage at sentence boundaries, keeping the punctuation and ignoring Mr./Dr./3.50/e.g. */
export function splitSentences(text: string): string[] {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean === "") return [];
  const out: string[] = [];
  let start = 0;
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    if (c !== "." && c !== "!" && c !== "?") continue;
    if (c === "." && isAbbreviationDot(clean, i)) continue;
    const next = clean[i + 1];
    if (next !== undefined && !/\s/.test(next) && !CLOSING_QUOTES.test(next)) continue;
    let end = i + 1;
    while (end < clean.length && CLOSING_QUOTES.test(clean[end])) end++;
    const piece = clean.slice(start, end).trim();
    if (piece !== "") out.push(piece);
    start = end;
    i = end - 1;
  }
  const tail = clean.slice(start).trim();
  if (tail !== "") out.push(tail);
  return out;
}

/** Sentence ids, word ranges and a total count. Deterministic: the same text always gives the same plan. */
export function planPassage(text: string): PassagePlan {
  const clean = text.replace(/\s+/g, " ").trim();
  const pieces = splitSentences(clean);
  let cursor = 0;
  const sentences: PassageSentence[] = pieces.map((sentence, i) => {
    const n = tokenize(sentence).length;
    const sentencePlan: PassageSentence = {
      id: `s${i + 1}`,
      text: sentence,
      wordStart: cursor,
      wordEnd: cursor + n,
    };
    cursor += n;
    return sentencePlan;
  });
  return { text: clean, sentences, wordCount: cursor };
}

/**
 * Group consecutive sentences into chunks of at most `maxWords` words. A single longer sentence still gets its
 * own chunk (never split inside a sentence: the reference text must match what is recorded).
 */
export function chunkPassage(plan: PassagePlan, maxWords = 30): PassageChunk[] {
  const chunks: PassageChunk[] = [];
  let current: { sentenceIds: string[]; texts: string[]; wordCount: number } | null = null;

  for (const sentence of plan.sentences) {
    const n = sentence.wordEnd - sentence.wordStart;
    if (current !== null && current.wordCount + n > maxWords) {
      chunks.push({ index: chunks.length, ...current, text: current.texts.join(" ") });
      current = null;
    }
    current ??= { sentenceIds: [], texts: [], wordCount: 0 };
    current.sentenceIds.push(sentence.id);
    current.texts.push(sentence.text);
    current.wordCount += n;
  }
  if (current !== null) chunks.push({ index: chunks.length, ...current, text: current.texts.join(" ") });

  return chunks.map((c) => ({ index: c.index, sentenceIds: c.sentenceIds, text: c.text, wordCount: c.wordCount }));
}

function weightedMean(items: readonly { value: number | null; weight: number }[]): number | null {
  let total = 0;
  let weight = 0;
  for (const item of items) {
    if (item.value === null || !Number.isFinite(item.value)) continue;
    total += item.value * item.weight;
    weight += item.weight;
  }
  return weight > 0 ? total / weight : null;
}

const CONFIDENCE_RANK: Record<Reliability["confidence"], number> = { low: 0, medium: 1, high: 2 };

/**
 * Merge the reports of the sentences the learner attempted. Missing sentences lower coverage and switch the
 * verdict to "not reliable" — a half-read passage must not look like a complete one.
 */
export function mergePassage(
  plan: PassagePlan,
  parts: readonly { sentenceId: string; feedback: UtteranceFeedback }[],
): PassageFeedback {
  const byId = new Map(parts.map((p) => [p.sentenceId, p.feedback]));
  const sentences: PassageSentenceResult[] = plan.sentences.map((sentence) => ({
    sentence,
    feedback: byId.get(sentence.id) ?? null,
  }));
  const attempted = sentences.filter((s): s is PassageSentenceResult & { feedback: UtteranceFeedback } => s.feedback !== null);

  const weightOf = (s: PassageSentence) => Math.max(1, s.wordEnd - s.wordStart);
  const totalWeight = plan.sentences.reduce((sum, s) => sum + weightOf(s), 0);

  const accuracy = weightedMean(attempted.map((s) => ({ value: s.feedback.accuracy, weight: weightOf(s.sentence) })));
  const fluency = weightedMean(attempted.map((s) => ({ value: s.feedback.fluency, weight: weightOf(s.sentence) })));
  const prosody = weightedMean(attempted.map((s) => ({ value: s.feedback.prosody, weight: weightOf(s.sentence) })));
  const overall = weightedMean(
    attempted.map((s) => ({ value: s.feedback.overall ?? s.feedback.accuracy, weight: weightOf(s.sentence) })),
  );

  const heardWords = attempted.reduce((sum, s) => sum + s.feedback.coverage * weightOf(s.sentence), 0);
  const coverage = totalWeight > 0 ? Math.max(0, Math.min(1, heardWords / totalWeight)) : 0;

  const missing = sentences.filter((s) => s.feedback === null);
  const reasons: Bilingual[] = [];
  if (attempted.length === 0) {
    reasons.push({
      en: "No sentence was recorded, so there is nothing to score.",
      th: "ยังไม่ได้อัดเสียงประโยคใดเลย จึงยังไม่มีอะไรให้ประเมิน",
    });
  }
  if (missing.length > 0) {
    reasons.push({
      en: `${missing.length} of ${plan.sentences.length} sentences were not attempted.`,
      th: `ยังได้ลอง ${missing.length} จาก ${plan.sentences.length} ประโยค`,
    });
  }
  if (attempted.some((s) => !s.feedback.reliability.ok)) {
    reasons.push({
      en: "Some sentences were not heard clearly enough for a full score.",
      th: "บางประโยคได้ยินไม่ชัดพอสำหรับการให้คะแนนเต็ม",
    });
  }

  const ok = attempted.length > 0 && missing.length === 0 && attempted.every((s) => s.feedback.reliability.ok);
  const worst = attempted.reduce<Reliability["confidence"]>(
    (min, s) => (CONFIDENCE_RANK[s.feedback.reliability.confidence] < CONFIDENCE_RANK[min] ? s.feedback.reliability.confidence : min),
    "high",
  );
  const confidence: Reliability["confidence"] = !ok ? "low" : worst;

  const sounds = attempted.flatMap((s) => s.feedback.sounds);
  const weakestSounds = aggregateWeakSounds(sounds);

  const hints = [
    ...topSoundFixes(weakestSounds, 2),
    ...(missing.length > 0
      ? [
          {
            en: `Finish the whole passage: ${missing.map((s) => `“${s.sentence.text}”`).join(" ")}`,
            th: `อ่านให้จบทั้งเรื่อง: ${missing.map((s) => `“${s.sentence.text}”`).join(" ")}`,
          },
        ]
      : []),
    ...(fluency !== null && fluency < 60
      ? [
          {
            en: "The passage was choppy. Read it again in one flow, pausing only at the punctuation.",
            th: "การอ่านยังสะดุด ลองอ่านใหม่ให้ต่อเนื่อง หยุดเฉพาะตรงเครื่องหมายวรรคตอน",
          },
        ]
      : []),
  ].slice(0, MAX_HINTS);

  return {
    plan,
    sentences,
    accuracy,
    fluency,
    prosody,
    overall,
    coverage,
    reliability: { ok, confidence, reasons },
    weakestSounds,
    hints,
  };
}
