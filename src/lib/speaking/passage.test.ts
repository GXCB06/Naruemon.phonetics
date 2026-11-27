import { describe, expect, it } from "vitest";
import { assessment, goodWords, word } from "./__fixtures__/azure.ts";
import { chunkPassage, mergePassage, planPassage, splitSentences } from "./passage.ts";
import { assessUtterance } from "./utterance.ts";

describe("splitSentences", () => {
  it("keeps abbreviations and decimals inside one sentence", () => {
    expect(splitSentences("Mr. Smith went home. He was tired! It costs 3.50 dollars.")).toEqual([
      "Mr. Smith went home.",
      "He was tired!",
      "It costs 3.50 dollars.",
    ]);
  });

  it("does not split after e.g. or an initial", () => {
    expect(splitSentences("e.g. this works.")).toEqual(["e.g. this works."]);
    expect(splitSentences("J. K. Rowling wrote it.")).toEqual(["J. K. Rowling wrote it."]);
  });

  it("handles quotes, exclamations and a missing final stop", () => {
    expect(splitSentences('He said, "Hello." Then left.')).toEqual(['He said, "Hello."', "Then left."]);
    expect(splitSentences("Hello! How are you?")).toEqual(["Hello!", "How are you?"]);
    expect(splitSentences("No final stop")).toEqual(["No final stop"]);
    expect(splitSentences("   ")).toEqual([]);
  });
});

describe("planPassage", () => {
  const plan = planPassage("Mr. Smith went home. He was tired! It costs 3.50 dollars.");

  it("numbers sentences and tracks word ranges", () => {
    expect(plan.sentences.map((s) => s.id)).toEqual(["s1", "s2", "s3"]);
    expect(plan.sentences.map((s) => [s.wordStart, s.wordEnd])).toEqual([
      [0, 4],
      [4, 7],
      [7, 11],
    ]);
    expect(plan.wordCount).toBe(11);
  });

  it("is deterministic and collapses whitespace", () => {
    const a = planPassage("One.  Two.");
    const b = planPassage("One.  Two.");
    expect(a).toEqual(b);
    expect(a.text).toBe("One. Two.");
  });
});

describe("chunkPassage", () => {
  const plan = planPassage("One two three four. Five six seven. Eight nine ten eleven.");

  it("groups sentences up to the word budget and never splits a sentence", () => {
    const chunks = chunkPassage(plan, 8);
    expect(chunks.map((c) => c.sentenceIds)).toEqual([["s1", "s2"], ["s3"]]);
    expect(chunks.map((c) => c.wordCount)).toEqual([7, 4]);
    expect(chunks[0].text).toBe("One two three four. Five six seven.");
  });

  it("gives a long sentence its own chunk", () => {
    const long = planPassage("One two three four five six seven eight nine ten.");
    expect(chunkPassage(long, 3)).toHaveLength(1);
    expect(chunkPassage(long, 3)[0].wordCount).toBe(10);
  });

  it("returns no chunks for an empty passage", () => {
    expect(chunkPassage(planPassage(""), 10)).toEqual([]);
  });
});

describe("mergePassage", () => {
  const plan = planPassage("I need a pen. It is red.");
  const first = assessUtterance(assessment(goodWords(["I", "need", "a", "pen"], 90)), "I need a pen.");
  const second = assessUtterance(assessment(goodWords(["It", "is", "red"], 60), { accuracy: 60, pronScore: 60 }), "It is red.");

  it("weights each sentence by its word count", () => {
    const f = mergePassage(plan, [
      { sentenceId: "s1", feedback: first },
      { sentenceId: "s2", feedback: second },
    ]);
    expect(f.overall).toBeCloseTo((90 * 4 + 60 * 3) / 7, 5);
    expect(f.accuracy).toBeCloseTo((90 * 4 + 60 * 3) / 7, 5);
    expect(f.coverage).toBe(1);
    expect(f.reliability).toMatchObject({ ok: true, confidence: "high" });
    expect(f.sentences.map((s) => s.feedback !== null)).toEqual([true, true]);
  });

  it("does not let a half-read passage look complete", () => {
    const f = mergePassage(plan, [{ sentenceId: "s1", feedback: first }]);
    expect(f.coverage).toBeCloseTo(4 / 7);
    expect(f.reliability.ok).toBe(false);
    expect(f.reliability.reasons.some((r) => r.en.includes("1 of 2"))).toBe(true);
    expect(f.hints.some((h) => h.en.includes("Finish the whole passage"))).toBe(true);
  });

  it("reports nothing scored for an empty attempt", () => {
    const f = mergePassage(plan, []);
    expect(f.overall).toBeNull();
    expect(f.coverage).toBe(0);
    expect(f.reliability.ok).toBe(false);
    expect(f.reliability.reasons.some((r) => r.en.includes("No sentence"))).toBe(true);
  });

  it("collects a weakness that repeats across sentences", () => {
    const light = planPassage("Light. Light.");
    const weak = assessment([
      word("light", {
        accuracy: 40,
        phonemes: [
          { ipa: "l", accuracy: 20, heard: "ɹ" },
          { ipa: "aɪ", accuracy: 95 },
          { ipa: "t", accuracy: 90 },
        ],
      }),
    ]);
    const feedback = assessUtterance(weak, "light");
    const f = mergePassage(light, [
      { sentenceId: "s1", feedback },
      { sentenceId: "s2", feedback },
    ]);
    expect(f.weakestSounds[0]).toMatchObject({ sound: "l", attempts: 2, weak: 2 });
    expect(f.hints[0].en).toContain("/l/");
  });

  it("ignores a sentence id that is not in the plan", () => {
    const f = mergePassage(plan, [
      { sentenceId: "s1", feedback: first },
      { sentenceId: "nope", feedback: second },
    ]);
    expect(f.sentences[1].feedback).toBeNull();
    expect(f.reliability.ok).toBe(false);
  });
});
