// Speaking assessment v2: provider-agnostic report types.
//
// The intonation engine judges the melody; these types describe what happened to the *sounds* and the *words*:
// expected vs heard, what was missing, what was extra, and how reliable the take is. They are fed by an adapter
// (currently Azure, see utterance.ts) so the rules and the UI never depend on one provider.
//
// Pure: no DOM, no React, no SDK. All user-facing strings are bilingual { en, th }.

import type { Bilingual } from "../intonation/types.ts";

export type SoundStatus = "good" | "fair" | "weak" | "missing" | "unknown";
export type WordStatus = "good" | "fair" | "weak" | "missing" | "extra" | "unclear";

/** One expected sound and what the recogniser heard in its place. */
export interface SoundFeedback {
  /** Expected IPA, normalised to the lesson symbol set (e.g. "l"). */
  expected: string;
  /** Best alternative the recogniser heard, or null when it heard the expected sound / gave no candidate. */
  heard: string | null;
  accuracy: number | null;
  status: SoundStatus;
  word: string;
  /** Index of the expected word in the utterance. */
  wordIndex: number;
  /** Index of the sound inside its word. */
  phonemeIndex: number;
  /** True when this is the last sound of its word (where Thai learners often drop it). */
  final: boolean;
  /** Why it went wrong, when we have a specific rule for this pair. */
  hint?: Bilingual;
}

/** One word of the expected text, aligned with what the recogniser heard. */
export interface WordFeedback {
  index: number;
  /** The word as written in the expected text. */
  text: string;
  /** The word the recogniser reported, when it differs from `text`. */
  heard: string | null;
  status: WordStatus;
  accuracy: number | null;
  startSec: number | null;
  endSec: number | null;
  sounds: SoundFeedback[];
  hints: Bilingual[];
}

/** A sound that went wrong more than once, across a take, a passage or a conversation. */
export interface SoundWeakness {
  /** Expected IPA. */
  sound: string;
  /** How many times the learner tried this sound. */
  attempts: number;
  /** How many of those were weak or missing. */
  weak: number;
  meanAccuracy: number | null;
  /** What was heard instead, most frequent first ("(dropped)" when nothing was heard). */
  confusions: { heard: string; count: number }[];
  hint: Bilingual;
}

export interface Reliability {
  /** False when the score should not be shown as a verdict. */
  ok: boolean;
  confidence: "high" | "medium" | "low";
  /** Plain-language reasons, shown next to the score. */
  reasons: Bilingual[];
}

/** Everything one spoken answer tells us. */
export interface UtteranceFeedback {
  /** The expected text. */
  text: string;
  /** What the recogniser heard, joined for display. */
  transcript: string;
  words: WordFeedback[];
  sounds: SoundFeedback[];
  accuracy: number | null;
  fluency: number | null;
  prosody: number | null;
  completeness: number | null;
  /** Overall pronunciation score (Azure PronScore, falling back to accuracy). */
  overall: number | null;
  /** Expected words actually heard: matched + ½ × substituted, over the expected count (0..1). */
  coverage: number;
  reliability: Reliability;
  /** Weak sounds, weakest first (at most MAX_WEAK_SOUNDS). */
  weakestSounds: SoundWeakness[];
  /** At most MAX_HINTS short, actionable lines. */
  hints: Bilingual[];
}

// ---------------------------------------------------------------------------
// Passage
// ---------------------------------------------------------------------------

export interface PassageSentence {
  /** Stable id inside the passage: "s1", "s2", … */
  id: string;
  text: string;
  /** Index of the first word in the whole passage (0-based). */
  wordStart: number;
  /** Index one past the last word. */
  wordEnd: number;
}

export interface PassagePlan {
  text: string;
  sentences: PassageSentence[];
  wordCount: number;
}

/** A group of consecutive sentences that fits one recording (Azure's single-shot limit is about 30 s). */
export interface PassageChunk {
  index: number;
  sentenceIds: string[];
  text: string;
  wordCount: number;
}

export interface PassageSentenceResult {
  sentence: PassageSentence;
  /** Null when the learner did not attempt this sentence. */
  feedback: UtteranceFeedback | null;
}

export interface PassageFeedback {
  plan: PassagePlan;
  sentences: PassageSentenceResult[];
  accuracy: number | null;
  fluency: number | null;
  prosody: number | null;
  overall: number | null;
  coverage: number;
  reliability: Reliability;
  weakestSounds: SoundWeakness[];
  hints: Bilingual[];
}

// ---------------------------------------------------------------------------
// Conversation
// ---------------------------------------------------------------------------

/** One thing Melobi says, and what a good answer contains. */
export interface ConversationTurnSpec {
  id: string;
  /** What Melobi asks or says (bilingual so the prompt can be shown in either language). */
  prompt: Bilingual;
  /** A model answer. The learner may also say one of `variants`. */
  target: string;
  /** Other acceptable answers. */
  variants?: string[];
  /** Words or short phrases the answer must carry to count as an answer to this prompt. */
  keyPhrases?: string[];
  /** A nudge when the learner is stuck. */
  hint?: Bilingual;
  /**
   * Why the model answer works in this situation. Used by the chat's "one good way to say it" card; when absent the
   * turn's hint (or a generic line) is used.
   */
  why?: Bilingual;
}

export interface ConversationSpec {
  id: string;
  title: Bilingual;
  turns: ConversationTurnSpec[];
}

export interface TurnFeedback {
  id: string;
  prompt: Bilingual;
  /** The model answer the learner was scored against (the target or the closest variant). */
  matchedText: string;
  /** True when `matchedText` is one of `variants`, not the target. */
  isVariant: boolean;
  /** What the recogniser heard. */
  heard: string;
  utterance: UtteranceFeedback;
  /** 0–100: key phrases found, or word coverage when the turn lists no key phrases. */
  contentScore: number;
  missingKeyPhrases: string[];
  hints: Bilingual[];
}

export interface ConversationFeedback {
  id: string;
  title: Bilingual;
  turns: TurnFeedback[];
  /** Mean pronunciation score (0–100), or null when no turn had one. */
  pronunciation: number | null;
  /** Mean content score (0–100). */
  content: number | null;
  /** Mean Azure fluency score (0–100). */
  fluency: number | null;
  /** 50% pronunciation + 30% content + 20% fluency, renormalised over the parts that exist. */
  overall: number | null;
  reliability: Reliability;
  weakestSounds: SoundWeakness[];
  /** At most three things to work on, most useful first. */
  topFixes: Bilingual[];
}

// ---------------------------------------------------------------------------
// Flexible conversation (chat mode, no fixed answer)
// ---------------------------------------------------------------------------

/** Word verdict when there is no reference text: only the sound of the word can be judged. */
export type HeardWordStatus = "good" | "fair" | "weak" | "unclear";

/** One word the learner actually said, scored without comparing it to a model answer. */
export interface HeardWordFeedback {
  index: number;
  text: string;
  status: HeardWordStatus;
  accuracy: number | null;
  startSec: number | null;
  endSec: number | null;
  sounds: SoundFeedback[];
  hints: Bilingual[];
}

/**
 * One spoken answer scored with Azure's unscripted mode (empty reference text, miscue off). Every word Azure heard
 * is kept: there are no "missing" or "extra" words, because the learner was free to answer in their own words.
 */
export interface HeardUtteranceFeedback {
  transcript: string;
  words: HeardWordFeedback[];
  sounds: SoundFeedback[];
  accuracy: number | null;
  fluency: number | null;
  prosody: number | null;
  overall: number | null;
  reliability: Reliability;
  weakestSounds: SoundWeakness[];
  hints: Bilingual[];
}

/** One professional way to answer a turn, shown after the learner has spoken. */
export interface ProfessionalSuggestion {
  /** English only: the sentence to model. */
  text: string;
  /** Why this works in this situation (bilingual, English first in the UI). */
  why: Bilingual;
  /** "ai" when Melobi rewrote it for what the learner actually said. */
  source: "curated" | "ai";
}

/** One chat turn: what Melobi asked, what the learner said, and one better way to say it. */
export interface ChatTurnFeedback {
  id: string;
  prompt: Bilingual;
  /** What the recogniser heard, in spoken order. */
  heard: string;
  utterance: HeardUtteranceFeedback;
  /**
   * 0–100 judgment of whether the answer addresses the prompt, judged by meaning rather than by matching the model
   * answer. Null when no judge was available (no AI key, or the request failed): the app does not invent a content
   * verdict from key-phrase matching.
   */
  contentScore: number | null;
  contentNote: Bilingual | null;
  suggestion: ProfessionalSuggestion;
  /** A practical note about the shape of the answer (too short / too long), not a content score. */
  answerTip: Bilingual | null;
  hints: Bilingual[];
}

/** One word worth practising, with the sound that went wrong and the turn it came from. */
export interface PracticeItem {
  /** The id of the turn, so the caller can find that turn's recorded audio. */
  turnId: string;
  word: HeardWordFeedback;
  /** The weakest sound in the word, or null when the word was unclear without one bad sound. */
  sound: SoundFeedback | null;
}

/** Whole flexible conversation. */
export interface ChatFeedback {
  id: string;
  title: Bilingual;
  turns: ChatTurnFeedback[];
  /** Mean pronunciation score (0–100), or null when no turn had one. */
  pronunciation: number | null;
  /** Mean content judgment, or null when content was not judged. */
  content: number | null;
  /** Mean Azure fluency score (0–100). */
  fluency: number | null;
  /** 50% pronunciation + 30% content + 20% fluency, renormalised over the parts that exist. */
  overall: number | null;
  reliability: Reliability;
  weakestSounds: SoundWeakness[];
  /** At most three things to work on, most useful first. */
  topFixes: Bilingual[];
  /** One professional phrase per turn (deduplicated), for the end report. */
  professionalPhrases: { text: string; why: Bilingual }[];
}

// ---------------------------------------------------------------------------
// Reference-free speech (conversation fallback, no expected sentence)
// ---------------------------------------------------------------------------

export interface FreeSpeechWord {
  text: string;
  startSec: number;
  endSec: number;
  /** Recogniser confidence 0..1, when the provider gives one. */
  confidence?: number | null;
}

export interface FreeSpeechWordFeedback {
  text: string;
  startSec: number;
  endSec: number;
  /** "unclear" when the recogniser was not confident enough to trust the word. */
  status: "good" | "unclear";
}

/**
 * Free speech has no reference text, so pronunciation cannot be scored: the recogniser only tells us what it
 * thinks was said. We report the transcript, which words were unclear, and fluency — never a phoneme verdict.
 */
export interface FreeSpeechFeedback {
  transcript: string;
  words: FreeSpeechWordFeedback[];
  fluency: FluencyReport;
  reliability: Reliability;
  hints: Bilingual[];
}

/** Timing summary of a spoken answer. */
export interface FluencyReport {
  words: number;
  /** First word start to last word end, in seconds. */
  durationSec: number;
  /** Sum of the word durations (speech only, pauses removed). */
  speechSec: number;
  /** Words per minute over the whole span, pauses included. */
  wordsPerMinute: number;
  /** Words per minute while actually speaking. */
  articulationRate: number;
  /** Gaps of at least PAUSE_MIN_SEC between words. */
  pauses: number;
  longestPauseSec: number;
  /** "um", "uh", "er", … */
  fillers: number;
  /** The same word twice in a row ("I I think"). */
  repetitions: number;
}
