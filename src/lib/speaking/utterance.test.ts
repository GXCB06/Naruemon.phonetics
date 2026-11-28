import { describe, expect, it } from "vitest";
import { assessment, goodWords, word } from "./__fixtures__/azure.ts";
import { assessFreeSpeech, assessHeardUtterance, assessUtterance, wordStatus } from "./utterance.ts";

const penPhonemes = [
  { ipa: "p", accuracy: 95 },
  { ipa: "ɛ", accuracy: 95 },
  { ipa: "n", accuracy: 95 },
];

function take(overrides: { last?: string; lastAccuracy?: number; lastError?: string } = {}) {
  return assessment([
    word("I", { accuracy: 95, startSec: 0.5, phonemes: [{ ipa: "aɪ", accuracy: 95 }] }),
    word("need", { accuracy: 95, startSec: 0.9, phonemes: [{ ipa: "n", accuracy: 95 }, { ipa: "i", accuracy: 95 }, { ipa: "d", accuracy: 95 }] }),
    word("a", { accuracy: 95, startSec: 1.3, phonemes: [{ ipa: "ə", accuracy: 95 }] }),
    word(overrides.last ?? "pen", {
      accuracy: overrides.lastAccuracy ?? 95,
      errorType: overrides.lastError ?? "None",
      startSec: 1.7,
      phonemes: overrides.last === "pan" ? [{ ipa: "p", accuracy: 95 }, { ipa: "æ", accuracy: 95 }, { ipa: "n", accuracy: 95 }] : penPhonemes,
    }),
  ]);
}

describe("wordStatus", () => {
  it("maps accuracy bands and Azure's error types", () => {
    expect(wordStatus(95, "None", "match")).toBe("good");
    expect(wordStatus(70, "None", "match")).toBe("fair");
    expect(wordStatus(40, "None", "match")).toBe("weak");
    expect(wordStatus(95, "Omission", "match")).toBe("missing");
    expect(wordStatus(95, "None", "substitute")).toBe("unclear");
    expect(wordStatus(null, "None", "match")).toBe("unclear");
  });
});

describe("assessUtterance", () => {
  it("scores a clear sentence and reports no invented problems", () => {
    const f = assessUtterance(take(), "I need a pen.");
    expect(f.text).toBe("I need a pen.");
    expect(f.transcript).toBe("I need a pen");
    expect(f.words.map((w) => w.status)).toEqual(["good", "good", "good", "good"]);
    expect(f.words.map((w) => w.text)).toEqual(["I", "need", "a", "pen"]);
    expect(f.coverage).toBe(1);
    expect(f.accuracy).toBe(90);
    expect(f.overall).toBe(90);
    expect(f.reliability).toMatchObject({ ok: true, confidence: "high" });
    expect(f.reliability.reasons).toEqual([]);
    expect(f.weakestSounds).toEqual([]);
  });

  it("marks a word Azure did not hear as missing and lowers coverage", () => {
    const f = assessUtterance(take({ lastError: "Omission", lastAccuracy: 0 }), "I need a pen.");
    expect(f.words[3]).toMatchObject({ text: "pen", status: "missing", heard: null, accuracy: 0 });
    expect(f.coverage).toBe(0.75);
    expect(f.hints.some((h) => h.en.includes("“pen”"))).toBe(true);
    expect(f.reliability.ok).toBe(true); // 3 of 4 words is still a usable take
  });

  it("reports an added word separately from the expected ones", () => {
    const a = assessment([
      word("I", { accuracy: 95, startSec: 0.5 }),
      word("need", { accuracy: 95, startSec: 0.9 }),
      word("a", { accuracy: 95, startSec: 1.3 }),
      word("big", { accuracy: 70, errorType: "Insertion", startSec: 1.6 }),
      word("pen", { accuracy: 95, startSec: 2.0 }),
    ]);
    const f = assessUtterance(a, "I need a pen.");
    expect(f.words.map((w) => w.status)).toEqual(["good", "good", "good", "extra", "good"]);
    expect(f.words[3]).toMatchObject({ text: "big", heard: "big", status: "extra" });
    expect(f.coverage).toBe(1);
    expect(f.hints.some((h) => h.en.includes("added 1 word"))).toBe(true);
  });

  it("treats a different word as unclear and says what was heard", () => {
    const f = assessUtterance(take({ last: "pan" }), "I need a pen.");
    expect(f.words[3]).toMatchObject({ text: "pen", heard: "pan", status: "unclear" });
    expect(f.words[3].hints.some((h) => h.en.includes("You said “pan” instead of “pen”"))).toBe(true);
    expect(f.coverage).toBeCloseTo(0.875);
  });

  it("keeps phoneme detail on the expected word", () => {
    const a = assessment([
      word("light", {
        accuracy: 40,
        phonemes: [
          { ipa: "l", accuracy: 20, heard: "ɹ" },
          { ipa: "aɪ", accuracy: 95 },
          { ipa: "t", accuracy: 90 },
        ],
      }),
    ]);
    const f = assessUtterance(a, "light");
    expect(f.words[0].sounds[0]).toMatchObject({ expected: "l", heard: "ɹ", status: "weak" });
    expect(f.weakestSounds[0].sound).toBe("l");
    expect(f.hints.some((h) => h.en.includes("/l/"))).toBe(true);
  });

  it("refuses a verdict when nothing usable was heard", () => {
    const f = assessUtterance(assessment([], { status: "NoMatch", accuracy: null, completeness: null, pronScore: null }), "I need a pen.");
    expect(f.reliability.ok).toBe(false);
    expect(f.reliability.confidence).toBe("low");
    expect(f.reliability.reasons.length).toBeGreaterThan(0);
    expect(f.overall).toBeNull();
  });

  it("marks a partly heard sentence as a rough guide", () => {
    const a = assessment([word("I", { accuracy: 90 })], { completeness: 30 });
    const f = assessUtterance(a, "I need a pen.");
    expect(f.coverage).toBe(0.25);
    expect(f.reliability.ok).toBe(false);
    expect(f.reliability.reasons.some((r) => r.en.includes("part of the sentence"))).toBe(true);
  });

  it("does not shift words when Azure renames one", () => {
    const a = assessment([
      word("I", { accuracy: 95 }),
      word("need", { accuracy: 95 }),
      word("a", { accuracy: 95 }),
      word("the", { accuracy: 70, errorType: "Insertion" }),
      word("pen", { accuracy: 95 }),
    ]);
    const f = assessUtterance(a, "I need a pen.");
    expect(f.words.filter((w) => w.status === "extra").map((w) => w.text)).toEqual(["the"]);
    expect(f.words.at(-1)).toMatchObject({ text: "pen", status: "good" });
  });
});

describe("assessHeardUtterance", () => {
  it("scores the words the learner actually said, with no missing or extra words", () => {
    const f = assessHeardUtterance(assessment(goodWords(["A", "tea", "please"])));
    expect(f.transcript).toBe("A tea please");
    expect(f.words.map((w) => w.text)).toEqual(["A", "tea", "please"]);
    expect(f.words.map((w) => w.status)).toEqual(["good", "good", "good"]);
    expect(f.accuracy).toBe(90);
    expect(f.overall).toBe(90);
    expect(f.reliability).toMatchObject({ ok: true, confidence: "medium" });
    expect(f.hints.some((h) => h.en.includes("Clear, steady speech"))).toBe(true);
  });

  it("ignores Azure's scripted error types: nothing is marked missing or extra", () => {
    const f = assessHeardUtterance(
      assessment([word("tea", { accuracy: 90, errorType: "Insertion" }), word("please", { accuracy: 90, errorType: "Omission" })]),
    );
    expect(f.words.map((w) => w.status)).toEqual(["good", "good"]);
    expect(f.words.every((w) => w.status !== "weak")).toBe(true);
  });

  it("keeps phoneme detail and the Thai-L1 hint on a weak sound", () => {
    const a = assessment([
      word("tea", {
        accuracy: 40,
        startSec: 0.5,
        phonemes: [
          { ipa: "t", accuracy: 90 },
          { ipa: "i", accuracy: 30 },
        ],
      }),
      word("please", { accuracy: 70, startSec: 1.0 }),
    ]);
    const f = assessHeardUtterance(a);
    expect(f.words.map((w) => w.status)).toEqual(["weak", "fair"]);
    expect(f.words[0].sounds[1]).toMatchObject({ expected: "i", status: "weak" });
    expect(f.weakestSounds[0].sound).toBe("i");
    expect(f.hints.some((h) => h.en.includes("/i/"))).toBe(true);
  });

  it("refuses a verdict when nothing was heard", () => {
    const f = assessHeardUtterance(
      assessment([], { status: "NoMatch", accuracy: null, pronScore: null, fluency: null, prosodyScore: null }),
    );
    expect(f.words).toEqual([]);
    expect(f.transcript).toBe("");
    expect(f.reliability.ok).toBe(false);
    expect(f.reliability.reasons.length).toBeGreaterThan(0);
  });
});

describe("assessFreeSpeech", () => {
  const spoken = [
    { text: "I", startSec: 0, endSec: 0.2, confidence: 0.95 },
    { text: "think", startSec: 0.25, endSec: 0.6, confidence: 0.9 },
    { text: "this", startSec: 0.65, endSec: 0.9, confidence: 0.9 },
    { text: "is", startSec: 0.95, endSec: 1.1, confidence: 0.9 },
    { text: "a", startSec: 1.15, endSec: 1.25, confidence: 0.9 },
    { text: "good", startSec: 1.3, endSec: 1.6, confidence: 0.85 },
    { text: "idea", startSec: 1.65, endSec: 2.0, confidence: 0.4 },
  ];

  it("reports the transcript and fluency without inventing a pronunciation score", () => {
    const f = assessFreeSpeech(spoken);
    expect(f.transcript).toBe("I think this is a good idea");
    expect(f.words).toHaveLength(7);
    expect(f.words.at(-1)).toMatchObject({ text: "idea", status: "unclear" });
    expect(f.fluency.words).toBe(7);
    expect(f.fluency.wordsPerMinute).toBeCloseTo(210);
    expect(f.reliability.ok).toBe(true);
    expect(f.reliability.confidence).toBe("medium");
  });

  it("notices fillers and long pauses", () => {
    const f = assessFreeSpeech([
      { text: "um", startSec: 0, endSec: 0.2 },
      { text: "I", startSec: 0.6, endSec: 0.8 },
      { text: "uh", startSec: 1.2, endSec: 1.4 },
      { text: "think", startSec: 1.8, endSec: 2.0 },
      { text: "um", startSec: 2.4, endSec: 2.6 },
      { text: "yes", startSec: 2.8, endSec: 3.0 },
    ]);
    expect(f.fluency.fillers).toBe(3);
    expect(f.fluency.pauses).toBe(4);
    expect(f.hints.some((h) => h.en.includes("fillers"))).toBe(true);
    expect(f.hints.some((h) => h.en.includes("pauses"))).toBe(true);
  });

  it("is not reliable for silence or a too-short clip", () => {
    expect(assessFreeSpeech([]).reliability.ok).toBe(false);
    const short = assessFreeSpeech([{ text: "hi", startSec: 0, endSec: 0.2 }]);
    expect(short.reliability.ok).toBe(false);
    expect(short.reliability.reasons.length).toBeGreaterThan(0);
  });

  it("flags a transcript the recogniser was unsure about", () => {
    const unsure = goodWords(["a", "b", "c", "d"]).map((w, i) => ({
      text: w.word,
      startSec: i * 0.4,
      endSec: i * 0.4 + 0.3,
      confidence: 0.3,
    }));
    const f = assessFreeSpeech(unsure);
    expect(f.reliability.reasons.some((r) => r.en.includes("unsure"))).toBe(true);
    expect(f.reliability.confidence).toBe("low");
  });
});
