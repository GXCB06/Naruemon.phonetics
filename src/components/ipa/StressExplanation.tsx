"use client";

import { stressExplanation, type StressWord } from "@/lib/ipa/stress";

/** The post-submit explanation: textbook rule(s), why this word follows them, dialect/exception note, page reference. */
export function StressExplanation({ word }: { word: StressWord }) {
  const { rules, why, note, sourceReference, passage } = stressExplanation(word);
  return (
    <div className="flex flex-col gap-2 text-left">
      <p className="text-xs font-extrabold uppercase tracking-wider text-muted">
        Why this stress · ทำไมจึงลงเสียงหนักแบบนี้
      </p>
      {rules.map((r) => (
        <div key={r.id} className="rounded-xl bg-bg/70 p-2.5">
          <p className="text-xs font-black text-accent">
            Rule {r.number}: {r.title.en}
            <span className="thai ml-1 font-bold text-muted">{r.title.th}</span>
          </p>
          <p className="mt-0.5 text-xs font-semibold leading-snug text-ink">{r.summary.en}</p>
          <p className="thai text-xs leading-snug text-ink/80">{r.summary.th}</p>
          <p className="mt-0.5 text-[11px] font-bold text-muted">Textbook {r.pages}</p>
        </div>
      ))}
      <p className="text-sm font-semibold leading-snug text-ink">
        {why.en}
        <span className="thai block text-xs text-ink/80">{why.th}</span>
      </p>
      {note && (
        <p className="rounded-xl border border-line bg-card p-2 text-xs font-semibold leading-snug text-ink/80">
          {note.en}
          <span className="thai block">{note.th}</span>
        </p>
      )}
      <p className="text-[11px] font-semibold text-muted">Source: {sourceReference}</p>
      {passage && (
        <details className="group rounded-xl border border-line bg-card/80 p-2.5 text-left">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-[11px] font-black text-muted">
            <span>
              Source transcription · ถอดเสียงจากต้นฉบับ
              <span className="block text-[10px] font-bold text-muted">
                Stanza {passage.stanza}, line {passage.line} · บทที่ {passage.stanza} บรรทัดที่ {passage.line}
              </span>
            </span>
            <span aria-hidden className="text-accent transition-transform group-open:rotate-180">
              ▾
            </span>
          </summary>
          <div className="mt-2 flex flex-col gap-1.5">
            <p className="ipa text-xl font-bold text-ink">{passage.ipa}</p>
            <p className="text-[11px] font-semibold leading-snug text-ink/80">
              Printed in the supplied Dearest Creature dataset, exactly as given. Its notation is mixed (RP-like), not
              General American, so it is a reference only and is never used for grading.
              <span className="thai block">
                ถอดเสียงตามที่พิมพ์ในชุดข้อมูล Dearest Creature ตามต้นฉบับทุกตัวอักษร สัญลักษณ์เป็นแบบผสม (คล้าย RP)
                ไม่ใช่ General American จึงใช้เป็นข้อมูลอ้างอิงเท่านั้นและไม่ใช้ตรวจให้คะแนน
              </span>
            </p>
            <p className="text-[10px] font-bold text-muted">
              Your answer is graded in General American · คำตอบของคุณตรวจตามเสียงอเมริกัน
            </p>
          </div>
        </details>
      )}
    </div>
  );
}
