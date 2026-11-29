// Conversation assessment: score each answer against the turn it answers, then the conversation as a whole.
//
// A turn has a model answer plus optional variants ("I'd like a coffee" / "Can I have a coffee, please?"), and
// optional key phrases the answer must carry. The learner is scored against whichever variant they came closest to,
// so a valid paraphrase is not punished as a missing word.
//
// This file is the assessment half only. Generating the next prompt with an LLM and drawing the chat belong to the
// UI/agent layer; the spec type here is what that layer will produce.
//
// Pure: no DOM, no React, no SDK.

import type { AzureAssessment } from "../azure/parse.ts";
import type { Bilingual } from "../intonation/types.ts";
import { aggregateWeakSounds, MAX_HINTS, topSoundFixes } from "./phonemes.ts";
import { containsPhrase } from "./transcript.ts";
import { assessHeardUtterance, assessUtterance } from "./utterance.ts";
import type {
  ChatFeedback,
  ChatTurnFeedback,
  ConversationFeedback,
  ConversationSpec,
  ConversationTurnSpec,
  HeardWordStatus,
  PracticeItem,
  ProfessionalSuggestion,
  Reliability,
  SoundFeedback,
  TurnFeedback,
} from "./types.ts";

/** How much each part counts in the conversation total. Renormalised when a part is missing. */
export const CONVERSATION_WEIGHTS = { pronunciation: 0.5, content: 0.3, fluency: 0.2 } as const;

const CONFIDENCE_RANK: Record<Reliability["confidence"], number> = { low: 0, medium: 1, high: 2 };

function mean(values: readonly (number | null)[]): number | null {
  const nums = values.filter((v): v is number => v !== null && Number.isFinite(v));
  return nums.length > 0 ? nums.reduce((a, b) => a + b, 0) / nums.length : null;
}

function weightedOverall(parts: readonly { value: number | null; weight: number }[]): number | null {
  let total = 0;
  let weight = 0;
  for (const p of parts) {
    if (p.value === null || !Number.isFinite(p.value)) continue;
    total += p.value * p.weight;
    weight += p.weight;
  }
  return weight > 0 ? total / weight : null;
}

function contentOf(spec: ConversationTurnSpec, heard: string, coverage: number): { score: number; missing: string[] } {
  const keyPhrases = spec.keyPhrases ?? [];
  if (keyPhrases.length === 0) return { score: Math.round(coverage * 100), missing: [] };
  const missing = keyPhrases.filter((phrase) => !containsPhrase(heard, phrase));
  return { score: Math.round(((keyPhrases.length - missing.length) / keyPhrases.length) * 100), missing };
}

/**
 * Pick the candidate answer the learner came closest to. Coverage decides; the target wins ties so the model
 * answer stays the reference when the learner said something equally close to two variants.
 */
export function bestCandidate(
  spec: ConversationTurnSpec,
  assessment: AzureAssessment,
): { text: string; isVariant: boolean; feedback: ReturnType<typeof assessUtterance> } {
  const candidates = [{ text: spec.target, isVariant: false }, ...(spec.variants ?? []).map((text) => ({ text, isVariant: true }))];
  let best = candidates[0];
  let bestFeedback = assessUtterance(assessment, best.text);
  for (const candidate of candidates.slice(1)) {
    const feedback = assessUtterance(assessment, candidate.text);
    if (feedback.coverage > bestFeedback.coverage) {
      best = candidate;
      bestFeedback = feedback;
    }
  }
  return { ...best, feedback: bestFeedback };
}

/** Score one answer against one turn. */
export function assessTurn(spec: ConversationTurnSpec, assessment: AzureAssessment): TurnFeedback {
  const best = bestCandidate(spec, assessment);
  const { score, missing } = contentOf(spec, best.feedback.transcript, best.feedback.coverage);

  const hints: Bilingual[] = [...best.feedback.hints];
  if (missing.length > 0) {
    hints.push({
      en: `Include ${missing.map((p) => `“${p}”`).join(", ")} so the answer actually answers the question.`,
      th: `ควรมี ${missing.map((p) => `“${p}”`).join(", ")} เพื่อให้คำตอบตรงกับคำถาม`,
    });
  }
  if (spec.hint && score < 100) hints.push(spec.hint);

  return {
    id: spec.id,
    prompt: spec.prompt,
    matchedText: best.text,
    isVariant: best.isVariant,
    heard: best.feedback.transcript,
    utterance: best.feedback,
    contentScore: score,
    missingKeyPhrases: missing,
    hints: hints.slice(0, MAX_HINTS),
  };
}

function fluencyHint(turns: readonly { utterance: { fluency: number | null } }[]): Bilingual | null {
  const scores = turns.map((t) => t.utterance.fluency).filter((v): v is number => v !== null);
  if (scores.length === 0) return null;
  const average = scores.reduce((a, b) => a + b, 0) / scores.length;
  if (average >= 60 && scores.every((s) => s >= 50)) return null;
  return {
    en: "Keep the answer moving. Say one full sentence, then stop; avoid long pauses between words.",
    th: "ให้คำตอบไหลลื่นขึ้น พูดเป็นประโยคเต็มแล้วหยุด หลีกเลี่ยงการหยุดยาวระหว่างคำ",
  };
}

/**
 * Aggregate the turns into one report. `turns` may be shorter than `spec.turns` when the learner stopped early;
 * that is reported as a reason and makes the verdict unreliable, never as a silent zero.
 */
export function assessConversation(spec: ConversationSpec, turns: readonly TurnFeedback[]): ConversationFeedback {
  const pronunciation = mean(turns.map((t) => t.utterance.accuracy ?? t.utterance.overall));
  const content = mean(turns.map((t) => t.contentScore));
  const fluency = mean(turns.map((t) => t.utterance.fluency));
  const overall = weightedOverall([
    { value: pronunciation, weight: CONVERSATION_WEIGHTS.pronunciation },
    { value: content, weight: CONVERSATION_WEIGHTS.content },
    { value: fluency, weight: CONVERSATION_WEIGHTS.fluency },
  ]);

  const answered = new Set(turns.map((t) => t.id));
  const missing = spec.turns.filter((t) => !answered.has(t.id));
  const reasons: Bilingual[] = [];
  if (turns.length === 0) {
    reasons.push({
      en: "No turn was recorded, so the conversation cannot be scored.",
      th: "ยังไม่ได้อัดเสียงบทสนทนา จึงยังประเมินไม่ได้",
    });
  }
  if (missing.length > 0) {
    reasons.push({
      en: `${missing.length} of ${spec.turns.length} turns were not answered.`,
      th: `ยังไม่ได้ตอบ ${missing.length} จาก ${spec.turns.length} คำถาม`,
    });
  }
  if (turns.some((t) => !t.utterance.reliability.ok)) {
    reasons.push({
      en: "Some answers were not heard clearly enough for a full score.",
      th: "บางคำตอบได้ยินไม่ชัดพอสำหรับการให้คะแนนเต็ม",
    });
  }

  const ok =
    turns.length > 0 &&
    missing.length === 0 &&
    turns.every((t) => t.utterance.reliability.ok);
  const worst = turns.reduce<Reliability["confidence"]>(
    (min, t) => (CONFIDENCE_RANK[t.utterance.reliability.confidence] < CONFIDENCE_RANK[min] ? t.utterance.reliability.confidence : min),
    "high",
  );
  const confidence: Reliability["confidence"] = !ok ? "low" : worst;

  const weakestSounds = aggregateWeakSounds(turns.flatMap((t) => t.utterance.sounds));
  const missingPhrase = turns.flatMap((t, i) => t.missingKeyPhrases.map((phrase) => ({ turn: i + 1, phrase })))[0];
  const pace = fluencyHint(turns);
  const topFixes: Bilingual[] = [
    ...topSoundFixes(weakestSounds, 2),
    ...(missingPhrase
      ? [
          {
            en: `Turn ${missingPhrase.turn}: include “${missingPhrase.phrase}” in your answer.`,
            th: `คำถามที่ ${missingPhrase.turn}: ควรมี “${missingPhrase.phrase}” อยู่ในคำตอบ`,
          },
        ]
      : []),
    ...(pace ? [pace] : []),
    ...(content !== null && content < 60
      ? [
          {
            en: "Answer the question directly, then add one detail. A full sentence is enough.",
            th: "ตอบคำถามให้ตรงประเด็นก่อน แล้วเพิ่มรายละเอียดหนึ่งอย่าง ประโยคเต็มประโยคเดียวก็พอ",
          },
        ]
      : []),
  ].slice(0, MAX_HINTS);

  return {
    id: spec.id,
    title: spec.title,
    turns: [...turns],
    pronunciation,
    content,
    fluency,
    overall,
    reliability: { ok, confidence, reasons },
    weakestSounds,
    topFixes,
  };
}

/** Convenience for a recorded conversation: null means the learner skipped that turn. */
export function assessConversationFromAssessments(
  spec: ConversationSpec,
  assessments: readonly (AzureAssessment | null)[],
): ConversationFeedback {
  const turns = spec.turns.flatMap((turn, i) => {
    const assessment = assessments[i];
    return assessment ? [assessTurn(turn, assessment)] : [];
  });
  return assessConversation(spec, turns);
}

// ---------------------------------------------------------------------------
// Flexible answers (chat mode)
// ---------------------------------------------------------------------------

const GENERIC_WHY: Bilingual = {
  en: "It answers the question in one clear, polite sentence.",
  th: "ตอบคำถามด้วยประโยคเดียวที่ชัดและสุภาพ",
};

/**
 * The offline suggestion for a turn: the model answer, with the turn's own hint (or a generic line) as the reason.
 * It is shown as one example, never as the only correct answer.
 */
export function curatedSuggestion(spec: ConversationTurnSpec): ProfessionalSuggestion {
  return { text: spec.target, why: spec.why ?? spec.hint ?? GENERIC_WHY, source: "curated" };
}

/**
 * A practical note about the shape of the answer, not its meaning. Kept separate from `contentScore`: a two-word
 * answer can be perfectly polite, but adding one detail usually sounds more confident.
 */
function answerTipFor(words: number): Bilingual | null {
  if (words <= 0) return null;
  if (words <= 2) {
    return {
      en: "Add one detail next time — a reason, a time, or a polite ending.",
      th: "ครั้งต่อไปเพิ่มรายละเอียดหนึ่งอย่าง เช่น เหตุผล เวลา หรือคำลงท้ายสุภาพ",
    };
  }
  if (words >= 24) {
    return {
      en: "That was long for one answer. Break it into two shorter sentences.",
      th: "คำตอบยาวเกินไปสำหรับหนึ่งครั้ง ลองแบ่งเป็นสองประโยคสั้น ๆ",
    };
  }
  return null;
}

const WORD_RANK: Record<HeardWordStatus, number> = { weak: 0, unclear: 1, fair: 2, good: 3 };

/** The sound in a word that most needs practice: weak/missing first, then fair, lowest accuracy first. */
function weakestSoundOf(sounds: readonly SoundFeedback[]): SoundFeedback | null {
  const bad = sounds.filter((s) => s.status === "weak" || s.status === "missing");
  const pool = bad.length > 0 ? bad : sounds.filter((s) => s.status === "fair");
  return pool.slice().sort((a, b) => (a.accuracy ?? 101) - (b.accuracy ?? 101))[0] ?? null;
}

/**
 * The words worth practising across a chat, worst first. Deduplicated by word (keeping the worst attempt), and capped
 * so the learner gets a short list, not the whole transcript. Good words are left out.
 */
export function practiceItems(turns: readonly ChatTurnFeedback[], max = 3): PracticeItem[] {
  const best = new Map<string, PracticeItem>();
  for (const turn of turns) {
    for (const word of turn.utterance.words) {
      if (word.status === "good") continue;
      const key = word.text.toLowerCase();
      const item: PracticeItem = { turnId: turn.id, word, sound: weakestSoundOf(word.sounds) };
      const old = best.get(key);
      if (!old || (word.accuracy ?? 101) < (old.word.accuracy ?? 101)) best.set(key, item);
    }
  }
  return [...best.values()]
    .sort(
      (a, b) =>
        WORD_RANK[a.word.status] - WORD_RANK[b.word.status] ||
        (a.word.accuracy ?? 101) - (b.word.accuracy ?? 101),
    )
    .slice(0, max);
}

export interface HeardTurnOptions {
  /** Semantic content judgment (0–100), e.g. from the AI feedback route. */
  contentScore?: number | null;
  contentNote?: Bilingual | null;
  suggestion?: ProfessionalSuggestion;
}

/**
 * Score one chat answer without a reference text. The words the learner actually said are the answer; nothing is
 * marked missing or extra. Content is only reported when a judge supplied a score.
 */
export function assessHeardTurn(
  spec: ConversationTurnSpec,
  assessment: AzureAssessment,
  opts: HeardTurnOptions = {},
): ChatTurnFeedback {
  const utterance = assessHeardUtterance(assessment);
  return {
    id: spec.id,
    prompt: spec.prompt,
    heard: utterance.transcript,
    utterance,
    contentScore: opts.contentScore ?? null,
    contentNote: opts.contentNote ?? null,
    suggestion: opts.suggestion ?? curatedSuggestion(spec),
    answerTip: answerTipFor(utterance.words.length),
    hints: utterance.hints,
  };
}

/**
 * Aggregate flexible turns. Content is left out of the total when no turn was judged, and the remaining weights are
 * renormalised, so an offline conversation still gets an honest sounds-and-fluency score.
 */
export function assessChat(spec: ConversationSpec, turns: readonly ChatTurnFeedback[]): ChatFeedback {
  const pronunciation = mean(turns.map((t) => t.utterance.accuracy ?? t.utterance.overall));
  const content = mean(turns.map((t) => t.contentScore));
  const fluency = mean(turns.map((t) => t.utterance.fluency));
  const overall = weightedOverall([
    { value: pronunciation, weight: CONVERSATION_WEIGHTS.pronunciation },
    { value: content, weight: CONVERSATION_WEIGHTS.content },
    { value: fluency, weight: CONVERSATION_WEIGHTS.fluency },
  ]);

  const answered = new Set(turns.map((t) => t.id));
  const missing = spec.turns.filter((t) => !answered.has(t.id));
  const reasons: Bilingual[] = [];
  if (turns.length === 0) {
    reasons.push({
      en: "No answer was recorded, so the conversation cannot be scored.",
      th: "ยังไม่ได้อัดเสียงคำตอบ จึงยังประเมินไม่ได้",
    });
  }
  if (missing.length > 0) {
    reasons.push({
      en: `${missing.length} of ${spec.turns.length} questions were not answered.`,
      th: `ยังไม่ได้ตอบ ${missing.length} จาก ${spec.turns.length} คำถาม`,
    });
  }
  if (turns.some((t) => !t.utterance.reliability.ok)) {
    reasons.push({
      en: "Some answers were not heard clearly enough for a full score.",
      th: "บางคำตอบได้ยินไม่ชัดพอสำหรับการให้คะแนนเต็ม",
    });
  }
  if (turns.length > 0 && content === null) {
    reasons.push({
      en: "Content was not judged in this conversation, so the total covers sounds and fluency only.",
      th: "บทสนทนานี้ยังไม่ได้ประเมินเนื้อหา คะแนนรวมจึงคิดจากเสียงและความลื่นไหลเท่านั้น",
    });
  }

  const ok = turns.length > 0 && missing.length === 0 && turns.every((t) => t.utterance.reliability.ok);
  const worst = turns.reduce<Reliability["confidence"]>(
    (min, t) => (CONFIDENCE_RANK[t.utterance.reliability.confidence] < CONFIDENCE_RANK[min] ? t.utterance.reliability.confidence : min),
    "high",
  );
  const confidence: Reliability["confidence"] = !ok ? "low" : worst;

  const weakestSounds = aggregateWeakSounds(turns.flatMap((t) => t.utterance.sounds));
  const pace = fluencyHint(turns);
  const shape = turns.find((t) => t.answerTip !== null)?.answerTip ?? null;
  const topFixes: Bilingual[] = [
    ...topSoundFixes(weakestSounds, 2),
    ...(pace ? [pace] : []),
    ...(content !== null && content < 60
      ? [
          {
            en: "Answer the question first, then add one detail. A different answer is fine as long as it does the job.",
            th: "ตอบคำถามให้ตรงประเด็นก่อน แล้วเพิ่มรายละเอียดหนึ่งอย่าง คำตอบที่ต่างออกไปใช้ได้ถ้าตอบโจทย์",
          },
        ]
      : []),
    ...(shape ? [shape] : []),
  ].slice(0, MAX_HINTS);

  const professionalPhrases: { text: string; why: Bilingual }[] = [];
  const seenPhrases = new Set<string>();
  for (const turn of turns) {
    const key = turn.suggestion.text.toLowerCase();
    if (seenPhrases.has(key)) continue;
    seenPhrases.add(key);
    professionalPhrases.push({ text: turn.suggestion.text, why: turn.suggestion.why });
  }

  return {
    id: spec.id,
    title: spec.title,
    turns: [...turns],
    pronunciation,
    content,
    fluency,
    overall,
    reliability: { ok, confidence, reasons },
    weakestSounds,
    topFixes,
    professionalPhrases,
  };
}

/** Convenience for a chat: null means the learner skipped that turn. */
export function assessChatFromAssessments(
  spec: ConversationSpec,
  assessments: readonly (AzureAssessment | null)[],
): ChatFeedback {
  const turns = spec.turns.flatMap((turn, i) => {
    const assessment = assessments[i];
    return assessment ? [assessHeardTurn(turn, assessment)] : [];
  });
  return assessChat(spec, turns);
}
