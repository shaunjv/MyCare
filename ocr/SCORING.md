# Score the CareGuide OCR extractor

Use the 20 fully typed English fixtures and the accompanying `expected-fields.json`. Score one run per image using the same app version and settings. Keep the original answer key fixed.

1. Upload each PNG and select **Extract draft**. Download the **extraction draft** before changing any fields. Name it after the source image so the runs stay traceable.
2. Compare expected `fields` to each draft's `fields.<key>.value`. Count expected nonempty values as **correct**, **missing**, or **incorrect**. Ignore differences in capitalization and whitespace for the main score, but preserve digits, punctuation in schedules and decimals, and unit symbols. Do not count blank-blank fields as successes. Track unexpectedly filled blanks separately. The original fixture key does not score newly added fields unless a value or an expected blank is explicitly annotated for that field.
3. For tables and notes, align each extracted medicine with its source row before comparing dosage or other fields. Record missing and extra medicine rows separately. If the medicine name is wrong but the row is identifiable from the source evidence, count the name as incorrect and compare the remaining cells against that row. For a missed row, count all its expected nonempty cells as missing.
4. Record whether an incorrect populated value was flagged by an issue on that field or row. Keep header, medicine and safety-sensitive scores separate. A high OCR confidence is not evidence that a value is correct.

## Report

- **Field accuracy:** correct expected values / all expected nonempty values. The denominator includes missing and incorrect values.
- **Medicine row recall:** matched source rows / expected rows.
- **Medicine row precision:** matched source rows / extracted rows.
- **Critical field accuracy:** correct expected strengths, doses, frequencies/schedules and durations / expected nonempty values for those fields. Treat wrong units as errors.
- **Unflagged errors:** count of wrong populated critical fields that did not get an applicable warning. Report unexpectedly filled blanks separately.
- Record results by layout: single product, medicine table, and outpatient notes. Report a fraction as well as a percentage (for example, 18/20).

The first run now measures the **expanded** extractor. To claim improvement over the earlier parser, run both versions on the same documents and score only shared fields. Keep any samples used to tune the parser out of the final holdout score. Use another set for scanned or photographed pages: these 20 fixtures only measure fully typed synthetic PNGs.
