// Cutting one long recording into the pieces Azure can score.
//
// Azure's single-shot pronunciation assessment stops at about 30 seconds, so a passage is recorded in one go and then
// cut into sentence-sized slices *afterwards*, at the pauses the learner actually made. Nothing here needs the network:
// it takes the recorded samples and the passage plan, and returns sample ranges plus the text each range should be
// scored against.
//
// The estimate of where a sentence ends is deliberately simple (speech time shared out by word count) and is then
// snapped to a real pause. A learner who skips a sentence makes later boundaries drift; mergePassage then reports the
// missing sentences and lowers coverage, which is the honest outcome rather than a silently wrong alignment.
//
// Pure: no DOM, no React, no SDK.

import { frameDbs } from "../audio/quality.ts";
import type { PassagePlan } from "./types.ts";

/** Analysis frame for the speech/silence decision. */
export const FRAME_SEC = 0.02;
/** Shorter bursts are clicks and breaths, not a spoken word. */
export const MIN_SPEECH_SEC = 0.12;
/** A gap at least this long is a real pause and a safe place to cut. */
export const PAUSE_CUT_SEC = 0.3;

export interface SpeechSegment {
  startSec: number;
  endSec: number;
}

export interface SpeechOptions {
  frameSec?: number;
  minSpeechSec?: number;
}

/**
 * Where speech is, from 20 ms frame loudness. The threshold sits 9 dB above the room floor and at least 6 dB below
 * the loudest frame, so a quiet take, a noisy room and a take with no silence at all all still find something.
 */
export function speechSegments(samples: Float32Array, sampleRate: number, opts: SpeechOptions = {}): SpeechSegment[] {
  const frameSec = opts.frameSec ?? FRAME_SEC;
  const minSec = opts.minSpeechSec ?? MIN_SPEECH_SEC;
  const dbs = frameDbs(samples, sampleRate, frameSec);
  if (dbs.length === 0) return [];

  const sorted = [...dbs].sort((a, b) => a - b);
  const at = (p: number) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(p * sorted.length)))];
  const floor = at(0.1);
  const peak = at(0.95);
  // Never let the threshold fall into the noise: below −70 dBFS there is nothing worth sending to Azure.
  const threshold = Math.max(-70, Math.min(floor + 9, peak - 6));

  const out: SpeechSegment[] = [];
  let start = -1;
  for (let i = 0; i <= dbs.length; i++) {
    const voiced = i < dbs.length && dbs[i] >= threshold;
    if (voiced && start < 0) start = i;
    if (!voiced && start >= 0) {
      const segment = { startSec: start * frameSec, endSec: i * frameSec };
      if (segment.endSec - segment.startSec >= minSec) out.push(segment);
      start = -1;
    }
  }
  return out;
}

/** One sentence-sized slice of a long take, ready to become a WAV for Azure. */
export interface TakeChunk {
  index: number;
  sentenceIds: string[];
  text: string;
  wordCount: number;
  startSample: number;
  endSample: number;
  startSec: number;
  endSec: number;
}

export interface TakeChunkOptions {
  /** How far a cut may move from its estimate to land in a pause. Default: 60% of the sentence estimate, clamped to 1.5–4 s. */
  toleranceSec?: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * One chunk per sentence, cut at the pause nearest to where that sentence should end.
 *
 * A sentence longer than Azure's limit still gets one chunk: splitting the text would make the reference text wrong for
 * every part, which is worse than one failed sentence. Such a sentence comes back with low coverage and a reliability
 * reason, and the UI asks the learner to read it again.
 */
export function planTakeChunks(
  samples: Float32Array,
  sampleRate: number,
  plan: PassagePlan,
  opts: TakeChunkOptions = {},
): TakeChunk[] {
  if (samples.length === 0 || sampleRate <= 0 || plan.sentences.length === 0) return [];
  const segments = speechSegments(samples, sampleRate);
  if (segments.length === 0) return [];

  const durationSec = samples.length / sampleRate;
  // Wall-clock span, pauses included: that is what the boundary estimate has to match.
  const spanSec = Math.max(0, segments[segments.length - 1].endSec - segments[0].startSec);
  const secPerWord = clamp(spanSec / Math.max(1, plan.wordCount), 0.15, 2);

  // Candidate cut points: the middle of every real pause, plus the start and end of the speech.
  const pauses: number[] = [segments[0].startSec];
  for (let i = 1; i < segments.length; i++) {
    const gap = segments[i].startSec - segments[i - 1].endSec;
    if (gap >= PAUSE_CUT_SEC) pauses.push((segments[i].startSec + segments[i - 1].endSec) / 2);
  }
  pauses.push(segments[segments.length - 1].endSec);

  const bounds: number[] = [pauses[0]];
  let cursor = pauses[0];
  for (const sentence of plan.sentences) {
    const estimate = Math.max(0.3, (sentence.wordEnd - sentence.wordStart) * secPerWord);
    const desired = clamp(cursor + estimate, cursor + 0.2, durationSec);
    // A cut may move a little to find a pause, but never so far that it eats the next sentence.
    const reach = opts.toleranceSec ?? clamp(estimate * 0.6, 1.5, 4);
    let cut = desired;
    let best = Number.POSITIVE_INFINITY;
    for (const pause of pauses) {
      if (pause <= cursor + 0.4 || pause >= durationSec) continue;
      const distance = Math.abs(pause - desired);
      if (distance <= reach && distance < best) {
        best = distance;
        cut = pause;
      }
    }
    bounds.push(cut);
    cursor = cut;
  }
  // The last sentence ends where the speech ends, not at an estimate.
  bounds[bounds.length - 1] = segments[segments.length - 1].endSec;

  // Keep the boundaries strictly increasing: a bad estimate must not produce a negative slice.
  for (let i = 1; i < bounds.length; i++) bounds[i] = Math.max(bounds[i], bounds[i - 1] + 0.2);
  for (let i = bounds.length - 2; i >= 0; i--) bounds[i] = Math.min(bounds[i], bounds[i + 1] - 0.2);

  const chunks: TakeChunk[] = [];
  for (let i = 0; i < plan.sentences.length; i++) {
    const startSec = Math.max(0, bounds[i]);
    const endSec = Math.min(durationSec, bounds[i + 1]);
    if (endSec - startSec < 0.15) continue; // the learner stopped before this sentence
    // A slice of silence is not an attempt: leave the sentence missing instead of scoring a pause.
    const voiced = segments.reduce(
      (sum, s) => sum + Math.max(0, Math.min(endSec, s.endSec) - Math.max(startSec, s.startSec)),
      0,
    );
    if (voiced < MIN_SPEECH_SEC) continue;
    const sentence = plan.sentences[i];
    chunks.push({
      index: chunks.length,
      sentenceIds: [sentence.id],
      text: sentence.text,
      wordCount: sentence.wordEnd - sentence.wordStart,
      startSample: Math.round(startSec * sampleRate),
      endSample: Math.round(endSec * sampleRate),
      startSec,
      endSec,
    });
  }
  return chunks;
}
