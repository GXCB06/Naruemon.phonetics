"use client";

import Link from "next/link";

export type IpaPracticeMode = "ipa" | "stress" | "stress-only";

interface ModeInfo {
  key: IpaPracticeMode;
  href: string;
  icon: string;
  en: string;
  th: string;
  doEn: string;
  doTh: string;
}

const MODES: readonly ModeInfo[] = [
  {
    key: "ipa",
    href: "/ipa",
    icon: "▦",
    en: "IPA practice",
    th: "ฝึกถอดเสียง IPA",
    doEn: "Build or write the sounds of one word.",
    doTh: "เรียงหรือเขียนเสียงของคำหนึ่งคำ",
  },
  {
    key: "stress",
    href: "/ipa/stress",
    icon: "ˈˌ",
    en: "IPA + stress",
    th: "IPA พร้อมเสียงหนัก",
    doEn: "Write the whole transcription, with ˈ and ˌ.",
    doTh: "เขียนถอดเสียงทั้งคำ พร้อม ˈ และ ˌ",
  },
  {
    key: "stress-only",
    href: "/ipa/stress-only",
    icon: "👂",
    en: "Stress only",
    th: "เสียงหนักอย่างเดียว",
    doEn: "Tap the stressed syllable. No IPA writing.",
    doTh: "แตะพยางค์ที่ลงเสียงหนัก ไม่ต้องเขียน IPA",
  },
];

const DEFAULT_TITLE = { en: "Choose a practice", th: "เลือกแบบฝึก" };

/**
 * The three IPA practice modes, as large, explicit cards.
 *
 * Each card says what the learner will actually do, marks the current mode with "You are here", and gives the other
 * modes an obvious "Open" action. Links (not buttons) keep focus links and the browser Back button working.
 */
export function IpaModePicker({
  active,
  title = DEFAULT_TITLE,
}: {
  active: IpaPracticeMode;
  title?: { en: string; th: string };
}) {
  return (
    <section className="w-full" aria-labelledby="ipa-mode-picker-title">
      <div className="mb-2 flex flex-col gap-0.5 text-left">
        <h2 id="ipa-mode-picker-title" className="text-xs font-extrabold uppercase tracking-wider text-muted">
          {title.en}{" "}
          <span className="thai font-bold normal-case tracking-normal">{title.th}</span>
        </h2>
        <p className="text-[11px] font-semibold text-muted">
          Tap a card to switch · <span className="thai">แตะการ์ดเพื่อเปลี่ยนโหมด</span>
        </p>
      </div>
      <nav aria-label="IPA practice modes · โหมดฝึก IPA" className="grid w-full gap-2 sm:grid-cols-3">
        {MODES.map((m) => {
          const on = m.key === active;
          return (
            <Link
              key={m.key}
              href={m.href}
              aria-current={on ? "page" : undefined}
              className={`card group flex h-full flex-col gap-1.5 p-3 text-left transition-colors ${
                on ? "border-accent bg-accent-soft" : "hover:border-accent"
              }`}
            >
              <span className="flex items-start justify-between gap-2">
                <span aria-hidden className="ipa text-base font-black leading-none text-accent">
                  {m.icon}
                </span>
                {on && (
                  <span
                    role="img"
                    aria-label="Current mode · โหมดปัจจุบัน"
                    className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-accent text-[11px] font-black text-white"
                  >
                    ✓
                  </span>
                )}
              </span>
              <span className="text-sm font-black leading-tight">
                {m.en}
                <span className="thai block text-xs font-bold text-muted">{m.th}</span>
              </span>
              <span className="text-[11px] font-semibold leading-snug text-ink/75">
                <span className="font-black text-muted">You do: </span>
                {m.doEn}
                <span className="thai block">{m.doTh}</span>
              </span>
              <span className={`mt-auto pt-1 text-[11px] font-black ${on ? "text-accent-deep" : "text-accent"}`}>
                {on ? "✓ You are here · คุณอยู่ที่นี่" : "Open this practice → · เปิดโหมดนี้"}
              </span>
            </Link>
          );
        })}
      </nav>
    </section>
  );
}
