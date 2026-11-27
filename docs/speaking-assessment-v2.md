# Speaking assessment v2 — research and design

Status: first slice implemented (`src/lib/speaking/`). No UI yet, by request.

## 1. The question we are answering

> "How can we tell a British speaker from a non-native one — and, more usefully, which *sounds* is this learner
> getting wrong?"

Melobi already scores **sentence melody** (2-3-1, 2-3-2, 2-3, tags) and, through Azure, has **phoneme-level**
accuracy with n-best alternatives. V2 turns that raw material into a learner-facing diagnosis:

- expected sound vs **what was actually heard** (`/l/` → `[ɹ]`, final `/t/` dropped, `/θ/` → `[t]`),
- the same diagnosis across a **whole passage**, not one sentence,
- a **conversation** mode: the learner answers, and the transcript is marked word by word as
  **good / weak / missing / extra**, with content coverage and fluency.

## 2. OpenPronounce — what it is

[OpenPronounce](https://github.com/OpenPronounce/OpenPronounce) (251★, AGPL-3.0) is a self-hosted,
phoneme-level pronunciation assessor. Python 3.10+, CPU, `pip install openpronounce`.

Pipeline (from `docs/how-it-works.md`):

1. `facebook/wav2vec2-lv-60-espeak-cv-ft` recognises the sounds actually said (no language model to "correct" the
   learner).
2. Expected sounds come from CMUdict (English) or espeak-ng (other languages) and are force-aligned on the model's
   frame posteriors (CTC Viterbi). Every expected sound gets a goodness-of-pronunciation score.
3. A small model trained on speechocean762 turns those features into a probability that each sound, then each word,
   is mispronounced. Words above 0.35 are reported.
4. Gradient-boosted trees map 53 utterance features to overall / accuracy / fluency / prosody.
5. A second Wav2Vec2 checkpoint transcribes the take; pYIN and RMS give prosody curves.

Published agreement with five human raters on 2,500 unseen speechocean762 recordings: Pearson **0.79** overall
(0.85 for adults reading a known sentence, 0.82 free speech for adults), accuracy 0.74, fluency 0.82, prosody 0.81.
It reports about **one word in twenty**; raters rejected 54% of those. Skipped words are found 83% of the time.

What it returns: four scores, per-word errors with expected/heard IPA and timing, skipped and extra words,
a transcript, and a `reliable` flag with plain-text reasons. It also has an HTTP API, a Docker image, and a
123 MB in-browser model for English read-aloud.

### Licence — the decisive constraint

- Current code and models: **AGPL-3.0**. Network use counts as distribution, so shipping it inside Melobi would
  require publishing Melobi's source under the AGPL.
- Releases **0.1–0.4 remain MIT**.
- A commercial licence exists (from €1,200/year), with no volume limit.
- espeak-ng (GPL-3) is a separate program for non-English; the Piper voices are GPL-3.

Melobi's rule is explicit: *no GPL/AGPL code or models in the app; GPL tools only in local/build scripts*. Therefore:

**Decision: do not vendor OpenPronounce.** Use it as (a) a design reference and (b) an optional, local-only
benchmark harness. The shipped path stays Azure Pronunciation Assessment + our own rules.

### What we adopt from it (ideas, not code)

| Idea | Why it matters | Where it lives in Melobi |
|---|---|---|
| Expected vs heard phones, not just a score | "Your /l/ came out as [ɹ]" is actionable; "72" is not | `speaking/phonemes.ts` |
| Reliability gate with reasons | A bad take must not produce a confident score | `speaking/utterance.ts` |
| Free speech = segments + fluency, never "mispronounced" without a reference | Avoids false claims | `speaking/utterance.ts` (`assessFreeSpeech`) |
| Passage = sentences/segments aggregated, not one number | Long reads need local diagnosis | `speaking/passage.ts` |
| Calibrate against human ratings before trusting a score | Thresholds are guesses until measured | roadmap, `docs/speaking-assessment-v2.md` §6 |

### What we deliberately do not copy

- The 1.2 GB checkpoints and Python service (cannot run on Vercel; licence conflict).
- "British vs non-native" as a classification target. Accent identification is not the goal and is not fair to
  learners; the goal is **which sounds reduce intelligibility**, which is what a teacher can act on.
- A single opaque score as the headline. Melobi keeps the course's own model (levels 1–4, one peak, pattern) as
  the primary judgement and adds phonemes underneath it.

## 3. Architecture

```
                     ┌─────────────────────────────┐
  mic ──► recorder ──► analyzeVoice (pitch, levels) │──► existing intonation engine (2-3-1 …)
                     └─────────────────────────────┘
                                   │ wav16k
                                   ▼
                     Azure Pronunciation Assessment (optional, per take)
                       words · syllables · phonemes · n-best IPA · prosody
                                   │ parsed (azure/parse.ts)
                                   ▼
        ┌────────────────────── speaking/ ──────────────────────┐
        │ utterance.ts   one answer: words + sounds + reliability│
        │ phonemes.ts    statuses, Thai-L1 hints, weakest sounds │
        │ transcript.ts  tokenise, align expected↔heard, fluency │
        │ passage.ts     plan → chunks → merge                  │
        │ conversation.ts turn spec → content coverage → report │
        └────────────────────────────────────────────────────────┘
```

Everything in `src/lib/speaking/` is pure: no DOM, no React, no SDK, explicit `.ts` imports. It accepts the
already-parsed `AzureAssessment`, so it is testable with fixtures and reusable by any future provider.

### Data model (short version)

- `SoundFeedback`: expected IPA, heard IPA, accuracy, `good | fair | weak | missing | unknown`, word + position,
  optional bilingual hint.
- `WordFeedback`: expected word, heard word, `good | fair | weak | missing | extra | unclear`, timing, sounds, hints.
- `UtteranceFeedback`: words, sounds, scores, coverage, reliability, weakest sounds, top hints.
- `PassagePlan` / `PassageFeedback`: sentence split, chunks for recording, merged report.
- `ConversationSpec` / `TurnFeedback` / `ConversationFeedback`: prompts, target answers with variants, key phrases,
  per-turn content coverage, aggregate pronunciation/content/fluency.

### Scoring rules (v2, first guesses)

| Layer | Rule |
|---|---|
| Sound | ≥80 good · 60–79 fair · <60 weak · word-final consonant ≤20 = **missing** |
| Word | Azure word accuracy bands; Omission = missing; Insertion = extra; different word heard = unclear |
| Coverage | matched words + ½ substituted, over expected words |
| Reliability | not ok when: no speech, no words, coverage < 0.5, or no accuracy score; confidence drops with coverage |
| Conversation overall | 50% pronunciation + 30% content + 20% fluency (weights renormalised when a score is absent) |
| Passage overall | word-weighted mean of sentence scores |

All thresholds are marked as first guesses and belong in the calibration work below.

## 4. Thai-L1 hint rules (first set)

| Expected | Commonly heard | Hint |
|---|---|---|
| `/l/` | `[ɹ]`, `[n]` | tongue tip on the ridge behind the teeth |
| `/ɹ/` | `[l]`, `[w]` | curl the tongue back without touching the roof |
| `/v/` | `[w]`, `[b]` | top teeth on the bottom lip |
| `/w/` | `[v]` | round the lips, no teeth |
| `/θ/` | `[t]`, `[s]`, `[f]` | tongue tip between the teeth |
| `/ð/` | `[d]`, `[t]`, `[z]` | between the teeth, voiced |
| `/ŋ/` | `[n]`, `[ŋɡ]` | back of the tongue on the soft palate, no extra /ɡ/ |
| `/tʃ/` | `[ʃ]`, `[t]` | stop then release |
| `/dʒ/` | `[j]`, `[ʒ]` | stop then release, voiced |
| final `/s/`, `/t/`, `/d/`, `/k/`, `/p/` | dropped or weak | say the last sound, even quietly |

The list is intentionally small and testable. Add rules only with a failing example.

## 5. What this slice implements

- `src/lib/speaking/types.ts` — provider-agnostic report types.
- `src/lib/speaking/transcript.ts` — tokenisation, Levenshtein word alignment, coverage, fluency
  (WPM, articulation rate, pauses, fillers, repetitions).
- `src/lib/speaking/phonemes.ts` — sound statuses, expected→heard confusions, Thai-L1 hints, weakest-sound
  aggregation.
- `src/lib/speaking/utterance.ts` — Azure adapter (`assessUtterance`) and reference-free `assessFreeSpeech`.
- `src/lib/speaking/passage.ts` — sentence planning (abbreviation-safe), chunking for recording, merge.
- `src/lib/speaking/conversation.ts` — variant matching, key-phrase coverage, per-turn and whole-conversation report.
- Tests for every module (`*.test.ts` next to the code).

Not in this slice (next):

1. **Continuous recording.** Azure's single-shot recognition stops at ~30 s. Record chunk by chunk from
   `chunkPassage`, or move to continuous recognition and verify it against real takes. Do not ship unverified
   continuous scoring.
2. **Conversation generation.** The spec type is ready; the LLM turn generator and the chat UI are not.
3. **UI.** Word colouring, sound chips, passage progress.
4. **Calibration.** 20–50 Thai-L1 takes rated by a teacher, then set thresholds from the data.

## 6. How to measure it before trusting it

1. Collect 30–50 recordings from the target class (consent, no audio stored by default).
2. Have two teachers mark each word: clear / unclear / not said, and each flagged sound: right / wrong.
3. Compare:
   - our word status vs teacher status (agreement, Cohen's κ),
   - our weakest sounds vs teacher-flagged sounds (precision/recall),
   - conversation content score vs teacher judgement of whether the answer was adequate.
4. Only then fix the bands (80/60, coverage 0.5, conversation weights).
5. Keep the OpenPronounce benchmark as a **local** reference point: its published Pearson 0.79 is the bar for a
   phoneme-level scorer, not a number to quote as ours.

## 7. Why not just use OpenPronounce?

- Licence: AGPL would force Melobi's source open; the MIT 0.1–0.4 releases predate the current accuracy work.
- Runtime: Python + 2.4 GB of checkpoints cannot live in the Next.js/Vercel deployment; it would need a separate
  service and a new privacy surface.
- Fit: OpenPronounce scores pronunciation in isolation. Melobi's differentiator is the **course's intonation
  model** plus the **draw/speak** comparison. Azure already supplies the phoneme timings we need, and our own
  rules supply the pedagogy.
- Cost: at classroom scale Azure's free tier covers the load; a GPU/CPU container is extra infrastructure for a
  score we cannot yet calibrate.

Revisit if: (a) Azure cost or privacy becomes a blocker, (b) we need free speech without a reference text at
scale, or (c) the MIT-era release proves accurate enough on Thai-L1 recordings. In all three cases, run it as a
separate service behind our own API — never copy its code or models into this repository.
