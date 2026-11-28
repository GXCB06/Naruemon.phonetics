// One long recording, scored sentence by sentence.
//
// Browser only: the take is trimmed, lifted to a usable loudness, resampled once to 16 kHz, then cut at the learner's
// own pauses (speaking/segments.ts). Each slice goes to Azure with its sentence as the reference text, and the per-
// sentence reports are merged into one passage verdict (speaking/passage.ts).
//
// Why not one Azure call: its single-shot assessment stops at about 30 seconds, and one score over a paragraph cannot
// tell the learner which sentence to rehearse. Why not Azure's continuous recognition: it is not implemented here, so
// this path stays verifiable with ordinary recordings.

import { normalizeTake } from "../audio/gain.ts";
import { trimSilence } from "../audio/quality.ts";
import { resampleAudio } from "../audio/resample.ts";
import { encodeWav } from "../audio/wav.ts";
import { mergePassage } from "../speaking/passage.ts";
import { planTakeChunks } from "../speaking/segments.ts";
import type { PassageFeedback, PassagePlan, UtteranceFeedback } from "../speaking/types.ts";
import { assessUtterance } from "../speaking/utterance.ts";
import { assessWithAzure } from "./score.ts";

export type LongTakeState =
  | {
      kind: "ok";
      feedback: PassageFeedback;
      /** Per-sentence feedback, in plan order, for a UI that wants to expand one sentence. */
      parts: { sentenceId: string; feedback: UtteranceFeedback }[];
      /** 16 kHz WAV of the whole take, for playback. */
      playback: Uint8Array;
    }
  | { kind: "unconfigured" }
  | { kind: "rate" }
  | { kind: "no_speech" }
  | { kind: "error" };

export interface LongTakeInput {
  samples: Float32Array;
  sampleRate: number;
  plan: PassagePlan;
  /** Called after each sentence is scored, so the UI can show "2 of 5". */
  onProgress?: (done: number, total: number) => void;
}

const SAMPLE_RATE = 16000;

/**
 * Score a continuous passage reading. A sentence Azure could not score is left out of the parts, so mergePassage
 * reports it as not attempted instead of inventing a zero.
 */
export async function scoreLongTake(input: LongTakeInput): Promise<LongTakeState> {
  const trimmed = trimSilence(input.samples, input.sampleRate);
  if (trimmed.length < input.sampleRate * 0.5) return { kind: "no_speech" };

  const normalized = normalizeTake(trimmed, input.sampleRate).samples;
  const pcm16 = resampleAudio(normalized, input.sampleRate, SAMPLE_RATE);
  const chunks = planTakeChunks(pcm16, SAMPLE_RATE, input.plan);
  if (chunks.length === 0) return { kind: "no_speech" };

  const parts: { sentenceId: string; feedback: UtteranceFeedback }[] = [];
  let lastFailure: "unconfigured" | "rate" | "error" | null = null;

  for (const [index, chunk] of chunks.entries()) {
    const wav16k = encodeWav(pcm16.subarray(chunk.startSample, chunk.endSample), SAMPLE_RATE);
    const result = await assessWithAzure(wav16k, chunk.text);
    if (result.kind === "ok") {
      parts.push({ sentenceId: chunk.sentenceIds[0], feedback: assessUtterance(result.assessment, chunk.text) });
    } else {
      lastFailure = result.kind;
      // A missing server key or a rate limit will not fix itself on the next sentence: stop and say so.
      if (result.kind === "unconfigured" || result.kind === "rate") break;
    }
    input.onProgress?.(index + 1, chunks.length);
  }

  if (parts.length === 0) {
    if (lastFailure === "unconfigured" || lastFailure === "rate") return { kind: lastFailure };
    return { kind: "error" };
  }

  return {
    kind: "ok",
    feedback: mergePassage(input.plan, parts),
    parts,
    playback: encodeWav(pcm16, SAMPLE_RATE),
  };
}
