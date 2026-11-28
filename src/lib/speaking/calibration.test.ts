import { describe, expect, it } from "vitest";
import { calibrationReport, cohenKappa, isClear, sweepThreshold, wordAgreement, type RatedTake } from "./calibration.ts";

describe("cohenKappa", () => {
  it("is 1 for identical labels", () => {
    expect(cohenKappa(["clear", "flagged", "clear"], ["clear", "flagged", "clear"])).toBe(1);
  });

  it("is 0 when the labels agree only as often as chance", () => {
    // Both lists have two of each label, but they never line up.
    expect(cohenKappa(["a", "a", "b", "b"], ["a", "b", "a", "b"])).toBeCloseTo(0, 10);
  });

  it("is 0 for two empty lists and throws on a length mismatch", () => {
    expect(cohenKappa([], [])).toBe(0);
    expect(() => cohenKappa(["a"], [])).toThrow();
  });
});

describe("wordAgreement", () => {
  const take = (words: RatedTake["words"]): RatedTake => ({ id: "t", words });

  it("treats fair as clear, and missing or weak as flagged", () => {
    expect(isClear({ predicted: "fair", teacher: "clear" })).toBe(true);
    expect(isClear({ predicted: "good", teacher: "unclear" })).toBe(false);
    expect(isClear({ predicted: "weak", teacher: "clear" })).toBe(false);
  });

  it("counts agreement over clear vs not clear", () => {
    const a = wordAgreement([
      take([
        { word: "a", accuracy: 95, predicted: "good", teacher: "clear" },
        { word: "b", accuracy: 70, predicted: "fair", teacher: "clear" },
        { word: "c", accuracy: 30, predicted: "weak", teacher: "unclear" },
        { word: "d", accuracy: 90, predicted: "good", teacher: "missing" },
        { word: "e", accuracy: 30, predicted: "weak", teacher: "clear" },
      ]),
    ]);
    expect(a.n).toBe(5);
    expect(a.agreement).toBeCloseTo(0.8);
    expect(a.kappa).toBeGreaterThan(0);
  });
});

describe("sweepThreshold", () => {
  const takes: RatedTake[] = [
    {
      id: "t1",
      words: [
        { word: "a", accuracy: 95, predicted: "good", teacher: "clear" },
        { word: "b", accuracy: 85, predicted: "good", teacher: "clear" },
        { word: "c", accuracy: 55, predicted: "weak", teacher: "unclear" },
        { word: "d", accuracy: 40, predicted: "weak", teacher: "missing" },
        { word: "e", accuracy: null, predicted: "missing", teacher: "missing" },
      ],
    },
  ];

  it("counts caught and missed weak words at each threshold", () => {
    const [at60, at80, at90] = sweepThreshold(takes, [60, 80, 90]);
    expect(at60.truePositives).toBe(2); // 55 and 40 are both below 60
    expect(at80.truePositives).toBe(2);
    expect(at80.falsePositives).toBe(0);
    expect(at80.recall).toBe(1);
    expect(at80.precision).toBe(1);
    expect(at80.f1).toBe(1);
    expect(at90.falsePositives).toBe(1); // the 85 word is flagged at 90 but the teacher called it clear
    expect(at90.precision).toBeCloseTo(2 / 3);
  });

  it("skips words with no accuracy score", () => {
    const [point] = sweepThreshold(takes, [80]);
    expect(point.truePositives + point.falsePositives + point.falseNegatives + point.trueNegatives).toBe(4);
  });
});

describe("calibrationReport", () => {
  it("picks the best F1 and lists the disagreements", () => {
    const takes: RatedTake[] = [
      {
        id: "t1",
        words: [
          { word: "light", accuracy: 35, predicted: "weak", teacher: "unclear" },
          { word: "pen", accuracy: 95, predicted: "good", teacher: "clear" },
          { word: "want", accuracy: 85, predicted: "good", teacher: "unclear" },
          { word: "red", accuracy: 45, predicted: "weak", teacher: "clear" },
        ],
      },
    ];
    const report = calibrationReport(takes);
    expect(report.takes).toBe(1);
    expect(report.words).toBe(4);
    expect(report.best).not.toBeNull();
    expect(report.disagreements.map((d) => d.word).sort()).toEqual(["red", "want"]);
    expect(report.disagreements.find((d) => d.word === "red")?.reason).toBe("flagged-but-clear");
    expect(report.disagreements.find((d) => d.word === "want")?.reason).toBe("clear-but-flagged");
  });

  it("returns no best threshold when nothing is rated", () => {
    const report = calibrationReport([]);
    expect(report.words).toBe(0);
    expect(report.best).toBeNull();
    expect(report.disagreements).toEqual([]);
  });
});
