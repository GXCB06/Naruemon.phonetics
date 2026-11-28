import { describe, expect, it } from "vitest";
import {
  CONVERSATION_SCHEMA,
  conversationSystemPrompt,
  parseGenerateRequest,
  parseGeneratedSpec,
  specId,
} from "./generate.ts";
import { containsPhrase } from "./transcript.ts";

const valid = {
  title: { en: "Buying a train ticket", th: "ซื้อตั๋วรถไฟ" },
  turns: [
    {
      prompt: { en: "Where are you going?", th: "จะไปที่ไหนคะ" },
      target: "I am going to Chiang Mai.",
      variants: ["To Chiang Mai, please."],
      keyPhrases: ["Chiang Mai"],
      hint: { en: "Say the place after “going to”.", th: "บอกสถานที่หลัง “going to”" },
    },
    {
      prompt: { en: "One way or return?", th: "เที่ยวเดียวหรือไปกลับคะ" },
      target: "One way, please.",
      variants: ["Return, please."],
    },
    {
      prompt: { en: "That will be 500 baht.", th: "ทั้งหมด 500 บาทค่ะ" },
      target: "Here you are. Thank you.",
      keyPhrases: ["thank"],
    },
  ],
};

const spec = (overrides: Record<string, unknown> = {}) => JSON.stringify({ ...valid, ...overrides });

describe("parseGenerateRequest", () => {
  it("accepts a topic and fills in sensible defaults", () => {
    expect(parseGenerateRequest({ topic: "  buying a train ticket  " })).toEqual({
      ok: true,
      value: { topic: "buying a train ticket", level: "b1", turns: 5 },
    });
  });

  it("rejects a missing, too long or control-character topic", () => {
    expect(parseGenerateRequest({}).ok).toBe(false);
    expect(parseGenerateRequest({ topic: "a" }).ok).toBe(false);
    expect(parseGenerateRequest({ topic: "x".repeat(200) }).ok).toBe(false);
    expect(parseGenerateRequest({ topic: "bad\u0007topic" }).ok).toBe(false);
  });

  it("checks the level and the turn count", () => {
    expect(parseGenerateRequest({ topic: "at the bank", level: "a2", turns: 4 }).ok).toBe(true);
    expect(parseGenerateRequest({ topic: "at the bank", level: "c1" }).ok).toBe(false);
    expect(parseGenerateRequest({ topic: "at the bank", turns: 2 }).ok).toBe(false);
    expect(parseGenerateRequest({ topic: "at the bank", turns: 9 }).ok).toBe(false);
    expect(parseGenerateRequest({ topic: "at the bank", turns: 4.5 }).ok).toBe(false);
  });
});

describe("conversationSystemPrompt", () => {
  it("states the topic, the level and the number of turns", () => {
    const prompt = conversationSystemPrompt({ topic: "at the dentist", level: "a2", turns: 4 });
    expect(prompt).toContain("at the dentist");
    expect(prompt).toContain("CEFR A2");
    expect(prompt).toContain("exactly 4");
    expect(prompt).toContain("never end with ครับ");
  });

  it("asks for the schema's fields", () => {
    expect(CONVERSATION_SCHEMA.required).toEqual(["title", "turns"]);
  });
});

describe("parseGeneratedSpec", () => {
  it("builds a spec with ids and keeps valid key phrases", () => {
    const parsed = parseGeneratedSpec(spec(), "gen-train");
    expect(parsed).not.toBeNull();
    expect(parsed!.id).toBe("gen-train");
    expect(parsed!.turns.map((t) => t.id)).toEqual(["gen-train-t1", "gen-train-t2", "gen-train-t3"]);
    expect(parsed!.turns[0].keyPhrases).toEqual(["Chiang Mai"]);
    expect(parsed!.turns[2].keyPhrases).toEqual(["thank"]);
  });

  it("drops a key phrase that is not in every acceptable answer", () => {
    const parsed = parseGeneratedSpec(
      spec({
        turns: [
          {
            prompt: { en: "How do you pay?", th: "จะจ่ายอย่างไรคะ" },
            target: "By card, please.",
            variants: ["Cash, please."],
            keyPhrases: ["card", "please"],
          },
          ...valid.turns.slice(1),
        ],
      }),
      "gen-pay",
    );
    expect(parsed).not.toBeNull();
    // "please" is in both answers; "card" is only in the target, so it is dropped rather than punishing "cash".
    expect(parsed!.turns[0].keyPhrases).toEqual(["please"]);
  });

  it("removes polite particles the model may add to Thai", () => {
    const parsed = parseGeneratedSpec(
      spec({ title: { en: "At the bank", th: "ที่ธนาคารค่ะ" } }),
      "gen-bank",
    );
    expect(parsed!.title.th).toBe("ที่ธนาคาร");
    const asked = parseGeneratedSpec(
      spec({ title: { en: "At the bank", th: "ที่ธนาคารคะ" } }),
      "gen-bank",
    );
    expect(asked!.title.th).toBe("ที่ธนาคาร");
  });

  it("rejects broken or incomplete answers", () => {
    expect(parseGeneratedSpec("not json", "x")).toBeNull();
    expect(parseGeneratedSpec(JSON.stringify({ title: valid.title, turns: [] }), "x")).toBeNull();
    expect(parseGeneratedSpec(JSON.stringify({ title: valid.title, turns: valid.turns.slice(0, 2) }), "x")).toBeNull();
    expect(
      parseGeneratedSpec(spec({ turns: [{ prompt: { en: "Hi", th: "สวัสดี" }, target: "" }, ...valid.turns] }), "x"),
    ).toBeNull();
    expect(
      parseGeneratedSpec(spec({ turns: [{ prompt: { en: "Hi", th: "สวัสดี" }, target: "Yes.", hint: { en: "only English" } }, ...valid.turns] }), "x"),
    ).toBeNull();
  });

  it("caps variants and ignores a duplicate of the target", () => {
    const parsed = parseGeneratedSpec(
      spec({
        turns: [
          {
            prompt: { en: "Where are you going?", th: "จะไปที่ไหนคะ" },
            target: "I am going to Chiang Mai.",
            variants: ["I am going to Chiang Mai.", "To Chiang Mai.", "Chiang Mai, please."],
          },
          ...valid.turns.slice(1),
        ],
      }),
      "x",
    );
    expect(parsed).not.toBeNull();
    expect(parsed!.turns[0].variants).toEqual(["To Chiang Mai.", "Chiang Mai, please."]);
  });

  it("keeps every key phrase it returns inside the answers", () => {
    const parsed = parseGeneratedSpec(spec(), "gen-train")!;
    for (const turn of parsed.turns) {
      for (const phrase of turn.keyPhrases ?? []) {
        expect(containsPhrase(turn.target, phrase)).toBe(true);
      }
    }
  });
});

describe("specId", () => {
  it("slugs the topic and always keeps the gen- prefix", () => {
    expect(specId("Ordering at a café")).toBe("gen-ordering-at-a-cafe");
    expect(specId("!!!")).toBe("gen-conversation");
  });
});
