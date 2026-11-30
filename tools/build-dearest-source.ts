// Build the small passage-reference table used by the word-stress practice.
//
//   npm run build:dearest-source
//
// Reads the supplied “Dearest Creature in Creation” dataset (content/dearest-creature/ipa-dataset.json), checks that
// every passage word in src/lib/ipa/stressWords.ts occurs in the stanza it cites, and writes only those tokens to
// src/lib/ipa/dearest.generated.json. The dataset's notation is mixed/RP-like and is NOT a GA answer key: it is shown
// as a labelled reference only. GA grading still uses CMUdict (stress.generated.json).
//
// The build stops on a missing word, a missing IPA token, or a stanza mismatch: we never guess a passage word.

import { readFileSync, writeFileSync } from "node:fs";
import { STRESS_WORDS } from "../src/lib/ipa/stressWords.ts";

const DATASET = new URL("../content/dearest-creature/ipa-dataset.json", import.meta.url);
const OUT = new URL("../src/lib/ipa/dearest.generated.json", import.meta.url);

interface DatasetEntry {
  word: string;
  ipa: string | null;
  stanza: number;
  line: number;
  wordIndexInLine: number;
  alignmentStatus: string;
}

interface Dataset {
  datasetName: string;
  version: string;
  source: { title: string; dialect: string; caveat: string };
  lines: { stanza: number; line: number; entries: DatasetEntry[] }[];
}

interface PassageReference {
  word: string;
  ipa: string;
  stanza: number;
  line: number;
  alignmentStatus: string;
}

const normalise = (word: string) => word.toLowerCase().normalize("NFC").replace(/[^a-z]/g, "");

function citedStanza(reference: string): number {
  const match = reference.match(/stanza\s+(\d+)/i);
  if (!match) throw new Error(`Source reference has no stanza: "${reference}"`);
  return Number(match[1]);
}

function main() {
  const data = JSON.parse(readFileSync(DATASET, "utf8")) as Dataset;
  const entries = data.lines.flatMap((line) => line.entries.map((entry) => ({ ...entry, line: entry.line ?? line.line })));

  const words: Record<string, PassageReference> = {};
  for (const spec of STRESS_WORDS.filter((item) => item.source === "dearest_creature")) {
    const stanza = citedStanza(spec.sourceReference);
    const matches = entries.filter((entry) => normalise(entry.word) === normalise(spec.word));
    if (matches.length === 0) throw new Error(`"${spec.word}" is not in the Dearest Creature dataset.`);
    const chosen = matches.find((entry) => entry.stanza === stanza && entry.ipa);
    if (!chosen) {
      throw new Error(
        `"${spec.word}" is not in the cited stanza ${stanza} with an IPA token (found stanzas ${[...new Set(matches.map((e) => e.stanza))].join(", ")}).`,
      );
    }
    words[spec.id] = {
      word: chosen.word,
      ipa: chosen.ipa as string,
      stanza: chosen.stanza,
      line: chosen.line,
      alignmentStatus: chosen.alignmentStatus,
    };
  }

  const output = {
    source: {
      title: data.source.title,
      datasetName: data.datasetName,
      version: data.version,
      dialect: data.source.dialect,
      caveat: data.source.caveat,
    },
    words,
  };
  writeFileSync(OUT, JSON.stringify(output, null, 2) + "\n", "utf8");
  console.log(`Wrote ${Object.keys(words).length} passage references to ${OUT.pathname}`);
  console.log("  Source notation is preserved verbatim and is not a GA answer key.");
}

main();
