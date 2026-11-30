// IPA transcription + word stress (Mode A) and word-stress-only (Mode B).
// Pure: no DOM, no React. The answer keys come from src/lib/ipa/stress.generated.json (CMUdict + documented
// overrides); the rules and RP/GA contrasts come from the class textbook (src/lib/ipa/stressRules.ts).
//
// Grading keeps sounds and stress apart on purpose:
//   - every accepted variant is compared without stress marks for phoneme accuracy;
//   - the primary mark's position is compared by the number of phonemes before it;
//   - a required secondary mark must match; when the answer has none, an extra secondary mark is ignored.

import type { Bilingual } from "../intonation/types.ts";
import type { Stress } from "./arpabet.ts";
import { classIpa } from "./notation.ts";
import { alignSymbols, isStressMark, SECONDARY, shuffle, splitSymbols, STRESS } from "./practice.ts";
import { STRESS_RULES, rulesFor, type StressRule, type StressRuleId } from "./stressRules.ts";
import { STRESS_WORDS, type StressWordSource } from "./stressWords.ts";
import type { WordIpa } from "./words.ts";
import table from "./stress.generated.json" with { type: "json" };
import dearest from "./dearest.generated.json" with { type: "json" };

/** A verbatim token from the supplied Dearest Creature dataset. Mixed notation; never used for grading. */
export interface PassageReference {
  word: string;
  ipa: string;
  stanza: number;
  line: number;
  alignmentStatus: string;
}

export interface StressSyllable {
  /** IPA without the mark, in the app's class notation. */
  ipa: string;
  stress: Stress;
}

export interface StressWord {
  id: string;
  word: string;
  th: string;
  /** "noun" on the noun–verb contrast words, so the learner knows which word is asked. */
  pos?: Bilingual;
  source: StressWordSource;
  sourceReference: string;
  /** The printed transcription from the supplied passage dataset, when this is a passage word. Reference only. */
  passage?: PassageReference;
  ruleIds: StressRuleId[];
  syllables: StressSyllable[];
  primaryIndex: number;
  secondaryIndices: number[];
  /** The GA answer, one tile per symbol, with ˈ and ˌ. */
  tokens: string[];
  /** Other valid GA transcriptions with the same syllables and stress. */
  accepted: string[][];
  /** Display form, e.g. "/ˌædvərˈtaɪzmənt/". */
  display: string;
  /** RP primary-stress position from textbook pp. 57–58, when it differs. */
  rpPrimary?: number;
  /** RP secondary-stress positions for that same textbook form (none unless the table shows one). */
  rpSecondary: number[];
  /** True for the two-syllable compounds whose secondary stress is required by the compound rule. */
  keepSecondary: boolean;
  why: Bilingual;
  note?: Bilingual;
}

interface GeneratedEntry extends WordIpa {
  accepted: WordIpa[];
}

const TABLE = (table as { words: Record<string, GeneratedEntry> }).words;
const DEAREST = (dearest as { words: Record<string, PassageReference> }).words;

/** Answer tiles for an entry: mark before the stressed syllable, then that syllable's sounds. */
export function stressTokens(entry: Pick<WordIpa, "syllables">): string[] {
  const many = entry.syllables.length > 1;
  return entry.syllables.flatMap((s) => {
    const marks = !many ? [] : s.stress === 1 ? [STRESS] : s.stress === 2 ? [SECONDARY] : [];
    return [...marks, ...splitSymbols(classIpa(s.ipa))];
  });
}

/** Every stress-practice word, assembled from the generated table and the hand-authored spec. */
export function stressWords(): StressWord[] {
  return STRESS_WORDS.map((spec) => {
    const entry = TABLE[spec.id];
    if (!entry) throw new Error(`"${spec.id}" is missing from stress.generated.json: run npm run build:stress-words`);
    const passage = spec.source === "dearest_creature" ? DEAREST[spec.id] : undefined;
    if (spec.source === "dearest_creature" && !passage) {
      throw new Error(`"${spec.id}" is missing from dearest.generated.json: run npm run build:dearest-source`);
    }
    const syllables = entry.syllables.map((s) => ({ ipa: classIpa(s.ipa), stress: s.stress }));
    const primaryIndex = syllables.findIndex((s) => s.stress === 1);
    if (primaryIndex < 0) throw new Error(`"${spec.id}" has no primary stress.`);
    const tokens = stressTokens(entry);
    const accepted = [tokens, ...entry.accepted.map((v) => stressTokens(v))].filter(
      (a, i, all) => all.findIndex((b) => b.join(" ") === a.join(" ")) === i,
    );
    return {
      id: spec.id,
      word: spec.word,
      th: spec.th,
      pos: spec.pos,
      source: spec.source,
      sourceReference: spec.sourceReference,
      passage,
      ruleIds: spec.ruleIds,
      syllables,
      primaryIndex,
      secondaryIndices: syllables.flatMap((s, i) => (s.stress === 2 ? [i] : [])),
      tokens,
      accepted,
      display: `/${tokens.join("")}/`,
      rpPrimary: spec.rpPrimary,
      rpSecondary: spec.rpSecondary ?? [],
      keepSecondary: spec.keepSecondary ?? false,
      why: spec.why,
      note: spec.note,
    };
  });
}

// ---------------------------------------------------------------------------------------------------------------------
// Stress positions and grading.
// ---------------------------------------------------------------------------------------------------------------------

export interface StressPattern {
  /** Phoneme index just after each primary mark. */
  primary: number[];
  /** Phoneme index just after each secondary mark. */
  secondary: number[];
}

/** Read the stress marks of a token list by how many phonemes come before each mark. */
export function stressPattern(tokens: readonly string[]): StressPattern {
  let phones = 0;
  const primary: number[] = [];
  const secondary: number[] = [];
  for (const t of tokens) {
    if (t === STRESS) {
      if (!primary.includes(phones)) primary.push(phones);
    } else if (t === SECONDARY) {
      if (!secondary.includes(phones)) secondary.push(phones);
    } else {
      phones += 1;
    }
  }
  return { primary, secondary };
}

export function phonemesOf(tokens: readonly string[]): string[] {
  return tokens.filter((t) => !isStressMark(t));
}

function samePositions(a: readonly number[], b: readonly number[]): boolean {
  if (a.length !== b.length) return false;
  const x = [...a].sort((n, m) => n - m);
  const y = [...b].sort((n, m) => n - m);
  return x.every((n, i) => n === y[i]);
}

/** True when the learner's primary position matches, and every required secondary position matches. */
export function stressMatches(answer: readonly string[], got: readonly string[]): boolean {
  const want = stressPattern(answer);
  const has = stressPattern(got);
  if (!samePositions(want.primary, has.primary)) return false;
  if (want.secondary.length === 0) return true; // extra secondary stress is optional, never punished
  return samePositions(want.secondary, has.secondary);
}

export type StressIpaGrade = "perfect" | "stress" | "phonemes" | "miss";

export interface StressIpaResult {
  grade: StressIpaGrade;
  phonemesCorrect: boolean;
  stressCorrect: boolean;
  /** Indexes of the learner's symbols that are wrong or in the wrong place. */
  badGot: Set<number>;
  /** Why, in the learner's language. Null for a perfect answer. */
  message: Bilingual | null;
  /** The accepted answer closest to what the learner wrote. */
  answer: string[];
  /** Up to three sound mismatches, for a compact "θ → t" note. */
  issues: { want: string | null; got: string | null }[];
}

/**
 * Grade a full IPA transcription. Sounds and stress are scored separately; a wrong stress mark never turns correct
 * phonemes into a complete miss.
 */
export function gradeStressIpa(word: StressWord, got: readonly string[]): StressIpaResult {
  const gotPhones = phonemesOf(got);
  let best = word.accepted[0];
  let bestPhonemeEdits = Number.POSITIVE_INFINITY;
  let bestStressOk = false;

  for (const answer of word.accepted) {
    const edits = alignSymbols(phonemesOf(answer), gotPhones).ops.length;
    const stressOk = stressMatches(answer, got);
    if (edits < bestPhonemeEdits || (edits === bestPhonemeEdits && stressOk && !bestStressOk)) {
      best = answer;
      bestPhonemeEdits = edits;
      bestStressOk = stressOk;
    }
  }

  const phonemesCorrect = bestPhonemeEdits === 0;
  const stressCorrect = bestStressOk;
  const grade: StressIpaGrade =
    phonemesCorrect && stressCorrect ? "perfect" : phonemesCorrect ? "stress" : stressCorrect ? "phonemes" : "miss";

  const alignment = alignSymbols(best, got);
  const ops = alignment.ops;
  const issues = ops
    .filter((o) => (o.want && !isStressMark(o.want)) || (o.got && !isStressMark(o.got)))
    .map((o) => ({
      want: o.want && !isStressMark(o.want) ? o.want : null,
      got: o.got && !isStressMark(o.got) ? o.got : null,
    }))
    .filter((x) => x.want !== null || x.got !== null)
    .slice(0, 3);

  // When the answer key has no secondary stress, a learner's extra ˌ is optional (textbook golden rule):
  // it must not make an otherwise perfect answer look wrong.
  const badGot = new Set(alignment.badGot);
  if (stressPattern(best).secondary.length === 0) {
    for (const k of [...badGot]) if (got[k] === SECONDARY) badGot.delete(k);
  }

  const primary = word.primaryIndex + 1;
  const secondaries = word.secondaryIndices.map((i) => i + 1);
  const where = {
    en: `Primary stress: syllable ${primary}${secondaries.length ? `; secondary stress: syllable ${secondaries.join(", ")}` : "; no secondary stress needed"}.`,
    th: `เสียงหนักหลัก: พยางค์ที่ ${primary}${secondaries.length ? `; เสียงหนักรอง: พยางค์ที่ ${secondaries.join(", ")}` : "; ไม่ต้องมีเสียงหนักรอง"}`,
  };

  const message: Bilingual | null =
    grade === "perfect"
      ? null
      : grade === "stress"
        ? {
            en: `Your sounds are right — only the stress marks are wrong. ${where.en}`,
            th: `เสียงถูกทั้งหมด เหลือเพียงตำแหน่งเสียงหนักที่ยังผิด ${where.th}`,
          }
        : grade === "phonemes"
          ? {
              en: "Your stress is right, but some sounds are not. Compare the correct transcription below.",
              th: "ตำแหน่งเสียงหนักถูก แต่เสียงบางเสียงยังไม่ถูก ลองเทียบกับคำตอบที่ถูกด้านล่าง",
            }
          : {
              en: `Some sounds and the stress need another look. ${where.en}`,
              th: `ทั้งเสียงและตำแหน่งเสียงหนักยังต้องทบทวน ${where.th}`,
            };

  return { grade, phonemesCorrect, stressCorrect, badGot, message, answer: best, issues };
}

export type StressDialect = "GA" | "RP";

export interface StressOnlyResult {
  primaryCorrect: boolean;
  secondaryCorrect: boolean;
  correct: boolean;
  /** "RP" when the learner chose the textbook's RP position, which is accepted but labelled. */
  dialect: StressDialect;
  message: Bilingual;
}

/** Grade the syllable choices in Stress Only. A genuine RP primary position is accepted, not marked wrong. */
export function gradeWordStress(word: StressWord, primary: number | null, secondary: readonly number[]): StressOnlyResult {
  const secOk = samePositions(secondary, word.secondaryIndices);
  const ga = primary === word.primaryIndex;
  const rp = !ga && word.rpPrimary !== undefined && primary === word.rpPrimary;
  const primaryWord = word.primaryIndex + 1;
  const secondaryWord = word.secondaryIndices.map((i) => i + 1);

  if (rp) {
    // `?? []` also keeps a hot-reloaded/stale word object from an older build from crashing the screen.
    const rpSecondary = word.rpSecondary ?? [];
    const rpSecOk = samePositions(secondary, rpSecondary);
    const rpSecondaryWord = rpSecondary.map((i) => i + 1);
    if (rpSecOk) {
      return {
        primaryCorrect: true,
        secondaryCorrect: true,
        correct: true,
        dialect: "RP",
        message: {
          en: `That is the RP stress pattern. General American puts the primary stress on syllable ${primaryWord}.`,
          th: `นี่คือตำแหน่งเสียงหนักแบบ RP ส่วน GA ลงเสียงหนักหลักที่พยางค์ที่ ${primaryWord}`,
        },
      };
    }
    return {
      primaryCorrect: true,
      secondaryCorrect: false,
      correct: false,
      dialect: "RP",
      message: {
        en: rpSecondaryWord.length
          ? `The RP primary stress is right. In RP the secondary stress is on syllable ${rpSecondaryWord.join(", ")}. General American puts the primary stress on syllable ${primaryWord}.`
          : `The RP primary stress is right, but RP has no secondary stress here. General American puts the primary stress on syllable ${primaryWord}.`,
        th: rpSecondaryWord.length
          ? `เสียงหนักหลักแบบ RP ถูกแล้ว ใน RP เสียงหนักรองอยู่ที่พยางค์ที่ ${rpSecondaryWord.join(", ")} ส่วน GA ลงเสียงหนักหลักที่พยางค์ที่ ${primaryWord}`
          : `เสียงหนักหลักแบบ RP ถูกแล้ว แต่ RP ไม่มีเสียงหนักรองในคำนี้ ส่วน GA ลงเสียงหนักหลักที่พยางค์ที่ ${primaryWord}`,
      },
    };
  }

  if (ga && secOk) {
    return {
      primaryCorrect: true,
      secondaryCorrect: true,
      correct: true,
      dialect: "GA",
      message: {
        en: "Correct. The primary stress is on the right syllable.",
        th: "ถูกต้อง ตำแหน่งเสียงหนักหลักถูกพยางค์แล้ว",
      },
    };
  }

  if (ga) {
    return {
      primaryCorrect: true,
      secondaryCorrect: false,
      correct: false,
      dialect: "GA",
      message: {
        en: secondaryWord.length
          ? `The primary stress is right. The secondary stress belongs on syllable ${secondaryWord.join(", ")}.`
          : "The primary stress is right. This word does not need a secondary stress.",
        th: secondaryWord.length
          ? `เสียงหนักหลักถูกแล้ว ส่วนเสียงหนักรองอยู่ที่พยางค์ที่ ${secondaryWord.join(", ")}`
          : "เสียงหนักหลักถูกแล้ว คำนี้ไม่ต้องมีเสียงหนักรอง",
      },
    };
  }

  return {
    primaryCorrect: false,
    secondaryCorrect: secOk,
    correct: false,
    dialect: "GA",
    message: {
      en: `The primary stress belongs on syllable ${primaryWord}${secondaryWord.length ? `, with secondary stress on syllable ${secondaryWord.join(", ")}` : ""}.`,
      th: `เสียงหนักหลักอยู่ที่พยางค์ที่ ${primaryWord}${secondaryWord.length ? ` และเสียงหนักรองอยู่ที่พยางค์ที่ ${secondaryWord.join(", ")}` : ""}`,
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Rounds and explanations.
// ---------------------------------------------------------------------------------------------------------------------

export interface StressRound {
  words: StressWord[];
  requested: number;
  available: number;
  /** True when the verified bank is smaller than a full session; the UI reports it instead of repeating words. */
  short: boolean;
}

/** A round of distinct words. Never pads with duplicates: reports a short bank instead. */
export function pickStressRound(all: readonly StressWord[], size: number, rand: () => number): StressRound {
  const words = shuffle(all, rand).slice(0, size);
  return { words, requested: size, available: all.length, short: all.length < size };
}

/** The display pattern with the marks before each syllable, e.g. "ˈæd.vər.ˌtaɪz.mənt". */
export function stressPatternText(word: StressWord): string {
  return word.syllables
    .map((s, i) => `${i === word.primaryIndex ? STRESS : word.secondaryIndices.includes(i) ? SECONDARY : ""}${s.ipa}`)
    .join(".");
}

/** The rules and the word-specific explanation shown after submitting. */
export function stressExplanation(word: StressWord): {
  rules: StressRule[];
  why: Bilingual;
  note?: Bilingual;
  sourceReference: string;
  passage?: PassageReference;
} {
  return {
    rules: rulesFor(word.ruleIds),
    why: word.why,
    note: word.note,
    sourceReference: word.sourceReference,
    passage: word.passage,
  };
}

/** Counts for the intro: how many verified words each source contributes. */
export function stressWordCounts(all: readonly StressWord[]): Record<StressWordSource, number> {
  return all.reduce(
    (counts, w) => ({ ...counts, [w.source]: counts[w.source] + 1 }),
    { dearest_creature: 0, commonly_mispronounced: 0, textbook_contrast: 0 } as Record<StressWordSource, number>,
  );
}

export { STRESS_RULES, STRESS_WORDS };
