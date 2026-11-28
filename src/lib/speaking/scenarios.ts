// Ready-made conversation scenarios, used when the AI generator is off (and as the safe fallback when it fails).
//
// Each turn has one model answer, up to three acceptable variants, and optional key phrases. A key phrase is only used
// when it appears in the target AND in every variant: otherwise a learner who gives a perfectly good variant would be
// told they missed it. Content then falls back to word coverage, which is always available.
//
// Pure data. Bilingual prompts and hints follow the app rule that every learner-facing string has { en, th }.

import type { ConversationSpec } from "./types.ts";

export const SCENARIOS: readonly ConversationSpec[] = [
  {
    id: "cafe",
    title: { en: "Ordering at a café", th: "สั่งเครื่องดื่มที่ร้านกาแฟ" },
    turns: [
      {
        id: "cafe-1",
        prompt: { en: "Good morning! What would you like?", th: "อรุณสวัสดิ์ ต้องการสั่งอะไรดีคะ" },
        target: "I would like a coffee, please.",
        variants: ["Can I have a coffee, please?", "A coffee, please."],
        keyPhrases: ["coffee"],
        hint: { en: "Start with “I would like…” or “Can I have…”.", th: "เริ่มด้วย “I would like…” หรือ “Can I have…” ก็ได้" },
      },
      {
        id: "cafe-2",
        prompt: { en: "Would you like milk or sugar?", th: "รับนมหรือน้ำตาลไหมคะ" },
        target: "No sugar, thank you.",
        variants: ["Just milk, please.", "No sugar, thanks."],
        hint: { en: "Answer the question, then say thank you.", th: "ตอบคำถามแล้วกล่าวขอบคุณ" },
      },
      {
        id: "cafe-3",
        prompt: { en: "For here or to go?", th: "รับที่ร้านหรือกลับบ้านคะ" },
        target: "To go, please.",
        variants: ["For here, please."],
        hint: { en: "Choose one: “To go” or “For here”.", th: "เลือกอย่างใดอย่างหนึ่ง: “To go” หรือ “For here”" },
      },
      {
        id: "cafe-4",
        prompt: { en: "That's three dollars fifty. How would you like to pay?", th: "ทั้งหมดสามดอลลาร์ห้าสิบ จะชำระอย่างไรคะ" },
        target: "By card, please.",
        variants: ["Cash, please.", "I'll pay by card."],
        hint: { en: "Say how you pay: by card or in cash.", th: "บอกวิธีชำระเงิน: บัตรหรือเงินสด" },
      },
    ],
  },
  {
    id: "directions",
    title: { en: "Asking for directions", th: "ถามทาง" },
    turns: [
      {
        id: "dir-1",
        prompt: { en: "Excuse me, where is the station?", th: "ขอโทษนะคะ สถานีอยู่ที่ไหนคะ" },
        target: "Go straight and turn left at the bank.",
        variants: ["Go straight, then turn left.", "Turn left at the bank."],
        keyPhrases: ["turn left"],
        hint: { en: "Use “go straight” and “turn left”.", th: "ใช้ “go straight” และ “turn left”" },
      },
      {
        id: "dir-2",
        prompt: { en: "Is it far from here?", th: "ไกลจากที่นี่ไหมคะ" },
        target: "No, it's about five minutes on foot.",
        variants: ["No, it's very close.", "Not far. About five minutes."],
        hint: { en: "Say no, then give a time or a distance.", th: "ตอบว่าไม่ไกล แล้วบอกเวลาหรือระยะทาง" },
      },
      {
        id: "dir-3",
        prompt: { en: "Thank you so much!", th: "ขอบคุณมากนะคะ" },
        target: "You're welcome. Have a good day.",
        variants: ["You're welcome!", "You're welcome. Have a nice day."],
        keyPhrases: ["welcome"],
        hint: { en: "Answer politely: “You're welcome.”", th: "ตอบอย่างสุภาพว่า “You're welcome.”" },
      },
    ],
  },
  {
    id: "interview",
    title: { en: "A small job interview", th: "สัมภาษณ์งานสั้น ๆ" },
    turns: [
      {
        id: "job-1",
        prompt: { en: "Tell me a little about yourself.", th: "เล่าเกี่ยวกับตัวเองสั้น ๆ หน่อยนะคะ" },
        target: "I am a student and I like learning English.",
        variants: ["I'm a student. I enjoy learning English.", "I am a university student."],
        keyPhrases: ["student"],
        hint: { en: "Say who you are and one thing you like.", th: "บอกว่าคุณเป็นใครและชอบอะไรหนึ่งอย่าง" },
      },
      {
        id: "job-2",
        prompt: { en: "Why do you want this job?", th: "ทำไมคุณถึงอยากได้งานนี้คะ" },
        target: "I want to help customers and learn new skills.",
        variants: ["I like helping people.", "I want to learn new skills."],
        hint: { en: "Give one reason about people and one about learning.", th: "ให้เหตุผลหนึ่งข้อเกี่ยวกับผู้คน และอีกข้อเกี่ยวกับการเรียนรู้" },
      },
      {
        id: "job-3",
        prompt: { en: "What are you good at?", th: "คุณเก่งเรื่องอะไรคะ" },
        target: "I am good at talking to people.",
        variants: ["I'm good at working in a team.", "I am good at English."],
        keyPhrases: ["good at"],
        hint: { en: "Use “I am good at …”.", th: "ใช้โครงสร้าง “I am good at …”" },
      },
      {
        id: "job-4",
        prompt: { en: "Do you have any questions for us?", th: "คุณมีคำถามอะไรจะถามไหมคะ" },
        target: "Yes, what time does the shop open?",
        variants: ["Yes, when do I start?", "No, thank you."],
        hint: { en: "Ask one simple question, or say no politely.", th: "ถามหนึ่งคำถามง่าย ๆ หรือตอบปฏิเสธอย่างสุภาพ" },
      },
    ],
  },
  {
    id: "doctor",
    title: { en: "At the doctor", th: "ที่ห้องหมอ" },
    turns: [
      {
        id: "doc-1",
        prompt: { en: "What seems to be the problem?", th: "มีอาการอะไรคะ" },
        target: "I have a headache and a sore throat.",
        variants: ["I have a headache and a cough.", "I have a headache and my throat hurts."],
        keyPhrases: ["headache"],
        hint: { en: "Say “I have a …” and name two symptoms.", th: "พูดว่า “I have a …” แล้วบอกอาการสองอย่าง" },
      },
      {
        id: "doc-2",
        prompt: { en: "How long have you felt like this?", th: "เป็นแบบนี้มานานแค่ไหนแล้วคะ" },
        target: "For two days.",
        variants: ["Since yesterday.", "For about three days."],
        hint: { en: "Answer with “For …” or “Since …”.", th: "ตอบด้วย “For …” หรือ “Since …”" },
      },
      {
        id: "doc-3",
        prompt: { en: "Do you have a fever?", th: "มีไข้ไหมคะ" },
        target: "Yes, I feel very hot.",
        variants: ["No, I don't.", "Yes, since last night."],
        hint: { en: "Say yes or no, then add one detail.", th: "ตอบใช่หรือไม่ แล้วเพิ่มรายละเอียดหนึ่งอย่าง" },
      },
      {
        id: "doc-4",
        prompt: { en: "Take this medicine twice a day.", th: "รับยานี้วันละสองครั้งนะคะ" },
        target: "Thank you, doctor.",
        variants: ["Thank you very much.", "Okay, thank you."],
        keyPhrases: ["thank"],
        hint: { en: "Thank the doctor before you go.", th: "กล่าวขอบคุณหมอก่อนกลับ" },
      },
    ],
  },
];

export function scenarioById(id: string): ConversationSpec | undefined {
  return SCENARIOS.find((s) => s.id === id);
}
