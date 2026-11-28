"use client";

// The v2 report: which words came through, which sounds were wrong, and what to do about it.
//
// Used under the single-sentence Azure check, after each conversation turn, and for every sentence of a passage. The
// data comes from src/lib/speaking (UtteranceFeedback); this file only draws it.

import { useState } from "react";
import { Bi, useLang } from "@/components/home/lang";
import type { Bilingual } from "@/lib/intonation/types";
import type { Reliability, SoundWeakness, UtteranceFeedback, WordStatus } from "@/lib/speaking/types";

export const WORD_TONE: Record<WordStatus, string> = {
  good: "text-good",
  fair: "text-warn",
  weak: "text-bad underline decoration-2 underline-offset-4",
  missing: "text-muted line-through decoration-2",
  extra: "text-accent italic",
  unclear: "text-warn underline decoration-dotted decoration-2 underline-offset-4",
};

export const SOUND_DOT: Record<string, string> = {
  good: "bg-good",
  fair: "bg-warn",
  weak: "bg-bad",
  missing: "bg-bad",
  unknown: "bg-line",
};

export const STATUS_WORD: Record<WordStatus, Bilingual> = {
  good: { en: "clear", th: "ชัด" },
  fair: { en: "almost", th: "เกือบชัด" },
  weak: { en: "needs work", th: "ต้องแก้" },
  missing: { en: "not heard", th: "ไม่ได้ยิน" },
  extra: { en: "added", th: "เพิ่มมา" },
  unclear: { en: "unclear", th: "ไม่ชัด" },
};

function scoreTone(value: number | null): string {
  if (value === null) return "text-muted";
  return value >= 80 ? "text-good" : value >= 60 ? "text-warn" : "text-bad";
}

function fmt(value: number | null): string {
  return value === null ? "–" : String(Math.round(value));
}

/** The reliability gate. Nothing else in the report should be read as a verdict when this is red. */
export function ReliabilityNote({ reliability }: { reliability: Reliability }) {
  if (reliability.ok && reliability.reasons.length === 0) return null;
  return (
    <div className={`rounded-xl p-3 text-sm font-semibold ${reliability.ok ? "bg-warn-soft text-warn" : "bg-bad-soft text-bad"}`} role="status">
      <p className="font-black">
        <Bi lead="en"
          text={
            reliability.ok
              ? { en: "Read this as a guide, not a verdict.", th: "ใช้เป็นแนวทาง ไม่ใช่คำตัดสิน" }
              : { en: "This take can't be scored fairly.", th: "เทคนี้ให้คะแนนอย่างยุติธรรมไม่ได้" }
          }
        />
      </p>
      {reliability.reasons.length > 0 && (
        <ul className="mt-1 list-disc pl-5">
          {reliability.reasons.map((reason, i) => (
            <li key={i}>
              <Bi lead="en" text={reason} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** The sounds that went wrong, weakest first, with the physical instruction for each. */
export function SoundFixes({
  weaknesses,
  hints = [],
  max = 3,
}: {
  weaknesses: readonly SoundWeakness[];
  hints?: readonly Bilingual[];
  max?: number;
}) {
  const lang = useLang();
  const shown = weaknesses.slice(0, max);
  if (shown.length === 0 && hints.length === 0) {
    return (
      <p className="rounded-xl bg-good-soft p-3 text-sm font-bold text-good">
        <Bi lead="en" text={{ en: "Every sound came through clearly.", th: "ทุกเสียงชัดเจนดี" }} />
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-black uppercase tracking-wider text-muted">
        <Bi lead="en" text={{ en: "Sounds to fix", th: "เสียงที่ควรแก้" }} />
      </h3>
      {shown.length > 0 && (
        <ul className="flex flex-col gap-2">
          {shown.map((w) => {
            const heard = w.confusions[0];
            return (
              <li key={w.sound} className="rounded-xl border-2 border-line p-3">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                  <span className="ipa text-lg font-black text-bad">/{w.sound}/</span>
                  {heard && (
                    <span className="text-sm font-bold text-muted">
                      {heard.heard === "(dropped)" ? (
                        <Bi lead="en" text={{ en: "was not said", th: "ไม่ได้ออกเสียง" }} inline className="flex-row! gap-1" />
                      ) : (
                        <>
                          <span aria-hidden>→ </span>
                          <span className="ipa">/{heard.heard}/</span>
                        </>
                      )}
                    </span>
                  )}
                  <span className="ml-auto rounded-full bg-bg px-2 py-0.5 text-xs font-extrabold tabular-nums text-muted">
                    {lang === "th" ? `ผิด ${w.weak}/${w.attempts} ครั้ง` : `${w.weak} of ${w.attempts} tries`}
                  </span>
                </div>
                <p className="mt-1 text-sm font-semibold">
                  <Bi lead="en" text={w.hint} subClassName="text-muted" />
                </p>
              </li>
            );
          })}
        </ul>
      )}
      {hints.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {hints.map((h, i) => (
            <li key={i} className="rounded-xl bg-accent-soft px-3 py-2 text-sm font-semibold text-ink">
              <Bi lead="en" text={h} subClassName="text-muted" />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * One spoken answer: score chips, the word strip with a tap for details, reliability, then the sounds to fix.
 * `compact` drops the score chips and the legend, for a sentence inside a longer passage.
 */
export function SpeakingReport({ feedback, compact = false }: { feedback: UtteranceFeedback; compact?: boolean }) {
  const lang = useLang();
  const [picked, setPicked] = useState<number | null>(null);
  const word = picked === null ? null : feedback.words[picked] ?? null;
  const overall = feedback.overall ?? feedback.accuracy;

  return (
    <div className="flex flex-col gap-3">
      {!compact && (
        <div className="flex flex-wrap items-center gap-2">
          <div className="rounded-xl bg-accent-soft px-3 py-2 text-center">
            <div className={`text-2xl font-black tabular-nums leading-none ${scoreTone(overall)}`}>{fmt(overall)}</div>
            <div className="text-[0.7rem] font-extrabold uppercase tracking-wide text-muted">
              <Bi lead="en" text={{ en: "Overall", th: "รวม" }} />
            </div>
          </div>
          {(
            [
              [{ en: "Sounds", th: "เสียง" }, feedback.accuracy],
              [{ en: "Fluency", th: "ความลื่นไหล" }, feedback.fluency],
              [{ en: "Tune", th: "ทำนอง" }, feedback.prosody],
              [{ en: "Complete", th: "ครบถ้วน" }, feedback.completeness],
            ] as const
          ).map(([label, value]) =>
            value === null ? null : (
              <div key={label.en} className="rounded-xl bg-bg px-3 py-2 text-center">
                <div className={`text-lg font-black tabular-nums leading-none ${scoreTone(value)}`}>{fmt(value)}</div>
                <div className="text-[0.7rem] font-extrabold uppercase tracking-wide text-muted">{lang === "th" ? label.th : label.en}</div>
              </div>
            ),
          )}
        </div>
      )}

      <ReliabilityNote reliability={feedback.reliability} />

      <div>
        <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-xl font-bold leading-relaxed" aria-label="What you said">
          {feedback.words.map((w, i) => (
            <button
              key={`${w.index}-${i}`}
              type="button"
              onClick={() => setPicked(picked === i ? null : i)}
              aria-pressed={picked === i}
              aria-label={`${w.text}: ${STATUS_WORD[w.status][lang]}`}
              className={`rounded-lg px-1 py-0.5 text-left transition-colors hover:bg-line/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${WORD_TONE[w.status]} ${picked === i ? "bg-accent-soft" : ""}`}
            >
              {w.status === "extra" && <span aria-hidden>+</span>}
              {w.text}
            </button>
          ))}
        </p>
        {!compact && (
          <p className="mt-1 text-xs font-semibold text-muted">
            <Bi lead="en"
              text={{
                en: "Tap a word for its sounds. Green clear · amber almost · red needs work · struck not heard.",
                th: "แตะที่คำเพื่อดูเสียง เขียว=ชัด เหลือง=เกือบชัด แดง=ต้องแก้ ขีดฆ่า=ไม่ได้ยิน",
              }}
            />
          </p>
        )}
      </div>

      {word && (
        <div className="pop-in flex flex-col gap-2 rounded-xl bg-accent-soft p-3" role="status">
          <div className="flex flex-wrap items-baseline gap-2">
            <span className="text-lg font-black">{word.text}</span>
            <span className="text-xs font-extrabold uppercase tracking-wide text-muted">{STATUS_WORD[word.status][lang]}</span>
            {word.heard && word.heard !== word.text && (
              <span className="text-sm font-bold text-warn">
                <Bi lead="en" text={{ en: "heard", th: "ได้ยินเป็น" }} inline className="flex-row! gap-1" /> “{word.heard}”
              </span>
            )}
          </div>
          {word.sounds.length > 0 ? (
            <ul className="flex flex-wrap gap-2">
              {word.sounds.map((s, i) => (
                <li key={i} className="flex items-center gap-1.5 rounded-lg bg-card px-2 py-1 text-sm font-bold">
                  <span aria-hidden className={`size-2.5 shrink-0 rounded-full ${SOUND_DOT[s.status] ?? "bg-line"}`} />
                  <span className="ipa">/{s.expected}/</span>
                  {s.heard && s.heard !== s.expected && (
                    <>
                      <span aria-hidden className="text-muted">→</span>
                      <span className="ipa text-bad">/{s.heard}/</span>
                    </>
                  )}
                  {s.status === "missing" && <span className="text-xs text-muted">({lang === "th" ? "ไม่ได้ออกเสียง" : "not said"})</span>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm font-semibold text-muted">
              <Bi lead="en" text={{ en: "No sound detail for this word.", th: "ไม่มีรายละเอียดเสียงของคำนี้" }} />
            </p>
          )}
          {word.hints.length > 0 && (
            <ul className="flex flex-col gap-1">
              {word.hints.map((h, i) => (
                <li key={i} className="text-sm font-semibold">
                  <Bi lead="en" text={h} subClassName="text-muted" />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <SoundFixes weaknesses={feedback.weakestSounds} hints={feedback.hints} max={compact ? 2 : 3} />
    </div>
  );
}
