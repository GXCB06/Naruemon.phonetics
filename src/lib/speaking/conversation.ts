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
import { assessUtterance } from "./utterance.ts";
import type {
  ConversationFeedback,
  ConversationSpec,
  ConversationTurnSpec,
  Reliability,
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

function fluencyHint(turns: readonly TurnFeedback[]): Bilingual | null {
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
