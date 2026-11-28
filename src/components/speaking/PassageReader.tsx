"use client";

// Read a whole passage in one take, then see it marked sentence by sentence.
//
// The capability is in src/lib/speaking (plan, segments, merge) and src/lib/azure/longform.ts (record → cut → score).
// This screen only chooses a passage, opens the mic and draws the report.

import { useMemo, useRef, useState } from "react";
import { Bi, useLang } from "@/components/home/lang";
import { TopBar } from "@/components/home/TopBar";
import { useProgress } from "@/components/home/useProgress";
import { MicCheckButton } from "@/components/mic/MicCheckButton";
import { MicGateDialog } from "@/components/mic/MicGateDialog";
import { loadMicProfile } from "@/components/mic/micProfile";
import { MynaBot } from "@/components/mascot/MynaBot";
import { micGate, type GateReason } from "@/lib/audio/micProfile";
import { planPassage } from "@/lib/speaking/passage";
import type { PassagePlan } from "@/lib/speaking/types";
import { SpeakingReport, SoundFixes } from "./SpeakingReport";
import { MAX_PASSAGE_SEC, useLongTake } from "./useLongTake";

const SAMPLES: { id: string; title: { en: string; th: string }; text: string }[] = [
  {
    id: "cafe",
    title: { en: "At the café", th: "ที่ร้านกาแฟ" },
    text: "Good morning! Would you like coffee or tea? I'd like a cup of coffee, please. Is that all? Yes, thank you.",
  },
  {
    id: "intro",
    title: { en: "Introducing yourself", th: "แนะนำตัว" },
    text: "Hi, my name is Mali. I am a student at Chulalongkorn University. I like playing football, tennis, and volleyball.",
  },
  {
    id: "weekend",
    title: { en: "Weekend plans", th: "แผนวันหยุด" },
    text: "If it rains on Saturday, we will stay home. Otherwise, we are going to the market. Do you want to come with us?",
  },
];

const MAX_WORDS = 180;

const ERROR_TEXT: Record<"no_speech" | "unconfigured" | "rate" | "error", { en: string; th: string }> = {
  no_speech: {
    en: "I didn't hear enough speech. Read the passage a little closer to the mic, then tap to stop.",
    th: "ไม่ได้ยินเสียงพูดมากพอ ลองอ่านให้ใกล้ไมค์ขึ้นอีกนิด แล้วแตะเพื่อหยุด",
  },
  unconfigured: {
    en: "Sentence scoring isn't set up on this server yet. You can still read the passage aloud.",
    th: "เซิร์ฟเวอร์นี้ยังไม่ได้ตั้งค่าการให้คะแนนประโยค แต่ยังอ่านออกเสียงได้",
  },
  rate: { en: "Too many tries. Wait a minute and try again.", th: "ลองบ่อยเกินไป รอสักครู่แล้วลองใหม่" },
  error: { en: "This take couldn't be scored. Try again.", th: "เทคนี้ให้คะแนนไม่ได้ ลองใหม่อีกครั้ง" },
};

/** Choose a passage (paste or sample), then hand it to the recorder. */
export function PassageReader() {
  const { progress, streak } = useProgress();
  const [draft, setDraft] = useState("");
  const [plan, setPlan] = useState<PassagePlan | null>(null);
  const lang = useLang();

  const preview = useMemo(() => (draft.trim() ? planPassage(draft) : null), [draft]);
  const tooLong = (preview?.wordCount ?? 0) > MAX_WORDS;

  if (plan) {
    return (
      <Reader
        plan={plan}
        onNew={() => {
          setPlan(null);
          setDraft("");
        }}
      />
    );
  }

  return (
    <>
      <TopBar progress={progress} streak={streak} />
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-5 px-4 pb-6 pt-4">
        <div className="flex items-center gap-3">
          <MynaBot mood="wink" className="size-16 shrink-0" />
          <div className="min-w-0">
            <h1 className="text-3xl font-black tracking-tight">
              <Bi text={{ en: "Read a passage", th: "อ่านเป็นเรื่อง" }} />
            </h1>
            <p className="text-sm font-semibold text-muted">
              <Bi
                text={{ en: "One recording. Every sentence comes back marked, with the sounds to fix.", th: "อัดครั้งเดียว แล้วได้ผลทีละประโยคพร้อมเสียงที่ควรแก้" }}
                subClassName="hidden"
              />
            </p>
          </div>
        </div>

        <label className="flex flex-col gap-2">
          <span className="text-sm font-black uppercase tracking-wider text-muted">
            <Bi text={{ en: "Paste a passage", th: "วางข้อความ" }} />
          </span>
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={6}
            maxLength={900}
            placeholder={lang === "th" ? "วางหรือพิมพ์ภาษาอังกฤษที่นี่…" : "Paste or type some English here…"}
            className="min-h-36 w-full resize-y rounded-2xl border-2 border-line bg-card px-4 py-3 text-lg font-semibold leading-relaxed text-ink placeholder:text-muted focus-visible:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          />
        </label>

        {preview && (
          <p className={`rounded-xl px-3 py-2 text-sm font-semibold ${tooLong ? "bg-warn-soft text-warn" : "bg-accent-soft text-accent"}`} role="status">
            {tooLong ? (
              <Bi
                text={{
                  en: `That is ${preview.wordCount} words. Keep it under ${MAX_WORDS} so the take fits in ${MAX_PASSAGE_SEC} seconds.`,
                  th: `ข้อความยาว ${preview.wordCount} คำ ควรอยู่ภายใต้ ${MAX_WORDS} คำ เพื่อให้อัดได้ภายใน ${MAX_PASSAGE_SEC} วินาที`,
                }}
              />
            ) : (
              <Bi
                text={{
                  en: `${preview.sentences.length} sentence${preview.sentences.length === 1 ? "" : "s"} · ${preview.wordCount} words`,
                  th: `${preview.sentences.length} ประโยค · ${preview.wordCount} คำ`,
                }}
              />
            )}
          </p>
        )}

        <button
          type="button"
          className="btn btn-accent w-full py-4 text-lg tracking-wide disabled:opacity-40"
          disabled={!preview || preview.sentences.length === 0 || tooLong}
          onClick={() => preview && setPlan(preview)}
        >
          <Bi text={{ en: "START READING", th: "เริ่มอ่าน" }} className="items-center leading-tight" subClassName="text-white/80" />
        </button>

        <section className="flex flex-col gap-3">
          <h2 className="text-sm font-black uppercase tracking-wider text-muted">
            <Bi text={{ en: "Or try one", th: "หรือลองอันนี้" }} />
          </h2>
          {SAMPLES.map((s) => (
            <button key={s.id} type="button" onClick={() => setPlan(planPassage(s.text))} className="pick flex flex-col items-start gap-1 px-4 py-3 text-left">
              <span className="font-black">
                <Bi text={s.title} inline className="flex-row! items-baseline gap-2" />
              </span>
              <span className="text-sm font-semibold text-muted">{s.text}</span>
            </button>
          ))}
        </section>
      </main>
    </>
  );
}

function Reader({ plan, onNew }: { plan: PassagePlan; onNew: () => void }) {
  const { progress, streak } = useProgress();
  const lang = useLang();
  const take = useLongTake(plan);
  const [gate, setGate] = useState<GateReason | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const feedback = take.state?.kind === "ok" ? take.state.feedback : null;

  const start = () => {
    const d = micGate(loadMicProfile(), null, Date.now());
    if (d.need && d.reason) setGate(d.reason);
    else void take.start();
  };

  const play = () => {
    if (!take.playbackUrl) return;
    audioRef.current?.pause();
    const a = new Audio(take.playbackUrl);
    audioRef.current = a;
    void a.play().catch(() => undefined);
  };

  const error =
    take.phase === "error"
      ? take.state && take.state.kind !== "ok"
        ? ERROR_TEXT[take.state.kind]
        : take.error
          ? { en: take.error, th: "ใช้ไมค์ไม่ได้ตอนนี้ ลองเช็กไมค์ดู" }
          : ERROR_TEXT.error
      : null;

  const scoring = take.phase === "scoring";

  return (
    <>
      <TopBar progress={progress} streak={streak} />
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-5 px-4 pb-6 pt-4">
        <div className="flex items-center gap-3">
          <MynaBot mood={take.phase === "recording" ? "listening" : feedback ? "happy" : "wink"} className="size-14 shrink-0" />
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-black tracking-tight">
              <Bi text={{ en: "Read the whole passage", th: "อ่านทั้งเรื่อง" }} />
            </h1>
            <p className="text-sm font-semibold text-muted">
              <Bi
                text={{ en: `${plan.sentences.length} sentences · ${plan.wordCount} words · one take`, th: `${plan.sentences.length} ประโยค · ${plan.wordCount} คำ · อัดครั้งเดียว` }}
                subClassName="hidden"
              />
            </p>
          </div>
          <button type="button" className="rounded-xl px-2 py-1 text-sm font-extrabold text-muted hover:bg-line" onClick={onNew}>
            <Bi text={{ en: "New", th: "ใหม่" }} />
          </button>
        </div>

        <div className="card p-4">
          <p className="text-lg font-semibold leading-relaxed">{plan.text}</p>
        </div>

        {take.phase === "recording" ? (
          <button type="button" data-sfx="none" className="btn btn-bad w-full flex-col gap-1 py-5 text-lg" onClick={() => void take.stop()} aria-label={`Stop recording (${take.elapsed.toFixed(1)} seconds)`}>
            <span className="flex h-8 items-end gap-1" aria-hidden>
              {[0, 1, 2, 3, 4, 5, 6].map((k) => (
                <span key={k} className="w-1.5 rounded-full bg-white transition-[height] duration-100" style={{ height: `${18 + 82 * take.level * (0.55 + 0.45 * Math.abs(Math.sin(take.elapsed * 7 + k * 0.9)))}%` }} />
              ))}
            </span>
            <Bi text={{ en: `Tap to stop · ${take.elapsed.toFixed(0)}s / ${MAX_PASSAGE_SEC}s`, th: "แตะเพื่อหยุด" }} className="items-center leading-tight" subClassName="text-white/80" />
          </button>
        ) : scoring ? (
          <p className="rounded-xl bg-accent-soft p-3 text-center font-bold text-accent" role="status">
            {take.progress && take.progress.total > 0 ? (
              <Bi
                text={{
                  en: `Scoring sentence ${Math.min(take.progress.done + 1, take.progress.total)} of ${take.progress.total}…`,
                  th: `กำลังให้คะแนนประโยคที่ ${Math.min(take.progress.done + 1, take.progress.total)} จาก ${take.progress.total}…`,
                }}
              />
            ) : (
              <Bi text={{ en: "Finding the sentences…", th: "กำลังแยกประโยค…" }} />
            )}
          </p>
        ) : (
          <button type="button" className="btn btn-accent w-full gap-3 py-5 text-lg" onClick={start} disabled={take.phase === "starting"}>
            <svg viewBox="0 0 24 24" className="size-8" aria-hidden fill="currentColor">
              <rect x="9" y="3" width="6" height="11" rx="3" />
              <path d="M6 11a6 6 0 0 0 12 0M12 17v4M9 21h6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
            <Bi
              text={
                take.phase === "starting"
                  ? { en: "Opening the mic…", th: "กำลังเปิดไมค์…" }
                  : feedback
                    ? { en: "READ AGAIN", th: "อ่านอีกครั้ง" }
                    : { en: "TAP TO READ", th: "แตะเพื่ออ่าน" }
              }
              className="items-start leading-tight"
              subClassName="text-white/80"
            />
          </button>
        )}

        {error && (
          <div className="rounded-xl bg-bad-soft p-3 text-sm font-semibold text-bad" role="alert">
            <Bi text={error} />
            <MicCheckButton className="mt-3" />
          </div>
        )}

        <MicGateDialog
          open={gate !== null}
          reason={gate ?? "never"}
          onContinue={() => {
            setGate(null);
            void take.start(); // inside the tap: the microphone opens here
          }}
        />

        {feedback && take.state?.kind === "ok" && (
          <section className="pop-in flex flex-col gap-4" aria-label="Passage result · ผลการอ่าน">
            <div className="flex items-center gap-4">
              <MynaBot mood={(feedback.overall ?? 0) >= 80 ? "perfect" : (feedback.overall ?? 0) >= 55 ? "happy" : "wink"} className="size-16 shrink-0" />
              <div className="min-w-0">
                <p className={`text-5xl font-black tabular-nums leading-none ${(feedback.overall ?? 0) >= 80 ? "text-good" : (feedback.overall ?? 0) >= 60 ? "text-warn" : "text-bad"}`}>
                  {feedback.overall === null ? "–" : Math.round(feedback.overall)}
                  <span className="text-2xl text-muted">/100</span>
                </p>
                <p className="mt-1 text-sm font-bold text-muted">
                  <Bi
                    text={{
                      en: `${Math.round(feedback.coverage * 100)}% of the words were heard`,
                      th: `ได้ยิน ${Math.round(feedback.coverage * 100)}% ของคำ`,
                    }}
                    subClassName="hidden"
                  />
                </p>
              </div>
              {take.playbackUrl && (
                <button type="button" className="pick ml-auto flex min-h-12 items-center gap-2 px-3" onClick={play}>
                  <span aria-hidden>▶</span>
                  <Bi text={{ en: "You", th: "คุณ" }} className="font-extrabold" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              {(
                [
                  [{ en: "Sounds", th: "เสียง" }, feedback.accuracy],
                  [{ en: "Fluency", th: "ความลื่นไหล" }, feedback.fluency],
                  [{ en: "Tune", th: "ทำนอง" }, feedback.prosody],
                ] as const
              ).map(([label, value]) =>
                value === null ? null : (
                  <div key={label.en} className="rounded-xl bg-bg px-3 py-2 text-center">
                    <div className={`text-lg font-black tabular-nums leading-none ${value >= 80 ? "text-good" : value >= 60 ? "text-warn" : "text-bad"}`}>{Math.round(value)}</div>
                    <div className="text-[0.7rem] font-extrabold uppercase tracking-wide text-muted">{lang === "th" ? label.th : label.en}</div>
                  </div>
                ),
              )}
            </div>

            <div className={`rounded-xl p-3 text-sm font-semibold ${feedback.reliability.ok ? "bg-good-soft text-good" : "bg-bad-soft text-bad"}`} role="status">
              <Bi
                text={
                  feedback.reliability.ok
                    ? { en: "Every sentence was attempted and heard clearly enough to score.", th: "อ่านครบทุกประโยคและได้ยินชัดพอที่จะให้คะแนน" }
                    : { en: "Some sentences were not read or not heard clearly. The score is a guide.", th: "บางประโยคยังไม่ได้อ่านหรือได้ยินไม่ชัด คะแนนนี้เป็นเพียงแนวทาง" }
                }
              />
              {feedback.reliability.reasons.length > 0 && (
                <ul className="mt-1 list-disc pl-5">
                  {feedback.reliability.reasons.map((r, i) => (
                    <li key={i}>
                      <Bi text={r} />
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <SoundFixes weaknesses={feedback.weakestSounds} hints={feedback.hints} max={3} />

            <ol className="flex flex-col gap-3" data-sfx="none">
              {feedback.sentences.map(({ sentence, feedback: part }) => (
                <li key={sentence.id} className="card flex flex-col gap-2 p-3">
                  <p className="text-sm font-black text-muted">
                    <Bi text={{ en: sentence.id.replace("s", "Sentence "), th: `ประโยคที่ ${sentence.id.replace("s", "")}` }} />
                  </p>
                  <p className="text-base font-semibold leading-snug">{sentence.text}</p>
                  {part ? (
                    <SpeakingReport feedback={part} compact />
                  ) : (
                    <p className="rounded-xl bg-warn-soft px-3 py-2 text-sm font-semibold text-warn">
                      <Bi text={{ en: "Not read in this take.", th: "ยังไม่ได้อ่านในเทคนี้" }} />
                    </p>
                  )}
                </li>
              ))}
            </ol>

            <button type="button" className="btn w-full py-4 text-lg tracking-wide" onClick={take.reset}>
              <Bi text={{ en: "TRY AGAIN", th: "ลองใหม่" }} className="items-center leading-tight" />
            </button>
          </section>
        )}
      </main>
    </>
  );
}
