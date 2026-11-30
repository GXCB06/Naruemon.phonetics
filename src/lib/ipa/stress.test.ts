import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { IPA_SYMBOLS, isStressMark, parseIpa, SECONDARY, seededRandom, STRESS } from "./practice.ts";
import { gradeStressIpa, gradeWordStress, phonemesOf, pickStressRound, stressPattern, stressPatternText, stressWordCounts, stressWords } from "./stress.ts";
import { STRESS_RULES } from "./stressRules.ts";
import { DEAREST_CREATURE, STRESS_WORDS } from "./stressWords.ts";
import dearestSource from "./dearest.generated.json" with { type: "json" };

const words = stressWords();
const byId = Object.fromEntries(words.map((w) => [w.id, w]));

interface DatasetEntry {
  word: string;
  ipa: string | null;
  stanza: number;
  line: number;
  alignmentStatus: string;
}

interface Dataset {
  source: { dialect: string; caveat: string };
  lines: { stanza: number; line: number; entries: DatasetEntry[] }[];
}

const dataset = JSON.parse(
  readFileSync(new URL("../../../content/dearest-creature/ipa-dataset.json", import.meta.url), "utf8"),
) as Dataset;
const datasetEntries = dataset.lines.flatMap((line) =>
  line.entries.map((entry) => ({ ...entry, stanza: entry.stanza ?? line.stanza, line: entry.line ?? line.line })),
);
const normalise = (word: string) => word.toLowerCase().normalize("NFC").replace(/[^a-z]/g, "");

describe("stress word bank", () => {
  it("has at least one full session of distinct verified words", () => {
    expect(words.length).toBeGreaterThanOrEqual(20);
    expect(new Set(words.map((w) => w.id)).size).toBe(words.length);
    expect(new Set(words.map((w) => w.word.toLowerCase())).size).toBe(words.length);
  });

  it("keeps every answer in the app's symbol set with exactly one primary stress", () => {
    for (const w of words) {
      expect(w.tokens.every((t) => IPA_SYMBOLS.includes(t)), `${w.id}: ${w.tokens.join(" ")}`).toBe(true);
      expect(w.tokens.filter((t) => t === STRESS)).toHaveLength(1);
      expect(w.display).toBe(`/${w.tokens.join("")}/`);
      expect(w.syllables.length).toBeGreaterThanOrEqual(2);
      expect(w.primaryIndex).toBeGreaterThanOrEqual(0);
      expect(w.th.length).toBeGreaterThan(0);
      expect(w.why.en.length).toBeGreaterThan(0);
      expect(w.why.th.length).toBeGreaterThan(0);
      expect(w.sourceReference.length).toBeGreaterThan(0);
      expect(w.ruleIds.length).toBeGreaterThan(0);
      for (const id of w.ruleIds) expect(STRESS_RULES[id], `${w.id}: ${id}`).toBeDefined();
    }
  });

  it("follows the textbook: two-syllable simple words have no secondary stress", () => {
    for (const w of words.filter((x) => x.syllables.length === 2 && !x.keepSecondary && x.source !== "textbook_contrast")) {
      expect(w.secondaryIndices, w.id).toEqual([]);
    }
    expect(byId.handbag.secondaryIndices).toEqual([1]);
    expect(byId.makeup.secondaryIndices).toEqual([1]);
    expect(byId["old-fashioned"].secondaryIndices).toEqual([0]);
  });

  it("keeps secondary stress only where CMUdict has it for a 3+ syllable word or a flagged compound", () => {
    expect(byId.advertisement.secondaryIndices).toEqual([0]);
    expect(byId.pronunciation.secondaryIndices).toEqual([1]);
    expect(byId.scientific.secondaryIndices).toEqual([0]);
    expect(byId.magazine.secondaryIndices).toEqual([2]);
    expect(byId.volunteer.secondaryIndices).toEqual([0]);
  });

  it("sources passage words from the real poem, with stanza references", () => {
    const passage = words.filter((w) => w.source === "dearest_creature");
    expect(passage.length).toBeGreaterThanOrEqual(20);
    expect(passage.length).toBe(stressWordCounts(words).dearest_creature);
    for (const w of passage) expect(w.sourceReference).toContain("stanza");
    expect(byId.creation.sourceReference).toContain("stanza 1");
    expect(byId.mirage.sourceReference).toContain("stanza 5");
    expect(byId.moustache.sourceReference).toContain("stanza 7");
    expect(DEAREST_CREATURE.url).toContain("franglish.fr");
  });

  it("does not invent passage words: the source list and the spec list agree", () => {
    const ids = STRESS_WORDS.filter((s) => s.source === "dearest_creature").map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual(expect.arrayContaining(["creation", "pronunciation", "anemone", "mirage", "phlegmatic", "constable"]));
  });

  it("stores accepted variants only when their stress pattern is identical", () => {
    for (const w of words) {
      for (const answer of w.accepted) {
        expect(answer.filter((t) => t === STRESS), w.id).toHaveLength(1);
        expect(stressPattern(answer).primary).toEqual(stressPattern(w.tokens).primary);
        expect(stressPattern(answer).secondary).toEqual(stressPattern(w.tokens).secondary);
      }
    }
    expect(byId.pronunciation.accepted.length).toBe(2);
    expect(byId.interesting.accepted.length).toBe(2);
  });

  it("shows the stress pattern with dots and the class's notation", () => {
    expect(stressPatternText(byId.advertisement)).toBe("ˌæd.vər.ˈtaɪz.mənt");
    expect(stressPatternText(byId["old-fashioned"])).toBe("ˌoʊld.ˈfæ.ʃənd");
    expect(byId.record.syllables.map((s) => s.ipa)).toEqual(["rɛ", "kərd"]);
  });
});

describe("Dearest Creature dataset", () => {
  const passage = words.filter((w) => w.source === "dearest_creature");

  it("attaches a passage reference to every passage word, and only those", () => {
    expect(passage).toHaveLength(25);
    for (const w of passage) {
      expect(w.passage, w.id).toBeDefined();
      expect(w.passage?.word.length, w.id).toBeGreaterThan(0);
      expect(w.passage?.ipa.length, w.id).toBeGreaterThan(0);
      expect(w.passage?.stanza, w.id).toBeGreaterThanOrEqual(1);
      expect(w.passage?.line, w.id).toBeGreaterThanOrEqual(1);
    }
    for (const w of words.filter((x) => x.source !== "dearest_creature")) {
      expect(w.passage, w.id).toBeUndefined();
    }
  });

  it("cites the dataset's stanza and keeps the printed token verbatim", () => {
    for (const w of passage) {
      const ref = w.passage;
      if (!ref) throw new Error(`${w.id} has no passage reference`);
      const matches = datasetEntries.filter((entry) => normalise(entry.word) === normalise(w.word));
      expect(matches.length, w.id).toBeGreaterThan(0);
      const cited = matches.filter((entry) => entry.stanza === ref.stanza);
      expect(cited.length, `${w.id} in stanza ${ref.stanza}`).toBeGreaterThan(0);
      expect(w.sourceReference, w.id).toContain(`stanza ${ref.stanza}`);
      expect(
        cited.some(
          (entry) =>
            entry.ipa === ref.ipa && entry.line === ref.line && entry.alignmentStatus === ref.alignmentStatus,
        ),
        `${w.id}: ${ref.ipa}`,
      ).toBe(true);
    }
  });

  it("keeps the source's caveat: the printed notation is not a GA answer key", () => {
    expect(dataset.source.dialect).toContain("not independently verified");
    expect(dataset.source.caveat).toContain("mixed symbol conventions");
    expect(dearestSource.source.dialect).toContain("not independently verified");
    expect(dearestSource.source.caveat).toContain("mixed symbol conventions");
    // The displayed reference is the source's own token, never the CMUdict GA answer.
    expect(byId.creation.passage?.ipa).toBe("kriː'eıʃən");
    expect(byId.creation.tokens.join("")).not.toBe(byId.creation.passage?.ipa);
  });
});

describe("IPA + stress grading", () => {
  const graded = (id: string, typed: string) => gradeStressIpa(byId[id], parseIpa(typed));

  it("is perfect for the exact answer and accepts the class's notation variants", () => {
    expect(graded("advertisement", "ˌædvərˈtaɪzmənt").grade).toBe("perfect");
    expect(graded("advertisement", "/ˌæd.vər.ˈtaɪz.mənt/").grade).toBe("perfect");
    expect(graded("record", "ˈrɛkərd").grade).toBe("perfect");
    expect(graded("creature", "ˈkritʃər").grade).toBe("perfect");
  });

  it("scores phonemes and stress separately when only the stress is wrong", () => {
    const r = graded("advertisement", "ædvərˈtaɪzmənt");
    expect(r.phonemesCorrect).toBe(true);
    expect(r.stressCorrect).toBe(false);
    expect(r.grade).toBe("stress");
    expect(r.message?.en).toMatch(/sounds are right/);
    expect(r.message?.th.length).toBeGreaterThan(0);
  });

  it("scores a wrong stress position without calling correct phonemes a total miss", () => {
    const r = graded("advertisement", "ˈædvərtaɪzmənt");
    expect(r.phonemesCorrect).toBe(true);
    expect(r.stressCorrect).toBe(false);
    expect(r.grade).toBe("stress");
  });

  it("scores correct stress with a wrong sound as phonemes-only, not a total miss", () => {
    const r = graded("creation", "ɡriˈeɪʃən");
    expect(r.phonemesCorrect).toBe(false);
    expect(r.stressCorrect).toBe(true);
    expect(r.grade).toBe("phonemes");
    expect(r.issues.some((x) => x.want === "k" && x.got === "ɡ")).toBe(true);
  });

  it("accepts a valid transcription variant", () => {
    const alt = byId.pronunciation.accepted[1];
    expect(alt).not.toEqual(byId.pronunciation.tokens);
    expect(gradeStressIpa(byId.pronunciation, alt).grade).toBe("perfect");
  });

  it("requires a secondary mark only when the answer has one", () => {
    const noSecondary = byId.advertisement.tokens.filter((t) => t !== SECONDARY);
    const missing = gradeStressIpa(byId.advertisement, noSecondary);
    expect(missing.phonemesCorrect).toBe(true);
    expect(missing.stressCorrect).toBe(false);
    expect(missing.grade).toBe("stress");

    const extra = [SECONDARY, ...byId.creation.tokens];
    const optional = gradeStressIpa(byId.creation, extra);
    expect(optional.phonemesCorrect).toBe(true);
    expect(optional.stressCorrect).toBe(true);
    expect(optional.grade).toBe("perfect");
    // An optional extra ˌ must not be painted red on an otherwise perfect answer.
    expect([...optional.badGot]).toEqual([]);
  });

  it("marks the wrong tiles and returns the closest accepted answer", () => {
    const r = graded("creation", "ɡriˈeɪʃən");
    expect(r.grade).toBe("phonemes");
    expect([...r.badGot].length).toBeGreaterThan(0);
    expect(r.answer).toEqual(byId.creation.tokens);
  });
});

describe("Stress Only grading", () => {
  const grade = (id: string, primary: number | null, secondary: number[] = []) => gradeWordStress(byId[id], primary, secondary);

  it("accepts the GA primary and required secondary", () => {
    const r = grade("advertisement", 2, [0]);
    expect(r).toMatchObject({ primaryCorrect: true, secondaryCorrect: true, correct: true, dialect: "GA" });
  });

  it("does not force a secondary selection when the word has none", () => {
    expect(grade("creation", 1).correct).toBe(true);
    expect(grade("creation", 1, [0])).toMatchObject({ primaryCorrect: true, secondaryCorrect: false, correct: false });
  });

  it("marks a missing required secondary as incomplete but keeps the primary credit", () => {
    expect(grade("advertisement", 2)).toMatchObject({ primaryCorrect: true, secondaryCorrect: false, correct: false });
  });

  it("accepts a genuine RP stress position and labels it", () => {
    expect(grade("adult", 0)).toMatchObject({ primaryCorrect: true, correct: true, dialect: "RP" });
    expect(grade("advertisement", 1)).toMatchObject({ primaryCorrect: true, correct: true, dialect: "RP" });
    expect(grade("princess", 1)).toMatchObject({ correct: true, dialect: "RP" });
  });

  it("grades the secondary stress of the RP form too, so dialects are not mixed", () => {
    // The textbook's RP advertisement has no secondary stress.
    expect(grade("advertisement", 1, [0])).toMatchObject({ primaryCorrect: true, secondaryCorrect: false, correct: false, dialect: "RP" });
    // The textbook's RP magazine has secondary stress on the first syllable.
    expect(grade("magazine", 1, [0])).toMatchObject({ primaryCorrect: true, secondaryCorrect: true, correct: true, dialect: "RP" });
    expect(grade("magazine", 1)).toMatchObject({ primaryCorrect: true, secondaryCorrect: false, correct: false, dialect: "RP" });
    // The GA secondary position is not valid inside an RP answer.
    expect(grade("magazine", 1, [2])).toMatchObject({ correct: false, dialect: "RP" });
  });

  it("rejects an unsupported stress position", () => {
    expect(grade("creation", 0)).toMatchObject({ primaryCorrect: false, correct: false });
    expect(grade("advertisement", null)).toMatchObject({ primaryCorrect: false, correct: false });
  });

  it("has an RP variant only where the textbook table records one", () => {
    expect(byId.adult.rpPrimary).toBe(0);
    expect(byId.detail.rpPrimary).toBe(0);
    expect(byId.magazine.rpPrimary).toBe(1);
    expect(byId.princess.rpPrimary).toBe(1);
    expect(byId.creation.rpPrimary).toBeUndefined();
  });

  it("keeps the RP secondary positions in range and separate from the RP primary", () => {
    expect(byId.magazine.rpSecondary).toEqual([0]); // textbook: ˌmægəˈziːn
    expect(byId.advertisement.rpSecondary).toEqual([]); // textbook: ədˈvɜːtɪsmənt
    for (const w of words.filter((x) => x.rpPrimary !== undefined)) {
      expect(w.rpSecondary).not.toContain(w.rpPrimary);
      for (const i of w.rpSecondary) {
        expect(i).toBeGreaterThanOrEqual(0);
        expect(i).toBeLessThan(w.syllables.length);
      }
    }
  });
});

describe("stress rounds", () => {
  it("picks 20 distinct words", () => {
    const round = pickStressRound(words, 20, seededRandom(11));
    expect(round.words).toHaveLength(20);
    expect(round.short).toBe(false);
    expect(new Set(round.words.map((w) => w.id)).size).toBe(20);
  });

  it("reports a short bank instead of repeating words", () => {
    const round = pickStressRound(words.slice(0, 7), 20, seededRandom(3));
    expect(round.words).toHaveLength(7);
    expect(new Set(round.words.map((w) => w.id)).size).toBe(7);
    expect(round).toMatchObject({ requested: 20, available: 7, short: true });
  });

  it("changes with the seed", () => {
    const a = pickStressRound(words, 20, seededRandom(1)).words.map((w) => w.id).join(",");
    const b = pickStressRound(words, 20, seededRandom(2)).words.map((w) => w.id).join(",");
    expect(a).not.toBe(b);
  });
});

describe("textbook rule catalogue", () => {
  it("covers rules 1–7 with the textbook page ranges", () => {
    expect(Object.values(STRESS_RULES).map((r) => r.number).sort()).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(STRESS_RULES["stress-fundamentals"].pages).toBe("pp. 48–49");
    expect(STRESS_RULES["two-syllable"].pages).toBe("p. 50");
    expect(STRESS_RULES["noun-verb"].pages).toBe("p. 51");
    expect(STRESS_RULES.compound.pages).toBe("pp. 51–54");
    expect(STRESS_RULES["neutral-affixes"].pages).toBe("pp. 54–55");
    expect(STRESS_RULES["influencing-suffixes"].pages).toBe("pp. 55–56");
    expect(STRESS_RULES["rp-ga"].pages).toBe("pp. 57–58");
  });

  it("keeps every rule bilingual", () => {
    for (const r of Object.values(STRESS_RULES)) {
      expect(r.title.en.length).toBeGreaterThan(0);
      expect(r.title.th.length).toBeGreaterThan(0);
      expect(r.summary.en.length).toBeGreaterThan(0);
      expect(r.summary.th.length).toBeGreaterThan(0);
    }
  });
});

describe("stress parsing", () => {
  it("keeps the secondary mark when reading typed IPA", () => {
    const tokens = parseIpa("ˌædvərˈtaɪzmənt");
    expect(tokens).toContain(SECONDARY);
    expect(tokens).toContain(STRESS);
    expect(tokens.filter(isStressMark)).toEqual([SECONDARY, STRESS]);
    expect(phonemesOf(tokens).join("")).toBe("ædvərtaɪzmənt");
  });

  it("reads stress positions by the phonemes before each mark", () => {
    expect(stressPattern(byId.advertisement.tokens)).toEqual({ primary: [5], secondary: [0] });
    expect(stressPattern(byId.creation.tokens)).toEqual({ primary: [3], secondary: [] });
  });
});
