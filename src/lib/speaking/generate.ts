// Conversation generation: the prompt, the answer shape, and the validation that keeps a model's answer safe to use.
//
// The route (src/app/api/conversation/route.ts) calls the shared AI layer with CONVERSATION_SCHEMA, then hands the text
// to parseGeneratedSpec. Nothing from the model is trusted directly: turn count, string lengths, and key phrases are all
// checked here. A key phrase that does not appear in the target and every variant is dropped, because scoring it would
// punish a learner for giving a perfectly good alternative answer.
//
// Pure: no network, no DOM. The curated scenarios in scenarios.ts are the offline fallback.

import type { Bilingual } from "../intonation/types.ts";
import { containsPhrase, words as tokenize } from "./transcript.ts";
import type { ConversationSpec, ConversationTurnSpec } from "./types.ts";

export const GENERATE_LIMITS = {
  topicChars: 120,
  minTurns: 3,
  maxTurns: 8,
  defaultTurns: 5,
  promptChars: 180,
  targetChars: 140,
  targetWords: 24,
  variants: 3,
  keyPhrases: 2,
  phraseWords: 6,
} as const;

export type ConversationLevel = "a2" | "b1";

export interface GenerateRequest {
  topic: string;
  level: ConversationLevel;
  turns: number;
}

const CONTROL = /[\u0000-\u001f\u007f]/;

/** Validate a POST body for /api/conversation. */
export function parseGenerateRequest(body: unknown): { ok: true; value: GenerateRequest } | { ok: false; error: string } {
  if (!body || typeof body !== "object") return { ok: false, error: "body must be an object" };
  const b = body as Record<string, unknown>;
  if (typeof b.topic !== "string") return { ok: false, error: "bad topic" };
  const topic = b.topic.replace(/\s+/g, " ").trim();
  if (topic.length < 3 || topic.length > GENERATE_LIMITS.topicChars || CONTROL.test(topic)) {
    return { ok: false, error: "bad topic" };
  }
  const level = b.level === undefined ? "b1" : b.level;
  if (level !== "a2" && level !== "b1") return { ok: false, error: "bad level" };
  const rawTurns = b.turns === undefined ? GENERATE_LIMITS.defaultTurns : b.turns;
  if (typeof rawTurns !== "number" || !Number.isInteger(rawTurns)) return { ok: false, error: "bad turns" };
  if (rawTurns < GENERATE_LIMITS.minTurns || rawTurns > GENERATE_LIMITS.maxTurns) return { ok: false, error: "bad turns" };
  return { ok: true, value: { topic, level, turns: rawTurns } };
}

const LEVEL_TEXT: Record<ConversationLevel, string> = {
  a2: "CEFR A2: short, high-frequency words; answers of 5–10 words; one idea per sentence.",
  b1: "CEFR B1: everyday words; answers of 8–14 words; one reason or detail is welcome.",
};

/** The system prompt for one generated conversation. */
export function conversationSystemPrompt(req: GenerateRequest): string {
  return `You write a short English conversation for Thai learners of English, for speaking practice.
Situation: ${req.topic}
Level: ${LEVEL_TEXT[req.level]}
Number of turns: exactly ${req.turns}.

How to write it:
- Melobi (the app) says a short, natural prompt; the learner answers it. Alternate naturally, as in a real shop, office or clinic.
- Each turn has ONE model answer ("target"). Keep it speakable: no abbreviations that are hard to pronounce, no rare names.
- "variants" are other answers a learner might reasonably give. They must answer the same prompt and be equally acceptable.
- "keyPhrases" are 1–2 short phrases (1–3 words) that MUST appear word-for-word in the target AND in every variant. If a variant changes the key word (for example "card" vs "cash"), leave keyPhrases empty for that turn. Never invent a key phrase that is not in the text.
- "hint" is one short nudge in English and Thai, shown only when the learner asks for help.
- Thai text is natural and friendly. Melobi has no gender: never end with ครับ or ค่ะ/คะ.
- Keep everything appropriate for a classroom: no romance, politics, alcohol, or personal data.
- Do not include IPA, markdown, or explanations.

Return only JSON in the given schema.`;
}

/** The JSON shape the model must return. Mirrors ConversationSpec without ids. */
export const CONVERSATION_SCHEMA = {
  type: "object",
  properties: {
    title: {
      type: "object",
      properties: { en: { type: "string" }, th: { type: "string" } },
      required: ["en", "th"],
      additionalProperties: false,
    },
    turns: {
      type: "array",
      minItems: GENERATE_LIMITS.minTurns,
      maxItems: GENERATE_LIMITS.maxTurns,
      items: {
        type: "object",
        properties: {
          prompt: {
            type: "object",
            properties: { en: { type: "string" }, th: { type: "string" } },
            required: ["en", "th"],
            additionalProperties: false,
          },
          target: { type: "string" },
          variants: { type: "array", items: { type: "string" }, maxItems: GENERATE_LIMITS.variants },
          keyPhrases: { type: "array", items: { type: "string" }, maxItems: GENERATE_LIMITS.keyPhrases },
          hint: {
            type: "object",
            properties: { en: { type: "string" }, th: { type: "string" } },
            required: ["en", "th"],
            additionalProperties: false,
          },
        },
        required: ["prompt", "target"],
        additionalProperties: false,
      },
    },
  },
  required: ["title", "turns"],
  additionalProperties: false,
} as const;

function clean(value: unknown, maxChars: number): string | null {
  if (typeof value !== "string") return null;
  const text = value.replace(/\s+/g, " ").trim();
  if (!text || text.length > maxChars || CONTROL.test(text)) return null;
  return text;
}

function bilingual(value: unknown, maxChars: number): Bilingual | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  const en = clean(v.en, maxChars);
  const th = clean(v.th, maxChars);
  return en && th ? { en, th } : null;
}

function neutralThai(th: string): string {
  return th
    .replace(/\s*(ครับ|ค่ะ|คะ)(?=[\s.!?,]|$)/g, "")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

/** A stable id from the topic: "ordering at a café" → "gen-ordering-at-a-cafe". */
export function specId(topic: string): string {
  const slug = topic
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return `gen-${slug || "conversation"}`;
}

/**
 * Parse and validate a model answer. Returns null rather than a half-valid spec: a conversation with a missing prompt or
 * an impossible key phrase is worse than asking again.
 */
export function parseGeneratedSpec(text: string, id: string): ConversationSpec | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!raw || typeof raw !== "object") return null;
  const v = raw as Record<string, unknown>;
  const title = bilingual(v.title, 80);
  if (!title || !Array.isArray(v.turns)) return null;
  if (v.turns.length < GENERATE_LIMITS.minTurns || v.turns.length > GENERATE_LIMITS.maxTurns) return null;

  const turns: ConversationTurnSpec[] = [];
  for (const [index, item] of v.turns.entries()) {
    if (!item || typeof item !== "object") return null;
    const t = item as Record<string, unknown>;
    const prompt = bilingual(t.prompt, GENERATE_LIMITS.promptChars);
    const target = clean(t.target, GENERATE_LIMITS.targetChars);
    if (!prompt || !target) return null;
    if (tokenize(target).length < 1 || tokenize(target).length > GENERATE_LIMITS.targetWords) return null;

    const variants: string[] = [];
    if (t.variants !== undefined) {
      if (!Array.isArray(t.variants) || t.variants.length > GENERATE_LIMITS.variants) return null;
      for (const candidate of t.variants) {
        const textValue = clean(candidate, GENERATE_LIMITS.targetChars);
        if (!textValue) continue;
        if (textValue.toLowerCase() !== target.toLowerCase() && !variants.includes(textValue)) variants.push(textValue);
      }
    }

    // A key phrase is kept only if it really is in the target and in every variant.
    const keyPhrases: string[] = [];
    if (t.keyPhrases !== undefined) {
      if (!Array.isArray(t.keyPhrases) || t.keyPhrases.length > GENERATE_LIMITS.keyPhrases) return null;
      for (const candidate of t.keyPhrases) {
        const phrase = clean(candidate, 40);
        if (!phrase || tokenize(phrase).length > GENERATE_LIMITS.phraseWords) continue;
        const everywhere = [target, ...variants].every((answer) => containsPhrase(answer, phrase));
        if (everywhere && !keyPhrases.includes(phrase)) keyPhrases.push(phrase);
      }
    }

    const hint = t.hint === undefined ? null : bilingual(t.hint, GENERATE_LIMITS.promptChars);
    if (t.hint !== undefined && !hint) return null;

    turns.push({
      id: `${id}-t${index + 1}`,
      prompt: { en: prompt.en, th: neutralThai(prompt.th) },
      target,
      ...(variants.length > 0 ? { variants } : {}),
      ...(keyPhrases.length > 0 ? { keyPhrases } : {}),
      ...(hint ? { hint: { en: hint.en, th: neutralThai(hint.th) } } : {}),
    });
  }

  return { id, title: { en: title.en, th: neutralThai(title.th) }, turns };
}

// ---------------------------------------------------------------------------
// Feedback on one flexible answer: a tailored suggestion + a meaning-based content score
// ---------------------------------------------------------------------------

export const FEEDBACK_LIMITS = {
  promptChars: 200,
  heardChars: 400,
  targetChars: 180,
  suggestionChars: 180,
  whyChars: 240,
} as const;

export interface FeedbackRequest {
  /** The question Melobi asked, in English. */
  prompt: string;
  /** What the recogniser heard the learner say. */
  heard: string;
  /** The model answer, as one example (not the only correct answer). */
  target: string;
  level: ConversationLevel;
}

/** Validate a POST body for /api/conversation/feedback. */
export function parseFeedbackRequest(body: unknown): { ok: true; value: FeedbackRequest } | { ok: false; error: string } {
  if (!body || typeof body !== "object") return { ok: false, error: "body must be an object" };
  const b = body as Record<string, unknown>;
  const prompt = typeof b.prompt === "string" ? b.prompt.replace(/\s+/g, " ").trim() : "";
  const heard = typeof b.heard === "string" ? b.heard.replace(/\s+/g, " ").trim() : "";
  const target = typeof b.target === "string" ? b.target.replace(/\s+/g, " ").trim() : "";
  if (prompt.length < 3 || prompt.length > FEEDBACK_LIMITS.promptChars || CONTROL.test(prompt)) {
    return { ok: false, error: "bad prompt" };
  }
  if (heard.length < 1 || heard.length > FEEDBACK_LIMITS.heardChars || CONTROL.test(heard)) {
    return { ok: false, error: "bad heard" };
  }
  if (target.length < 1 || target.length > FEEDBACK_LIMITS.targetChars || CONTROL.test(target)) {
    return { ok: false, error: "bad target" };
  }
  const level = b.level === undefined ? "b1" : b.level;
  if (level !== "a2" && level !== "b1") return { ok: false, error: "bad level" };
  return { ok: true, value: { prompt, heard, target, level } };
}

/** The system prompt for one answer's tailored suggestion and content judgment. */
export function feedbackSystemPrompt(req: FeedbackRequest): string {
  return `You are Melobi, a professional English speaking coach for Thai learners.
The question the learner was answering: ${req.prompt}
One model answer (an example, not the only correct answer): ${req.target}
What the learner actually said (speech recognition): ${req.heard}
Level: ${LEVEL_TEXT[req.level]}

Judge the meaning, not the wording. A different but valid answer is a good answer; never mark it wrong for not matching the model answer.
Return:
- "suggestion": one natural, polite, professional way to answer the question, keeping the learner's own idea when it makes sense. 4–16 words. English only. No quotes, markdown or explanation.
- "why": why this version works here, one short sentence in English and one in Thai. Thai is neutral and friendly; never end with ครับ or ค่ะ/คะ.
- "contentScore": 0–100 for how well the heard answer addresses the question. 80+ when it does the job, even with different words; 40–70 when it is partly relevant or too short; below 40 when it is off-topic or does not answer.
- "contentNote": one short bilingual sentence explaining the score, or omit it when the score is 80 or more.
Do not talk about pronunciation, accents or the recogniser. Do not ask a question. Return only JSON.`;
}

/** The JSON shape for /api/conversation/feedback. */
export const FEEDBACK_SCHEMA = {
  type: "object",
  properties: {
    suggestion: { type: "string" },
    why: {
      type: "object",
      properties: { en: { type: "string" }, th: { type: "string" } },
      required: ["en", "th"],
      additionalProperties: false,
    },
    contentScore: { type: "number", minimum: 0, maximum: 100 },
    contentNote: {
      type: "object",
      properties: { en: { type: "string" }, th: { type: "string" } },
      required: ["en", "th"],
      additionalProperties: false,
    },
  },
  required: ["suggestion", "why", "contentScore"],
  additionalProperties: false,
} as const;

export interface ParsedFeedback {
  suggestion: string;
  why: Bilingual;
  contentScore: number;
  contentNote: Bilingual | null;
}

const THAI = /[\u0E00-\u0E7F]/;
const MARKDOWN = /[*_`#>[\]]/;

/** Validate a model's feedback. Null rather than a half-valid card: the client then keeps the curated suggestion. */
export function parseFeedback(text: string): ParsedFeedback | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!raw || typeof raw !== "object") return null;
  const v = raw as Record<string, unknown>;
  const suggestion = clean(v.suggestion, FEEDBACK_LIMITS.suggestionChars);
  if (!suggestion || !/[A-Za-z]/.test(suggestion) || THAI.test(suggestion) || MARKDOWN.test(suggestion)) return null;
  const why = bilingual(v.why, FEEDBACK_LIMITS.whyChars);
  if (!why) return null;
  const score = typeof v.contentScore === "number" && Number.isFinite(v.contentScore) ? Math.round(v.contentScore) : null;
  if (score === null || score < 0 || score > 100) return null;
  let contentNote: Bilingual | null = null;
  if (v.contentNote !== undefined) {
    contentNote = bilingual(v.contentNote, FEEDBACK_LIMITS.whyChars);
    if (!contentNote) return null;
  }
  return {
    suggestion,
    why: { en: why.en, th: neutralThai(why.th) },
    contentScore: score,
    contentNote: contentNote ? { en: contentNote.en, th: neutralThai(contentNote.th) } : null,
  };
}
