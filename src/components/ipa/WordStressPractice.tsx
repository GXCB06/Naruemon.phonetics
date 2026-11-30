"use client";

import { Immersive } from "@/components/nav/TabBar";
import Link from "next/link";
import { useMemo, useState } from "react";
import { playResult } from "@/components/learn/chime";
import { MynaBot, type BotMood } from "@/components/mascot/MynaBot";
import { seededRandom } from "@/lib/ipa/practice";
import {
  gradeWordStress,
  pickStressRound,
  stressPatternText,
  stressWords,
  type StressOnlyResult,
  type StressWord,
} from "@/lib/ipa/stress";
import { StressExplanation } from "./StressExplanation";
import { IpaModePicker } from "./IpaModePicker";
import { speakWord } from "./useIpaSound";

const ROUND = 20;

interface Answer {
  word: StressWord;
  primary: number | null;
  secondary: number[];
  result: StressOnlyResult;
  skipped?: boolean;
}

function chosenPattern(word: StressWord, primary: number | null, secondary: readonly number[]): string {
  if (primary === null) return "—";
  return `/${word.syllables.map((s, i) => `${i === primary ? "ˈ" : secondary.includes(i) ? "ˌ" : ""}${s.ipa}`).join(".")}/`;
}

function StateChip({ ok, en, th }: { ok: boolean; en: string; th: string }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-black ${ok ? "bg-good-soft text-good" : "bg-bad-soft text-bad"}`}>
      <span aria-hidden>{ok ? "✓" : "✕"}</span>
      {en}
      <span className="thai font-bold">{th}</span>
    </span>
  );
}

/** Mode B: tap the syllable with primary stress; add secondary stress only where it applies. No IPA writing. */
export function WordStressPractice() {
  const all = useMemo(() => stressWords(), []);
  const [stage, setStage] = useState<"intro" | "round" | "done">("intro");
  const [round, setRound] = useState<StressWord[] | null>(null);
  const [index, setIndex] = useState(0);
  const [primary, setPrimary] = useState<number | null>(null);
  const [secondary, setSecondary] = useState<number[]>([]);
  const [result, setResult] = useState<StressOnlyResult | null>(null);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [coach, setCoach] = useState<BotMood>("idle");

  const start = () => {
    const picked = pickStressRound(all, ROUND, seededRandom(Date.now() % 2147483647));
    setRound(picked.words);
    setIndex(0);
    setPrimary(null);
    setSecondary([]);
    setResult(null);
    setAnswers([]);
    setCoach("idle");
    setStage("round");
  };

  if (stage === "intro") {
    const short = all.length < ROUND;
    return (
      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center gap-5 px-4 py-10 text-center">
        <MynaBot mood="wink" className="h-28 w-28" />
        <h1 className="text-3xl font-black tracking-tight">
          Word stress only
          <span className="thai block text-xl font-bold text-muted">ฝึกเสียงหนักอย่างเดียว</span>
        </h1>
        <IpaModePicker active="stress-only" />
        <p className="font-semibold text-muted">
          Read the word divided into syllables, then tap the syllable with the main stress. Add a secondary stress only
          when the word has one. No IPA writing is needed.
          <span className="thai block">
            อ่านคำที่แบ่งเป็นพยางค์แล้วแตะพยางค์ที่ลงเสียงหนักหลัก เติมเสียงหนักรองเฉพาะคำที่มีจริง ๆ
            โหมดนี้ไม่ต้องเขียน IPA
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
        <button type="button" className="btn btn-primary w-full py-4 text-lg" onClick={start}>
          START <span className="thai text-base font-semibold">เริ่ม</span>
        </button>
        <Link href="/ipa" className="text-sm font-bold text-muted underline">
          Back to IPA modes · กลับไปเลือกโหมด
        </Link>
      </main>
    );
  }

  if (stage === "done" || !round) {
    const total = answers.length;
    const primaryOk = answers.filter((a) => a.result.primaryCorrect).length;
    const withSecondary = answers.filter((a) => a.word.secondaryIndices.length > 0);
    const secondaryOk = withSecondary.filter((a) => a.result.secondaryCorrect).length;
    const both = answers.filter((a) => a.result.correct).length;
    const review = answers.filter((a) => !a.result.correct);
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
          fully correct stress patterns
          <span className="thai block">ตอบถูกทั้งเสียงหนักหลักและเสียงหนักรอง</span>
        </p>
        <dl className="grid w-full grid-cols-3 gap-2">
          {(
            [
              ["Primary", "เสียงหนักหลัก", primaryOk, "text-good"],
              ["Secondary", "เสียงหนักรอง", secondaryOk, "text-accent"],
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
        <p className="-mt-2 text-xs font-bold text-muted">
          Secondary is counted on the {withSecondary.length} word{withSecondary.length === 1 ? "" : "s"} that need it.
          <span className="thai block">เสียงหนักรองนับเฉพาะ {withSecondary.length} คำที่ต้องมี</span>
        </p>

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
                    You: {chosenPattern(a.word, a.primary, a.secondary)}
                  </p>
                  <p className="ipa text-sm font-bold text-good">Answer: /{stressPatternText(a.word)}/</p>
                  <p className="mt-1 text-xs font-semibold text-ink/80">
                    {a.result.message.en}
                    <span className="thai block">{a.result.message.th}</span>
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
          <Link href="/ipa/stress" className="btn w-full py-3">
            Try IPA + stress <span className="thai text-base font-semibold">ลองโหมด IPA พร้อมเสียงหนัก</span>
          </Link>
          <Link href="/ipa" className="text-sm font-bold text-muted underline">
            Back to IPA modes · กลับไปเลือกโหมด
          </Link>
        </div>
      </main>
    );
  }

  const word = round[index];
  const locked = result !== null;
  const total = round.length;

  const choosePrimary = (i: number) => {
    if (locked) return;
    setPrimary((p) => (p === i ? null : i));
    setSecondary((list) => list.filter((x) => x !== i));
  };

  const toggleSecondary = (i: number) => {
    if (locked) return;
    setSecondary((list) => (list.includes(i) ? list.filter((x) => x !== i) : [...list, i].sort((a, b) => a - b)));
    setPrimary((p) => (p === i ? null : p));
  };

  const check = () => {
    if (locked || primary === null) return;
    const r = gradeWordStress(word, primary, secondary);
    setResult(r);
    setAnswers((list) => [...list, { word, primary, secondary, result: r }]);
    setCoach(r.correct ? "perfect" : "sad");
    playResult(r.correct, { combo: 1, perfect: r.correct });
  };

  const next = () => {
    if (index + 1 >= total) {
      setStage("done");
      return;
    }
    setIndex(index + 1);
    setPrimary(null);
    setSecondary([]);
    setResult(null);
    setCoach("idle");
  };

  const skip = () => {
    if (locked) return;
    const r = gradeWordStress(word, null, []);
    setAnswers((list) => [...list, { word, primary: null, secondary: [], result: r, skipped: true }]);
    next();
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

      <main className="flex flex-1 flex-col gap-5 px-4 pb-56 pt-2">
        <div className="flex items-start gap-3">
          <MynaBot mood={coach} className="h-14 w-14" />
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-black leading-snug sm:text-2xl">
              Where is the main stress?
              <span className="thai block text-base font-bold text-muted">พยางค์ไหนลงเสียงหนักหลัก</span>
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3">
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
          <span className="thai w-full text-center text-muted">{word.th}</span>
        </div>

        <p className="text-center text-sm font-bold text-muted">
          Tap the syllable with the main stress; add ˌ only if you hear a second strong syllable.
          <span className="thai block font-semibold">แตะพยางค์ที่ลงเสียงหนักหลัก เติม ˌ เฉพาะเมื่อได้ยินเสียงหนักรองจริง ๆ</span>
        </p>

        <div className="flex flex-wrap justify-center gap-3" role="group" aria-label="Syllables · พยางค์">
          {word.syllables.map((s, i) => {
            const isPrimary = primary === i;
            const isSecondary = secondary.includes(i);
            const expectedPrimary = i === word.primaryIndex;
            const expectedSecondary = word.secondaryIndices.includes(i);
            const state = !result ? undefined : expectedPrimary || expectedSecondary ? "good" : isPrimary || isSecondary ? "bad" : undefined;
            const shell = state === "good" ? "border-good bg-good-soft" : state === "bad" ? "border-bad bg-bad-soft" : "border-line bg-card";
            return (
              <div key={i} className={`flex min-w-24 flex-col items-center gap-1 rounded-2xl border-2 border-b-4 p-2.5 ${shell}`}>
                <button
                  type="button"
                  disabled={locked}
                  aria-pressed={isPrimary}
                  aria-label={`Syllable ${i + 1}: ${s.ipa}. Choose as primary stress.`}
                  onClick={() => choosePrimary(i)}
                  className={`ipa min-h-12 rounded-xl px-2 text-3xl font-bold transition-colors disabled:opacity-100 ${
                    isPrimary ? "text-accent" : isSecondary ? "text-accent/70" : "text-ink"
                  }`}
                >
                  {s.ipa}
                </button>
                <div className="flex gap-1">
                  <button
                    type="button"
                    disabled={locked}
                    aria-pressed={isPrimary}
                    aria-label={`Primary stress on syllable ${i + 1}`}
                    onClick={() => choosePrimary(i)}
                    className={`ipa h-9 min-w-9 rounded-lg border-2 px-1 text-lg font-black disabled:opacity-100 ${
                      isPrimary ? "border-accent bg-accent text-white" : "border-line bg-card text-muted"
                    }`}
                  >
                    ˈ
                  </button>
                  <button
                    type="button"
                    disabled={locked}
                    aria-pressed={isSecondary}
                    aria-label={`Secondary stress on syllable ${i + 1}`}
                    onClick={() => toggleSecondary(i)}
                    className={`ipa h-9 min-w-9 rounded-lg border-2 px-1 text-lg font-black disabled:opacity-100 ${
                      isSecondary ? "border-accent-deep bg-accent-soft text-accent-deep" : "border-line bg-card text-muted"
                    }`}
                  >
                    ˌ
                  </button>
                </div>
                <span className="text-[10px] font-bold text-muted">syllable {i + 1}</span>
              </div>
            );
          })}
        </div>

        <div className="flex justify-center gap-2">
          <button type="button" className="btn px-4 py-2 text-sm" disabled={locked || (primary === null && secondary.length === 0)} onClick={() => { setPrimary(null); setSecondary([]); }}>
            Clear <span className="thai font-semibold">ล้าง</span>
          </button>
        </div>

        {result && (
          <div className="card flex flex-col gap-3 p-4">
            <div className="flex flex-wrap gap-2">
              <StateChip ok={result.primaryCorrect} en="Primary" th="เสียงหนักหลัก" />
              <StateChip ok={result.secondaryCorrect} en="Secondary" th="เสียงหนักรอง" />
              {result.dialect === "RP" && <span className="inline-flex items-center rounded-full bg-accent-soft px-2.5 py-1 text-xs font-black text-accent-deep">RP variant · รูปแบบ RP</span>}
            </div>
            <p className="ipa text-center text-2xl font-bold text-ink" aria-label={`Correct stress pattern ${stressPatternText(word)}`}>
              /{stressPatternText(word)}/
            </p>
            <StressExplanation word={word} />
          </div>
        )}
      </main>

      <footer className={`fixed inset-x-0 bottom-0 z-20 border-t-2 ${result ? (result.correct ? "border-good bg-good-soft" : "border-warn bg-warn-soft") : "border-line bg-bg"}`}>
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-2 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
          {result && (
            <div role="status" aria-live="polite" className={`flex items-start gap-3 ${result.correct ? "text-good" : "text-warn"}`}>
              <MynaBot mood={result.correct ? "perfect" : "sad"} className="-mt-1 h-12 w-12" />
              <div className="min-w-0">
                <p className="text-xl font-black">
                  {result.correct ? (result.dialect === "RP" ? "Correct — RP variant" : "Correct!") : "Not quite"}
                  <span className="thai text-base font-bold">{result.correct ? (result.dialect === "RP" ? "ถูกต้อง (รูปแบบ RP)" : "ถูกต้อง!") : "ยังไม่ถูก"}</span>
                </p>
                <p className="text-sm font-semibold text-ink">
                  {result.message.en}
                  <span className="thai block text-xs text-ink/80">{result.message.th}</span>
                </p>
              </div>
            </div>
          )}
          {!result ? (
            <div className="flex gap-3">
              <button type="button" className="btn py-4 text-lg" onClick={skip}>
                Skip <span className="thai text-base font-semibold">ข้าม</span>
              </button>
              <button type="button" className="btn btn-primary flex-1 py-4 text-lg" onClick={check} disabled={primary === null}>
                CHECK <span className="thai text-base font-semibold">ตรวจคำตอบ</span>
              </button>
            </div>
          ) : (
            <button type="button" className={`btn w-full py-4 text-lg ${result.correct ? "btn-accent" : "btn-primary"}`} onClick={next} autoFocus>
              {index + 1 === total ? "FINISH" : "CONTINUE"} <span className="thai text-base font-semibold">{index + 1 === total ? "เสร็จสิ้น" : "ต่อไป"}</span>
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}
