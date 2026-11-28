"use client";

// One long take for a whole passage: record up to MAX_PASSAGE_SEC, then score it sentence by sentence.
//
// The microphone opens inside the learner's tap (iOS), records at the device's native rate, and the take is cut at the
// learner's pauses after they stop. Nothing is uploaded except the sentence-sized WAVs Azure scores.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { loadMicProfile } from "@/components/mic/micProfile";
import { rmsDb } from "@/lib/audio/quality";
import { micGate } from "@/lib/audio/micProfile";
import { MicError, MicRecorder } from "@/lib/audio/recorder";
import { scoreLongTake, type LongTakeState } from "@/lib/azure/longform";
import type { PassagePlan } from "@/lib/speaking/types";

/** Long enough for a paragraph read at a natural pace, short enough that a forgotten tab does not record forever. */
export const MAX_PASSAGE_SEC = 120;

export type LongPhase = "idle" | "starting" | "recording" | "scoring" | "done" | "error";

export function useLongTake(plan: PassagePlan) {
  const [phase, setPhase] = useState<LongPhase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [state, setState] = useState<LongTakeState | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [level, setLevel] = useState(0);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [micChanged, setMicChanged] = useState(false);

  const planRef = useRef(plan);
  useEffect(() => {
    planRef.current = plan;
  });

  const recRef = useRef<MicRecorder | null>(null);
  const timerRef = useRef<number | null>(null);
  const levelRef = useRef(0);
  const seenRef = useRef(0);
  const goRef = useRef<number | null>(null);
  const stopRef = useRef<() => Promise<void>>(async () => undefined);

  const playbackUrl = useMemo(
    () => (state?.kind === "ok" ? URL.createObjectURL(new Blob([state.playback as BlobPart], { type: "audio/wav" })) : null),
    [state],
  );
  useEffect(() => () => void (playbackUrl && URL.revokeObjectURL(playbackUrl)), [playbackUrl]);

  useEffect(
    () => () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      const rec = recRef.current;
      recRef.current = null;
      void rec?.stop().catch(() => undefined);
    },
    [],
  );

  const stop = useCallback(async () => {
    const rec = recRef.current;
    if (!rec) return;
    recRef.current = null;
    if (timerRef.current) window.clearInterval(timerRef.current);
    timerRef.current = null;
    const go = goRef.current ?? 0;
    goRef.current = null;
    const raw = await rec.stop();
    setPhase("scoring");
    setLevel(0);
    setProgress({ done: 0, total: 0 });
    const result = await scoreLongTake({
      samples: raw.subarray(Math.min(go, raw.length)),
      sampleRate: rec.sampleRate,
      plan: planRef.current,
      onProgress: (done, total) => setProgress({ done, total }),
    });
    setState(result);
    setPhase(result.kind === "ok" ? "done" : "error");
  }, []);
  useEffect(() => {
    stopRef.current = stop;
  });

  /** Call from inside the learner's tap: the browser needs that to open the microphone (iOS). */
  const start = useCallback(async () => {
    setError(null);
    setState(null);
    setElapsed(0);
    setLevel(0);
    setProgress(null);
    seenRef.current = 0;
    goRef.current = null;
    setPhase("starting");
    const rec = new MicRecorder();
    recRef.current = rec;
    try {
      await rec.start({
        onChunk: (chunk, sr) => {
          seenRef.current += chunk.length;
          const go = goRef.current;
          if (go === null) return;
          levelRef.current = Math.max(0, Math.min(1, (rmsDb(chunk) + 60) / 50));
          if ((seenRef.current - go) / sr >= MAX_PASSAGE_SEC) void stopRef.current();
        },
      });
      if (recRef.current !== rec) {
        await rec.stop().catch(() => undefined); // cancelled while the browser asked for the mic
        return;
      }
      setMicChanged(micGate(loadMicProfile(), rec.inputInfo.label, Date.now()).reason === "changed");
      goRef.current = seenRef.current;
      setPhase("recording");
      const t0 = performance.now();
      timerRef.current = window.setInterval(() => {
        setElapsed((performance.now() - t0) / 1000);
        setLevel(levelRef.current);
      }, 100);
    } catch (e) {
      recRef.current = null;
      setError(e instanceof MicError ? e.message : "Couldn't start the microphone.");
      setPhase("error");
    }
  }, []);

  const reset = useCallback(() => {
    setPhase("idle");
    setState(null);
    setError(null);
    setProgress(null);
  }, []);

  return { phase, error, state, elapsed, level, progress, playbackUrl, micChanged, start, stop, reset };
}
