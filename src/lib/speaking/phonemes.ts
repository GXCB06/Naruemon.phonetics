// Phoneme-level feedback: turn Azure's per-sound scores into "what was expected, what was heard, why it matters".
//
// Pure: no DOM, no React, no SDK. Built on azure/ipa.ts (symbol normalisation, bands, final-consonant rule) so the
// IPA the learner sees is the same set the lessons use.
//
// The hint table is deliberately small: every row is a Thai-L1 error we can name, with a physical instruction
// ("tongue between the teeth"), not a vague "practise more". Add a row only together with a failing example.

import {
  BAND_GOOD,
  BAND_OK,
  FINAL_DROPPED_MAX,
  FINAL_WEAK_MAX,
  finalConsonantMessage,
  isVowelIpa,
  type PhonemeView,
  type WordView,
} from "../azure/ipa.ts";
import type { Bilingual } from "../intonation/types.ts";
import type { SoundFeedback, SoundStatus, SoundWeakness } from "./types.ts";

/** Accuracy at or above this is a clear sound. Mirrors the IPA layer's bands. */
export const SOUND_GOOD = BAND_GOOD;
/** Accuracy at or above this (and below SOUND_GOOD) is acceptable but not clear. */
export const SOUND_FAIR = BAND_OK;

/** At most this many weak sounds in a report. */
export const MAX_WEAK_SOUNDS = 5;
/** At most this many hints in a report. */
export const MAX_HINTS = 3;

/** A sound is "missing" when it is word-final and effectively not said. */
export function soundStatus(accuracy: number | null, final: boolean): SoundStatus {
  if (accuracy === null || !Number.isFinite(accuracy)) return "unknown";
  if (final && accuracy <= FINAL_DROPPED_MAX) return "missing";
  if (accuracy >= SOUND_GOOD) return "good";
  if (accuracy >= SOUND_FAIR) return "fair";
  return "weak";
}

interface ConfusionHint {
  /** Alternative sounds that trigger this hint. Empty means "any unclear attempt". */
  heard: readonly string[];
  hint: Bilingual;
}

/**
 * Expected sound → what Thai learners often say instead. The first row whose `heard` list contains the actual
 * candidate wins; rows with an empty list are the fallback for that sound.
 */
const CONFUSIONS: Record<string, readonly ConfusionHint[]> = {
  l: [
    {
      heard: ["ɹ", "r", "n"],
      hint: {
        en: "For /l/, put the tongue tip on the ridge behind your top teeth. Thai has one liquid sound, so /l/ and /r/ need separate practice.",
        th: "เสียง /l/ ให้ปลายลิ้นแตะสันเหงือกหลังฟันบน ภาษาไทยมีเสียงรัว/ล รวมกัน จึงต้องแยก /l/ กับ /r/ ให้ชัด",
      },
    },
  ],
  ɹ: [
    {
      heard: ["l", "w"],
      hint: {
        en: "For /r/, curl the tongue back without touching the roof of your mouth — do not tap it like /l/.",
        th: "เสียง /r/ ให้ม้วนลิ้นขึ้นโดยไม่แตะเพดานปาก อย่าแตะลิ้นเหมือนเสียง /l/",
      },
    },
  ],
  v: [
    {
      heard: ["w", "b", "f"],
      hint: {
        en: "For /v/, put your top teeth on your bottom lip and let your voice buzz. /w/ uses round lips and no teeth.",
        th: "เสียง /v/ ให้ฟันบนแตะริมฝีปากล่างแล้วเปล่งเสียงสั่น ส่วน /w/ ใช้ริมฝีปากกลมและไม่แตะฟัน",
      },
    },
  ],
  w: [
    {
      heard: ["v", "b"],
      hint: {
        en: "For /w/, round your lips like a small circle; your teeth should not touch your lip.",
        th: "เสียง /w/ ให้ห่อริมฝีปากเป็นวงกลม ฟันไม่ควรแตะริมฝีปาก",
      },
    },
  ],
  θ: [
    {
      heard: ["t", "s", "f", "d"],
      hint: {
        en: "For /θ/ (think, three), the tongue tip goes between your teeth and air flows out. It is not /t/ or /s/.",
        th: "เสียง /θ/ (think, three) ให้ปลายลิ้นอยู่ระหว่างฟันแล้วเป่าลมออก ไม่ใช่เสียง /t/ หรือ /s/",
      },
    },
  ],
  ð: [
    {
      heard: ["d", "t", "z", "ð"],
      hint: {
        en: "For /ð/ (this, brother), the tongue tip is between your teeth and your voice buzzes.",
        th: "เสียง /ð/ (this, brother) ให้ปลายลิ้นอยู่ระหว่างฟันและเปล่งเสียงสั่น",
      },
    },
  ],
  ŋ: [
    {
      heard: ["n", "ŋɡ", "ŋk"],
      hint: {
        en: "For /ŋ/ (sing), the back of the tongue touches the soft palate. Do not add a /ɡ/ at the end.",
        th: "เสียง /ŋ/ (sing) ให้โคนลิ้นแตะเพดานอ่อน ไม่ต้องเติมเสียง /ɡ/ ต่อท้าย",
      },
    },
  ],
  tʃ: [
    {
      heard: ["ʃ", "t", "s"],
      hint: {
        en: "For /tʃ/ (chair), stop the air with /t/ first, then release into /ʃ/.",
        th: "เสียง /tʃ/ (chair) ให้กักลมด้วย /t/ ก่อน แล้วปล่อยเป็นเสียง /ʃ/",
      },
    },
  ],
  dʒ: [
    {
      heard: ["j", "ʒ", "d", "z"],
      hint: {
        en: "For /dʒ/ (job), stop the air with /d/ first, then release into /ʒ/ with your voice on.",
        th: "เสียง /dʒ/ (job) ให้กักลมด้วย /d/ ก่อน แล้วปล่อยเป็นเสียง /ʒ/ พร้อมเสียงสั่น",
      },
    },
  ],
  s: [
    {
      heard: ["t", "θ", "ʃ"],
      hint: {
        en: "For /s/, keep the tongue behind the teeth and let air hiss through a narrow gap. No /t/ stop.",
        th: "เสียง /s/ ให้ลิ้นอยู่หลังฟันและเป่าลมออกทางช่องแคบ ไม่มีการกักลมแบบ /t/",
      },
    },
  ],
  z: [
    {
      heard: ["s", "dʒ"],
      hint: {
        en: "For /z/, make the /s/ shape but add your voice — it should buzz.",
        th: "เสียง /z/ ให้ทำปากเหมือน /s/ แต่เพิ่มเสียงสั่นจากลำคอ",
      },
    },
  ],
};

function genericHint(sound: string, word: string): Bilingual {
  const w = word.replace(/[^\p{L}'’-]/gu, "");
  if (w === "") {
    return isVowelIpa(sound)
      ? {
          en: `Hold the vowel /${sound}/ a little longer and clearer.`,
          th: `ลากเสียงสระ /${sound}/ ให้นานและชัดขึ้นอีกนิด`,
        }
      : {
          en: `Say the sound /${sound}/ more clearly — it was not strong enough.`,
          th: `ออกเสียง /${sound}/ ให้ชัดขึ้น — เสียงยังไม่ชัดพอ`,
        };
  }
  return isVowelIpa(sound)
    ? {
        en: `Hold the vowel /${sound}/ in “${w}” a little longer and clearer.`,
        th: `ลากเสียงสระ /${sound}/ ในคำว่า “${w}” ให้นานและชัดขึ้นอีกนิด`,
      }
    : {
        en: `Say the sound /${sound}/ in “${w}” more clearly — it was not strong enough.`,
        th: `ออกเสียง /${sound}/ ในคำว่า “${w}” ให้ชัดขึ้น — เสียงยังไม่ชัดพอ`,
      };
}

/** The hint for one sound, given what was heard. Null when the sound is fine or we have nothing useful to say. */
export function soundHint(expected: string, heard: string | null, word: string, final: boolean, accuracy: number | null): Bilingual | null {
  if (accuracy === null || accuracy >= SOUND_GOOD) return null;
  if (final && accuracy < FINAL_WEAK_MAX) {
    return finalConsonantMessage(word, expected, accuracy <= FINAL_DROPPED_MAX ? "dropped" : "weak");
  }
  const rows = CONFUSIONS[expected];
  if (rows) {
    for (const row of rows) {
      if (row.heard.length === 0 || (heard !== null && row.heard.includes(heard))) return row.hint;
    }
  }
  return genericHint(expected, word);
}

/** The general hint for a sound, used when the same weakness appears across several words. */
export function weakSoundHint(sound: string): Bilingual {
  const rows = CONFUSIONS[sound];
  const specific = rows?.find((r) => r.heard.length > 0)?.hint;
  return specific ?? genericHint(sound, "");
}

/** One word's sounds, with expected/heard and hints. */
export function soundFeedbackFrom(view: WordView, wordIndex: number): SoundFeedback[] {
  return view.phonemes.map((p: PhonemeView, phonemeIndex) => {
    const status = soundStatus(p.accuracy, p.isFinal);
    const heard = p.spoken !== null && p.spoken !== p.expected ? p.spoken : null;
    const hint =
      status === "weak" || status === "missing"
        ? (soundHint(p.expected, heard, view.word, p.isFinal, p.accuracy) ?? undefined)
        : undefined;
    return {
      expected: p.expected,
      heard,
      accuracy: p.accuracy,
      status,
      word: view.word,
      wordIndex,
      phonemeIndex,
      final: p.isFinal,
      ...(hint ? { hint } : {}),
    };
  });
}

/**
 * Group weak and missing sounds by expected symbol. `attempts` counts every time the learner tried the sound;
 * `weak` only the ones that went wrong, so 2/10 is "sometimes" and 8/10 is "this is the habit".
 */
export function aggregateWeakSounds(sounds: readonly SoundFeedback[], limit = MAX_WEAK_SOUNDS): SoundWeakness[] {
  const groups = new Map<string, { attempts: number; weak: number; total: number; n: number; confusions: Map<string, number> }>();
  for (const s of sounds) {
    const g = groups.get(s.expected) ?? { attempts: 0, weak: 0, total: 0, n: 0, confusions: new Map<string, number>() };
    g.attempts++;
    if (s.accuracy !== null && Number.isFinite(s.accuracy)) {
      g.total += s.accuracy;
      g.n++;
    }
    if (s.status === "weak" || s.status === "missing") {
      g.weak++;
      const heard = s.heard ?? "(dropped)";
      g.confusions.set(heard, (g.confusions.get(heard) ?? 0) + 1);
    }
    groups.set(s.expected, g);
  }

  return [...groups.entries()]
    .filter(([, g]) => g.weak > 0)
    .map(([sound, g]) => ({
      sound,
      attempts: g.attempts,
      weak: g.weak,
      meanAccuracy: g.n > 0 ? g.total / g.n : null,
      confusions: [...g.confusions.entries()]
        .map(([heard, count]) => ({ heard, count }))
        .sort((a, b) => b.count - a.count || a.heard.localeCompare(b.heard)),
      hint: weakSoundHint(sound),
    }))
    .sort((a, b) => b.weak - a.weak || (a.meanAccuracy ?? 101) - (b.meanAccuracy ?? 101) || a.sound.localeCompare(b.sound))
    .slice(0, Math.max(0, limit));
}

/** The most useful lines from a weakness list, deduplicated by English text. */
export function topSoundFixes(weaknesses: readonly SoundWeakness[], max = MAX_HINTS): Bilingual[] {
  const out: Bilingual[] = [];
  const seen = new Set<string>();
  for (const w of weaknesses) {
    if (seen.has(w.hint.en)) continue;
    seen.add(w.hint.en);
    out.push(w.hint);
    if (out.length >= max) break;
  }
  return out;
}
