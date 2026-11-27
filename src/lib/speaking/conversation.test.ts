import { describe, expect, it } from "vitest";
import type { ConversationSpec } from "./types.ts";
import { assessment, goodWords } from "./__fixtures__/azure.ts";
import { assessConversation, assessConversationFromAssessments, assessTurn, bestCandidate } from "./conversation.ts";

const spec: ConversationSpec = {
  id: "coffee",
  title: { en: "Ordering coffee", th: "สั่งกาแฟ" },
  turns: [
    {
      id: "t1",
      prompt: { en: "What would you like?", th: "ต้องการสั่งอะไรคะ" },
      target: "I would like a coffee please.",
      variants: ["Can I have a coffee please."],
      keyPhrases: ["coffee"],
    },
    {
      id: "t2",
      prompt: { en: "Anything else?", th: "รับอะไรเพิ่มไหมคะ" },
      target: "No thank you.",
      keyPhrases: ["no", "thank"],
    },
  ],
};

const t1 = spec.turns[0];
const t2 = spec.turns[1];

describe("bestCandidate", () => {
  it("keeps the model answer when it is the closest", () => {
    const a = assessment(goodWords(["I", "would", "like", "a", "coffee", "please"]));
    const best = bestCandidate(t1, a);
    expect(best.text).toBe(t1.target);
    expect(best.isVariant).toBe(false);
  });

  it("accepts a listed variant without calling it a missing word", () => {
    const a = assessment(goodWords(["Can", "I", "have", "a", "coffee", "please"]));
    const best = bestCandidate(t1, a);
    expect(best.text).toBe("Can I have a coffee please.");
    expect(best.isVariant).toBe(true);
    expect(best.feedback.coverage).toBe(1);
  });
});

describe("assessTurn", () => {
  it("scores a full answer and finds every key phrase", () => {
    const turn = assessTurn(t1, assessment(goodWords(["I", "would", "like", "a", "coffee", "please"])));
    expect(turn).toMatchObject({ id: "t1", matchedText: t1.target, isVariant: false, contentScore: 100 });
    expect(turn.missingKeyPhrases).toEqual([]);
    expect(turn.heard).toBe("I would like a coffee please");
    expect(turn.utterance.coverage).toBe(1);
  });

  it("names the key phrase the answer is missing", () => {
    const turn = assessTurn(t1, assessment(goodWords(["I", "would", "like", "a", "tea", "please"])));
    expect(turn.contentScore).toBe(0);
    expect(turn.missingKeyPhrases).toEqual(["coffee"]);
    expect(turn.hints.some((h) => h.en.includes("coffee"))).toBe(true);
  });

  it("falls back to word coverage when a turn lists no key phrases", () => {
    const open = { id: "t3", prompt: { en: "Tell me about your day.", th: "เล่าวันนี้ให้ฟังหน่อย" }, target: "I went to class." };
    const turn = assessTurn(open, assessment(goodWords(["I", "went", "to"])));
    expect(turn.contentScore).toBe(75);
    expect(turn.missingKeyPhrases).toEqual([]);
  });

  it("adds the turn's own hint when the answer is incomplete", () => {
    const withHint = { ...t2, hint: { en: "Say no politely.", th: "ตอบปฏิเสธอย่างสุภาพ" } };
    const turn = assessTurn(withHint, assessment(goodWords(["Yes", "please"])));
    expect(turn.contentScore).toBe(0);
    expect(turn.hints.some((h) => h.en.includes("Say no politely"))).toBe(true);
  });
});

describe("assessConversation", () => {
  const a1 = assessment(goodWords(["I", "would", "like", "a", "coffee", "please"]));
  const a2 = assessment(goodWords(["No", "thank", "you"]));
  const both = [assessTurn(t1, a1), assessTurn(t2, a2)];

  it("combines pronunciation, content and fluency", () => {
    const f = assessConversation(spec, both);
    expect(f.pronunciation).toBe(90);
    expect(f.content).toBe(100);
    expect(f.fluency).toBe(88);
    expect(f.overall).toBeCloseTo(0.5 * 90 + 0.3 * 100 + 0.2 * 88, 5);
    expect(f.reliability).toMatchObject({ ok: true, confidence: "high" });
    expect(f.topFixes).toEqual([]);
  });

  it("does not call a half-finished conversation complete", () => {
    const f = assessConversation(spec, [both[0]]);
    expect(f.reliability.ok).toBe(false);
    expect(f.reliability.reasons.some((r) => r.en.includes("1 of 2"))).toBe(true);
  });

  it("asks for the missing key phrase in the right turn", () => {
    const weak = assessTurn(t2, assessment(goodWords(["Yes", "please"])));
    const f = assessConversation(spec, [both[0], weak]);
    expect(f.content).toBe(50);
    expect(f.topFixes.some((h) => h.en.includes("Turn 2") && h.en.includes("no"))).toBe(true);
  });

  it("adds a pace fix when fluency is low", () => {
    const slow = assessTurn(t1, assessment(goodWords(["I", "would", "like", "a", "coffee", "please"]), { fluency: 40 }));
    const f = assessConversation(spec, [slow, both[1]]);
    expect(f.topFixes.some((h) => h.en.includes("Keep the answer moving"))).toBe(true);
  });

  it("reports nothing for an empty conversation", () => {
    const f = assessConversation(spec, []);
    expect(f.overall).toBeNull();
    expect(f.reliability.ok).toBe(false);
    expect(f.reliability.reasons.length).toBeGreaterThan(0);
  });
});

describe("assessConversationFromAssessments", () => {
  it("skips a turn the learner did not answer", () => {
    const a1 = assessment(goodWords(["I", "would", "like", "a", "coffee", "please"]));
    const f = assessConversationFromAssessments(spec, [a1, null]);
    expect(f.turns).toHaveLength(1);
    expect(f.reliability.ok).toBe(false);
  });

  it("scores a complete conversation", () => {
    const f = assessConversationFromAssessments(spec, [
      assessment(goodWords(["I", "would", "like", "a", "coffee", "please"])),
      assessment(goodWords(["No", "thank", "you"])),
    ]);
    expect(f.turns.map((t) => t.id)).toEqual(["t1", "t2"]);
    expect(f.reliability.ok).toBe(true);
  });
});
