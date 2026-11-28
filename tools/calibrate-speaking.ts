// Calibrate the speaking bands against teacher-rated recordings.
//
//   node tools/calibrate-speaking.ts [--in recordings/speaking-calibration] [--thresholds 50,60,70,80,90]
//
// The app's 80 / 60 word bands, the 0.5 coverage gate and the conversation weights are first guesses. Before changing
// them, collect 30–50 recordings, have a teacher mark every word clear / unclear / missing, and score the same takes in
// the app. Save one JSON file per take in the folder:
//
//   {
//     "id": "take-01",
//     "words": [
//       { "word": "light", "accuracy": 34, "predicted": "weak",    "teacher": "unclear" },
//       { "word": "pen",   "accuracy": 92, "predicted": "good",    "teacher": "clear"   },
//       { "word": "red",   "accuracy": null, "predicted": "missing", "teacher": "missing" }
//     ]
//   }
//
// `accuracy` is the number the app showed (null when the word was not scored), `predicted` is Melobi's verdict
// (good / fair / weak / missing / extra / unclear), and `teacher` is clear / unclear / missing.
//
// The script prints agreement, Cohen's kappa, a threshold sweep, the best F1, and the disagreements to discuss with the
// teacher. It never touches the network and never edits the app: it only reports.

import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { extname, join } from "node:path";
import { calibrationReport, type RatedTake, type TeacherWord } from "../src/lib/speaking/calibration.ts";
import type { WordStatus } from "../src/lib/speaking/types.ts";

const STATUSES: readonly WordStatus[] = ["good", "fair", "weak", "missing", "extra", "unclear"];
const TEACHER: readonly TeacherWord[] = ["clear", "unclear", "missing"];

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : undefined;
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

function parseTake(raw: unknown, where: string): RatedTake {
  if (!raw || typeof raw !== "object") fail(`${where}: not an object`);
  const take = raw as Record<string, unknown>;
  const id = typeof take.id === "string" && take.id.trim() ? take.id.trim() : where;
  if (!Array.isArray(take.words) || take.words.length === 0) fail(`${where}: "words" must be a non-empty array`);
  const words = take.words.map((item, i) => {
    if (!item || typeof item !== "object") fail(`${where}: word ${i + 1} is not an object`);
    const w = item as Record<string, unknown>;
    if (typeof w.word !== "string" || !w.word.trim()) fail(`${where}: word ${i + 1} needs "word"`);
    if (!STATUSES.includes(w.predicted as WordStatus)) fail(`${where}: word ${i + 1} has a bad "predicted" (${String(w.predicted)})`);
    if (!TEACHER.includes(w.teacher as TeacherWord)) fail(`${where}: word ${i + 1} has a bad "teacher" (${String(w.teacher)})`);
    const accuracy = w.accuracy === null || w.accuracy === undefined ? null : Number(w.accuracy);
    if (accuracy !== null && (!Number.isFinite(accuracy) || accuracy < 0 || accuracy > 100)) {
      fail(`${where}: word ${i + 1} has a bad "accuracy" (${String(w.accuracy)})`);
    }
    return {
      word: w.word.trim(),
      accuracy,
      predicted: w.predicted as WordStatus,
      teacher: w.teacher as TeacherWord,
    };
  });
  return { id, words };
}

function readFolder(dir: string): RatedTake[] {
  const files = readdirSync(dir).filter((f) => extname(f).toLowerCase() === ".json");
  if (files.length === 0) fail(`No .json takes in ${dir}. See the header of this script for the format.`);
  const takes: RatedTake[] = [];
  for (const file of files) {
    const path = join(dir, file);
    let raw: unknown;
    try {
      raw = JSON.parse(readFileSync(path, "utf8").replace(/^\uFEFF/, ""));
    } catch {
      fail(`${path}: not valid JSON`);
    }
    const list = raw && typeof raw === "object" && Array.isArray((raw as { takes?: unknown }).takes) ? (raw as { takes: unknown[] }).takes : [raw];
    for (const item of list) takes.push(parseTake(item, file));
  }
  return takes;
}

const input = arg("--in") ?? "recordings/speaking-calibration";
if (!existsSync(input)) {
  fail(
    `No calibration data at ${input}.\n` +
      `Create that folder, save one JSON file per rated take, then run again.\n` +
      `Format: see the header of tools/calibrate-speaking.ts.`,
  );
}
if (!statSync(input).isDirectory()) fail(`${input} is not a folder. Pass --in <folder> with one JSON file per take.`);

const thresholds = (arg("--thresholds") ?? "50,55,60,65,70,75,80,85,90")
  .split(",")
  .map((t) => Number(t.trim()))
  .filter((t) => Number.isFinite(t) && t >= 0 && t <= 100);
if (thresholds.length === 0) fail("--thresholds needs at least one number between 0 and 100.");

const takes = readFolder(input);
const report = calibrationReport(takes);

const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
const num = (x: number | null) => (x === null ? "–" : x.toFixed(1));

console.log(`\nSpeaking calibration — ${report.takes} take(s), ${report.words} word(s)\n`);
console.log(`Agreement (clear vs flagged): ${pct(report.agreement.agreement)} over ${report.agreement.n} word(s)`);
console.log(`Cohen's kappa:                ${report.agreement.kappa.toFixed(3)}`);
console.log(`\nThreshold sweep (a word is flagged when accuracy < threshold):\n`);
console.log("  cutoff   caught  false+  missed  precision  recall     F1");
for (const p of report.sweep) {
  console.log(
    `  ${String(p.threshold).padStart(6)}   ${String(p.truePositives).padStart(6)}  ${String(p.falsePositives).padStart(6)}  ${String(
      p.falseNegatives,
    ).padStart(6)}  ${pct(p.precision).padStart(9)}  ${pct(p.recall).padStart(6)}  ${num(p.f1).padStart(6)}`,
  );
}

if (report.best) {
  const b = report.best;
  console.log(`\nBest F1: cutoff ${b.threshold} (F1 ${num(b.f1)}, precision ${pct(b.precision)}, recall ${pct(b.recall)}).`);
  console.log(
    `The app currently uses 80 for "good" and 60 for "fair". Treat a different cutoff here as a hypothesis: re-check it on a\n` +
      `second batch before changing the bands, and keep the reliability gate in place.`,
  );
} else {
  console.log("\nNo scored words, so no threshold can be chosen. Fill in \"accuracy\" for at least one word per take.");
}

if (report.disagreements.length > 0) {
  console.log(`\nDisagreements to discuss with the teacher (lowest accuracy first):\n`);
  for (const d of report.disagreements) {
    console.log(`  ${d.takeId}  “${d.word}”  accuracy ${d.accuracy === null ? "–" : d.accuracy.toFixed(0)}  Melobi: ${d.predicted}  teacher: ${d.teacher}  (${d.reason})`);
  }
} else {
  console.log("\nNo disagreements: every word Melobi flagged, the teacher flagged too, and the other way round.");
}
console.log("");
