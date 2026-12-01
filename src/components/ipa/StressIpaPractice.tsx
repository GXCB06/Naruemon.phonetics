"use client";

import { Immersive } from "@/components/nav/TabBar";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { playResult } from "@/components/learn/chime";
import { MynaBot, type BotMood } from "@/components/mascot/MynaBot";
import { CONSONANTS, SECONDARY, STRESS, seededRandom, tileBank, VOWELS } from "@/lib/ipa/practice";
import { gradeStressIpa, pickStressRound, stressWords, type StressIpaResult, type StressWord } from "@/lib/ipa/stress";
import { IpaTile as Tile } from "./IpaTile";
import { StressExplanation } from "./StressExplanation";
import { speakWord, useIpaSound } from "./useIpaSound";
import { WritePad, type WritePadHandle } from "./WritePad";

const ROUND = 20;
type AnswerMode = "build" | "write";

interface Placed {
  sym: string;
  bank: number | null;
}

interface Answer {
  word: StressWord;
  got: string[];
  result: StressIpaResult;
  mode: AnswerMode;
  skipped?: boolean;
}

const GRADE_TITLE = {
  perfect: { en: "Perfect!", th: "สมบูรณ์แบบ!" },
  stress: { en: "Sounds right — check the stress", th: "เสียงถูก แต่ตรวจเสียงหนักอีกครั้ง" },
  phonemes: { en: "Stress right — check the sounds", th: "เสียงหนักถูก แต่ตรวจเสียงอีกครั้ง" },
  miss: { en: "Not quite", th: "ยังไม่ถูก" },
} as const;

function ScoreChip({ ok, en, th }: { ok: boolean; en: string; th: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-black ${
        ok ? "bg-good-soft text-good" : "bg-bad-soft text-bad"
      }`}
    >
      <span aria-hidden>{ok ? "✓" : "✕"}</span>
      {en}
      <span className="thai font-bold">{th}</span>
    </span>
  );
}

/** Mode A: hear a word, write its full GA transcription, and get sounds and stress scored separately. */
export function StressIpaPractice() {
  const all = useMemo(() => stressWords(), []);
  const [stage, setStage] = useState<"intro" | "round" | "done">("intro");
  const [mode, setMode] = useState<AnswerMode>("build");
  const [round, setRound] = useState<{ words: StressWord[]; banks: string[][] } | null>(null);
  const [index, setIndex] = useState(0);
  const [placed, setPlaced] = useState<Placed[]>([]);
  const [result, setResult] = useState<StressIpaResult | null>(null);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [coach, setCoach] = useState<BotMood>("idle");
  const [tileSounds, setTileSounds] = useState(true);
  const [hasInk, setHasInk] = useState(false);
  const pad = useRef<WritePadHandle>(null);
  const { play: playSound } = useIpaSound((on) => setCoach(on ? "listening" : "idle"));

  const start = () => {
    const rand = seededRandom(Date.now() % 2147483647);
    const picked = pickStressRound(all, ROUND, rand);
    setRound({ words: picked.words, banks: picked.words.map((w) => tileBank(w, rand)) });
    setIndex(0);
    setPlaced([]);
    setResult(null);
    setAnswers([]);
    setCoach("idle");
    setHasInk(false);
    setStage("round");
  };

  if (stage === "intro") {
    const short = all.length < ROUND;
    return (
      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center gap-5 px-4 py-10 text-center">
        <Link href="/ipa" className="self-start text-sm font-bold text-muted underline">
          ← Change practice · เปลี่ยนแบบฝึก
        </Link>
        <MynaBot mood="wink" className="h-28 w-28" />
        <h1 className="text-3xl font-black tracking-tight">
          IPA + word stress
          <span className="thai block text-xl font-bold text-muted">ฝึก IPA พร้อมเสียงหนัก</span>
        </h1>
        <p className="font-semibold text-muted">
          Hear a word, then write its complete General American transcription, including ˈ for primary stress and ˌ for
          secondary stress. Sounds and stress are scored separately.
          <span className="thai block">
            ฟังคำศัพท์ แล้วเขียนถอดเสียงแบบอเมริกันให้ครบ พร้อมใส่ ˈ สำหรับเสียงหนักหลัก และ ˌ สำหรับเสียงหนักรอง
            ระบบจะให้คะแนนเสียงและตำแหน่งเสียงหนักแยกกัน
          </span>
        </p>
        <p className="text-sm font-bold text-muted">
          {ROUND} words per session · {all.length} verified words in the bank
          <span className="thai block font-semibold">รอบละ {ROUND} คำ · คลังคำที่ตรวจสอบแล้ว {all.length} คำ</span>
        </p>
        {short && (
          <p className="rounded-xl bg-warn-soft p-3 text-sm font-bold text-warn">
            Only {all.length} verified words are available. This session will have {all.length} questions; no word is
            repeated.
            <span className="thai block font-semibold">
              มีคำที่ตรวจสอบแล้วเพียง {all.length} คำ รอบนี้จึงมี {all.length} ข้อ และจะไม่ถามคำซ้ำ
            </span>
          </p>
        )}
        <p className="w-full text-left text-xs font-extrabold uppercase tracking-wider text-muted">
          Choose how to answer{" "}
          <span className="thai font-bold normal-case tracking-normal">เลือกวิธีตอบ</span>
        </p>
        <div className="grid w-full gap-3 sm:grid-cols-2" role="radiogroup" aria-label="How to answer · วิธีตอบ">
          {(
            [
              { id: "build", icon: "▦", en: "Build it", th: "เรียงสัญลักษณ์", sub: { en: "Tap symbols, including both stress marks", th: "แตะสัญลักษณ์ รวมเครื่องหมายเสียงหนักทั้งสองแบบ" } },
              { id: "write", icon: "✎", en: "Write it", th: "เขียนด้วยมือ", sub: { en: "Write on the pad, then tap the symbols you wrote", th: "เขียนบนกระดาษ แล้วแตะสัญลักษณ์ที่เขียน" } },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={mode === m.id}
              onClick={() => setMode(m.id)}
              className={`card flex flex-col items-start gap-1 p-4 text-left ${mode === m.id ? "border-accent bg-accent-soft" : ""}`}
            >
              <span className="text-lg font-black">
                <span aria-hidden>{m.icon} </span>
                {m.en} <span className="thai text-base font-bold text-muted">{m.th}</span>
              </span>
              <span className="text-sm font-semibold text-muted">
                {m.sub.en}
                <span className="thai block">{m.sub.th}</span>
              </span>
            </button>
          ))}
        </div>
        <button type="button" className="btn btn-primary w-full py-4 text-lg" onClick={start}>
          START <span className="thai text-base font-semibold">เริ่ม</span>
        </button>
      </main>
    );
  }

  if (stage === "done" || !round) {
    const total = answers.length;
    const sounds = answers.filter((a) => a.result.phonemesCorrect).length;
    const stress = answers.filter((a) => a.result.stressCorrect).length;
    const both = answers.filter((a) => a.result.phonemesCorrect && a.result.stressCorrect).length;
    const review = answers.filter((a) => !a.result.phonemesCorrect || !a.result.stressCorrect);
    return (
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-5 px-4 py-10 text-center">
        <MynaBot mood={both === total && total > 0 ? "perfect" : both >= total / 2 ? "happy" : "wink"} className="h-32 w-32" />
        <h1 className="text-3xl font-black">
          Session complete!<span className="thai block text-xl font-bold text-muted">จบรอบแล้ว!</span>
        </h1>
        <p className="text-5xl font-black tabular-nums text-good">
          {both} / {total}
        </p>
        <p className="text-sm font-bold text-muted">
          complete answers (sounds + stress)
          <span className="thai block">ตอบถูกทั้งเสียงและเสียงหนัก</span>
        </p>
        <dl className="grid w-full grid-cols-3 gap-2">
          {(
            [
              ["Sounds", "เสียง", sounds, "text-good"],
              ["Stress", "เสียงหนัก", stress, "text-accent"],
              ["Both", "ทั้งสอง", both, "text-good"],
            ] as const
          ).map(([en, th, n, cls]) => (
            <div key={en} className="card p-3">
              <dt className="text-xs font-extrabold text-muted">
                {en}
                <span className="thai block font-medium">{th}</span>
              </dt>
              <dd className={`text-3xl font-black tabular-nums ${cls}`}>{n}</dd>
            </div>
          ))}
        </dl>

        {review.length > 0 && (
          <details className="card w-full p-4 text-left" open>
            <summary className="cursor-pointer text-base font-black">
              Review {review.length} question{review.length === 1 ? "" : "s"} · ทบทวน {review.length} ข้อ
            </summary>
            <ol className="mt-3 flex flex-col gap-3">
              {review.map((a, i) => (
                <li key={`${a.word.id}-${i}`} className="rounded-xl border border-line p-3">
                  <p className="font-black">
                    {a.word.word}
                    {a.word.pos && <span className="ml-1 text-sm font-bold text-muted">({a.word.pos.en})</span>}
                  </p>
                  <p className="ipa text-sm font-bold text-bad">
                    You: {a.got.length ? `/${a.got.join("")}/` : "—"}
                  </p>
                  <p className="ipa text-sm font-bold text-good">Answer: {a.word.display}</p>
                  <p className="mt-1 text-xs font-semibold text-ink/80">
                    {a.result.message?.en}
                    <span className="thai block">{a.result.message?.th}</span>
                  </p>
                </li>
              ))}
            </ol>
          </details>
        )}

        <div className="flex w-full flex-col gap-3">
          <button type="button" className="btn btn-primary w-full py-4 text-lg" onClick={start}>
            PRACTISE AGAIN <span className="thai text-base font-semibold">ฝึกอีกรอบ</span>
          </button>
          <Link href="/ipa/stress-only" className="btn w-full py-3">
            Try Stress Only <span className="thai text-base font-semibold">ลองโหมดเสียงหนักอย่างเดียว</span>
          </Link>
          <Link href="/ipa" className="text-sm font-bold text-muted underline">
            Change practice · เปลี่ยนแบบฝึก
          </Link>
        </div>
      </main>
    );
  }

  const word = round.words[index];
  const bank = round.banks[index];
  const used = new Set(placed.map((p) => p.bank).filter((b): b is number => b !== null));
  const locked = result !== null;
  const total = round.words.length;

  const check = () => {
    if (locked) return;
    const got = placed.map((p) => p.sym);
    if (!got.length) return;
    const r = gradeStressIpa(word, got);
    setResult(r);
    setAnswers((list) => [...list, { word, got, result: r, mode }]);
    setCoach(r.grade === "miss" ? "sad" : r.grade === "perfect" ? "perfect" : "happy");
    playResult(r.grade !== "miss", { combo: 1, perfect: r.grade === "perfect" });
  };

  const skip = () => {
    if (locked) return;
    const r = gradeStressIpa(word, []);
    setAnswers((list) => [...list, { word, got: [], result: r, mode, skipped: true }]);
    next();
  };

  const next = () => {
    if (index + 1 >= total) {
      setStage("done");
      return;
    }
    setIndex(index + 1);
    setPlaced([]);
    setResult(null);
    setHasInk(false);
    setCoach("idle");
  };

  const pct = Math.round(((index + (locked ? 1 : 0)) / total) * 100);

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col" data-sfx="none">
      <Immersive />
      <header className="sticky top-0 z-10 flex items-center gap-3 bg-bg px-4 py-3">
        <Link href="/ipa" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-2xl font-black text-muted hover:bg-line" aria-label="Leave practice">
          ✕
        </Link>
        <div className="h-4 flex-1 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={index + (locked ? 1 : 0)} aria-label="Progress">
          <div className="h-full rounded-full bg-accent transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${pct}%` }} />
        </div>
        <span className="shrink-0 text-sm font-black tabular-nums text-muted" aria-label={`Question ${index + 1} of ${total}`}>
          {index + 1} / {total}
        </span>
      </header>

      <main className="flex flex-1 flex-col gap-4 px-4 pb-56 pt-2">
        <div className="flex items-start gap-3">
          <MynaBot mood={coach} className="h-14 w-14" />
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-black leading-snug sm:text-2xl">
              {mode === "build" ? "Build the IPA, with stress" : "Write the IPA, with stress"}
              <span className="thai block text-base font-bold text-muted">
                {mode === "build" ? "เรียงสัญลักษณ์ IPA พร้อมเครื่องหมายเสียงหนัก" : "เขียน IPA พร้อมเครื่องหมายเสียงหนัก แล้วแตะสัญลักษณ์ที่เขียน"}
              </span>
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <span className="text-5xl font-black sm:text-6xl">{word.word}</span>
          {word.pos && (
            <span className="rounded-full bg-line px-2 py-0.5 text-xs font-black text-muted">
              {word.pos.en}
              <span className="thai ml-1">{word.pos.th}</span>
            </span>
          )}
          <button
            type="button"
            className="btn btn-accent h-14 w-14 p-0 text-xl"
            aria-label={`Hear "${word.word}"`}
            onClick={() => speakWord(word.word, 0.9, (on) => setCoach(on ? "listening" : locked ? "watch" : "idle"))}
          >
            🔊
          </button>
          <button
            type="button"
            className="btn h-12 w-12 p-0 text-sm"
            aria-label={`Hear "${word.word}" slowly`}
            onClick={() => speakWord(word.word, 0.5, (on) => setCoach(on ? "listening" : locked ? "watch" : "idle"))}
          >
            🐢
          </button>
          <button
            type="button"
            className={`btn h-12 px-3 text-sm ${tileSounds ? "border-accent text-accent" : "text-muted"}`}
            aria-pressed={tileSounds}
            title="Tap a symbol to hear its sound"
            onClick={() => setTileSounds((v) => !v)}
          >
            {tileSounds ? "🔈" : "🔇"} <span className="max-sm:sr-only">Tile sounds</span>{" "}
            <span className="thai text-xs font-semibold max-sm:sr-only">เสียงสัญลักษณ์</span>
          </button>
          <span className="thai w-full text-center text-muted">{word.th}</span>
        </div>

        <div className="flex min-h-20 flex-wrap items-center justify-center gap-1.5 border-b-2 border-line py-2" aria-label="Your transcription · คำตอบของคุณ">
          <span className="ipa px-0.5 text-4xl text-muted">/</span>
          {placed.length === 0 && <span className="text-sm font-bold text-muted">{mode === "build" ? "Tap symbols below · แตะสัญลักษณ์ด้านล่าง" : "Tap the symbols you wrote · แตะสัญลักษณ์ที่เขียน"}</span>}
          {placed.map((p, k) => (
            <Tile
              key={k}
              sym={p.sym}
              state={result ? (result.badGot.has(k) ? "bad" : "good") : undefined}
              disabled={locked}
              onClick={() => setPlaced((list) => list.filter((_, j) => j !== k))}
            />
          ))}
          <span className="ipa px-0.5 text-4xl text-muted">/</span>
        </div>

        {mode === "build" ? (
          <div className="flex flex-wrap justify-center gap-2.5 pt-1" aria-label="Symbols · สัญลักษณ์">
            {bank.map((sym, k) => (
              <Tile
                key={k}
                sym={sym}
                ghost={used.has(k)}
                disabled={locked || used.has(k)}
                onClick={() => {
                  if (tileSounds) playSound(sym);
                  setPlaced((list) => [...list, { sym, bank: k }]);
                  setCoach("watch");
                }}
              />
            ))}
            <div className="flex w-full justify-center gap-2 pt-2">
              <button type="button" className="btn px-4 py-2 text-sm" disabled={locked || !placed.length} onClick={() => setPlaced((list) => list.slice(0, -1))}>
                ⌫ Undo <span className="thai font-semibold">ลบ</span>
              </button>
              <button type="button" className="btn px-4 py-2 text-sm" disabled={locked || !placed.length} onClick={() => setPlaced([])}>
                Clear <span className="thai font-semibold">ล้าง</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            <WritePad
              key={word.id}
              padRef={pad}
              disabled={locked}
              onInk={setHasInk}
              onPen={(fx) => {
                if (fx === null) return;
                setCoach("watch");
              }}
            />
            {!locked && (
              <div className="flex flex-col gap-2">
                <p className="text-xs font-extrabold uppercase tracking-wider text-muted">
                  Tap the symbols you wrote · แตะสัญลักษณ์ที่คุณเขียน
                </p>
                {[VOWELS, CONSONANTS, [STRESS, SECONDARY]].map((row, r) => (
                  <div key={r} className="grid grid-cols-[repeat(auto-fill,minmax(3rem,1fr))] gap-1.5">
                    {row.map((sym) => (
                      <Tile
                        key={sym}
                        small
                        sym={sym}
                        onClick={() => {
                          if (tileSounds) playSound(sym);
                          setPlaced((list) => [...list, { sym, bank: null }]);
                        }}
                      />
                    ))}
                  </div>
                ))}
                <div className="flex justify-center gap-2 pt-1">
                  <button type="button" className="btn px-4 py-2 text-sm" disabled={!placed.length} onClick={() => setPlaced((list) => list.slice(0, -1))}>
                    ⌫ Undo <span className="thai font-semibold">ลบ</span>
                  </button>
                  <button type="button" className="btn px-4 py-2 text-sm" disabled={!placed.length} onClick={() => setPlaced([])}>
                    Clear <span className="thai font-semibold">ล้าง</span>
                  </button>
                </div>
              </div>
            )}
            {hasInk && !locked && (
              <p className="text-center text-xs font-bold text-muted">
                Handwriting is not graded automatically. Tap the symbols you wrote above, then check.
                <span className="thai block">ลายมือไม่ได้ตรวจอัตโนมัติ ให้แตะสัญลักษณ์ที่เขียนด้านบนแล้วกดตรวจ</span>
              </p>
            )}
          </>
        )}

        {result && (
          <div className="card flex flex-col gap-3 p-4">
            <div className="flex flex-wrap gap-2">
              <ScoreChip ok={result.phonemesCorrect} en="Sounds" th="เสียง" />
              <ScoreChip ok={result.stressCorrect} en="Stress" th="เสียงหนัก" />
            </div>
            <p className="ipa flex flex-wrap items-center gap-0.5 text-2xl font-bold text-ink" aria-label={`Correct answer ${word.display}`}>
              /
              {word.tokens.map((t, k) => (
                <button key={k} type="button" className="rounded-md px-0.5 hover:bg-black/10 focus-visible:outline-2" onClick={() => playSound(t)} disabled={t === STRESS || t === SECONDARY}>
                  {t}
                </button>
              ))}
              /
            </p>
            <StressExplanation word={word} />
          </div>
        )}
      </main>

      <footer className={`fixed inset-x-0 bottom-0 z-20 border-t-2 ${result ? (result.grade === "miss" ? "border-warn bg-warn-soft" : "border-good bg-good-soft") : "border-line bg-bg"}`}>
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-2 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
          {result && (
            <div role="status" aria-live="polite" className={`flex items-start gap-3 ${result.grade === "miss" ? "text-warn" : "text-good"}`}>
              <MynaBot mood={result.grade === "miss" ? "sad" : result.grade === "perfect" ? "perfect" : "happy"} className="-mt-1 h-12 w-12" />
              <div className="min-w-0">
                <p className="text-xl font-black">
                  {GRADE_TITLE[result.grade].en} <span className="thai text-base font-bold">{GRADE_TITLE[result.grade].th}</span>
                </p>
                {result.message && (
                  <p className="text-sm font-semibold text-ink">
                    {result.message.en}
                    <span className="thai block text-xs text-ink/80">{result.message.th}</span>
                  </p>
                )}
              </div>
            </div>
          )}
          {!result ? (
            <div className="flex gap-3">
              <button type="button" className="btn py-4 text-lg" onClick={skip}>
                Skip <span className="thai text-base font-semibold">ข้าม</span>
              </button>
              <button type="button" className="btn btn-primary flex-1 py-4 text-lg" onClick={check} disabled={!placed.length}>
                CHECK <span className="thai text-base font-semibold">ตรวจคำตอบ</span>
              </button>
            </div>
          ) : (
            <button type="button" className={`btn w-full py-4 text-lg ${result.grade === "miss" ? "btn-primary" : "btn-accent"}`} onClick={next} autoFocus>
              {index + 1 === total ? "FINISH" : "CONTINUE"} <span className="thai text-base font-semibold">{index + 1 === total ? "เสร็จสิ้น" : "ต่อไป"}</span>
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}
