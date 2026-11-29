import { describe, expect, it } from "vitest";
import { decodeWav, encodeWav, sliceWav } from "./wav.ts";

/** A ramp from -1 to +1, so every sample has a unique expected value. */
function ramp(n: number): Float32Array {
  const a = new Float32Array(n);
  for (let i = 0; i < n; i++) a[i] = (i / (n - 1)) * 2 - 1;
  return a;
}

describe("sliceWav", () => {
  it("cuts the requested time range and keeps the format", () => {
    const wav = encodeWav(ramp(1000), 1000);
    const cut = decodeWav(sliceWav(wav, 0.25, 0.75));
    expect(cut.sampleRate).toBe(1000);
    expect(cut.samples.length).toBe(500);
    // 16-bit rounding means the values match to within about two steps
    expect(cut.samples[0]).toBeCloseTo(-0.5, 2);
    expect(cut.samples[499]).toBeCloseTo(0.5, 2);
  });

  it("clamps a range that runs past either end", () => {
    const wav = encodeWav(ramp(100), 100);
    expect(decodeWav(sliceWav(wav, -1, 0.5)).samples.length).toBe(50);
    expect(decodeWav(sliceWav(wav, 0.5, 9)).samples.length).toBe(50);
    expect(decodeWav(sliceWav(wav, 2, 3)).samples.length).toBe(0);
  });

  it("treats a backwards or non-finite range as empty", () => {
    const wav = encodeWav(ramp(100), 100);
    expect(decodeWav(sliceWav(wav, 0.8, 0.2)).samples.length).toBe(0);
    expect(decodeWav(sliceWav(wav, Number.NaN, Number.NaN)).samples.length).toBe(0);
  });
});
