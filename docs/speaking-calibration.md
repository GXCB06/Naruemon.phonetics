# Calibrating the speaking bands

The speaking report shows word and sound verdicts from fixed bands:

| Rule | Current value | Where |
|---|---|---|
| Word "good" | accuracy ≥ 80 | `src/lib/speaking/utterance.ts` (`wordStatus`) |
| Word "fair" | accuracy 60–79 | same |
| Word "weak" | accuracy < 60 | same |
| Take reliability | coverage ≥ 0.5 and an accuracy score | `assessUtterance` |
| Conversation total | 50% pronunciation + 30% content + 20% fluency | `conversation.ts` |

These are first guesses. This document is how we replace them with numbers from real learners, not opinions.

## What to collect

1. **30–50 recordings** from the target class. Get consent first. The app does not store audio; if you keep a copy
   for rating, keep it outside the repository and delete it when the calibration is done.
2. **Two teachers** mark each word as `clear`, `unclear`, or `missing`. If they disagree, keep both marks in the
   notes and use the stricter one for the first pass.
3. **Score the same take in the app** (Read a passage or Conversation) and note the accuracy the app showed for each
   word. A word that was not scored gets `null`.
4. Save **one JSON file per take** under `recordings/speaking-calibration/` (git-ignored).

```json
{
  "id": "take-01",
  "words": [
    { "word": "light", "accuracy": 34,   "predicted": "weak",    "teacher": "unclear" },
    { "word": "pen",   "accuracy": 92,   "predicted": "good",    "teacher": "clear"   },
    { "word": "red",   "accuracy": null, "predicted": "missing", "teacher": "missing" }
  ]
}
```

- `accuracy`: the number the app showed (0–100), or `null` when the word was not scored.
- `predicted`: Melobi's verdict — `good`, `fair`, `weak`, `missing`, `extra`, or `unclear`.
- `teacher`: `clear`, `unclear`, or `missing`.

A file may also be `{ "takes": [ … ] }` if you prefer one file per session.

## Run it

```bash
npm run calibrate:speaking
# or point at another folder / cutoffs
node tools/calibrate-speaking.ts --in recordings/speaking-calibration --thresholds 50,60,70,80,90
```

The script never touches the network and never edits the app. It prints:

- **agreement** — share of words where "Melobi flagged it" matched "the teacher flagged it";
- **Cohen's κ** — agreement above chance (0 ≈ chance, 1 ≈ perfect; below 0 is worse than chance);
- **threshold sweep** — for each accuracy cutoff: caught, false alarms, missed, precision, recall, F1;
- **best F1** — the cutoff to consider;
- **disagreements** — up to 20 words to discuss with the teacher, lowest accuracy first.

## How to read it

- **κ below ~0.4** means the word verdicts are not yet trustworthy. Do not lower the reliability gate; collect more
  takes and check the microphone and the reference text first.
- **Precision low, recall high** (many false alarms): the cutoff is too high. The learner is being told to fix words
  that were fine.
- **Recall low, precision high** (many missed weak words): the cutoff is too low. A missed weak word is the more
  expensive error for a learner, so F1 is the default choice, not accuracy.
- **The disagreements list is the real output.** A word the teacher called clear but Melobi flagged is usually a
  recogniser artefact (a quiet take, a different but valid word, a name). A word the teacher flagged but Melobi
  passed is usually a sound the recogniser accepts (a final consonant that is weak but present).

## Decision rules

1. Change one thing at a time: first the word bands, then the coverage gate, then the conversation weights.
2. A cutoff is a hypothesis until it holds on a **second batch** of recordings.
3. Keep the reliability gate. A better cutoff does not make a 0.3-coverage take scoreable.
4. Record the change and the batch in the commit message, and update the table at the top of this document.
5. Never calibrate on the same takes that were used to tune a hint rule; keep a small held-out set.

## What this is not

- It is not accent classification. We do not label a learner "British" or "non-native"; we name the sound that
  failed and what was heard instead.
- It is not a replacement for the teacher. It ranks what to practise; the teacher decides whether the answer was
  adequate.
- It is not a benchmark against OpenPronounce's published 0.79. That number is a bar for a phoneme-level scorer, not
  a result for Melobi.

## Where the numbers live

| Constant | File |
|---|---|
| `BAND_GOOD` / `BAND_OK` (80 / 60) | `src/lib/azure/ipa.ts` |
| `wordStatus` bands | `src/lib/speaking/utterance.ts` |
| coverage gate (0.5) | `src/lib/speaking/utterance.ts` |
| `CONVERSATION_WEIGHTS` | `src/lib/speaking/conversation.ts` |
| passage coverage / reliability | `src/lib/speaking/passage.ts` |

After a calibration run, update this table and the matching constants in one commit, with the batch id and the
agreement/kappa in the message.
