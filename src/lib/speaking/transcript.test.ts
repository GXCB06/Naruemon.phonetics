import { describe, expect, it } from "vitest";
import { alignWords, containsPhrase, coverageOf, fluencyFromWords, keyOf, transcriptOf, words } from "./transcript.ts";

describe("words and keys", () => {
  it("keeps a display form and strips punctuation for matching", () => {
    expect(words("Isn’t it 3.50?")).toEqual([
      { text: "Isn’t", key: "isnt" },
      { text: "it", key: "it" },
      { text: "3.50", key: "350" },
    ]);
  });

  it("normalises case, curly apostrophes and punctuation", () => {
    expect(keyOf("DON’T")).toBe("dont");
    expect(keyOf("well-known")).toBe("wellknown");
    expect(keyOf("—")).toBe("");
  });

  it("joins a transcript in the order it was said", () => {
    expect(transcriptOf([{ text: "I" }, { text: "need" }, { text: "a" }, { text: "pen" }])).toBe("I need a pen");
  });
});

describe("alignWords", () => {
  it("marks an exact repeat as all matches", () => {
    const a = alignWords(["I", "need", "a", "pen"], ["I", "need", "a", "pen"]);
    expect(a.map((x) => x.kind)).toEqual(["match", "match", "match", "match"]);
    expect(a.map((x) => x.expectedIndex)).toEqual([0, 1, 2, 3]);
    expect(a.map((x) => x.heardIndex)).toEqual([0, 1, 2, 3]);
  });

  it("reports a different word as one substitution, not a missing plus an extra", () => {
    const a = alignWords(["I", "need", "a", "pen"], ["I", "need", "a", "pan"]);
    expect(a.map((x) => x.kind)).toEqual(["match", "match", "match", "substitute"]);
    expect(a[3]).toEqual({ kind: "substitute", expectedIndex: 3, heardIndex: 3 });
  });

  it("finds a word that was not said", () => {
    const a = alignWords(["I", "need", "a", "pen"], ["I", "need", "a"]);
    expect(a[3]).toEqual({ kind: "missing", expectedIndex: 3, heardIndex: null });
  });

  it("finds a word the learner added", () => {
    const a = alignWords(["I", "need", "a", "pen"], ["I", "need", "a", "big", "pen"]);
    expect(a.map((x) => x.kind)).toEqual(["match", "match", "match", "extra", "match"]);
    expect(a[3]).toEqual({ kind: "extra", expectedIndex: null, heardIndex: 3 });
  });

  it("handles a leading extra word without shifting the rest", () => {
    const a = alignWords(["I", "need", "a", "pen"], ["So", "I", "need", "a", "pen"]);
    expect(a[0].kind).toBe("extra");
    expect(a.slice(1).every((x) => x.kind === "match")).toBe(true);
  });

  it("is empty for two empty inputs", () => {
    expect(alignWords([], [])).toEqual([]);
    expect(alignWords([], ["hi"])).toEqual([{ kind: "extra", expectedIndex: null, heardIndex: 0 }]);
    expect(alignWords(["hi"], [])).toEqual([{ kind: "missing", expectedIndex: 0, heardIndex: null }]);
  });
});

describe("coverageOf", () => {
  it("counts a match fully and a substitution halfway", () => {
    expect(coverageOf(alignWords(["a", "b", "c", "d"], ["a", "b", "c", "d"]), 4)).toBe(1);
    expect(coverageOf(alignWords(["a", "b", "c", "d"], ["a", "b", "c"]), 4)).toBe(0.75);
    expect(coverageOf(alignWords(["a", "b", "c", "d"], ["a", "b", "c", "x"]), 4)).toBe(0.875);
    expect(coverageOf([], 0)).toBe(0);
  });
});

describe("fluencyFromWords", () => {
  it("separates speaking rate from pause time", () => {
    const f = fluencyFromWords([
      { text: "I", startSec: 0, endSec: 0.2 },
      { text: "I", startSec: 0.25, endSec: 0.45 },
      { text: "um", startSec: 0.5, endSec: 0.7 },
      { text: "think", startSec: 1.3, endSec: 1.6 },
    ]);
    expect(f.words).toBe(4);
    expect(f.durationSec).toBeCloseTo(1.6);
    expect(f.speechSec).toBeCloseTo(0.9);
    expect(f.wordsPerMinute).toBeCloseTo(150);
    expect(f.articulationRate).toBeCloseTo(266.67, 1);
    expect(f.pauses).toBe(1);
    expect(f.longestPauseSec).toBeCloseTo(0.6);
    expect(f.fillers).toBe(1);
    expect(f.repetitions).toBe(1);
  });

  it("ignores word order in the input and keeps the real timeline", () => {
    const f = fluencyFromWords([
      { text: "two", startSec: 0.7, endSec: 0.9 },
      { text: "one", startSec: 0, endSec: 0.3 },
    ]);
    expect(f.durationSec).toBeCloseTo(0.9);
    expect(f.pauses).toBe(1);
  });

  it("returns an empty report for silence", () => {
    expect(fluencyFromWords([])).toMatchObject({ words: 0, durationSec: 0, wordsPerMinute: 0, pauses: 0, fillers: 0 });
  });
});

describe("containsPhrase", () => {
  it("matches a contiguous phrase, ignoring case and punctuation", () => {
    expect(containsPhrase("I would like a coffee, please.", "a coffee")).toBe(true);
    expect(containsPhrase("I would like a coffee, please.", "coffee please I")).toBe(false);
    expect(containsPhrase("anything", "")).toBe(true);
  });
});
