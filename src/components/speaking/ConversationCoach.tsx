"use client";

// Conversation practice: Melobi asks, the learner answers, every answer is scored for sounds, content and fluency.
//
// The assessment is in src/lib/speaking/conversation.ts; the curated situations are in scenarios.ts; a generated one
// comes from /api/conversation (off without an AI key). This screen only drives the turns and draws the report.

import { useCallback, useEffect, useRef, useState } from "react";
import { useAiEnabled } from "@/components/ai/useAiEnabled";
import { Bi, useLang } from "@/components/home/lang";
import { TopBar } from "@/components/home/TopBar";
import { useProgress } from "@/components/home/useProgress";
import { MicCheckButton } from "@/components/mic/MicCheckButton";
import { MicGateDialog } from "@/components/mic/MicGateDialog";
import { loadMicProfile } from "@/components/mic/micProfile";
import { MynaBot } from "@/components/mascot/MynaBot";
import { useReadScore } from "@/components/read/useReadScore";
import { micGate, type GateReason } from "@/lib/audio/micProfile";
import type { AzureAssessment } from "@/lib/azure/parse";
import { assessConversation, assessTurn } from "@/lib/speaking/conversation";
import { SCENARIOS } from "@/lib/speaking/scenarios";
import type { ConversationFeedback, ConversationSpec, TurnFeedback } from "@/lib/speaking/types";
import { SpeakingReport, SoundFixes } from "./SpeakingReport";

const MAX_TOPIC = 120;

const ERROR_TEXT = {
  ai: {
    en: "Melobi couldn't write that conversation. Try one of the ready-made situations.",
    th: "Melobi เขียนบทสนทนานี้ไม่ได้ ลองใช้สถานการณ์ที่เตรียมไว้",
  },
  rate: { en: "Too many tries. Wait a minute and try again.", th: "ลองบ่อยเกินไป รอสักครู่แล้วลองใหม่" },
  other: { en: "That conversation couldn't be loaded. Try again.", th: "โหลดบทสนทนานี้ไม่ได้ ลองใหม่อีกครั้ง" },
} as const;

function scoreTone(value: number | null): string {
  if (value === null) return "text-muted";
  return value >= 80 ? "text-good" : value >= 60 ? "text-warn" : "text-bad";
}

/** Choose a ready-made situation, or write a topic and let the AI build one. */
export function ConversationCoach() {
  const { progress, streak } = useProgress();
  const lang = useLang();
  const aiOn = useAiEnabled("/api/conversation");
  const [topic, setTopic] = useState("");
  const [spec, setSpec] = useState<ConversationSpec | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{ en: string; th: string } | null>(null);

  const generate = async () => {
    const text = topic.replace(/\s+/g, " ").trim();
    if (text.length < 3 || loading) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/conversation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic: text, turns: 5 }),
      });
      if (res.status === 429) {
        setError(ERROR_TEXT.rate);
        return;
      }
      if (!res.ok) {
        setError(ERROR_TEXT.ai);
        return;
      }
      const body = (await res.json()) as { spec?: ConversationSpec };
      if (!body.spec) {
        setError(ERROR_TEXT.ai);
        return;
      }
      setSpec(body.spec);
    } catch {
      setError(ERROR_TEXT.other);
    } finally {
      setLoading(false);
    }
  };

  if (spec) {
    return (
      <Coach
        spec={spec}
        onLeave={() => {
          setSpec(null);
          setTopic("");
        }}
      />
    );
  }

  return (
    <>
      <TopBar progress={progress} streak={streak} />
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-5 px-4 pb-6 pt-4">
        <div className="flex items-center gap-3">
          <MynaBot mood="happy" className="size-16 shrink-0" />
          <div className="min-w-0">
            <h1 className="text-3xl font-black tracking-tight">
              <Bi text={{ en: "Conversation", th: "บทสนทนา" }} />
            </h1>
            <p className="text-sm font-semibold text-muted">
              <Bi
                text={{ en: "Answer Melobi out loud. Get your sounds, content and fluency scored.", th: "ตอบ Melobi ออกเสียง แล้วได้คะแนนทั้งเสียง เนื้อหา และความลื่นไหล" }}
                subClassName="hidden"
              />
            </p>
          </div>
        </div>

        {aiOn && (
          <section className="card flex flex-col gap-3 p-4">
            <label className="flex flex-col gap-2">
              <span className="text-sm font-black uppercase tracking-wider text-muted">
                <Bi text={{ en: "Make your own", th: "สร้างเอง" }} />
              </span>
              <input
                value={topic}
                onChange={(e) => setTopic(e.target.value.slice(0, MAX_TOPIC))}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void generate();
                }}
                placeholder={lang === "th" ? "เช่น ซื้อตั๋วรถไฟ ที่ร้านขายยา" : "e.g. buying a train ticket, at the pharmacy"}
                className="min-h-12 w-full rounded-2xl border-2 border-line bg-card px-4 py-2 text-lg font-semibold text-ink placeholder:text-muted focus-visible:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              />
            </label>
            <button type="button" className="btn btn-accent w-full py-3 text-lg" disabled={topic.trim().length < 3 || loading} onClick={() => void generate()}>
              <Bi
                text={loading ? { en: "Writing the conversation…", th: "กำลังเขียนบทสนทนา…" } : { en: "START", th: "เริ่ม" }}
                className="items-center leading-tight"
                subClassName="text-white/80"
              />
            </button>
            {error && (
              <p className="rounded-xl bg-bad-soft px-3 py-2 text-sm font-semibold text-bad" role="alert">
                <Bi text={error} />
              </p>
            )}
          </section>
        )}

        <section className="flex flex-col gap-3">
          <h2 className="text-sm font-black uppercase tracking-wider text-muted">
            <Bi text={{ en: "Or pick a situation", th: "หรือเลือกสถานการณ์" }} />
          </h2>
          {SCENARIOS.map((s) => (
            <button key={s.id} type="button" onClick={() => setSpec(s)} className="pick flex flex-col items-start gap-1 px-4 py-3 text-left">
              <span className="font-black">
                <Bi text={s.title} inline className="flex-row! items-baseline gap-2" />
              </span>
              <span className="text-sm font-semibold text-muted">
                <Bi text={{ en: `${s.turns.length} turns`, th: `${s.turns.length} คำถาม` }} inline className="flex-row! gap-1" />
              </span>
            </button>
          ))}
        </section>
      </main>
    </>
  );
}

function Coach({ spec, onLeave }: { spec: ConversationSpec; onLeave: () => void }) {
  const { progress, streak } = useProgress();
  const [current, setCurrent] = useState(0);
  const [turns, setTurns] = useState<(TurnFeedback | null)[]>(() => spec.turns.map(() => null));
  const [report, setReport] = useState<ConversationFeedback | null>(null);
  const [gate, setGate] = useState<GateReason | null>(null);
  const [showHint, setShowHint] = useState(false);

  const specRef = useRef(spec);
  useEffect(() => {
    specRef.current = spec;
  });
  const currentRef = useRef(current);
  useEffect(() => {
    currentRef.current = current;
  });

  const onResult = useCallback((index: number, assessment: AzureAssessment) => {
    const turn = specRef.current.turns[index];
    if (!turn) return;
    const feedback = assessTurn(turn, assessment);
    setTurns((prev) => {
      const next = [...prev];
      next[index] = feedback;
      return next;
    });
  }, []);
  const score = useReadScore(onResult);

  const turn = spec.turns[current] ?? null;
  const answered = turns[current] ?? null;
  const done = turns.filter(Boolean).length === spec.turns.length;

  const finish = () => {
    const collected = turns.filter((t): t is TurnFeedback => t !== null);
    setReport(assessConversation(spec, collected));
  };

  const record = () => {
    if (!turn) return;
    const d = micGate(loadMicProfile(), null, Date.now());
    if (d.need && d.reason) setGate(d.reason);
    else void score.start(turn.target, current);
  };

  const next = () => {
    score.reset();
    setShowHint(false);
    if (current + 1 >= spec.turns.length) finish();
    else setCurrent(current + 1);
  };

  const restart = () => {
    score.reset();
    setReport(null);
    setTurns(spec.turns.map(() => null));
    setCurrent(0);
    setShowHint(false);
  };

  if (report) {
    return (
      <>
        <TopBar progress={progress} streak={streak} />
        <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-5 px-4 pb-6 pt-4">
          <ConversationSummary report={report} onAgain={restart} onLeave={onLeave} />
        </main>
      </>
    );
  }

  return (
    <>
      <TopBar progress={progress} streak={streak} />
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-4 px-4 pb-6 pt-4">
        <div className="flex items-center gap-3">
          <MynaBot mood={score.phase === "recording" ? "listening" : answered ? "happy" : "wink"} className="size-14 shrink-0" />
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-black tracking-tight">
              <Bi text={spec.title} inline className="flex-row! items-baseline gap-2" />
            </h1>
            <p className="text-sm font-semibold text-muted">
              <Bi
                text={{ en: `Turn ${current + 1} of ${spec.turns.length}`, th: `คำถามที่ ${current + 1} จาก ${spec.turns.length}` }}
                subClassName="hidden"
              />
            </p>
          </div>
          <button type="button" className="rounded-xl px-2 py-1 text-sm font-extrabold text-muted hover:bg-line" onClick={onLeave}>
            <Bi text={{ en: "Leave", th: "ออก" }} />
          </button>
        </div>

        <div className="flex items-center gap-1.5" aria-hidden>
          {spec.turns.map((t, i) => (
            <span key={t.id} className={`h-2 flex-1 rounded-full ${turns[i] ? "bg-good" : i === current ? "bg-accent" : "bg-line"}`} />
          ))}
        </div>

        {turn && (
          <div className="card flex flex-col gap-2 p-4">
            <p className="text-xs font-black uppercase tracking-wider text-muted">
              <Bi text={{ en: "Melobi", th: "Melobi" }} />
            </p>
            <p className="text-xl font-bold leading-snug">
              <Bi text={turn.prompt} subClassName="mt-1" />
            </p>
            {turn.hint && (
              <div className="mt-1">
                {showHint ? (
                  <p className="rounded-xl bg-accent-soft px-3 py-2 text-sm font-semibold text-ink">
                    <Bi text={turn.hint} subClassName="text-muted" />
                  </p>
                ) : (
                  <button type="button" className="text-sm font-extrabold text-accent hover:underline" onClick={() => setShowHint(true)}>
                    <Bi text={{ en: "Need a hint?", th: "ขอคำใบ้" }} />
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {score.phase === "recording" ? (
          <button type="button" data-sfx="none" className="btn btn-bad w-full flex-col gap-1 py-5 text-lg" onClick={() => void score.stop()} aria-label={`Stop recording (${score.elapsed.toFixed(1)} seconds)`}>
            <span className="flex h-8 items-end gap-1" aria-hidden>
              {[0, 1, 2, 3, 4, 5, 6].map((k) => (
                <span key={k} className="w-1.5 rounded-full bg-white transition-[height] duration-100" style={{ height: `${18 + 82 * score.level * (0.55 + 0.45 * Math.abs(Math.sin(score.elapsed * 7 + k * 0.9)))}%` }} />
              ))}
            </span>
            <Bi text={{ en: `Tap to stop · ${score.elapsed.toFixed(0)}s`, th: "แตะเพื่อหยุด" }} className="items-center leading-tight" subClassName="text-white/80" />
          </button>
        ) : score.phase === "scoring" || score.phase === "starting" ? (
          <p className="rounded-xl bg-accent-soft p-3 text-center font-bold text-accent" role="status">
            <Bi text={score.phase === "scoring" ? { en: "Scoring your answer…", th: "กำลังให้คะแนนคำตอบ…" } : { en: "Opening the mic…", th: "กำลังเปิดไมค์…" }} />
          </p>
        ) : answered ? (
          <button type="button" className="btn btn-accent w-full py-4 text-lg" onClick={next}>
            <Bi
              text={current + 1 >= spec.turns.length ? { en: "SEE MY RESULT", th: "ดูผลของฉัน" } : { en: "NEXT QUESTION", th: "คำถามต่อไป" }}
              className="items-center leading-tight"
              subClassName="text-white/80"
            />
          </button>
        ) : (
          <button type="button" className="btn btn-accent w-full gap-3 py-5 text-lg" onClick={record}>
            <svg viewBox="0 0 24 24" className="size-8" aria-hidden fill="currentColor">
              <rect x="9" y="3" width="6" height="11" rx="3" />
              <path d="M6 11a6 6 0 0 0 12 0M12 17v4M9 21h6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
            <Bi text={{ en: "TAP TO ANSWER", th: "แตะเพื่อตอบ" }} className="items-start leading-tight" subClassName="text-white/80" />
          </button>
        )}

        {score.phase === "error" && score.error && (
          <div className="rounded-xl bg-bad-soft p-3 text-sm font-semibold text-bad" role="alert">
            <Bi text={score.error} />
            <MicCheckButton className="mt-3" />
          </div>
        )}

        {score.micChanged && score.phase !== "recording" && (
          <div className="flex flex-wrap items-center gap-3 rounded-xl bg-warn-soft p-3 text-sm font-semibold text-warn" role="status">
            <Bi text={{ en: "This looks like a different microphone. A quick check keeps your score fair.", th: "ดูเหมือนเป็นไมค์คนละตัว เช็กสั้น ๆ เพื่อให้คะแนนยุติธรรม" }} className="min-w-0 flex-1" />
            <MicCheckButton />
          </div>
        )}

        <MicGateDialog
          open={gate !== null}
          reason={gate ?? "never"}
          onContinue={() => {
            setGate(null);
            if (turn) void score.start(turn.target, current);
          }}
        />

        {answered && (
          <section className="pop-in flex flex-col gap-3" aria-label="Answer result">
            <div className="flex flex-wrap items-center gap-2">
              <ScorePill label={{ en: "Sounds", th: "เสียง" }} value={answered.utterance.accuracy} />
              <ScorePill label={{ en: "Content", th: "เนื้อหา" }} value={answered.contentScore} />
              <ScorePill label={{ en: "Fluency", th: "ความลื่นไหล" }} value={answered.utterance.fluency} />
              {answered.matchedText && (
                <span className="ml-auto rounded-full bg-bg px-2 py-1 text-xs font-extrabold text-muted">
                  {answered.isVariant ? <Bi text={{ en: "an accepted answer", th: "คำตอบที่ยอมรับได้" }} inline /> : <Bi text={{ en: "model answer", th: "คำตอบตัวอย่าง" }} inline />}
                </span>
              )}
            </div>
            {answered.missingKeyPhrases.length > 0 && (
              <p className="rounded-xl bg-warn-soft px-3 py-2 text-sm font-semibold text-warn">
                <Bi
                  text={{
                    en: `Include ${answered.missingKeyPhrases.map((p) => `“${p}”`).join(", ")} to answer the question fully.`,
                    th: `ควรมี ${answered.missingKeyPhrases.map((p) => `“${p}”`).join(", ")} เพื่อตอบคำถามให้ครบ`,
                  }}
                />
              </p>
            )}
            <SpeakingReport feedback={answered.utterance} />
            <button
              type="button"
              className="pick min-h-12 px-3 text-sm font-extrabold text-accent"
              onClick={() => {
                score.reset();
                void score.start(answered.matchedText, current);
              }}
            >
              <Bi text={{ en: "Say it again", th: "พูดอีกครั้ง" }} />
            </button>
          </section>
        )}

        {done && !answered && (
          <button type="button" className="btn w-full py-4" onClick={finish}>
            <Bi text={{ en: "SEE MY RESULT", th: "ดูผลของฉัน" }} />
          </button>
        )}
      </main>
    </>
  );
}

function ScorePill({ label, value }: { label: { en: string; th: string }; value: number | null }) {
  const lang = useLang();
  return (
    <div className="rounded-xl bg-bg px-3 py-2 text-center">
      <div className={`text-lg font-black tabular-nums leading-none ${scoreTone(value)}`}>{value === null ? "–" : Math.round(value)}</div>
      <div className="text-[0.7rem] font-extrabold uppercase tracking-wide text-muted">{label[lang]}</div>
    </div>
  );
}

function ConversationSummary({ report, onAgain, onLeave }: { report: ConversationFeedback; onAgain: () => void; onLeave: () => void }) {
  const mood = (report.overall ?? 0) >= 80 ? "perfect" : (report.overall ?? 0) >= 55 ? "happy" : "wink";
  return (
    <section className="pop-in flex flex-col gap-4" aria-label="Conversation result">
      <div className="flex items-center gap-4">
        <MynaBot mood={mood} className="size-16 shrink-0" />
        <div className="min-w-0">
          <h1 className="text-xl font-black tracking-tight">
            <Bi text={report.title} inline className="flex-row! items-baseline gap-2" />
          </h1>
          <p className={`text-5xl font-black tabular-nums leading-none ${scoreTone(report.overall)}`}>
            {report.overall === null ? "–" : Math.round(report.overall)}
            <span className="text-2xl text-muted">/100</span>
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <ScorePill label={{ en: "Sounds", th: "เสียง" }} value={report.pronunciation} />
        <ScorePill label={{ en: "Content", th: "เนื้อหา" }} value={report.content} />
        <ScorePill label={{ en: "Fluency", th: "ความลื่นไหล" }} value={report.fluency} />
      </div>

      <div className={`rounded-xl p-3 text-sm font-semibold ${report.reliability.ok ? "bg-good-soft text-good" : "bg-bad-soft text-bad"}`} role="status">
        <Bi
          text={
            report.reliability.ok
              ? { en: "Every question was answered and heard clearly enough to score.", th: "ตอบครบทุกคำถามและได้ยินชัดพอที่จะให้คะแนน" }
              : { en: "Some answers were skipped or not heard clearly. The score is a guide.", th: "บางคำถามยังไม่ได้ตอบหรือได้ยินไม่ชัด คะแนนนี้เป็นเพียงแนวทาง" }
          }
        />
        {report.reliability.reasons.length > 0 && (
          <ul className="mt-1 list-disc pl-5">
            {report.reliability.reasons.map((r, i) => (
              <li key={i}>
                <Bi text={r} />
              </li>
            ))}
          </ul>
        )}
      </div>

      {report.topFixes.length > 0 && (
        <div className="flex flex-col gap-2">
          <h2 className="text-sm font-black uppercase tracking-wider text-muted">
            <Bi text={{ en: "Work on this", th: "สิ่งที่ควรฝึก" }} />
          </h2>
          <ul className="flex flex-col gap-2">
            {report.topFixes.map((fix, i) => (
              <li key={i} className="rounded-xl bg-accent-soft px-3 py-2 text-sm font-semibold text-ink">
                <Bi text={fix} subClassName="text-muted" />
              </li>
            ))}
          </ul>
        </div>
      )}

      <SoundFixes weaknesses={report.weakestSounds} max={3} />

      <ol className="flex flex-col gap-3" data-sfx="none">
        {report.turns.map((t, i) => (
          <li key={t.id} className="card flex flex-col gap-2 p-3">
            <p className="text-xs font-black uppercase tracking-wider text-muted">
              <Bi text={{ en: `Turn ${i + 1}`, th: `คำถามที่ ${i + 1}` }} />
            </p>
            <p className="text-base font-bold leading-snug">
              <Bi text={t.prompt} subClassName="mt-0.5" />
            </p>
            <p className="rounded-xl bg-bg px-3 py-2 text-sm font-semibold text-muted">
              <Bi text={{ en: `You said: “${t.heard}”`, th: `คุณพูดว่า: “${t.heard}”` }} />
            </p>
            <SpeakingReport feedback={t.utterance} compact />
          </li>
        ))}
      </ol>

      <div className="grid grid-cols-2 gap-3">
        <button type="button" className="pick min-h-12 font-extrabold" onClick={onLeave}>
          <Bi text={{ en: "Another situation", th: "สถานการณ์อื่น" }} />
        </button>
        <button type="button" className="btn py-4 text-lg" onClick={onAgain}>
          <Bi text={{ en: "TRY AGAIN", th: "ลองใหม่" }} className="items-center leading-tight" />
        </button>
      </div>
    </section>
  );
}
