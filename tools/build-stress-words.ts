// Build the answer table for IPA + stress and Stress Only practice.
//
//   npm run build:stress-words
//
// Reads src/lib/ipa/stressWords.ts, looks each word up in CMUdict (cmu-pronouncing-dictionary, ISC license), applies the
// variant/override named in the spec, and writes src/lib/ipa/stress.generated.json. The textbook rules decide which
// secondary marks to keep; the dictionary never invents a pronunciation, and a missing entry stops the build.
//
// Rules applied here:
//   - exactly one primary stress in every entry;
//   - a two-syllable simple word has only that primary stress (textbook golden rule);
//   - a two-syllable compound flagged keepSecondary keeps its secondary stress (textbook compound rule);
//   - accepted variants must have the same syllable count and stress pattern as the main answer, otherwise the
//     answer key would be ambiguous.

import { writeFileSync } from "node:fs";
import { dictionary } from "cmu-pronouncing-dictionary";
import { formatSyllables, type Stress } from "../src/lib/ipa/arpabet.ts";
import { STRESS_WORDS } from "../src/lib/ipa/stressWords.ts";
import { wordIpaFromArpabet, type WordIpa } from "../src/lib/ipa/words.ts";

const OUT = new URL("../src/lib/ipa/stress.generated.json", import.meta.url);

interface GeneratedEntry extends WordIpa {
  accepted: WordIpa[];
}

function variantKey(word: string, index: number): string {
  return index === 0 ? word : `${word}(${index + 1})`;
}

function lookup(word: string, index: number): string {
  const key = variantKey(word.toLowerCase(), index);
  const arpabet = dictionary[key];
  if (!arpabet) {
    throw new Error(`"${key}" is not in CMUdict. Fix the spec or add a documented arpabet override; the build never guesses.`);
  }
  return arpabet;
}

/** Strip secondary stress from a two-syllable simple word, per the textbook's golden rule. */
function limitSecondary(entry: WordIpa, keep: boolean): WordIpa {
  if (entry.syllables.length !== 2 || keep) return entry;
  const stress = entry.syllables.map((s) => (s.stress === 1 ? 1 : 0) as Stress);
  return {
    ...entry,
    syllables: entry.syllables.map((s, i) => ({ ...s, stress: stress[i] })),
    ipa: formatSyllables(
      entry.syllables.map((s) => s.ipa),
      stress,
    ),
  };
}

function check(entry: WordIpa, label: string): void {
  const primaries = entry.syllables.filter((s) => s.stress === 1).length;
  if (primaries !== 1) throw new Error(`${label}: expected exactly one primary stress, found ${primaries}.`);
  if (entry.syllables.length === 1) throw new Error(`${label}: a monosyllable is not useful in this practice.`);
}

function signature(entry: WordIpa): string {
  return entry.syllables.map((s) => s.stress).join(",");
}

function main() {
  const words: Record<string, GeneratedEntry> = {};
  const seenIds = new Set<string>();
  const seenWords = new Set<string>();

  for (const spec of STRESS_WORDS) {
    if (seenIds.has(spec.id)) throw new Error(`Duplicate id "${spec.id}".`);
    if (seenWords.has(spec.word.toLowerCase())) throw new Error(`Duplicate word "${spec.word}".`);
    seenIds.add(spec.id);
    seenWords.add(spec.word.toLowerCase());

    const arpabet = spec.arpabet ?? lookup(spec.word, spec.variant ?? 0);
    const source: WordIpa["source"] = spec.arpabet ? "override" : "cmudict";
    const entry = limitSecondary(wordIpaFromArpabet(arpabet, source), spec.keepSecondary ?? false);
    check(entry, spec.id);

    const accepted: WordIpa[] = [];
    for (const index of spec.acceptVariants ?? []) {
      const variant = limitSecondary(wordIpaFromArpabet(lookup(spec.word, index), "cmudict"), spec.keepSecondary ?? false);
      check(variant, `${spec.id} variant ${index}`);
      if (variant.syllables.length !== entry.syllables.length || signature(variant) !== signature(entry)) {
        throw new Error(
          `${spec.id}: accepted variant ${index} has ${variant.syllables.length} syllables / stress ${signature(variant)}, ` +
            `but the main answer has ${entry.syllables.length} / ${signature(entry)}.`,
        );
      }
      accepted.push(variant);
    }

    if (spec.rpPrimary !== undefined) {
      const n = entry.syllables.length;
      if (!Number.isInteger(spec.rpPrimary) || spec.rpPrimary < 0 || spec.rpPrimary >= n) {
        throw new Error(`${spec.id}: rpPrimary ${spec.rpPrimary} is outside 0..${n - 1}.`);
      }
      const gaPrimary = entry.syllables.findIndex((s) => s.stress === 1);
      if (spec.rpPrimary === gaPrimary) throw new Error(`${spec.id}: rpPrimary repeats the GA primary; remove it.`);
    }

    words[spec.id] = { ...entry, accepted };
  }

  writeFileSync(OUT, JSON.stringify({ words }, null, 2) + "\n", "utf8");
  const secondary = STRESS_WORDS.filter((s) => (words[s.id].syllables.some((x) => x.stress === 2))).length;
  console.log(`Wrote ${STRESS_WORDS.length} stress words to ${OUT.pathname}`);
  console.log(`  ${secondary} with secondary stress; ${STRESS_WORDS.filter((s) => s.rpPrimary !== undefined).length} with an RP variant`);
}

main();
