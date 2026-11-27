import { describe, expect, it } from "vitest";
import { wordViews } from "../azure/ipa.ts";
import { assessment, word } from "./__fixtures__/azure.ts";
import { aggregateWeakSounds, soundFeedbackFrom, soundHint, soundStatus, topSoundFixes, weakSoundHint } from "./phonemes.ts";

function viewsOf(...words: Parameters<typeof word>[]) {
  return wordViews(assessment(words.map(([text, opts]) => word(text, opts))));
}

describe("soundStatus", () => {
  it("bands a sound like the IPA layer does", () => {
    expect(soundStatus(95, false)).toBe("good");
    expect(soundStatus(80, false)).toBe("good");
    expect(soundStatus(79, false)).toBe("fair");
    expect(soundStatus(60, false)).toBe("fair");
    expect(soundStatus(59, false)).toBe("weak");
    expect(soundStatus(null, false)).toBe("unknown");
  });

  it("calls a word-final consonant at 20 or below missing", () => {
    expect(soundStatus(20, true)).toBe("missing");
    expect(soundStatus(21, true)).toBe("weak");
    expect(soundStatus(20, false)).toBe("weak");
  });
});

describe("soundFeedbackFrom", () => {
  it("names the sound that was heard instead and explains /l/", () => {
    const [view] = viewsOf([
      "light",
      {
        accuracy: 40,
        phonemes: [
          { ipa: "l", accuracy: 25, heard: "ɹ" },
          { ipa: "aɪ", accuracy: 95 },
          { ipa: "t", accuracy: 90 },
        ],
      },
    ]);
    const sounds = soundFeedbackFrom(view, 0);
    expect(sounds[0]).toMatchObject({ expected: "l", heard: "ɹ", status: "weak", final: false, word: "light", wordIndex: 0 });
    expect(sounds[0].hint?.en).toContain("/l/");
    expect(sounds[1]).toMatchObject({ expected: "aɪ", heard: null, status: "good" });
    expect(sounds[1].hint).toBeUndefined();
  });

  it("flags a dropped final consonant with the course's own wording", () => {
    const [view] = viewsOf([
      "want",
      {
        accuracy: 45,
        phonemes: [
          { ipa: "w", accuracy: 90 },
          { ipa: "ɑ", accuracy: 90 },
          { ipa: "n", accuracy: 90 },
          { ipa: "t", accuracy: 0, heard: "ə" },
        ],
      },
    ]);
    const t = soundFeedbackFrom(view, 0).at(-1)!;
    expect(t.status).toBe("missing");
    expect(t.final).toBe(true);
    expect(t.hint?.en).toContain("final /t/");
    expect(t.hint?.th).toContain("/t/");
  });

  it("does not claim a sound was heard differently when the n-best agrees with the expected sound", () => {
    const [view] = viewsOf(["pen", { accuracy: 95, phonemes: [{ ipa: "p", accuracy: 95 }, { ipa: "ɛ", accuracy: 95 }, { ipa: "n", accuracy: 95 }] }]);
    expect(soundFeedbackFrom(view, 0).every((s) => s.heard === null && s.hint === undefined)).toBe(true);
  });
});

describe("soundHint", () => {
  it("has a physical instruction for each Thai-L1 pair", () => {
    expect(soundHint("v", "w", "very", false, 30)?.en).toContain("bottom lip");
    expect(soundHint("θ", "t", "think", false, 30)?.en).toContain("between your teeth");
    expect(soundHint("ɹ", "l", "right", false, 30)?.en).toContain("curl the tongue");
    expect(soundHint("ŋ", "n", "sing", false, 30)?.en).toContain("soft palate");
  });

  it("falls back to a plain instruction for a sound without a rule", () => {
    expect(soundHint("b", "p", "book", false, 30)?.en).toContain("/b/");
    expect(soundHint("b", "p", "book", false, 95)).toBeNull();
  });

  it("uses the general hint when there is no specific pair", () => {
    expect(weakSoundHint("l").en).toContain("/l/");
    expect(weakSoundHint("ɡ").en).toContain("/ɡ/");
  });
});

describe("aggregateWeakSounds", () => {
  const views = viewsOf(
    ["light", { accuracy: 40, phonemes: [{ ipa: "l", accuracy: 20, heard: "ɹ" }, { ipa: "aɪ", accuracy: 95 }, { ipa: "t", accuracy: 90 }] }],
    ["love", { accuracy: 40, phonemes: [{ ipa: "l", accuracy: 40, heard: "ɹ" }, { ipa: "ʌ", accuracy: 95 }, { ipa: "v", accuracy: 30, heard: "w" }] }],
    ["like", { accuracy: 90, phonemes: [{ ipa: "l", accuracy: 95 }, { ipa: "aɪ", accuracy: 95 }, { ipa: "k", accuracy: 95 }] }],
  );
  const sounds = views.flatMap((v, i) => soundFeedbackFrom(v, i));

  it("counts attempts and weak uses, and keeps the confusions", () => {
    const weak = aggregateWeakSounds(sounds);
    const l = weak.find((w) => w.sound === "l")!;
    expect(l).toMatchObject({ attempts: 3, weak: 2 });
    expect(l.meanAccuracy).toBeCloseTo((20 + 40 + 95) / 3);
    expect(l.confusions).toEqual([{ heard: "ɹ", count: 2 }]);
    expect(l.hint.en).toContain("/l/");
  });

  it("sorts the most frequent weakness first", () => {
    const weak = aggregateWeakSounds(sounds);
    expect(weak[0].sound).toBe("l");
    expect(weak.map((w) => w.sound)).toContain("v");
  });

  it("returns nothing when every sound is clear", () => {
    const clean = viewsOf(["pen", { accuracy: 95, phonemes: [{ ipa: "p", accuracy: 95 }, { ipa: "ɛ", accuracy: 95 }, { ipa: "n", accuracy: 95 }] }]);
    expect(aggregateWeakSounds(clean.flatMap((v) => soundFeedbackFrom(v, 0)))).toEqual([]);
  });

  it("marks a dropped final consonant as '(dropped)'", () => {
    const dropped = viewsOf(["want", { accuracy: 40, phonemes: [{ ipa: "w", accuracy: 90 }, { ipa: "ɑ", accuracy: 90 }, { ipa: "n", accuracy: 90 }, { ipa: "t", accuracy: 0 }] }]);
    const t = aggregateWeakSounds(dropped.flatMap((v) => soundFeedbackFrom(v, 0))).find((w) => w.sound === "t")!;
    expect(t.confusions).toEqual([{ heard: "(dropped)", count: 1 }]);
  });

  it("caps the list and dedupes the top fixes", () => {
    const many = Array.from({ length: 8 }, () => soundFeedbackFrom(views[0], 0)).flat();
    expect(aggregateWeakSounds(many).length).toBeLessThanOrEqual(5);
    const fixes = topSoundFixes(aggregateWeakSounds(sounds));
    expect(new Set(fixes.map((f) => f.en)).size).toBe(fixes.length);
  });
});
