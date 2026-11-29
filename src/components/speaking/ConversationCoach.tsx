"use client";

// Chat with Melobi: a conversation that feels like a chat, not a worksheet.
//
// Melobi asks on the left, the learner answers out loud, and the answer appears on the right with the sounds marked.
// There is no fixed answer: Azure runs in unscripted mode (empty reference), so the words the learner actually said
// are the answer. Content is judged separately (when the AI feedback route is on), and every turn ends with one
// professional way to say it. The pure scoring lives in src/lib/speaking/conversation.ts.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAiEnabled } from "@/components/ai/useAiEnabled";
import { Bi, useLang } from "@/components/home/lang";
import { TopBar } from "@/components/home/TopBar";
import { useProgress } from "@/components/home/useProgress";
import { MicCheckButton } from "@/components/mic/MicCheckButton";
import { MicGateDialog } from "@/components/mic/MicGateDialog";
import { loadMicProfile } from "@/components/mic/micProfile";
import { MynaBot } from "@/components/mascot/MynaBot";
import { Immersive } from "@/components/nav/TabBar";
import { useReadScore } from "@/components/read/useReadScore";
import { micGate, type GateReason } from "@/lib/audio/micProfile";
import type { AzureAssessment } from "@/lib/azure/parse";
import type { Bilingual } from "@/lib/intonation/types";
import { soundOf } from "@/lib/ipa/sounds";
import { assessChat, assessHeardTurn, practiceItems } from "@/lib/speaking/conversation";
import { SCENARIOS } from "@/lib/speaking/scenarios";
import type {
  ChatFeedback,
  ChatTurnFeedback,
  ConversationSpec,
  ConversationTurnSpec,
  HeardWordFeedback,
  PracticeItem,
  ProfessionalSuggestion,
} from "@/lib/speaking/types";
import { ReliabilityNote, SOUND_DOT, SoundFixes, STATUS_WORD, WORD_TONE } from "./SpeakingReport";
import { useVoice, type Voice } from "./useVoice";

const MAX_TOPIC = 120;

const ERROR_TEXT = {
  ai: {
    en: "Melobi couldn't write that conversation. Try one of the ready-made situations.",
    th: "Melobi เขียนบทสนทนานี้ไม่ได้ ลองใช้สถานการณ์ที่เตรียมไว้",
  },
  rate: { en: "Too many tries. Wait a minute and try again.", th: "ลองบ่อยเกินไป รอสักครู่แล้วลองใหม่" },
  other: { en: "That conversation couldn't be loaded. Try again.", th: "โหลดบทสนทนานี้ไม่ได้ ลองใหม่อีกครั้ง" },
} as const;

const CHAT_ERRORS = {
  nomatch: {
    en: "I didn't hear an answer. Tap the mic and say your answer in your own words.",
    th: "ยังไม่ได้ยินคำตอบ แตะไมค์แล้วตอบด้วยคำพูดของคุณเอง",
  },
  short: { en: "That was very short. Say at least a few words.", th: "สั้นเกินไป ลองพูดอย่างน้อยสองสามคำ" },
} as const;

const INTRO: Bilingual = {
  en: "Hi! I'll ask a question and you answer out loud, in your own words. There is no one right answer. After each answer I'll show what I heard and one professional way to say it.",
  th: "สวัสดี! เราจะถามคำถาม แล้วคุณตอบออกเสียงด้วยคำพูดของคุณเอง ไม่มีคำตอบเดียวที่ถูก หลังตอบแต่ละครั้ง เราจะแสดงสิ่งที่ได้ยินและอีกวิธีหนึ่งที่ดูเป็นมืออาชีพ",
};

function scoreTone(value: number | null): string {
  if (value === null) return "text-muted";
  return value >= 80 ? "text-good" : value >= 60 ? "text-warn" : "text-bad";
}

/** Choose a ready-made situation, or write a topic and let the AI build one. */
export function ConversationCoach() {
  const { progress, streak } = useProgress();
  const lang = useLang();
  const aiOn = useAiEnabled("/api/conversation");
  const feedbackOn = useAiEnabled("/api/conversation/feedback");
  const [topic, setTopic] = useState("");
  const [spec, setSpec] = useState<ConversationSpec | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Bilingual | null>(null);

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
      <Chat
        spec={spec}
        feedbackOn={feedbackOn}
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
              <Bi lead="en" text={{ en: "Chat with Melobi", th: "คุยกับ Melobi" }} />
            </h1>
            <p className="text-sm font-semibold text-muted">
              <Bi lead="en" text={INTRO} subClassName="mt-1" />
            </p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center">
          {[
            { en: "Melobi asks", th: "Melobi ถาม" },
            { en: "You answer", th: "คุณตอบ" },
            { en: "See what to fix", th: "ดูสิ่งที่ต้องแก้" },
          ].map((step) => (
            <div key={step.en} className="rounded-xl border-2 border-line bg-card px-2 py-2 text-xs font-extrabold text-muted">
              <Bi lead="en" text={step} />
            </div>
          ))}
        </div>

        {aiOn && (
          <section className="card flex flex-col gap-3 p-4">
            <label className="flex flex-col gap-2">
              <span className="text-sm font-black uppercase tracking-wider text-muted">
                <Bi lead="en" text={{ en: "Make your own", th: "สร้างเอง" }} />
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
                lead="en"
                text={loading ? { en: "Writing the conversation…", th: "กำลังเขียนบทสนทนา…" } : { en: "START", th: "เริ่ม" }}
                className="items-center leading-tight"
                subClassName="text-white/80"
              />
            </button>
            {error && (
              <p className="rounded-xl bg-bad-soft px-3 py-2 text-sm font-semibold text-bad" role="alert">
                <Bi lead="en" text={error} />
              </p>
            )}
          </section>
        )}

        <section className="flex flex-col gap-3">
          <h2 className="text-sm font-black uppercase tracking-wider text-muted">
            <Bi lead="en" text={{ en: "Pick a situation", th: "เลือกสถานการณ์" }} />
          </h2>
          {SCENARIOS.map((s) => (
            <button key={s.id} type="button" onClick={() => setSpec(s)} className="pick flex flex-col items-start gap-1 px-4 py-3 text-left">
              <span className="font-black">
                <Bi lead="en" text={s.title} inline className="flex-row! items-baseline gap-2" />
              </span>
              <span className="text-sm font-semibold text-muted">
                <Bi lead="en" text={{ en: `${s.turns.length} questions`, th: `${s.turns.length} คำถาม` }} inline className="flex-row! gap-1" />
              </span>
            </button>
          ))}
        </section>
      </main>
    </>
  );
}

function Chat({ spec, onLeave, feedbackOn }: { spec: ConversationSpec; onLeave: () => void; feedbackOn: boolean }) {
  const { progress, streak } = useProgress();
  const [current, setCurrent] = useState(0);
  const [turns, setTurns] = useState<(ChatTurnFeedback | null)[]>(() => spec.turns.map(() => null));
  const [showReport, setShowReport] = useState(false);
  const [gate, setGate] = useState<GateReason | null>(null);
  const [showHint, setShowHint] = useState(false);
  const [picked, setPicked] = useState<{ turn: number; word: number } | null>(null);
  /** The 16 kHz WAV Azure scored, keyed by turn id. Kept in memory only; never uploaded or stored. */
  const [audios, setAudios] = useState<Record<string, Uint8Array>>({});
  const voice = useVoice();

  const specRef = useRef(spec);
  useEffect(() => {
    specRef.current = spec;
  });
  const feedbackOnRef = useRef(feedbackOn);
  useEffect(() => {
    feedbackOnRef.current = feedbackOn;
  });
  const endRef = useRef<HTMLDivElement>(null);

  /** Replace the curated suggestion with one tailored to what the learner actually said. Failures keep the curated one. */
  const improve = useCallback(async (index: number, turnSpec: ConversationTurnSpec, heard: string) => {
    try {
      const res = await fetch("/api/conversation/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: turnSpec.prompt.en, heard, target: turnSpec.target }),
      });
      if (!res.ok) return;
      const body = (await res.json()) as {
        feedback?: { suggestion?: string; why?: Bilingual; contentScore?: number; contentNote?: Bilingual | null };
      };
      const f = body.feedback;
      const text = f?.suggestion;
      const why = f?.why;
      if (!text || !why) return;
      const contentScore = f?.contentScore;
      const contentNote = f?.contentNote;
      setTurns((prev) => {
        const old = prev[index];
        if (!old || old.heard !== heard) return prev; // a retry replaced this answer
        const next = [...prev];
        next[index] = {
          ...old,
          suggestion: { text, why, source: "ai" },
          contentScore: typeof contentScore === "number" ? contentScore : old.contentScore,
          contentNote: contentNote ?? old.contentNote,
        };
        return next;
      });
    } catch {
      // keep the curated suggestion
    }
  }, []);

  const onResult = useCallback(
    (index: number, assessment: AzureAssessment, wav: Uint8Array) => {
      const turnSpec = specRef.current.turns[index];
      if (!turnSpec) return;
      const feedback = assessHeardTurn(turnSpec, assessment);
      setTurns((prev) => {
        const next = [...prev];
        next[index] = feedback;
        return next;
      });
      setAudios((prev) => ({ ...prev, [turnSpec.id]: wav }));
      if (feedbackOnRef.current && feedback.heard) void improve(index, turnSpec, feedback.heard);
    },
    [improve],
  );
  const score = useReadScore(onResult);

  const turn = spec.turns[current] ?? null;
  const answered = turns[current] ?? null;
  const answeredCount = turns.filter(Boolean).length;
  const report = useMemo(
    () => assessChat(spec, turns.filter((t): t is ChatTurnFeedback => t !== null)),
    [spec, turns],
  );
  const pickedWord = picked ? (turns[picked.turn]?.utterance.words[picked.word] ?? null) : null;

  useEffect(() => {
    if (current === 0 && answeredCount === 0) return;
    endRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [current, answeredCount, score.phase]);

  const record = () => {
    if (!turn) return;
    voice.stop();
    setPicked(null);
    const d = micGate(loadMicProfile(), null, Date.now());
    if (d.need && d.reason) setGate(d.reason);
    else void score.start("", current, { short: CHAT_ERRORS.short, nomatch: CHAT_ERRORS.nomatch, minSec: 0.25 });
  };

  const next = () => {
    voice.stop();
    score.reset();
    setShowHint(false);
    setPicked(null);
    if (current + 1 >= spec.turns.length) setShowReport(true);
    else setCurrent((c) => c + 1);
  };

  const restart = () => {
    voice.stop();
    score.reset();
    setTurns(spec.turns.map(() => null));
    setAudios({});
    setCurrent(0);
    setShowHint(false);
    setPicked(null);
    setShowReport(false);
  };

  /** One voice at a time: tapping what is already playing stops it. */
  const isPlaying = (id: string) => voice.playing?.id === id;

  const say = (id: string, text: string, slow = false) => {
    if (isPlaying(id)) voice.stop();
    else voice.playSentence(id, text, slow ? 0.68 : 0.92);
  };

  const hearTake = (id: string, wav: Uint8Array | undefined, startSec: number | null = null, endSec: number | null = null) => {
    if (!wav) return;
    if (isPlaying(id)) voice.stop();
    else voice.playTake(id, wav, startSec, endSec);
  };

  if (showReport) {
    return (
      <>
        <Immersive />
        <TopBar progress={progress} streak={streak} />
        <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-5 px-4 pb-6 pt-4">
          <ChatSummary
            report={report}
            audios={audios}
            voice={voice}
            onAgain={restart}
            onLeave={onLeave}
            onBack={() => {
              voice.stop();
              setShowReport(false);
            }}
          />
        </main>
      </>
    );
  }

  return (
    <>
      <Immersive />
      <TopBar progress={progress} streak={streak} />
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col px-4 pb-2 pt-3">
        <div className="flex items-center gap-3">
          <MynaBot mood={score.phase === "recording" ? "listening" : answered ? "happy" : "wink"} className="size-11 shrink-0" />
          <div className="min-w-0 flex-1">
            <h1 className="text-lg font-black tracking-tight">
              <Bi lead="en" text={spec.title} inline className="flex-row! items-baseline gap-2" />
            </h1>
            <p className="text-xs font-bold text-muted">
              <Bi
                lead="en"
                text={{ en: `Question ${current + 1} of ${spec.turns.length}`, th: `คำถามที่ ${current + 1} จาก ${spec.turns.length}` }}
                subClassName="hidden"
              />
            </p>
          </div>
          {answeredCount > 0 && (
            <button
              type="button"
              className="rounded-xl px-2 py-1 text-sm font-extrabold text-muted hover:bg-line"
              onClick={() => {
                voice.stop();
                setShowReport(true);
              }}
            >
              <Bi lead="en" text={{ en: "Finish", th: "จบ" }} subClassName="hidden" />
            </button>
          )}
          <button
            type="button"
            aria-label="Leave this conversation"
            className="rounded-xl px-2 py-1 text-lg font-extrabold text-muted hover:bg-line"
            onClick={onLeave}
          >
            ✕
          </button>
        </div>

        <div className="mt-3 flex items-center gap-1.5" aria-hidden>
          {spec.turns.map((t, i) => (
            <span key={t.id} className={`h-1.5 flex-1 rounded-full ${turns[i] ? "bg-good" : i === current ? "bg-accent" : "bg-line"}`} />
          ))}
        </div>

        <div className="mt-4 flex flex-col gap-4 pb-4">
          <IntroBubble />
          {spec.turns.slice(0, current + 1).map((t, i) => {
            const fb = turns[i];
            const audio = audios[t.id] ?? null;
            return (
              <div key={t.id} className="flex flex-col gap-2">
                <MelobiBubble
                  prompt={t.prompt}
                  speaking={isPlaying(t.id)}
                  onSpeak={() => say(t.id, t.prompt.en)}
                  hint={i === current && !fb ? (t.hint ?? null) : null}
                  showHint={showHint}
                  onHint={() => setShowHint(true)}
                />
                {fb && (
                  <>
                    <LearnerBubble
                      feedback={fb}
                      picked={picked?.turn === i ? picked.word : null}
                      onPick={(word) => setPicked((p) => (p?.turn === i && p.word === word ? null : { turn: i, word }))}
                      onRetry={i === current ? record : undefined}
                      hearing={isPlaying(`take-${t.id}`)}
                      onHear={audio ? () => hearTake(`take-${t.id}`, audio) : undefined}
                    />
                    <SuggestionCard
                      suggestion={fb.suggestion}
                      playing={isPlaying(`s-${t.id}`)}
                      slowPlaying={isPlaying(`ss-${t.id}`)}
                      onPlay={() => say(`s-${t.id}`, fb.suggestion.text)}
                      onPlaySlow={() => say(`ss-${t.id}`, fb.suggestion.text, true)}
                    />
                    <PracticeList items={practiceItems([fb])} audios={audios} voice={voice} idPrefix={t.id} />
                  </>
                )}
              </div>
            );
          })}

          {score.phase === "error" && score.error && (
            <div className="rounded-xl bg-bad-soft p-3 text-sm font-semibold text-bad" role="alert">
              <Bi lead="en" text={score.error} />
              <MicCheckButton className="mt-3" />
            </div>
          )}

          {score.micChanged && score.phase !== "recording" && (
            <div className="flex flex-wrap items-center gap-3 rounded-xl bg-warn-soft p-3 text-sm font-semibold text-warn" role="status">
              <Bi
                lead="en"
                text={{ en: "This looks like a different microphone. A quick check keeps your score fair.", th: "ดูเหมือนเป็นไมค์คนละตัว เช็กสั้น ๆ เพื่อให้คะแนนยุติธรรม" }}
                className="min-w-0 flex-1"
              />
              <MicCheckButton />
            </div>
          )}

          <div ref={endRef} className="scroll-mb-40" />
        </div>

        <div className="sticky bottom-0 z-10 -mx-4 mt-auto bg-gradient-to-t from-bg via-bg/95 to-bg/0 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
          {score.phase === "recording" ? (
            <button
              type="button"
              data-sfx="none"
              className="btn btn-bad w-full flex-col gap-1 py-4 text-lg"
              onClick={() => void score.stop()}
              aria-label={`Stop recording (${score.elapsed.toFixed(1)} seconds)`}
            >
              <span className="flex h-8 items-end gap-1" aria-hidden>
                {[0, 1, 2, 3, 4, 5, 6].map((k) => (
                  <span
                    key={k}
                    className="w-1.5 rounded-full bg-white transition-[height] duration-100"
                    style={{ height: `${18 + 82 * score.level * (0.55 + 0.45 * Math.abs(Math.sin(score.elapsed * 7 + k * 0.9)))}%` }}
                  />
                ))}
              </span>
              <Bi lead="en" text={{ en: `Tap to stop · ${score.elapsed.toFixed(0)}s`, th: "แตะเพื่อหยุด" }} className="items-center leading-tight" subClassName="text-white/80" />
            </button>
          ) : score.phase === "scoring" || score.phase === "starting" ? (
            <p className="rounded-xl bg-accent-soft p-3 text-center font-bold text-accent" role="status">
              <Bi
                lead="en"
                text={score.phase === "scoring" ? { en: "Scoring your answer…", th: "กำลังให้คะแนนคำตอบ…" } : { en: "Opening the mic…", th: "กำลังเปิดไมค์…" }}
              />
            </p>
          ) : answered ? (
            <button type="button" className="btn btn-accent w-full py-4 text-lg" onClick={next}>
              <Bi
                lead="en"
                text={current + 1 >= spec.turns.length ? { en: "SEE MY REPORT", th: "ดูผลของฉัน" } : { en: "NEXT QUESTION", th: "คำถามต่อไป" }}
                className="items-center leading-tight"
                subClassName="text-white/80"
              />
            </button>
          ) : (
            <button type="button" className="btn btn-accent w-full gap-3 py-4 text-lg" onClick={record}>
              <svg viewBox="0 0 24 24" className="size-7" aria-hidden fill="currentColor">
                <rect x="9" y="3" width="6" height="11" rx="3" />
                <path d="M6 11a6 6 0 0 0 12 0M12 17v4M9 21h6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
              <Bi lead="en" text={{ en: "TAP TO ANSWER", th: "แตะเพื่อตอบ" }} className="items-start leading-tight" subClassName="text-white/80" />
            </button>
          )}
        </div>
      </main>

      <MicGateDialog
        open={gate !== null}
        reason={gate ?? "never"}
        onContinue={() => {
          setGate(null);
          if (turn) void score.start("", current, { short: CHAT_ERRORS.short, nomatch: CHAT_ERRORS.nomatch, minSec: 0.25 });
        }}
      />

      {pickedWord && picked && (
        <WordSheet
          word={pickedWord}
          take={audios[spec.turns[picked.turn]?.id ?? ""] ?? null}
          voice={voice}
          onClose={() => setPicked(null)}
        />
      )}
    </>
  );
}

function IntroBubble() {
  return (
    <div className="flex items-end gap-2 pr-10">
      <MynaBot mood="happy" className="size-9 shrink-0" />
      <div className="min-w-0 rounded-2xl rounded-bl-md border-2 border-line bg-card px-3 py-2">
        <p className="text-sm font-semibold leading-snug">
          <Bi lead="en" text={INTRO} subClassName="mt-0.5" />
        </p>
      </div>
    </div>
  );
}

function MelobiBubble({
  prompt,
  speaking,
  onSpeak,
  hint,
  showHint,
  onHint,
}: {
  prompt: Bilingual;
  speaking: boolean;
  onSpeak: () => void;
  hint: Bilingual | null;
  showHint: boolean;
  onHint: () => void;
}) {
  return (
    <div className="flex items-end gap-2 pr-10">
      <MynaBot mood="happy" className="size-9 shrink-0" />
      <div className="min-w-0 rounded-2xl rounded-bl-md border-2 border-line bg-card px-3 py-2">
        <p className="text-base font-bold leading-snug">
          <Bi lead="en" text={prompt} subClassName="mt-0.5" />
        </p>
        <div className="mt-1.5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onSpeak}
            aria-pressed={speaking}
            aria-label={speaking ? "Stop Melobi" : "Hear Melobi"}
            className="inline-flex min-h-8 items-center gap-1 rounded-lg px-2 text-xs font-extrabold text-accent hover:bg-accent-soft"
          >
            <SpeakerIcon playing={speaking} />
            {speaking ? "Stop" : "Hear"}
          </button>
          {hint &&
            (showHint ? (
              <p className="w-full rounded-lg bg-accent-soft px-2 py-1 text-xs font-semibold text-ink">
                <Bi lead="en" text={hint} subClassName="text-muted" />
              </p>
            ) : (
              <button type="button" onClick={onHint} className="text-xs font-extrabold text-accent hover:underline">
                <Bi lead="en" text={{ en: "Need a hint?", th: "ขอคำใบ้" }} />
              </button>
            ))}
        </div>
      </div>
    </div>
  );
}

function LearnerBubble({
  feedback,
  picked = null,
  onPick,
  onRetry,
  hearing = false,
  onHear,
  interactive = true,
}: {
  feedback: ChatTurnFeedback;
  picked?: number | null;
  onPick?: (index: number) => void;
  onRetry?: () => void;
  /** True while this take is playing. */
  hearing?: boolean;
  /** Play the learner's own take, when the caller kept the audio. */
  onHear?: () => void;
  interactive?: boolean;
}) {
  const lang = useLang();
  const u = feedback.utterance;
  return (
    <div className="flex justify-end pl-8">
      <div className="max-w-[92%] rounded-2xl rounded-br-md border-2 border-accent/30 bg-accent-soft/60 px-3 py-2">
        <p className="text-[0.7rem] font-black uppercase tracking-wider text-muted">
          <Bi lead="en" text={{ en: "You", th: "คุณ" }} />
        </p>
        {u.words.length > 0 ? (
          <p className="mt-1 flex flex-wrap gap-x-1.5 gap-y-0.5 text-lg font-bold leading-relaxed">
            {u.words.map((w, i) =>
              interactive ? (
                <button
                  key={`${w.index}-${i}`}
                  type="button"
                  onClick={() => onPick?.(i)}
                  aria-pressed={picked === i}
                  aria-label={`${w.text}: ${STATUS_WORD[w.status][lang]}`}
                  className={`rounded px-0.5 text-left underline decoration-2 underline-offset-4 transition-colors hover:bg-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${WORD_TONE[w.status]} ${picked === i ? "bg-card" : ""}`}
                >
                  {w.text}
                </button>
              ) : (
                <span key={`${w.index}-${i}`} className={`underline decoration-2 underline-offset-4 ${WORD_TONE[w.status]}`}>
                  {w.text}
                </span>
              ),
            )}
          </p>
        ) : (
          <p className="mt-1 text-sm font-semibold text-muted">
            <Bi lead="en" text={{ en: "No words were recognised.", th: "ไม่รู้จักคำที่พูด" }} />
          </p>
        )}
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <MiniScore label={{ en: "Sounds", th: "เสียง" }} value={u.accuracy} />
          <MiniScore label={{ en: "Fluency", th: "ความลื่นไหล" }} value={u.fluency} />
          {feedback.contentScore !== null && <MiniScore label={{ en: "Content", th: "เนื้อหา" }} value={feedback.contentScore} />}
          {onHear && (
            <button
              type="button"
              onClick={onHear}
              aria-pressed={hearing}
              aria-label={hearing ? "Stop your answer" : "Hear your answer"}
              className="inline-flex min-h-8 items-center gap-1 rounded-lg px-1.5 text-xs font-extrabold text-accent hover:bg-card"
            >
              <SpeakerIcon playing={hearing} />
              <Bi lead="en" text={{ en: hearing ? "Stop" : "Hear mine", th: hearing ? "หยุด" : "ฟังของฉัน" }} />
            </button>
          )}
          {onRetry && (
            <button type="button" onClick={onRetry} className="ml-auto text-xs font-extrabold text-accent hover:underline">
              <Bi lead="en" text={{ en: "Say it again", th: "พูดอีกครั้ง" }} />
            </button>
          )}
        </div>
        {feedback.answerTip && (
          <div className="mt-1.5 rounded-lg bg-card px-2 py-1">
            <p className="text-[0.65rem] font-black uppercase tracking-wide text-accent">
              <Bi lead="en" text={{ en: "Next time", th: "ครั้งต่อไป" }} />
            </p>
            <p className="text-xs font-semibold">
              <Bi lead="en" text={feedback.answerTip} subClassName="text-muted" />
            </p>
          </div>
        )}
        {u.reliability.reasons.length > 0 && !u.reliability.ok && (
          <p className="mt-1 text-xs font-semibold text-bad">
            <Bi lead="en" text={u.reliability.reasons[0]} />
          </p>
        )}
      </div>
    </div>
  );
}

function SuggestionCard({
  suggestion,
  playing = false,
  slowPlaying = false,
  onPlay,
  onPlaySlow,
}: {
  suggestion: ProfessionalSuggestion;
  playing?: boolean;
  slowPlaying?: boolean;
  onPlay?: () => void;
  onPlaySlow?: () => void;
}) {
  return (
    <div className="flex justify-end pl-8">
      <div className="max-w-[92%] rounded-2xl border-2 border-accent/40 bg-card px-3 py-2">
        <p className="text-[0.7rem] font-black uppercase tracking-wider text-accent">
          <Bi lead="en" text={{ en: "One good way to say it", th: "อีกวิธีที่พูดได้ดี" }} />
        </p>
        <p lang="en" className="mt-1 text-base font-bold leading-snug">
          {suggestion.text}
        </p>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          {onPlay && (
            <button
              type="button"
              onClick={onPlay}
              aria-pressed={playing}
              aria-label={playing ? "Stop the suggestion" : "Hear the suggestion"}
              className="inline-flex min-h-8 items-center gap-1 rounded-lg px-1.5 text-xs font-extrabold text-accent hover:bg-accent-soft"
            >
              <SpeakerIcon playing={playing} />
              <Bi lead="en" text={{ en: playing ? "Stop" : "Hear", th: playing ? "หยุด" : "ฟัง" }} />
            </button>
          )}
          {onPlaySlow && (
            <button
              type="button"
              onClick={onPlaySlow}
              aria-pressed={slowPlaying}
              aria-label={slowPlaying ? "Stop the slow version" : "Hear it slowly"}
              className="inline-flex min-h-8 items-center gap-1 rounded-lg px-1.5 text-xs font-extrabold text-accent hover:bg-accent-soft"
            >
              <SpeakerIcon playing={slowPlaying} />
              <Bi lead="en" text={{ en: slowPlaying ? "Stop" : "Slow", th: slowPlaying ? "หยุด" : "ช้า ๆ" }} />
            </button>
          )}
        </div>
        <p className="mt-1 text-sm font-semibold text-muted">
          <Bi lead="en" text={suggestion.why} subClassName="text-muted" />
        </p>
        {suggestion.source === "ai" && (
          <p className="mt-1 text-[0.65rem] font-extrabold uppercase tracking-wide text-muted">
            <Bi lead="en" text={{ en: "Melobi's suggestion for your answer", th: "คำแนะนำจาก Melobi สำหรับคำตอบของคุณ" }} />
          </p>
        )}
      </div>
    </div>
  );
}

/** The lesson sound table spells the R sound "r"; Azure reports it as "ɹ". */
function soundAlias(ipa: string): string {
  return ipa === "ɹ" ? "r" : ipa;
}

/** True when the app has a key word or a recording for this symbol (ɚ/ɝ and the stress mark have none). */
function soundPlayable(ipa: string): boolean {
  const sound = soundOf(soundAlias(ipa));
  return !!sound && sound.kind !== "mark";
}

/**
 * A short practice list for one turn or the whole chat: the learner's own word, a model word, and the sound that went
 * wrong. Collapsed by default so a chat turn stays readable.
 */
function PracticeList({
  items,
  audios,
  voice,
  idPrefix,
  className = "",
}: {
  items: PracticeItem[];
  /** The take each turn came from, keyed by turn id. */
  audios: Record<string, Uint8Array>;
  voice: Voice;
  idPrefix: string;
  className?: string;
}) {
  if (items.length === 0) return null;
  return (
    <details className={`rounded-2xl border-2 border-line bg-card px-3 py-2 ${className}`}>
      <summary className="cursor-pointer text-xs font-black uppercase tracking-wider text-accent">
        <Bi lead="en" text={{ en: "Practise these words", th: "ฝึกคำเหล่านี้" }} />
      </summary>
      <ul className="mt-2 flex flex-col gap-2">
        {items.map((item) => (
          <PracticeRow
            key={`${item.turnId}-${item.word.index}`}
            item={item}
            audio={audios[item.turnId] ?? null}
            voice={voice}
            idPrefix={idPrefix}
          />
        ))}
      </ul>
    </details>
  );
}

function PracticeRow({
  item,
  audio,
  voice,
  idPrefix,
}: {
  item: PracticeItem;
  audio: Uint8Array | null;
  voice: Voice;
  idPrefix: string;
}) {
  const id = `p-${idPrefix}-${item.word.index}`;
  const playing = (which: string) => voice.playing?.id === which;
  const { word, sound } = item;
  const hasTiming = word.startSec !== null && word.endSec !== null;
  const hint =
    word.hints[0] ??
    sound?.hint ?? {
      en: `Say “${word.text}” slowly, then at normal speed.`,
      th: `พูด “${word.text}” ช้า ๆ แล้วค่อยพูดด้วยความเร็วปกติ`,
    };
  return (
    <li className="flex flex-col gap-1 rounded-xl bg-bg px-2 py-1.5">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className={`text-lg font-black underline decoration-2 underline-offset-4 ${WORD_TONE[word.status]}`}>{word.text}</span>
        {sound && <span className="ipa text-sm font-bold text-muted">/{sound.expected}/</span>}
        <span className="text-[0.65rem] font-extrabold uppercase tracking-wide text-muted">
          <Bi lead="en" text={STATUS_WORD[word.status]} />
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {audio && hasTiming && (
          <button
            type="button"
            onClick={() => (playing(`${id}-mine`) ? voice.stop() : voice.playTake(`${id}-mine`, audio, word.startSec, word.endSec))}
            aria-pressed={playing(`${id}-mine`)}
            aria-label={`Hear your ${word.text}`}
            className="inline-flex min-h-8 items-center gap-1 rounded-lg border-2 border-line px-1.5 text-xs font-extrabold text-accent hover:bg-card"
          >
            <SpeakerIcon playing={playing(`${id}-mine`)} />
            <span lang="en">Mine</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => (playing(`${id}-model`) ? voice.stop() : voice.playWord(`${id}-model`, word.text, 0.7))}
          aria-pressed={playing(`${id}-model`)}
          aria-label={`Hear the model ${word.text}`}
          className="inline-flex min-h-8 items-center gap-1 rounded-lg border-2 border-line px-1.5 text-xs font-extrabold text-accent hover:bg-card"
        >
          <SpeakerIcon playing={playing(`${id}-model`)} />
          <span lang="en">Model</span>
        </button>
        {sound && soundPlayable(sound.expected) && (
          <button
            type="button"
            onClick={() => (playing(`${id}-sound`) ? voice.stop() : voice.playSound(`${id}-sound`, soundAlias(sound.expected)))}
            aria-pressed={playing(`${id}-sound`)}
            aria-label={`Hear the sound /${sound.expected}/`}
            className="inline-flex min-h-8 items-center gap-1 rounded-lg border-2 border-line px-1.5 text-xs font-extrabold text-accent hover:bg-card"
          >
            <SpeakerIcon playing={playing(`${id}-sound`)} />
            <span className="ipa">/{sound.expected}/</span>
          </button>
        )}
      </div>
      {hint && (
        <p className="text-xs font-semibold text-muted">
          <Bi lead="en" text={hint} subClassName="text-muted/80" />
        </p>
      )}
    </li>
  );
}

function MiniScore({ label, value }: { label: Bilingual; value: number | null }) {  return (
    <span
      title={label.th}
      className={`rounded-full bg-card px-2 py-0.5 text-[0.7rem] font-extrabold tabular-nums ${scoreTone(value)}`}
    >
      {label.en} {value === null ? "–" : Math.round(value)}
    </span>
  );
}

function SpeakerIcon({ playing }: { playing: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="size-5" aria-hidden fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M11 5 6 9H3v6h3l5 4z" fill="currentColor" stroke="none" />
      {playing ? <path d="M15 9v6M18 7v10" /> : <path d="M15 9a4 4 0 0 1 0 6M18 7a7 7 0 0 1 0 10" />}
    </svg>
  );
}

function WordSheet({
  word,
  take,
  voice,
  onClose,
}: {
  word: HeardWordFeedback;
  /** The take this word came from, so the learner can hear just that word again. */
  take: Uint8Array | null;
  voice: Voice;
  onClose: () => void;
}) {
  const lang = useLang();
  const playing = (id: string) => voice.playing?.id === id;
  const hasTiming = word.startSec !== null && word.endSec !== null;
  const toggleTake = () => {
    if (!take) return;
    if (playing("ws-take")) voice.stop();
    else voice.playTake("ws-take", take, word.startSec, word.endSec);
  };
  return (
    <div className="fixed inset-0 z-40 flex items-end bg-black/35" role="presentation" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={word.text}
        className="mx-auto w-full max-w-xl rounded-t-3xl border-2 border-b-0 border-line bg-card p-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-2xl font-black">{word.text}</p>
            <p className="text-xs font-extrabold uppercase tracking-wide text-muted">
              <span lang="en">{STATUS_WORD[word.status].en}</span>
              <span className="thai ml-1 font-semibold normal-case text-muted/80">{STATUS_WORD[word.status].th}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex size-9 shrink-0 items-center justify-center rounded-full text-xl font-black text-muted hover:bg-line"
          >
            ✕
          </button>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          {take && hasTiming && (
            <button
              type="button"
              onClick={toggleTake}
              aria-pressed={playing("ws-take")}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border-2 border-line px-2.5 text-sm font-extrabold text-accent hover:bg-accent-soft"
            >
              <SpeakerIcon playing={playing("ws-take")} />
              <Bi lead="en" text={{ en: playing("ws-take") ? "Stop" : "Hear mine", th: playing("ws-take") ? "หยุด" : "ฟังของฉัน" }} />
            </button>
          )}
          <button
            type="button"
            onClick={() => (playing("ws-word") ? voice.stop() : voice.playWord("ws-word", word.text, 0.75))}
            aria-pressed={playing("ws-word")}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border-2 border-line px-2.5 text-sm font-extrabold text-accent hover:bg-accent-soft"
          >
            <SpeakerIcon playing={playing("ws-word")} />
            <Bi lead="en" text={{ en: playing("ws-word") ? "Stop" : "Hear word", th: playing("ws-word") ? "หยุด" : "ฟังคำนี้" }} />
          </button>
        </div>

        {word.sounds.length > 0 ? (
          <ul className="mt-3 flex flex-wrap gap-2">
            {word.sounds.map((s, i) => {
              const playable = soundPlayable(s.expected);
              const id = `ws-sound-${i}`;
              return (
                <li key={i} className="flex items-center gap-1.5 rounded-lg bg-bg px-2 py-1 text-sm font-bold">
                  <span aria-hidden className={`size-2.5 shrink-0 rounded-full ${SOUND_DOT[s.status] ?? "bg-line"}`} />
                  <span className="ipa">/{s.expected}/</span>
                  {s.heard && s.heard !== s.expected && (
                    <>
                      <span aria-hidden className="text-muted">
                        →
                      </span>
                      <span className="ipa text-bad">/{s.heard}/</span>
                    </>
                  )}
                  {s.status === "missing" && <span className="text-xs text-muted">({lang === "th" ? "ไม่ได้ออกเสียง" : "not said"})</span>}
                  {playable && (
                    <button
                      type="button"
                      onClick={() => (playing(id) ? voice.stop() : voice.playSound(id, soundAlias(s.expected)))}
                      aria-pressed={playing(id)}
                      aria-label={`Hear the sound /${s.expected}/`}
                      className="rounded-md p-0.5 text-accent hover:bg-card"
                    >
                      <SpeakerIcon playing={playing(id)} />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-3 text-sm font-semibold text-muted">
            <Bi lead="en" text={{ en: "No sound detail for this word.", th: "ไม่มีรายละเอียดเสียงของคำนี้" }} />
          </p>
        )}

        {word.hints.length > 0 && (
          <ul className="mt-3 flex flex-col gap-1">
            {word.hints.map((h, i) => (
              <li key={i} className="text-sm font-semibold">
                <Bi lead="en" text={h} subClassName="text-muted" />
              </li>
            ))}
          </ul>
        )}

        <p className="mt-3 text-xs font-semibold text-muted">
          <Bi
            lead="en"
            text={{ en: "Green clear · amber almost · red needs work · dotted unclear.", th: "เขียว=ชัด เหลือง=เกือบชัด แดง=ต้องแก้ จุดไข่ปลา=ไม่ชัด" }}
          />
        </p>
      </div>
    </div>
  );
}

function ScorePill({ label, value }: { label: Bilingual; value: number | null }) {
  return (
    <div className="rounded-xl bg-bg px-3 py-2 text-center">
      <div className={`text-lg font-black tabular-nums leading-none ${scoreTone(value)}`}>{value === null ? "–" : Math.round(value)}</div>
      <div className="text-[0.7rem] font-extrabold uppercase tracking-wide text-muted" lang="en">
        {label.en}
      </div>
      <div className="thai text-[0.6rem] font-semibold leading-tight text-muted">{label.th}</div>
    </div>
  );
}

function ChatSummary({
  report,
  audios,
  voice,
  onAgain,
  onLeave,
  onBack,
}: {
  report: ChatFeedback;
  audios: Record<string, Uint8Array>;
  voice: Voice;
  onAgain: () => void;
  onLeave: () => void;
  onBack: () => void;
}) {
  const mood = (report.overall ?? 0) >= 80 ? "perfect" : (report.overall ?? 0) >= 55 ? "happy" : "wink";
  const playing = (id: string) => voice.playing?.id === id;
  const say = (id: string, text: string, slow = false) => {
    if (playing(id)) voice.stop();
    else voice.playSentence(id, text, slow ? 0.68 : 0.92);
  };
  const practice = practiceItems(report.turns, 3);
  return (
    <section className="pop-in flex flex-col gap-4" aria-label="Conversation result">
      <div className="flex items-center gap-4">
        <MynaBot mood={mood} className="size-16 shrink-0" />
        <div className="min-w-0">
          <h1 className="text-xl font-black tracking-tight">
            <Bi lead="en" text={report.title} inline className="flex-row! items-baseline gap-2" />
          </h1>
          <p className={`text-5xl font-black tabular-nums leading-none ${scoreTone(report.overall)}`}>
            {report.overall === null ? "–" : Math.round(report.overall)}
            <span className="text-2xl text-muted">/100</span>
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <ScorePill label={{ en: "Sounds", th: "เสียง" }} value={report.pronunciation} />
        <ScorePill label={{ en: "Fluency", th: "ความลื่นไหล" }} value={report.fluency} />
        {report.content !== null && <ScorePill label={{ en: "Content", th: "เนื้อหา" }} value={report.content} />}
      </div>

      <ReliabilityNote reliability={report.reliability} />

      {report.content === null && (
        <p className="rounded-xl bg-accent-soft px-3 py-2 text-sm font-semibold text-ink">
          <Bi
            lead="en"
            text={{
              en: "Content wasn't scored here. The suggestion cards show how to sound more professional.",
              th: "บทสนทนานี้ยังไม่ได้ให้คะแนนเนื้อหา การ์ดคำแนะนำแสดงวิธีพูดให้ดูเป็นมืออาชีพขึ้น",
            }}
          />
        </p>
      )}

      {report.professionalPhrases.length > 0 && (
        <div className="flex flex-col gap-2">
          <h2 className="text-sm font-black uppercase tracking-wider text-muted">
            <Bi lead="en" text={{ en: "Phrases to keep", th: "ประโยคที่เก็บไว้ใช้" }} />
          </h2>
          <ul className="flex flex-col gap-2">
            {report.professionalPhrases.map((p, i) => (
              <li key={i} className="rounded-xl border-2 border-line bg-card px-3 py-2">
                <p lang="en" className="text-base font-bold leading-snug">
                  {p.text}
                </p>
                <p className="mt-0.5 text-sm font-semibold text-muted">
                  <Bi lead="en" text={p.why} subClassName="text-muted" />
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}

      {report.topFixes.length > 0 && (
        <div className="flex flex-col gap-2">
          <h2 className="text-sm font-black uppercase tracking-wider text-muted">
            <Bi lead="en" text={{ en: "Work on this", th: "สิ่งที่ควรฝึก" }} />
          </h2>
          <ul className="flex flex-col gap-2">
            {report.topFixes.map((fix, i) => (
              <li key={i} className="rounded-xl bg-accent-soft px-3 py-2 text-sm font-semibold text-ink">
                <Bi lead="en" text={fix} subClassName="text-muted" />
              </li>
            ))}
          </ul>
        </div>
      )}

      <SoundFixes weaknesses={report.weakestSounds} max={3} />

      <PracticeList items={practice} audios={audios} voice={voice} idPrefix="report" />

      <ol className="flex flex-col gap-3" data-sfx="none">
        {report.turns.map((t, i) => (
          <li key={t.id} className="card flex flex-col gap-2 p-3">
            <p className="text-xs font-black uppercase tracking-wider text-muted">
              <Bi lead="en" text={{ en: `Question ${i + 1}`, th: `คำถามที่ ${i + 1}` }} />
            </p>
            <p className="text-base font-bold leading-snug">
              <Bi lead="en" text={t.prompt} subClassName="mt-0.5" />
            </p>
            <LearnerBubble
              feedback={t}
              interactive={false}
              hearing={playing(`r-take-${t.id}`)}
              onHear={audios[t.id] ? () => (playing(`r-take-${t.id}`) ? voice.stop() : voice.playTake(`r-take-${t.id}`, audios[t.id])) : undefined}
            />
            <SuggestionCard
              suggestion={t.suggestion}
              playing={playing(`r-s-${t.id}`)}
              slowPlaying={playing(`r-ss-${t.id}`)}
              onPlay={() => say(`r-s-${t.id}`, t.suggestion.text)}
              onPlaySlow={() => say(`r-ss-${t.id}`, t.suggestion.text, true)}
            />
          </li>
        ))}
      </ol>

      <div className="grid grid-cols-2 gap-3">
        <button type="button" className="pick min-h-12 font-extrabold" onClick={onBack}>
          <Bi lead="en" text={{ en: "Back to chat", th: "กลับไปที่แชต" }} />
        </button>
        <button type="button" className="pick min-h-12 font-extrabold" onClick={onLeave}>
          <Bi lead="en" text={{ en: "Another situation", th: "สถานการณ์อื่น" }} />
        </button>
        <button type="button" className="btn col-span-2 py-4 text-lg" onClick={onAgain}>
          <Bi lead="en" text={{ en: "TRY AGAIN", th: "ลองใหม่" }} className="items-center leading-tight" />
        </button>
      </div>
    </section>
  );
}
