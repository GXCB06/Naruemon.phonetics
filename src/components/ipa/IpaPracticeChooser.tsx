import Link from "next/link";

/** The three ways to practise IPA. Each one opens its own focused start screen. */
const PRACTICES = [
  {
    href: "/ipa/sounds",
    icon: "▦",
    en: "IPA sounds",
    th: "เสียง IPA",
    doEn: "Build or write the sounds of one word.",
    doTh: "เรียงหรือเขียนเสียงของคำหนึ่งคำ",
  },
  {
    href: "/ipa/stress",
    icon: "ˈˌ",
    en: "IPA + word stress",
    th: "IPA พร้อมเสียงหนัก",
    doEn: "Write the whole transcription, with ˈ and ˌ.",
    doTh: "เขียนถอดเสียงทั้งคำ พร้อม ˈ และ ˌ",
  },
  {
    href: "/ipa/stress-only",
    icon: "👂",
    en: "Word stress only",
    th: "เสียงหนักอย่างเดียว",
    doEn: "Tap the stressed syllable. No IPA writing.",
    doTh: "แตะพยางค์ที่ลงเสียงหนัก ไม่ต้องเขียน IPA",
  },
] as const;

/**
 * The first IPA screen: one clear choice, then the learner lands on that practice's own start screen.
 * Kept deliberately short so choosing a practice is not mixed up with the practice settings.
 */
export function IpaPracticeChooser() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-5 px-4 py-10">
      <div className="flex flex-col items-center gap-2 text-center">
        <h1 className="text-3xl font-black tracking-tight">
          IPA practice
          <span className="thai block text-xl font-bold text-muted">ฝึกถอดเสียง IPA</span>
        </h1>
        <p className="font-semibold text-muted">
          Pick one practice to see its start screen.
          <span className="thai block">เลือกแบบฝึกหนึ่งแบบเพื่อไปหน้าเริ่มฝึก</span>
        </p>
      </div>

      <section aria-labelledby="ipa-practice-choice" className="flex flex-col gap-2">
        <h2 id="ipa-practice-choice" className="text-xs font-extrabold uppercase tracking-wider text-muted">
          Choose a practice{" "}
          <span className="thai font-bold normal-case tracking-normal">เลือกแบบฝึก</span>
        </h2>
        <div className="flex flex-col gap-3">
          {PRACTICES.map((p) => (
            <Link
              key={p.href}
              href={p.href}
              className="card group flex items-center gap-3 border-b-[6px] p-4 text-left transition-colors hover:border-accent active:border-b-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <span
                aria-hidden
                className="ipa flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-accent-soft text-xl font-black text-accent-deep"
              >
                {p.icon}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-lg font-black leading-tight">
                  {p.en}
                  <span className="thai block text-sm font-bold text-muted">{p.th}</span>
                </span>
                <span className="mt-0.5 block text-sm font-semibold leading-snug text-muted">
                  {p.doEn}
                  <span className="thai block">{p.doTh}</span>
                </span>
              </span>
              <span
                aria-hidden
                className="shrink-0 text-2xl font-black text-muted transition-transform group-hover:translate-x-0.5"
              >
                ›
              </span>
            </Link>
          ))}
        </div>
      </section>

      <Link href="/" className="text-center text-sm font-bold text-muted underline">
        Back to the path · กลับไปหน้าหลัก
      </Link>
    </main>
  );
}
