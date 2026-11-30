// The verified word bank for the two word-stress practice modes.
//
// Pronunciation is never typed from memory here: tools/build-stress-words.ts takes the CMUdict entry named by
// `variant` (or the documented override in `arpabet`) and writes src/lib/ipa/stress.generated.json. The textbook
// supplies the stress RULES and, on pp. 57–58, the RP/GA stress contrasts stored in `rpPrimary`.
//
// `why` is the short, word-specific explanation shown after submitting. Every string is bilingual.
// Pure: no DOM, no React, no fs.

import type { Bilingual } from "../intonation/types.ts";
import type { StressRuleId } from "./stressRules.ts";

export type StressWordSource = "dearest_creature" | "commonly_mispronounced" | "textbook_contrast";

export interface StressWordSpec {
  id: string;
  /** Display spelling. The CMUdict lookup uses this word, lower-cased by the build tool. */
  word: string;
  th: string;
  /** Shows which grammatical word is being asked when the noun and verb differ. */
  pos?: Bilingual;
  source: StressWordSource;
  sourceReference: string;
  ruleIds: StressRuleId[];
  /** CMUdict variant: 0 = the base entry, 1 = "word(2)", 2 = "word(3)" … */
  variant?: number;
  /** Explicit ARPAbet when the dictionary entry does not match the textbook/verified pronunciation. */
  arpabet?: string;
  overrideReason?: string;
  /** Other CMUdict variants that are valid answers with the same syllable count and stress pattern. */
  acceptVariants?: number[];
  /** Keep CMUdict secondary stress in a two-syllable word (compound nouns and old-fashioned). */
  keepSecondary?: boolean;
  /** Genuine RP primary-stress position from textbook pp. 57–58, when it differs from GA. */
  rpPrimary?: number;
  /** RP secondary-stress positions for that same textbook form (default: none). */
  rpSecondary?: number[];
  why: Bilingual;
  note?: Bilingual;
}

export const DEAREST_CREATURE = {
  title: "Dearest Creature in Creation (The Chaos)",
  url: "http://www.franglish.fr/dearest_creature/",
  note: {
    en: "The supplied passage dataset is stored in content/dearest-creature/. Its printed transcription is shown as a reference only; the textbook supplies the stress rules, and GA answer keys come from CMUdict.",
    th: "ชุดข้อมูลบทกวีที่ได้รับเก็บไว้ใน content/dearest-creature/ โดยแสดงถอดเสียงจากต้นฉบับเป็นข้อมูลอ้างอิงเท่านั้น ส่วนตำราเรียนใช้เป็นแหล่งกฎเสียงหนัก และคำตอบ GA มาจาก CMUdict",
  },
} as const;

const P = "Dearest Creature in Creation, stanza";

export const STRESS_WORDS: readonly StressWordSpec[] = [
  // -------------------------------------------------------------------------------------------------------------------
  // Source A — words that really occur in "Dearest Creature in Creation" (stanza numbers from the supplied URL).
  // -------------------------------------------------------------------------------------------------------------------
  {
    id: "creation",
    word: "creation",
    th: "การสร้าง สิ่งที่สร้างขึ้น",
    source: "dearest_creature",
    sourceReference: `${P} 1`,
    ruleIds: ["influencing-suffixes"],
    why: {
      en: "The suffix -tion pulls the primary stress onto the syllable just before it, so cre-A-tion is stressed on A.",
      th: "ปัจจัย -tion ดึงเสียงหนักหลักมาที่พยางค์ก่อนหน้า คำว่า cre-A-tion จึงลงเสียงหนักที่ A",
    },
  },
  {
    id: "pronunciation",
    word: "pronunciation",
    th: "การออกเสียง",
    source: "dearest_creature",
    sourceReference: `${P} 1`,
    ruleIds: ["influencing-suffixes"],
    variant: 1,
    acceptVariants: [0],
    why: {
      en: "The -tion ending stresses the syllable before it (-A-). The five-syllable word also carries a secondary stress on -nun-.",
      th: "ปัจจัย -tion ลงเสียงหนักที่พยางค์ก่อนหน้า (-A-) และคำห้าพยางค์นี้ยังมีเสียงหนักรองที่ -nun-",
    },
  },
  {
    id: "creature",
    word: "creature",
    th: "สิ่งมีชีวิต",
    source: "dearest_creature",
    sourceReference: `${P} 1`,
    ruleIds: ["two-syllable"],
    why: {
      en: "A two-syllable word ending in -ure usually keeps the stress on the first syllable: CREA-ture.",
      th: "คำสองพยางค์ที่ลงท้ายด้วย -ure มักลงเสียงหนักที่พยางค์แรก: CREA-ture",
    },
  },
  {
    id: "dizzy",
    word: "dizzy",
    th: "เวียนหัว",
    source: "dearest_creature",
    sourceReference: `${P} 1`,
    ruleIds: ["two-syllable"],
    why: {
      en: "This two-syllable adjective follows the usual pattern: the first syllable is stressed, DIZ-zy.",
      th: "คำคุณศัพท์สองพยางค์นี้เป็นไปตามรูปแบบปกติ คือลงเสียงหนักที่พยางค์แรก DIZ-zy",
    },
  },
  {
    id: "compare",
    word: "compare",
    th: "เปรียบเทียบ",
    source: "dearest_creature",
    sourceReference: `${P} 2`,
    ruleIds: ["two-syllable"],
    why: {
      en: "Compare is a verb, and most two-syllable verbs stress the second syllable: com-PARE.",
      th: "compare เป็นคำกริยา และคำกริยาสองพยางค์ส่วนใหญ่ลงเสียงหนักที่พยางค์ที่สอง: com-PARE",
    },
  },
  {
    id: "britain",
    word: "Britain",
    th: "อังกฤษ (สหราชอาณาจักร)",
    source: "dearest_creature",
    sourceReference: `${P} 2`,
    ruleIds: ["two-syllable"],
    why: {
      en: "Britain is a two-syllable noun, so the usual noun pattern puts the stress first: BRIT-ain.",
      th: "Britain เป็นคำนามสองพยางค์ รูปแบบคำนามทั่วไปจึงลงเสียงหนักที่พยางค์แรก: BRIT-ain",
    },
  },
  {
    id: "poem",
    word: "poem",
    th: "บทกวี",
    source: "dearest_creature",
    sourceReference: `${P} 2`,
    ruleIds: ["two-syllable"],
    why: {
      en: "This two-syllable noun keeps the primary stress on the first syllable: PO-em.",
      th: "คำนามสองพยางค์นี้ลงเสียงหนักหลักที่พยางค์แรก: PO-em",
    },
  },
  {
    id: "daughter",
    word: "daughter",
    th: "ลูกสาว",
    source: "dearest_creature",
    sourceReference: `${P} 3`,
    ruleIds: ["two-syllable"],
    why: {
      en: "A two-syllable word ending in -er usually stresses the first syllable: DAUGH-ter.",
      th: "คำสองพยางค์ที่ลงท้ายด้วย -er มักลงเสียงหนักที่พยางค์แรก: DAUGH-ter",
    },
  },
  {
    id: "scholar",
    word: "scholar",
    th: "นักวิชาการ ผู้คงแก่เรียน",
    source: "dearest_creature",
    sourceReference: `${P} 3`,
    ruleIds: ["two-syllable"],
    why: {
      en: "The -ar ending usually keeps the stress on the first syllable: SCHO-lar.",
      th: "ปัจจัย -ar มักทำให้เสียงหนักอยู่ที่พยางค์แรก: SCHO-lar",
    },
  },
  {
    id: "cigar",
    word: "cigar",
    th: "ซิการ์",
    source: "dearest_creature",
    sourceReference: `${P} 3`,
    ruleIds: ["two-syllable"],
    why: {
      en: "Words in -ar usually stress the first syllable, but cigar is one of the textbook's listed exceptions: ci-GAR.",
      th: "คำที่ลงท้ายด้วย -ar มักลงเสียงหนักที่พยางค์แรก แต่ cigar เป็นข้อยกเว้นที่ตำราระบุไว้: ci-GAR",
    },
    note: {
      en: "Textbook exception to the -ar pattern (p. 50): refer, defer, guitar, allure, prefer, deter, cigar, demure.",
      th: "ข้อยกเว้นของรูปแบบ -ar (น. 50): refer, defer, guitar, allure, prefer, deter, cigar, demure",
    },
  },
  {
    id: "anemone",
    word: "anemone",
    th: "ดอกไม้ทะเล",
    source: "dearest_creature",
    sourceReference: `${P} 3`,
    ruleIds: ["stress-fundamentals"],
    variant: 1,
    why: {
      en: "Anemone has four syllables and one primary stress, on the second: a-NEM-o-ne. Its stress is word-specific, so learn the whole shape.",
      th: "anemone มีสี่พยางค์และมีเสียงหนักหลักหนึ่งเสียงที่พยางค์ที่สอง: a-NEM-o-ne เป็นคำที่ต้องจำรูปแบบเสียงหนักทั้งคำ",
    },
    note: {
      en: "The dictionary also has a three-syllable variant, but the four-syllable /əˈnɛməni/ is the one taught here.",
      th: "พจนานุกรมมีอีกรูปแบบสามพยางค์ แต่รูปแบบสี่พยางค์ /əˈnɛməni/ คือรูปแบบที่ใช้สอนที่นี่",
    },
  },
  {
    id: "bouquet",
    word: "bouquet",
    th: "ช่อดอกไม้",
    source: "dearest_creature",
    sourceReference: `${P} 4`,
    ruleIds: ["influencing-suffixes"],
    why: {
      en: "The -et ending attracts the primary stress to the final syllable: bou-QUET.",
      th: "ปัจจัย -et ดึงเสียงหนักหลักมาที่พยางค์สุดท้าย: bou-QUET",
    },
  },
  {
    id: "wallet",
    word: "wallet",
    th: "กระเป๋าสตางค์",
    source: "dearest_creature",
    sourceReference: `${P} 4`,
    ruleIds: ["two-syllable", "influencing-suffixes"],
    why: {
      en: "Wallet looks like the stress-attracting -et words, but it is an ordinary two-syllable noun and keeps the stress first: WAL-let.",
      th: "wallet ดูเหมือนคำที่ลงท้ายด้วย -et ซึ่งดึงเสียงหนัก แต่จริง ๆ เป็นคำนามสองพยางค์ธรรมดาและลงเสียงหนักที่พยางค์แรก: WAL-let",
    },
    note: {
      en: "Exception to the -et/-ette suffix pattern (p. 55). Compare bouquet and croquet.",
      th: "ข้อยกเว้นของรูปแบบ -et/-ette (น. 55) เปรียบเทียบกับ bouquet และ croquet",
    },
  },
  {
    id: "croquet",
    word: "croquet",
    th: "เกมโครเกต์",
    source: "dearest_creature",
    sourceReference: `${P} 4`,
    ruleIds: ["influencing-suffixes"],
    why: {
      en: "The -et ending attracts the primary stress to the last syllable: cro-QUET.",
      th: "ปัจจัย -et ดึงเสียงหนักหลักมาที่พยางค์สุดท้าย: cro-QUET",
    },
  },
  {
    id: "wounded",
    word: "wounded",
    th: "บาดเจ็บ",
    source: "dearest_creature",
    sourceReference: `${P} 4`,
    ruleIds: ["neutral-affixes"],
    why: {
      en: "The past-tense -ed is a neutral suffix, so the stress stays on the root: WOUN-ded.",
      th: "ปัจจัย -ed ของอดีตกาลเป็นหน่วยคำเติมที่ไม่ดึงเสียงหนัก เสียงหนักจึงอยู่ที่รากศัพท์: WOUN-ded",
    },
  },
  {
    id: "marriage",
    word: "marriage",
    th: "การแต่งงาน",
    source: "dearest_creature",
    sourceReference: `${P} 5`,
    ruleIds: ["neutral-affixes"],
    why: {
      en: "The -age ending is neutral, so the stress stays on the root: MAR-riage.",
      th: "ปัจจัย -age ไม่ดึงเสียงหนัก เสียงหนักจึงอยู่ที่รากศัพท์: MAR-riage",
    },
  },
  {
    id: "foliage",
    word: "foliage",
    th: "ใบไม้ กลุ่มใบ",
    source: "dearest_creature",
    sourceReference: `${P} 5`,
    ruleIds: ["neutral-affixes"],
    variant: 1,
    why: {
      en: "The -age ending is neutral and the stress stays on the first syllable: FO-li-age.",
      th: "ปัจจัย -age ไม่ดึงเสียงหนัก เสียงหนักจึงอยู่ที่พยางค์แรก: FO-li-age",
    },
    note: {
      en: "Uses the three-syllable /ˈfoʊliɪdʒ/ variant; the two-syllable /ˈfoʊlɪdʒ/ is also heard.",
      th: "ใช้รูปแบบสามพยางค์ /ˈfoʊliɪdʒ/ ส่วนรูปแบบสองพยางค์ /ˈfoʊlɪdʒ/ ก็ได้ยินเช่นกัน",
    },
  },
  {
    id: "mirage",
    word: "mirage",
    th: "ภาพลวงตา",
    source: "dearest_creature",
    sourceReference: `${P} 5`,
    ruleIds: ["neutral-affixes"],
    why: {
      en: "The -age ending is usually neutral, but mirage is an exception: the primary stress is on the second syllable, mi-RAGE.",
      th: "ปกติ -age ไม่ดึงเสียงหนัก แต่ mirage เป็นข้อยกเว้น: เสียงหนักหลักอยู่ที่พยางค์ที่สอง mi-RAGE",
    },
    note: {
      en: "Textbook exception to the neutral -age pattern (p. 55).",
      th: "ข้อยกเว้นของรูปแบบ -age ที่ไม่ดึงเสียงหนัก (น. 55)",
    },
  },
  {
    id: "pacific",
    word: "Pacific",
    th: "มหาสมุทรแปซิฟิก",
    source: "dearest_creature",
    sourceReference: `${P} 6`,
    ruleIds: ["influencing-suffixes"],
    why: {
      en: "The -ic ending pulls the stress onto the syllable immediately before it: Pa-CIF-ic.",
      th: "ปัจจัย -ic ดึงเสียงหนักมาที่พยางค์ก่อนหน้า: Pa-CIF-ic",
    },
  },
  {
    id: "scientific",
    word: "scientific",
    th: "ทางวิทยาศาสตร์",
    source: "dearest_creature",
    sourceReference: `${P} 6`,
    ruleIds: ["influencing-suffixes"],
    why: {
      en: "The -ic ending stresses the syllable before it (-TIF-), and the first syllable carries a secondary stress: SCI-en-TIF-ic.",
      th: "ปัจจัย -ic ลงเสียงหนักที่พยางค์ก่อนหน้า (-TIF-) และพยางค์แรกมีเสียงหนักรอง: SCI-en-TIF-ic",
    },
  },
  {
    id: "moustache",
    word: "moustache",
    th: "หนวด",
    source: "dearest_creature",
    sourceReference: `${P} 7`,
    ruleIds: ["two-syllable", "rp-ga"],
    arpabet: "M AH0 S T AE1 SH",
    overrideReason: "CMUdict's base entry stresses the first syllable (M AH1 S T AE2 SH); the textbook's GA pronunciation is məsˈtæʃ.",
    why: {
      en: "The primary stress is on the second syllable in both RP and GA: mous-TACHE. The dialect difference is in the vowel, not the stress.",
      th: "เสียงหนักหลักอยู่ที่พยางค์ที่สองทั้ง RP และ GA: mous-TACHE ความต่างของสำเนียงอยู่ที่สระ ไม่ใช่ตำแหน่งเสียงหนัก",
    },
    note: {
      en: "Textbook pp. 57–58: RP məsˈtɑːʃ, GA məsˈtæʃ. The stress position is the same.",
      th: "ตำรา น. 57–58: RP məsˈtɑːʃ, GA məsˈtæʃ ตำแหน่งเสียงหนักเหมือนกัน",
    },
  },
  {
    id: "precise",
    word: "precise",
    th: "แม่นยำ",
    source: "dearest_creature",
    sourceReference: `${P} 7`,
    ruleIds: ["two-syllable"],
    why: {
      en: "A two-syllable adjective usually stresses the first syllable, but precise is an exception: pre-CISE.",
      th: "คำคุณศัพท์สองพยางค์มักลงเสียงหนักที่พยางค์แรก แต่ precise เป็นข้อยกเว้น: pre-CISE",
    },
  },
  {
    id: "police",
    word: "police",
    th: "ตำรวจ",
    source: "dearest_creature",
    sourceReference: `${P} 7`,
    ruleIds: ["two-syllable"],
    why: {
      en: "A two-syllable noun usually stresses the first syllable, but police stresses the second: po-LICE.",
      th: "คำนามสองพยางค์มักลงเสียงหนักที่พยางค์แรก แต่ police ลงเสียงหนักที่พยางค์ที่สอง: po-LICE",
    },
  },
  {
    id: "constable",
    word: "constable",
    th: "ตำรวจ (ชั้นผู้น้อย)",
    source: "dearest_creature",
    sourceReference: `${P} 7`,
    ruleIds: ["neutral-affixes"],
    why: {
      en: "The -able ending is neutral, so the stress stays on the root: CON-sta-ble.",
      th: "ปัจจัย -able ไม่ดึงเสียงหนัก เสียงหนักจึงอยู่ที่รากศัพท์: CON-sta-ble",
    },
  },
  {
    id: "phlegmatic",
    word: "phlegmatic",
    th: "เยือกเย็น ไม่ตื่นเต้นง่าย",
    source: "dearest_creature",
    sourceReference: `${P} 10`,
    ruleIds: ["influencing-suffixes"],
    why: {
      en: "The -ic ending stresses the syllable just before it: phleg-MAT-ic.",
      th: "ปัจจัย -ic ลงเสียงหนักที่พยางค์ก่อนหน้า: phleg-MAT-ic",
    },
  },

  // -------------------------------------------------------------------------------------------------------------------
  // Source B — commonly mispronounced words.
  // -------------------------------------------------------------------------------------------------------------------
  {
    id: "advertisement",
    word: "advertisement",
    th: "โฆษณา",
    source: "commonly_mispronounced",
    sourceReference: "Textbook pp. 55, 57; CMUdict",
    ruleIds: ["neutral-affixes", "rp-ga"],
    variant: 1,
    rpPrimary: 1,
    why: {
      en: "The -ment ending is normally neutral, but this noun has its primary stress on the third syllable (-TISE) and a secondary stress on the first. The textbook's GA form is ˌædvərˈtaɪzmənt.",
      th: "ปกติ -ment ไม่ดึงเสียงหนัก แต่คำนามนี้ลงเสียงหนักหลักที่พยางค์ที่สาม (-TISE) และมีเสียงหนักรองที่พยางค์แรก รูปแบบ GA ในตำราคือ ˌædvərˈtaɪzmənt",
    },
    note: {
      en: "RP stresses the second syllable (ədˈvɜːtɪsmənt); GA stresses the third. The app scores GA and labels RP as a valid dialect variant.",
      th: "RP ลงเสียงหนักที่พยางค์ที่สอง (ədˈvɜːtɪsmənt) ส่วน GA ลงที่พยางค์ที่สาม แอปให้คะแนนตาม GA และบอกว่า RP เป็นรูปแบบที่ถูกต้องของอีกสำเนียง",
    },
  },
  {
    id: "comfortable",
    word: "comfortable",
    th: "สบาย",
    source: "commonly_mispronounced",
    sourceReference: "Textbook p. 55; CMUdict",
    ruleIds: ["neutral-affixes"],
    why: {
      en: "The -able ending is neutral, so the stress stays on the root: COM-fort-a-ble.",
      th: "ปัจจัย -able ไม่ดึงเสียงหนัก เสียงหนักจึงอยู่ที่รากศัพท์: COM-fort-a-ble",
    },
  },
  {
    id: "vegetable",
    word: "vegetable",
    th: "ผัก",
    source: "commonly_mispronounced",
    sourceReference: "Textbook p. 55; CMUdict",
    ruleIds: ["neutral-affixes"],
    why: {
      en: "The -able ending is neutral, so the stress stays on the first syllable: VEG-e-ta-ble. The second syllable is very weak.",
      th: "ปัจจัย -able ไม่ดึงเสียงหนัก เสียงหนักจึงอยู่ที่พยางค์แรก: VEG-e-ta-ble พยางค์ที่สองเบามาก",
    },
  },
  {
    id: "interesting",
    word: "interesting",
    th: "น่าสนใจ",
    source: "commonly_mispronounced",
    sourceReference: "Textbook p. 54; CMUdict",
    ruleIds: ["neutral-affixes"],
    acceptVariants: [1],
    why: {
      en: "The -ing ending is neutral, so the stress stays on the root: IN-ter-est-ing.",
      th: "ปัจจัย -ing ไม่ดึงเสียงหนัก เสียงหนักจึงอยู่ที่รากศัพท์: IN-ter-est-ing",
    },
  },
  {
    id: "specifically",
    word: "specifically",
    th: "โดยเฉพาะ",
    source: "commonly_mispronounced",
    sourceReference: "Textbook p. 56; CMUdict",
    ruleIds: ["influencing-suffixes"],
    why: {
      en: "The -ical family stresses the syllable just before -ical; here that is -CIF-: spe-CIF-i-cal-ly.",
      th: "กลุ่มปัจจัย -ical ลงเสียงหนักที่พยางค์ก่อนหน้า -ical ซึ่งที่นี่คือ -CIF-: spe-CIF-i-cal-ly",
    },
  },
  {
    id: "prescription",
    word: "prescription",
    th: "ใบสั่งยา",
    source: "commonly_mispronounced",
    sourceReference: "Textbook p. 56; CMUdict",
    ruleIds: ["influencing-suffixes"],
    why: {
      en: "The -tion ending stresses the syllable before it: pre-SCRIP-tion. There is no extra syllable between pre- and -scription.",
      th: "ปัจจัย -tion ลงเสียงหนักที่พยางค์ก่อนหน้า: pre-SCRIP-tion ไม่มีพยางค์เกินระหว่าง pre- กับ -scription",
    },
  },
  {
    id: "handbag",
    word: "handbag",
    th: "กระเป๋าถือ",
    source: "commonly_mispronounced",
    sourceReference: "Textbook p. 51; CMUdict",
    ruleIds: ["compound"],
    keepSecondary: true,
    why: {
      en: "Handbag is a compound noun: primary stress on the first component (HAND), secondary stress on the second (BAG).",
      th: "handbag เป็นคำนามประสม: เสียงหนักหลักอยู่ที่ส่วนแรก (HAND) และเสียงหนักรองอยู่ที่ส่วนที่สอง (BAG)",
    },
  },
  {
    id: "old-fashioned",
    word: "old-fashioned",
    th: "ล้าสมัย",
    source: "commonly_mispronounced",
    sourceReference: "Textbook p. 53; CMUdict",
    ruleIds: ["compound"],
    keepSecondary: true,
    why: {
      en: "Old-fashioned is a compound adjective, so the main stress falls on the second part (FASHioned), with secondary stress on OLD.",
      th: "old-fashioned เป็นคำคุณศัพท์ประสม เสียงหนักหลักจึงอยู่ที่ส่วนที่สอง (FASHioned) และมีเสียงหนักรองที่ OLD",
    },
  },
  {
    id: "makeup",
    word: "makeup",
    th: "เครื่องสำอาง",
    source: "commonly_mispronounced",
    sourceReference: "Textbook p. 53; CMUdict",
    ruleIds: ["compound"],
    keepSecondary: true,
    why: {
      en: "Makeup is a noun made from the phrasal verb make up. As a noun it takes primary stress on MAKE and secondary stress on UP.",
      th: "makeup เป็นคำนามที่มาจากกริยาวลี make up เมื่อเป็นคำนามจึงลงเสียงหนักหลักที่ MAKE และเสียงหนักรองที่ UP",
    },
  },
  {
    id: "volunteer",
    word: "volunteer",
    th: "อาสาสมัคร",
    source: "commonly_mispronounced",
    sourceReference: "Textbook p. 55; CMUdict",
    ruleIds: ["influencing-suffixes"],
    why: {
      en: "The -eer ending attracts the primary stress to the final syllable, with secondary stress on VOL-: vol-un-TEER.",
      th: "ปัจจัย -eer ดึงเสียงหนักหลักมาที่พยางค์สุดท้าย และมีเสียงหนักรองที่ VOL-: vol-un-TEER",
    },
  },
  {
    id: "japanese",
    word: "Japanese",
    th: "ภาษาญี่ปุ่น ชาวญี่ปุ่น",
    source: "commonly_mispronounced",
    sourceReference: "Textbook p. 55; CMUdict",
    ruleIds: ["influencing-suffixes"],
    why: {
      en: "The -ese ending attracts the primary stress to the final syllable, with secondary stress on JAP-: Jap-a-NESE.",
      th: "ปัจจัย -ese ดึงเสียงหนักหลักมาที่พยางค์สุดท้าย และมีเสียงหนักรองที่ JAP-: Jap-a-NESE",
    },
  },
  {
    id: "chauffeur",
    word: "chauffeur",
    th: "คนขับรถ",
    source: "commonly_mispronounced",
    sourceReference: "Textbook pp. 55, 57; CMUdict",
    ruleIds: ["influencing-suffixes", "rp-ga"],
    rpPrimary: 0,
    why: {
      en: "The -eur ending attracts the primary stress to the final syllable in GA: chauf-FEUR. RP stresses the first syllable.",
      th: "ปัจจัย -eur ดึงเสียงหนักหลักมาที่พยางค์สุดท้ายใน GA: chauf-FEUR ส่วน RP ลงเสียงหนักที่พยางค์แรก",
    },
    note: {
      en: "Textbook p. 57: RP ˈʃəʊfə, GA ʃoʊˈfɜr. The app scores GA by default and accepts the RP stress position in Stress Only.",
      th: "ตำรา น. 57: RP ˈʃəʊfə, GA ʃoʊˈfɜr แอปให้คะแนน GA เป็นหลัก และยอมรับตำแหน่งเสียงหนักแบบ RP ในโหมด Stress Only",
    },
  },
  {
    id: "ballet",
    word: "ballet",
    th: "ระบำบัลเล่ต์",
    source: "commonly_mispronounced",
    sourceReference: "Textbook pp. 55, 57; CMUdict",
    ruleIds: ["influencing-suffixes", "rp-ga"],
    rpPrimary: 0,
    why: {
      en: "The -et ending attracts the primary stress to the final syllable in GA: bal-LET. RP stresses the first syllable.",
      th: "ปัจจัย -et ดึงเสียงหนักหลักมาที่พยางค์สุดท้ายใน GA: bal-LET ส่วน RP ลงเสียงหนักที่พยางค์แรก",
    },
    note: {
      en: "Textbook p. 57: RP ˈbæleɪ, GA bæˈleɪ.",
      th: "ตำรา น. 57: RP ˈbæleɪ, GA bæˈleɪ",
    },
  },
  {
    id: "boutique",
    word: "boutique",
    th: "ร้านบูติก",
    source: "commonly_mispronounced",
    sourceReference: "Textbook p. 55; CMUdict",
    ruleIds: ["influencing-suffixes"],
    why: {
      en: "The -ique ending attracts the primary stress to the final syllable: bou-TIQUE.",
      th: "ปัจจัย -ique ดึงเสียงหนักหลักมาที่พยางค์สุดท้าย: bou-TIQUE",
    },
  },
  {
    id: "delicious",
    word: "delicious",
    th: "อร่อย",
    source: "commonly_mispronounced",
    sourceReference: "Textbook p. 56; CMUdict",
    ruleIds: ["influencing-suffixes"],
    why: {
      en: "The -ious ending stresses the syllable just before it: de-LI-cious.",
      th: "ปัจจัย -ious ลงเสียงหนักที่พยางค์ก่อนหน้า: de-LI-cious",
    },
  },
  {
    id: "geography",
    word: "geography",
    th: "ภูมิศาสตร์",
    source: "commonly_mispronounced",
    sourceReference: "Textbook p. 56; CMUdict",
    ruleIds: ["influencing-suffixes"],
    why: {
      en: "The -graphy ending stresses the syllable just before it: ge-OG-ra-phy.",
      th: "ปัจจัย -graphy ลงเสียงหนักที่พยางค์ก่อนหน้า: ge-OG-ra-phy",
    },
  },

  // -------------------------------------------------------------------------------------------------------------------
  // Source B — textbook stress contrasts (noun/verb pairs and RP/GA pairs).
  // -------------------------------------------------------------------------------------------------------------------
  {
    id: "present",
    word: "present",
    th: "ของขวัญ",
    pos: { en: "noun", th: "คำนาม" },
    source: "textbook_contrast",
    sourceReference: "Textbook p. 51; CMUdict",
    ruleIds: ["noun-verb"],
    why: {
      en: "As a noun, present stresses the first syllable: PRE-sent. As a verb it moves to the second: pre-SENT.",
      th: "เมื่อเป็นคำนาม present ลงเสียงหนักที่พยางค์แรก: PRE-sent เมื่อเป็นคำกริยาจะย้ายไปพยางค์ที่สอง: pre-SENT",
    },
  },
  {
    id: "record",
    word: "record",
    th: "บันทึก แผ่นเสียง",
    pos: { en: "noun", th: "คำนาม" },
    source: "textbook_contrast",
    sourceReference: "Textbook p. 51; CMUdict",
    ruleIds: ["noun-verb"],
    variant: 1,
    why: {
      en: "As a noun, record stresses the first syllable: RE-cord. As a verb it moves to the second: re-CORD.",
      th: "เมื่อเป็นคำนาม record ลงเสียงหนักที่พยางค์แรก: RE-cord เมื่อเป็นคำกริยาจะย้ายไปพยางค์ที่สอง: re-CORD",
    },
  },
  {
    id: "conflict",
    word: "conflict",
    th: "ความขัดแย้ง",
    pos: { en: "noun", th: "คำนาม" },
    source: "textbook_contrast",
    sourceReference: "Textbook p. 51; CMUdict",
    ruleIds: ["noun-verb"],
    why: {
      en: "As a noun, conflict stresses the first syllable: CON-flict. As a verb it moves to the second: con-FLICT.",
      th: "เมื่อเป็นคำนาม conflict ลงเสียงหนักที่พยางค์แรก: CON-flict เมื่อเป็นคำกริยาจะย้ายไปพยางค์ที่สอง: con-FLICT",
    },
  },
  {
    id: "object",
    word: "object",
    th: "วัตถุ",
    pos: { en: "noun", th: "คำนาม" },
    source: "textbook_contrast",
    sourceReference: "Textbook p. 51; CMUdict",
    ruleIds: ["noun-verb"],
    why: {
      en: "As a noun, object stresses the first syllable: OB-ject. As a verb it moves to the second: ob-JECT.",
      th: "เมื่อเป็นคำนาม object ลงเสียงหนักที่พยางค์แรก: OB-ject เมื่อเป็นคำกริยาจะย้ายไปพยางค์ที่สอง: ob-JECT",
    },
  },
  {
    id: "address",
    word: "address",
    th: "ที่อยู่",
    pos: { en: "noun", th: "คำนาม" },
    source: "textbook_contrast",
    sourceReference: "Textbook pp. 51, 57; CMUdict",
    ruleIds: ["noun-verb", "rp-ga"],
    rpPrimary: 1,
    why: {
      en: "The noun address stresses the first syllable in GA: AD-dress. The verb (and RP) stresses the second: ad-DRESS.",
      th: "คำนาม address ลงเสียงหนักที่พยางค์แรกใน GA: AD-dress ส่วนคำกริยา (และ RP) ลงเสียงหนักที่พยางค์ที่สอง: ad-DRESS",
    },
    note: {
      en: "Textbook p. 57: RP əˈdres, GA ˈædres. The app scores GA and accepts the RP position in Stress Only.",
      th: "ตำรา น. 57: RP əˈdres, GA ˈædres แอปให้คะแนน GA และยอมรับตำแหน่ง RP ในโหมด Stress Only",
    },
  },
  {
    id: "adult",
    word: "adult",
    th: "ผู้ใหญ่",
    source: "textbook_contrast",
    sourceReference: "Textbook p. 57; CMUdict",
    ruleIds: ["rp-ga"],
    rpPrimary: 0,
    why: {
      en: "GA stresses the second syllable: a-DULT. RP stresses the first: AD-ult.",
      th: "GA ลงเสียงหนักที่พยางค์ที่สอง: a-DULT ส่วน RP ลงเสียงหนักที่พยางค์แรก: AD-ult",
    },
    note: {
      en: "Textbook p. 57: RP ˈædʌlt, GA əˈdʌlt.",
      th: "ตำรา น. 57: RP ˈædʌlt, GA əˈdʌlt",
    },
  },
  {
    id: "detail",
    word: "detail",
    th: "รายละเอียด",
    source: "textbook_contrast",
    sourceReference: "Textbook p. 58; CMUdict",
    ruleIds: ["rp-ga"],
    rpPrimary: 0,
    why: {
      en: "GA stresses the second syllable: de-TAIL. RP stresses the first: DE-tail.",
      th: "GA ลงเสียงหนักที่พยางค์ที่สอง: de-TAIL ส่วน RP ลงเสียงหนักที่พยางค์แรก: DE-tail",
    },
    note: {
      en: "Textbook p. 58: RP ˈdiːteɪ, GA dɪˈteɪl.",
      th: "ตำรา น. 58: RP ˈdiːteɪ, GA dɪˈteɪl",
    },
  },
  {
    id: "magazine",
    word: "magazine",
    th: "นิตยสาร",
    source: "textbook_contrast",
    sourceReference: "Textbook p. 58; CMUdict",
    ruleIds: ["rp-ga"],
    rpPrimary: 1,
    rpSecondary: [0],
    why: {
      en: "GA stresses the first syllable: MAG-a-zine. RP stresses the last: maga-ZINE. The final syllable also carries secondary stress in GA.",
      th: "GA ลงเสียงหนักที่พยางค์แรก: MAG-a-zine ส่วน RP ลงเสียงหนักที่พยางค์สุดท้าย: maga-ZINE ใน GA พยางค์สุดท้ายยังมีเสียงหนักรองด้วย",
    },
    note: {
      en: "Textbook p. 58: RP ˌmægəˈziːn, GA ˈmægəziːn.",
      th: "ตำรา น. 58: RP ˌmægəˈziːn, GA ˈmægəziːn",
    },
  },
  {
    id: "princess",
    word: "princess",
    th: "เจ้าหญิง",
    source: "textbook_contrast",
    sourceReference: "Textbook p. 58; CMUdict",
    ruleIds: ["rp-ga"],
    rpPrimary: 1,
    why: {
      en: "GA stresses the first syllable: PRIN-cess. RP stresses the second: prin-CESS.",
      th: "GA ลงเสียงหนักที่พยางค์แรก: PRIN-cess ส่วน RP ลงเสียงหนักที่พยางค์ที่สอง: prin-CESS",
    },
    note: {
      en: "Textbook p. 58: RP prɪnˈses, GA ˈprɪnses.",
      th: "ตำรา น. 58: RP prɪnˈses, GA ˈprɪnses",
    },
  },
];
