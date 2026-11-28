import { describe, expect, it } from "vitest";
import { planPassage } from "./passage.ts";
import { MIN_SPEECH_SEC, PAUSE_CUT_SEC, planTakeChunks, speechSegments } from "./segments.ts";

const SR = 16000;

function silence(sec: number): Float32Array {
  return new Float32Array(Math.round(sec * SR));
}

/** A voiced burst loud enough for the frame threshold. */
function tone(sec: number, hz = 200, amp = 0.2): Float32Array {
  const n = Math.round(sec * SR);
  return Float32Array.from({ length: n }, (_, i) => amp * Math.sin((2 * Math.PI * hz * i) / SR));
}

function take(...parts: Float32Array[]): Float32Array {
  const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

describe("speechSegments", () => {
  it("finds each burst and ignores the silence around it", () => {
    const samples = take(silence(0.5), tone(1), silence(0.5), tone(1), silence(0.5));
    const segments = speechSegments(samples, SR);
    expect(segments).toHaveLength(2);
    expect(segments[0].startSec).toBeCloseTo(0.5, 1);
    expect(segments[0].endSec).toBeCloseTo(1.5, 1);
    expect(segments[1].startSec).toBeCloseTo(2.0, 1);
    expect(segments[1].endSec).toBeCloseTo(3.0, 1);
  });

  it("drops a click shorter than a spoken word", () => {
    const samples = take(silence(0.3), tone(MIN_SPEECH_SEC / 2), silence(0.3));
    expect(speechSegments(samples, SR)).toEqual([]);
  });

  it("finds speech in a take with no silence at all", () => {
    const segments = speechSegments(tone(2), SR);
    expect(segments).toHaveLength(1);
    expect(segments[0].endSec).toBeGreaterThan(1.9);
  });

  it("returns nothing for silence or an empty take", () => {
    expect(speechSegments(new Float32Array(0), SR)).toEqual([]);
    expect(speechSegments(silence(2), SR)).toEqual([]);
  });
});

describe("planTakeChunks", () => {
  const samples = take(silence(0.5), tone(1), silence(0.5), tone(1), silence(0.5));
  const plan = planPassage("One two. Three four.");

  it("makes one chunk per sentence and cuts in the pause between them", () => {
    const chunks = planTakeChunks(samples, SR, plan);
    expect(chunks).toHaveLength(2);
    expect(chunks.map((c) => c.sentenceIds)).toEqual([["s1"], ["s2"]]);
    expect(chunks.map((c) => c.text)).toEqual(["One two.", "Three four."]);
    expect(chunks[0].startSec).toBeCloseTo(0.5, 1);
    expect(chunks[0].endSec).toBeGreaterThan(1.4);
    expect(chunks[0].endSec).toBeLessThan(2.1);
    expect(chunks[1].endSec).toBeCloseTo(3.0, 1);
    expect(chunks[0].endSample).toBeLessThanOrEqual(chunks[1].startSample);
  });

  it("keeps sample ranges inside the take", () => {
    const chunks = planTakeChunks(samples, SR, plan);
    for (const c of chunks) {
      expect(c.startSample).toBeGreaterThanOrEqual(0);
      expect(c.endSample).toBeLessThanOrEqual(samples.length);
      expect(c.endSample).toBeGreaterThan(c.startSample);
    }
  });

  it("leaves sentences the learner did not reach missing", () => {
    const short = take(silence(0.5), tone(1), silence(0.5));
    const four = planPassage("One two. Three four. Five six. Seven eight.");
    const chunks = planTakeChunks(short, SR, four);
    expect(chunks).toHaveLength(1);
    expect(chunks[0].sentenceIds).toEqual(["s1"]);
  });

  it("returns nothing when no speech was recorded", () => {
    expect(planTakeChunks(silence(3), SR, plan)).toEqual([]);
    expect(planTakeChunks(samples, SR, planPassage(""))).toEqual([]);
  });

  it("cuts at a pause rather than at the exact estimate", () => {
    // A long gap after the first sentence: the cut should land inside it.
    const spaced = take(silence(0.4), tone(1), silence(1.2), tone(1), silence(0.4));
    const chunks = planTakeChunks(spaced, SR, plan);
    expect(chunks).toHaveLength(2);
    const cut = chunks[0].endSec;
    expect(cut).toBeGreaterThan(1.3);
    expect(cut).toBeLessThan(2.2);
    expect(PAUSE_CUT_SEC).toBeLessThan(1.2);
  });
});
