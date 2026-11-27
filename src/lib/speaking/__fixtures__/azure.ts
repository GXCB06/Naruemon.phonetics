// Test builders for speaking-assessment tests. Mirrors azure/parse.ts exactly; no SDK, no network.

import type { AzureAssessment, AzurePhoneme, AzureWord } from "../../azure/parse.ts";

export interface PhonemeSpec {
  ipa: string;
  accuracy: number | null;
  /** What the recogniser heard instead (n-best top candidate). Defaults to the expected sound. */
  heard?: string | null;
  heardScore?: number;
}

export function phoneme(spec: PhonemeSpec): AzurePhoneme {
  const heard = spec.heard ?? spec.ipa;
  return {
    ipa: spec.ipa,
    accuracy: spec.accuracy,
    nbest: heard === null ? [] : [{ ipa: heard, score: spec.heardScore ?? 95 }],
    offsetSec: null,
    durationSec: null,
  };
}

export function word(
  text: string,
  opts: {
    accuracy?: number | null;
    errorType?: string;
    phonemes?: PhonemeSpec[];
    startSec?: number;
    durationSec?: number;
  } = {},
): AzureWord {
  return {
    word: text,
    offsetSec: opts.startSec ?? 0.5,
    durationSec: opts.durationSec ?? 0.4,
    accuracy: opts.accuracy ?? 95,
    errorType: opts.errorType ?? "None",
    syllables: [],
    phonemes: (opts.phonemes ?? []).map(phoneme),
  };
}

export function assessment(
  words: AzureWord[],
  scores: Partial<Pick<AzureAssessment, "status" | "pronScore" | "prosodyScore" | "accuracy" | "fluency" | "completeness" | "monotone" | "breaks">> = {},
): AzureAssessment {
  return {
    status: "Success",
    pronScore: 90,
    prosodyScore: 85,
    accuracy: 90,
    fluency: 88,
    completeness: 100,
    words,
    monotone: false,
    breaks: [],
    ...scores,
  };
}

/** A plain good take: each word gets the given accuracy and no phoneme detail. */
export function goodWords(texts: readonly string[], accuracy = 95): AzureWord[] {
  return texts.map((text, i) => word(text, { accuracy, startSec: 0.5 + i * 0.45, durationSec: 0.4 }));
}
