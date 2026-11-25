# CareGuide: 20 printed English mock prescriptions

Run: 2026-11-17T14:20:44.726518+00:00

- Field accuracy: 343/416 (82.45%).
- Critical field accuracy: 134/137 (97.81%).
- Medicine rows matched: 35/35; extracted rows: 35.
- Incorrect populated critical values without an applicable warning: 0.
- Unexpectedly populated annotated blanks: 0.

| Layout | Correct / expected fields | Accuracy |
|---|---:|---:|
| single | 40/68 | 58.82% |
| table | 176/201 | 87.56% |
| notes | 127/147 | 86.39% |

## Scoring method
Exact comparison after NFC/case/whitespace normalization only. Answer key unchanged. Newly added unannotated fields excluded. Row alignment uses one-to-one name similarity >=0.65; see alignment.csv for audit. Warnings on the same medicine row or field count as flagged, except general review messages.

## Limits
These are synthetic clean English PNGs generated for this app. No claim about real-world prescriptions, handwriting, scans, PDF extraction, clinical correctness or newly added unannotated fields follows from this score.
Raw drafts and per-field outcomes are retained. No predictions or answers were corrected during this run.

## Error audit

- Header fields: 116/183 (63.39%). Medicine-row fields: 227/233 (97.42%). Single-product fields are included in the header group.
- All 20 prescription dates contain neighboring text and fail exact matching. All 20 prescriber values are missing. Facility is missing in 10 and incorrect in 4 cases.
- Patient name includes neighboring patient-ID text in all six single-product forms. Patient ID is also missing in those six.
- rx-08-table: the name absorbs the leading dose digit; dosage loses that digit, and strength and dose are blank.
- rx-10-table: an extra underscore enters the name, and strength is blank.
- Three critical fields are missing without a field/row warning: two strengths and one dose. One incorrect full instruction also has no applicable warning. Zero wrong populated critical values does not mean zero important errors.
- All 35 medicine row pairings were audited; 33 names match exactly and two clearly correspond to their expected rows despite the errors above.
- Six single forms: 58.82%; seven tables: 87.56%; seven outpatient notes: 86.39%. No file failed to process.
- Follow-up/date punctuation, decimal notation, schedule digits and unit symbols were not relaxed. An extra underscore remains an error.

## Recommended next fixes

1. Separate adjacent header labels before parsing values, including Patient ID and Prescriber.
2. Improve column-boundary handling so leading dose digits cannot enter a medicine name.
3. Flag missing expected dose/strength cells when the source evidence suggests a split problem.
4. Re-evaluate on this fixed set for regression, then use fresh documents for held-out reporting.
