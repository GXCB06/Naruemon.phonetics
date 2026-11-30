# Dearest Creature in Creation — word-level IPA dataset

This folder holds the dataset the user supplied for the passage **“Dearest Creature in Creation”**. It is the
source for the 25 passage words in the word-stress practice (`src/lib/ipa/stressWords.ts`, `source: "dearest_creature"`).

| File | What it is |
|---|---|
| `ipa-dataset.json` | 12 stanzas, 590 word occurrences, 423 unique spellings, each with the source IPA token where one could be aligned |
| `ipa-occurrences.csv` | The same occurrences in a flat CSV for reading/spreadsheet work |

## Important caveats

The dataset itself records these, and the app respects them:

- The transcription is **“IPA-like … copied from the user's supplied table”**. It is **not independently verified** and
  must **not** be assumed to be General American. It uses mixed conventions (e.g. `ʧ`, `ʤ`, `ı`, `eı`, `əʊ`, `ɜː`, `ː`,
  both `'` and `ˈ` for primary stress).
- Symbols and stress marks are preserved **verbatim**. The app never normalises this file into an answer key.
- There are four documented alignment notes (one joined token split, one missing token, one joined pair, one extra `bət`)
  and one extra IPA token; see `alignmentIssues` / `extraIpaTokens` in the JSON.

## How the app uses it

- `npm run build:dearest-source` reads this JSON, checks that every passage word in the practice bank occurs in the cited
  stanza, and writes the small `src/lib/ipa/dearest.generated.json` reference table.
- The GA answer keys still come from CMUdict (`src/lib/ipa/stress.generated.json`). This dataset supplies the passage
  spelling, stanza and a **reference transcription** shown in a collapsed “Source transcription” panel. It is never used
  for grading.
- `src/lib/ipa/stress.test.ts` checks every passage word and stanza against this dataset.

The textbook (Chapter 6, pp. 48–58) remains the source of the stress **rules**; this dataset is the source of the
**passage words and their printed transcription**.
