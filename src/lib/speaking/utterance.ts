// One spoken answer: expected text in, words/sounds/coverage/reliability out.
//
// The adapter takes the already-parsed AzureAssessment (azure/parse.ts), so this file is pure and can be tested
// with fixtures. A second provider only needs to produce the same intermediate shape.
//
// The design follows the lesson from OpenPronounce (docs/speaking-assessment-v2.md): never show a confident score
// when the take does not support one. `reliability` carries the reasons, and `assessFreeSpeech` refuses to invent a
// pronunciation verdict without a reference text.

import type { AzureAssessment } from "../azure/parse.ts";
import { wordViews } from "../azure/ipa.ts";
import type { Bilingual } from "../intonation/types.ts";
import { aggregateWeakSounds, MAX_HINTS, soundFeedbackFrom, topSoundFixes } from "./phonemes.ts";
import { alignWords, coverageOf, fluencyFromWords, keyOf, transcriptOf, words as tokenize, type TimedWord } from "./transcript.ts";
import type {
  FreeSpeechFeedback,
  FreeSpeechWord,
  FreeSpeechWordFeedback,
  HeardUtteranceFeedback,
  HeardWordFeedback,
  HeardWordStatus,
  Reliability,
  SoundFeedback,
  UtteranceFeedback,
  WordFeedback,
  WordStatus,
} from "./types.ts";

const NO_SPEECH: Bilingual = {
  en: "No speech was recognised. Try again, a little closer to the mic.",
  th: "ยังไม่ได้ยินเสียงพูด ลองพูดอีกครั้งโดยเข้าใกล้ไมโครโฟนมากขึ้น",
};

const QUIET_TAKE: Bilingual = {
  en: "Only part of the sentence was heard, so the score is a rough guide.",
  th: "ได้ยินเพียงบางส่วนของประโยค คะแนนนี้จึงเป็นเพียงแนวทางคร่าว ๆ",
};

/** Word verdict from Azure's word accuracy and error type. */
export function wordStatus(accuracy: number | null, errorType: string, alignedAs: "match" | "substitute"): WordStatus {
  if (errorType === "Omission") return "missing";
  if (alignedAs === "substitute") return "unclear";
  if (accuracy === null || !Number.isFinite(accuracy)) return "unclear";
  if (accuracy >= 80) return "good";
  if (accuracy >= 60) return "fair";
  return "weak";
}

function missingWordHint(word: string): Bilingual {
  return {
    en: `“${word}” was not heard. Say the whole word, even quickly.`,
    th: `ไม่ได้ยินคำว่า “${word}” ลองออกเสียงคำนี้ให้ครบแม้จะพูดเร็ว`,
  };
}

function extraWordHint(word: string): Bilingual {
  return {
    en: `You added “${word}”, which is not in the sentence.`,
    th: `คุณเพิ่มคำว่า “${word}” ซึ่งไม่มีในประโยค`,
  };
}

function substituteHint(expected: string, heard: string): Bilingual {
  return {
    en: `You said “${heard}” instead of “${expected}”.`,
    th: `คุณพูดว่า “${heard}” แทนที่จะเป็น “${expected}”`,
  };
}

function weakWordHint(word: string): Bilingual {
  return {
    en: `“${word}” was not clear. Slow down on that word and say every sound.`,
    th: `คำว่า “${word}” ยังไม่ชัด ลองพูดคำนี้ให้ช้าลงและออกเสียงให้ครบ`,
  };
}

function dedupeHints(hints: readonly Bilingual[], max = MAX_HINTS): Bilingual[] {
  const out: Bilingual[] = [];
  const seen = new Set<string>();
  for (const h of hints) {
    if (seen.has(h.en)) continue;
    seen.add(h.en);
    out.push(h);
    if (out.length >= max) break;
  }
  return out;
}

/**
 * Score one spoken answer against the text the learner was asked to say.
 *
 * Azure's `Words` list already includes omitted words (errorType "Omission") and extra ones ("Insertion"), but it
 * can also miss a word entirely. We align expected tokens to Azure's tokens by text, so a skipped or inserted word
 * does not shift every later word — the same reason align.ts matches words instead of zipping them.
 */
export function assessUtterance(assessment: AzureAssessment, expectedText: string): UtteranceFeedback {
  const expected = tokenize(expectedText);
  const views = wordViews(assessment);
  const heardAll = assessment.words.map((w) => w.word);
  const aligned = alignWords(expected.map((w) => w.key), heardAll.map(keyOf));

  const wordFeedback: WordFeedback[] = [];
  const sounds: SoundFeedback[] = [];
  let heardCount = 0;
  let extraCount = 0;

  for (const op of aligned) {
    if (op.kind === "extra") {
      const azIndex = op.heardIndex!;
      const view = views[azIndex];
      wordFeedback.push({
        index: expected.length + extraCount++,
        text: view.word,
        heard: view.word,
        status: "extra",
        accuracy: view.accuracy,
        startSec: assessment.words[azIndex]?.offsetSec ?? null,
        endSec:
          assessment.words[azIndex] !== undefined
            ? assessment.words[azIndex].offsetSec + assessment.words[azIndex].durationSec
            : null,
        sounds: [],
        hints: [extraWordHint(view.word)],
      });
      continue;
    }

    const expectedIndex = op.expectedIndex!;
    const expectedWord = expected[expectedIndex];
    const azIndex = op.heardIndex;
    const view = azIndex === null ? null : views[azIndex];
    const azWord = azIndex === null ? null : assessment.words[azIndex];

    if (view === null || azWord === null) {
      wordFeedback.push({
        index: expectedIndex,
        text: expectedWord.text,
        heard: null,
        status: "missing",
        accuracy: null,
        startSec: null,
        endSec: null,
        sounds: [],
        hints: [missingWordHint(expectedWord.text)],
      });
      continue;
    }

    const status = wordStatus(view.accuracy, view.errorType, op.kind === "substitute" ? "substitute" : "match");
    if (status !== "missing") heardCount += op.kind === "substitute" ? 0.5 : 1;

    const wordSounds = status === "missing" ? [] : soundFeedbackFrom(view, expectedIndex);
    sounds.push(...wordSounds);

    const wordHints: Bilingual[] = [];
    if (status === "missing") wordHints.push(missingWordHint(expectedWord.text));
    if (op.kind === "substitute" && view.word) wordHints.push(substituteHint(expectedWord.text, view.word));
    if (status === "weak") wordHints.push(weakWordHint(expectedWord.text));
    for (const s of wordSounds) if (s.hint) wordHints.push(s.hint);

    wordFeedback.push({
      index: expectedIndex,
      text: expectedWord.text,
      heard: op.kind === "substitute" ? view.word : null,
      status,
      accuracy: view.accuracy,
      startSec: azWord.offsetSec,
      endSec: azWord.offsetSec + azWord.durationSec,
      sounds: wordSounds,
      hints: dedupeHints(wordHints, 2),
    });
  }

  // Words Azure dropped from its list entirely are already "missing" above. Anything else the learner said that we
  // could not align is an extra word; `aligned` covers that, so no second pass is needed.

  const coverage = expected.length > 0 ? Math.min(1, heardCount / expected.length) : coverageOf(aligned, expected.length);
  const accuracy = assessment.accuracy;
  const overall = assessment.pronScore ?? accuracy;
  const weakestSounds = aggregateWeakSounds(sounds);

  const reasons: Bilingual[] = [];
  if (assessment.status !== "Success") reasons.push(NO_SPEECH);
  if (assessment.words.length === 0) reasons.push(NO_SPEECH);
  if (expected.length > 0 && coverage < 0.5) reasons.push(QUIET_TAKE);
  if (accuracy === null) {
    reasons.push({
      en: "Azure did not return an accuracy score for this take.",
      th: "Azure ไม่ได้ส่งคะแนนความชัดเจนของเสียงพูดนี้กลับมา",
    });
  }

  const ok = assessment.status === "Success" && assessment.words.length > 0 && expected.length > 0 && coverage >= 0.5 && accuracy !== null;
  const confidence: Reliability["confidence"] = !ok ? "low" : coverage >= 0.85 && expected.length >= 3 ? "high" : "medium";

  const missing = wordFeedback.filter((w) => w.status === "missing");
  const extras = wordFeedback.filter((w) => w.status === "extra");
  const hints = dedupeHints([
    ...topSoundFixes(weakestSounds, 2),
    ...(missing.length > 0
      ? [
          {
            en: `${missing.length} word${missing.length === 1 ? " was" : "s were"} not heard: ${missing.map((w) => `“${w.text}”`).join(", ")}.`,
            th: `ไม่ได้ยิน ${missing.length} คำ: ${missing.map((w) => `“${w.text}”`).join(", ")}`,
          },
        ]
      : []),
    ...(extras.length > 0
      ? [
          {
            en: `You added ${extras.length} word${extras.length === 1 ? "" : "s"} that ${extras.length === 1 ? "is" : "are"} not in the sentence.`,
            th: `คุณเพิ่ม ${extras.length} คำที่ไม่มีในประโยค`,
          },
        ]
      : []),
  ]);

  return {
    text: expectedText,
    transcript: transcriptOf(assessment.words.filter((w) => w.errorType !== "Omission").map((w) => ({ text: w.word }))),
    words: wordFeedback,
    sounds,
    accuracy,
    fluency: assessment.fluency,
    prosody: assessment.prosodyScore,
    completeness: assessment.completeness,
    overall,
    coverage,
    reliability: { ok, confidence, reasons },
    weakestSounds,
    hints,
  };
}

/** Word verdict when there is no reference text: only the sound of the word can be judged. */
export function heardWordStatus(accuracy: number | null): HeardWordStatus {
  if (accuracy === null || !Number.isFinite(accuracy)) return "unclear";
  if (accuracy >= 80) return "good";
  if (accuracy >= 60) return "fair";
  return "weak";
}

/**
 * Score an answer the learner was free to word themselves (conversation chat mode).
 *
 * Azure's unscripted mode (empty reference text, miscue off) already scores every word it heard, so there is no
 * alignment and no "missing" or "extra" word: the learner's own words are the answer. This is the difference from
 * `assessUtterance`, which judges a read sentence against a reference and must mark what was skipped.
 */
export function assessHeardUtterance(assessment: AzureAssessment): HeardUtteranceFeedback {
  const views = wordViews(assessment);
  const words: HeardWordFeedback[] = [];
  const sounds: SoundFeedback[] = [];

  views.forEach((view, index) => {
    if (!view.word.trim()) return;
    const azWord = assessment.words[index];
    const status = heardWordStatus(view.accuracy);
    const wordSounds = soundFeedbackFrom(view, index);
    sounds.push(...wordSounds);

    const wordHints: Bilingual[] = [];
    if (status === "weak") wordHints.push(weakWordHint(view.word));
    for (const s of wordSounds) if (s.hint) wordHints.push(s.hint);

    words.push({
      index,
      text: view.word,
      status,
      accuracy: view.accuracy,
      startSec: azWord?.offsetSec ?? null,
      endSec: azWord ? azWord.offsetSec + azWord.durationSec : null,
      sounds: wordSounds,
      hints: dedupeHints(wordHints, 2),
    });
  });

  const heard = assessment.words.filter((w) => w.word.trim().length > 0);
  const transcript = transcriptOf(heard.map((w) => ({ text: w.word })));
  const accuracy = assessment.accuracy;
  const overall = assessment.pronScore ?? accuracy;
  const weakestSounds = aggregateWeakSounds(sounds);
  const timing = fluencyFromWords(
    heard.map((w) => ({ text: w.word, startSec: w.offsetSec, endSec: w.offsetSec + w.durationSec })),
  );

  const reasons: Bilingual[] = [];
  if (assessment.status !== "Success") reasons.push(NO_SPEECH);
  if (heard.length === 0) reasons.push(NO_SPEECH);
  if (accuracy === null) {
    reasons.push({
      en: "Azure did not return an accuracy score for this take.",
      th: "Azure ไม่ได้ส่งคะแนนความชัดเจนของเสียงพูดนี้กลับมา",
    });
  }

  const ok = assessment.status === "Success" && heard.length > 0 && accuracy !== null;
  const confidence: Reliability["confidence"] = !ok ? "low" : heard.length >= 4 ? "high" : "medium";
  const hints = dedupeHints([
    ...topSoundFixes(weakestSounds, 2),
    ...freeSpeechHints({
      wordsPerMinute: timing.wordsPerMinute,
      pauses: timing.pauses,
      fillers: timing.fillers,
      words: timing.words,
    }),
  ]);
  if (ok && hints.length === 0) {
    hints.push({
      en: "Clear, steady speech. Keep this pace.",
      th: "พูดชัดและจังหวะสม่ำเสมอ รักษาความเร็วแบบนี้ไว้",
    });
  }

  return {
    transcript,
    words,
    sounds,
    accuracy,
    fluency: assessment.fluency,
    prosody: assessment.prosodyScore,
    overall,
    reliability: { ok, confidence, reasons },
    weakestSounds,
    hints,
  };
}

/** Fluency hints that do not depend on the reference text. */
function freeSpeechHints(f: { wordsPerMinute: number; pauses: number; fillers: number; words: number }): Bilingual[] {
  const hints: Bilingual[] = [];
  if (f.words >= 8 && f.wordsPerMinute < 80) {
    hints.push({
      en: "You spoke slowly. Try the same answer again at a steady, natural speed.",
      th: "คุณพูดค่อนข้างช้า ลองตอบอีกครั้งด้วยความเร็วที่สม่ำเสมอและเป็นธรรมชาติ",
    });
  }
  if (f.words >= 8 && f.wordsPerMinute > 180) {
    hints.push({
      en: "You spoke very fast. Slow down a little so every word lands.",
      th: "คุณพูดเร็วมาก ลดความเร็วลงเล็กน้อยเพื่อให้ทุกคำชัด",
    });
  }
  if (f.pauses >= 4) {
    hints.push({
      en: "There were many long pauses. Plan the answer in one or two sentences before you speak.",
      th: "มีช่วงหยุดยาวหลายครั้ง ลองคิดคำตอบเป็นหนึ่งหรือสองประโยคก่อนพูด",
    });
  }
  if (f.fillers >= 3) {
    hints.push({
      en: "You used several fillers (um, uh). A short silent pause sounds more confident.",
      th: "คุณใช้เสียงเติมคำหลายครั้ง (um, uh) การหยุดเงียบสั้น ๆ ฟังดูมั่นใจกว่า",
    });
  }
  return hints.slice(0, MAX_HINTS);
}

/**
 * Reference-free speech: transcript + fluency only. Without the expected text there is no way to tell a
 * mispronounced word from a different word, so this never reports a pronunciation score (see OpenPronounce's
 * limits: free speech reports "unclear", not "mispronounced").
 */
export function assessFreeSpeech(input: readonly FreeSpeechWord[]): FreeSpeechFeedback {
  const timed: TimedWord[] = input.map((w) => ({ text: w.text, startSec: w.startSec, endSec: w.endSec }));
  const fluency = fluencyFromWords(timed);
  const words: FreeSpeechWordFeedback[] = input.map((w) => ({
    text: w.text,
    startSec: w.startSec,
    endSec: w.endSec,
    status: w.confidence !== undefined && w.confidence !== null && w.confidence < 0.6 ? "unclear" : "good",
  }));

  const reasons: Bilingual[] = [];
  let ok = true;
  if (input.length === 0) {
    reasons.push(NO_SPEECH);
    ok = false;
  } else if (fluency.durationSec < 0.5) {
    reasons.push({
      en: "The recording is too short to judge fluency.",
      th: "เสียงที่อัดสั้นเกินไปจนประเมินความคล่องไม่ได้",
    });
    ok = false;
  }
  const unclear = words.filter((w) => w.status === "unclear").length;
  const unclearRatio = input.length > 0 ? unclear / input.length : 0;
  if (input.length > 0 && unclearRatio > 0.3) {
    reasons.push({
      en: "The recogniser was unsure about many words; the transcript may be wrong.",
      th: "ระบบจดจำเสียงไม่แน่ใจในหลายคำ ถอดความอาจไม่ถูกต้อง",
    });
  }

  const confidence: Reliability["confidence"] = !ok
    ? "low"
    : unclearRatio > 0.3
      ? "low"
      : unclearRatio > 0.1
        ? "medium"
        : "high";
  const hints = freeSpeechHints(fluency);
  if (input.length > 0 && hints.length === 0) {
    hints.push({
      en: "Clear, steady speech. Keep the same pace.",
      th: "พูดชัดและจังหวะสม่ำเสมอ รักษาความเร็วแบบนี้ไว้",
    });
  }

  return {
    transcript: transcriptOf(input),
    words,
    fluency,
    reliability: { ok, confidence, reasons },
    hints,
  };
}
