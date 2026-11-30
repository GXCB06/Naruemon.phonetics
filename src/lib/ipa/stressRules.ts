// The word-stress rules from the class textbook, Chapter 6 "Syllable Stress" (pp. 48–58).
// These are the ONLY rules used to explain stress in the new practice modes: the numbers follow the
// seven-rule framework the learner uses in class. Pure: no DOM, no React.
//
// The textbook's own section numbers are 1 (two-syllable words), 2 (noun–verb words), 3 (compounds),
// 4 (neutral affixes), 5 (influencing suffixes), 6 (RP/GA variation), so a word may cite two rule ids.

import type { Bilingual } from "../intonation/types.ts";

export type StressRuleId =
  | "stress-fundamentals"
  | "two-syllable"
  | "noun-verb"
  | "compound"
  | "neutral-affixes"
  | "influencing-suffixes"
  | "rp-ga";

export interface StressRule {
  id: StressRuleId;
  /** The learner-facing rule number (1–7). */
  number: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  title: Bilingual;
  summary: Bilingual;
  /** Page reference in the supplied textbook. */
  pages: string;
}

export const STRESS_RULES: Readonly<Record<StressRuleId, StressRule>> = {
  "stress-fundamentals": {
    id: "stress-fundamentals",
    number: 1,
    title: { en: "Stress fundamentals", th: "หลักพื้นฐานของเสียงหนัก" },
    summary: {
      en: "Every word has one primary stress (ˈ). One- and two-syllable words have only that primary stress; words of three syllables or more may also have secondary stress (ˌ). Only vowels are stressed, and a word can never have two primary stresses.",
      th: "ทุกคำมีเสียงหนักหลักหนึ่งเสียง (ˈ) คำหนึ่งและสองพยางค์มีเพียงเสียงหนักหลัก ส่วนคำสามพยางค์ขึ้นไปอาจมีเสียงหนักรอง (ˌ) ด้วย เฉพาะสระเท่านั้นที่รับเสียงหนัก และหนึ่งคำมีเสียงหนักหลักได้เพียงหนึ่งเสียง",
    },
    pages: "pp. 48–49",
  },
  "two-syllable": {
    id: "two-syllable",
    number: 2,
    title: { en: "Two-syllable words", th: "คำสองพยางค์" },
    summary: {
      en: "Most nouns and adjectives stress the first syllable; most verbs and many prepositions stress the second. Words ending in -er, -ar, -or or -ure usually stress the first syllable. The textbook's exceptions are refer, defer, guitar, allure, prefer, deter, cigar and demure.",
      th: "คำนามและคำคุณศัพท์ส่วนใหญ่ลงเสียงหนักที่พยางค์แรก ส่วนคำกริยาและคำบุพบทส่วนใหญ่ลงเสียงหนักที่พยางค์ที่สอง คำที่ลงท้ายด้วย -er, -ar, -or หรือ -ure มักลงเสียงหนักที่พยางค์แรก ข้อยกเว้นในตำราคือ refer, defer, guitar, allure, prefer, deter, cigar และ demure",
    },
    pages: "p. 50",
  },
  "noun-verb": {
    id: "noun-verb",
    number: 3,
    title: { en: "Noun–verb stress pairs", th: "คำที่เสียงหนักเปลี่ยนตามหน้าที่" },
    summary: {
      en: "Many two-syllable words stress the first syllable as a noun and the second as a verb: PREsent/preSENT, REcord/reCORD, CONflict/conFLICT, OBject/obJECT, IMport/imPORT. The textbook's exceptions keep the same stress in both jobs: report, support, debate, offer, reserve and iron.",
      th: "คำสองพยางค์จำนวนมากลงเสียงหนักที่พยางค์แรกเมื่อเป็นคำนาม และพยางค์ที่สองเมื่อเป็นคำกริยา เช่น PREsent/preSENT, REcord/reCORD, CONflict/conFLICT, OBject/obJECT, IMport/imPORT ข้อยกเว้นที่เสียงหนักไม่เปลี่ยนคือ report, support, debate, offer, reserve และ iron",
    },
    pages: "p. 51",
  },
  compound: {
    id: "compound",
    number: 4,
    title: { en: "Compound words", th: "คำประสม" },
    summary: {
      en: "Compound nouns normally take primary stress on the first component and secondary stress on the second (HANDbag, MAKE-up). Compound adjectives normally take the main stress on the second component (old-FASHioned). Phrasal-verb nouns stress the first component; phrasal verbs used as verbs stress the preposition. An ordinary adjective + noun phrase is two words, so each word keeps its own stress.",
      th: "คำนามประสมมักลงเสียงหนักหลักที่ส่วนแรกและเสียงหนักรองที่ส่วนที่สอง (HANDbag, MAKE-up) คำคุณศัพท์ประสมมักลงเสียงหนักที่ส่วนที่สอง (old-FASHioned) คำนามที่มาจากกริยาวลีลงเสียงหนักที่ส่วนแรก ส่วนกริยาวลีที่ทำหน้าที่กริยาลงเสียงหนักที่บุพบท และวลี adjective + noun ทั่วไปถือเป็นสองคำ แต่ละคำจึงรักษาเสียงหนักของตัวเอง",
    },
    pages: "pp. 51–54",
  },
  "neutral-affixes": {
    id: "neutral-affixes",
    number: 5,
    title: { en: "Neutral affixes and suffixes", th: "หน่วยคำเติมที่ไม่ดึงเสียงหนัก" },
    summary: {
      en: "Neutral prefixes and suffixes leave the stress on the root: anti-, bi-, de-, dis-, en-/em-, ex-, in-, non-, re-, sub-, trans-; -al, -age, -er/-or, -en, -ed, -ing, -able, -ly, -ful/-less, -ment/-ness, -ship/-hood, -ty, -cy.",
      th: "คำเติมเหล่านี้ไม่ทำให้เสียงหนักย้ายไปจากรากศัพท์: anti-, bi-, de-, dis-, en-/em-, ex-, in-, non-, re-, sub-, trans- และ -al, -age, -er/-or, -en, -ed, -ing, -able, -ly, -ful/-less, -ment/-ness, -ship/-hood, -ty, -cy",
    },
    pages: "pp. 54–55",
  },
  "influencing-suffixes": {
    id: "influencing-suffixes",
    number: 6,
    title: { en: "Influencing suffixes", th: "ปัจจัยที่ดึงเสียงหนัก" },
    summary: {
      en: "Some suffixes attract the primary stress onto themselves: -oon, -eer, -ee, -ese, -eur/-euse, -et/-ette, -ique, -ade. Others make the stress fall on the syllable just before them: -eous/-ious, -graphy, -ial, -ian, -ic, -ical, -ity, -sion/-tion. Adding a suffix can therefore move the stress of the root word.",
      th: "ปัจจัยบางตัวดึงเสียงหนักหลักมาที่ตัวเอง: -oon, -eer, -ee, -ese, -eur/-euse, -et/-ette, -ique, -ade ส่วนปัจจัยอีกกลุ่มทำให้เสียงหนักตกที่พยางค์ก่อนหน้า: -eous/-ious, -graphy, -ial, -ian, -ic, -ical, -ity, -sion/-tion การเติมปัจจัยจึงอาจทำให้เสียงหนักของรากศัพท์ย้ายที่ได้",
    },
    pages: "pp. 55–56",
  },
  "rp-ga": {
    id: "rp-ga",
    number: 7,
    title: { en: "RP and General American stress", th: "เสียงหนักใน RP กับ GA" },
    summary: {
      en: "Some words are stressed on different syllables in Received Pronunciation (RP) and General American (GA). This app practises GA by default. Where the textbook records a genuine RP variant, that variant is accepted and labelled, not marked wrong.",
      th: "คำบางคำลงเสียงหนักคนละพยางค์ในสำเนียง RP และ GA แอปนี้ฝึก GA เป็นหลัก หากตำราระบุว่าเป็นรูปแบบ RP ที่ถูกต้อง แอปจะยอมรับและบอกว่าเป็น RP ไม่ถือว่าผิด",
    },
    pages: "pp. 57–58",
  },
};

/** The rule cards for a word, in the order the word's spec lists them. */
export function rulesFor(ids: readonly StressRuleId[]): StressRule[] {
  return ids.map((id) => STRESS_RULES[id]);
}
