import { describe, expect, it } from "vitest";
import { SCENARIOS, scenarioById } from "./scenarios.ts";
import { containsPhrase, words as tokenize } from "./transcript.ts";

const bilingual = (value: { en: string; th: string }) => value.en.trim().length > 0 && value.th.trim().length > 0;

describe("curated conversation scenarios", () => {
  it("offers several scenarios with unique ids", () => {
    expect(SCENARIOS.length).toBeGreaterThanOrEqual(3);
    expect(new Set(SCENARIOS.map((s) => s.id)).size).toBe(SCENARIOS.length);
  });

  for (const spec of SCENARIOS) {
    describe(spec.id, () => {
      it("has a bilingual title and 3–8 turns with unique ids", () => {
        expect(bilingual(spec.title)).toBe(true);
        expect(spec.turns.length).toBeGreaterThanOrEqual(3);
        expect(spec.turns.length).toBeLessThanOrEqual(8);
        expect(new Set(spec.turns.map((t) => t.id)).size).toBe(spec.turns.length);
      });

      it("has a bilingual prompt and a speakable target for every turn", () => {
        for (const turn of spec.turns) {
          expect(bilingual(turn.prompt)).toBe(true);
          const count = tokenize(turn.target).length;
          expect(count).toBeGreaterThanOrEqual(1);
          expect(count).toBeLessThanOrEqual(24);
          if (turn.hint) expect(bilingual(turn.hint)).toBe(true);
        }
      });

      it("only uses key phrases that every acceptable answer contains", () => {
        for (const turn of spec.turns) {
          for (const phrase of turn.keyPhrases ?? []) {
            expect(containsPhrase(turn.target, phrase)).toBe(true);
            for (const variant of turn.variants ?? []) {
              expect(containsPhrase(variant, phrase)).toBe(true);
            }
          }
        }
      });

      it("keeps the Thai polite and gender-free", () => {
        const thai = [spec.title.th, ...spec.turns.flatMap((t) => [t.prompt.th, ...(t.hint ? [t.hint.th] : [])])].join(" ");
        expect(thai).not.toMatch(/ครับ|ค่ะ/);      });
    });
  }

  it("looks a scenario up by id", () => {
    expect(scenarioById("cafe")?.turns).toHaveLength(4);
    expect(scenarioById("nope")).toBeUndefined();
  });
});
