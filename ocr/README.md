# CareGuide OCR standalone module

## Scope and status

Implemented: callable extractor, image preparation, confidence/source evidence, explicit label parsing, missing/empty/conflicting/duplicate-field issues, editable local review, confirmation invalidation after changes, and draft/reviewed JSON downloads. The CLI uses the same extractor. This is a standalone module, not integrated with the team's backend, prescription UI or pose feature. No custom model training has been performed. Accuracy on photographed documents has not been established.

Supported: one printed English mock document per PNG/JPEG/WebP. **Single product** mode reads colon-labelled Patient, Product, Frequency and Duration with case/spacing normalization and label aliases. **Prescription table** mode reads the numbered Medicine Name / Dosage / Duration layout. It uses word positions to assemble rows and columns, and can extract patient name/ID, prescription date, advice and follow-up. Each medicine has a name, dosage text, food timing, duration and quantity. Missing or ambiguous values remain empty. The reviewer can edit values and add or remove rows. Instructions stay as OCR text; the extractor does not correct or infer dosage.

Direct PDF upload accepts up to 10 MB and 20 pages. Selectable text with positions feeds the same parser; pages with no usable text or sizeable scanned regions use Tesseract. Open page 1 with Extract draft, then use Previous/Next. Edits and confirmation remain attached to their page until the file/settings change or the page is re-extracted. A PDF download identifies the current page, page count and extraction method; it excludes the preview image. Encrypted PDFs must be unlocked before upload.

Optional prescription fields include prescriber, specialty, clinic/hospital, prescription and visit references, labelled demographics and prescriber credentials, and separate prescriber/facility departments. Medicine details include strength, dose, route, frequency, medicine type, brand and generic names when labelled, instructions, refills, as-needed status and indication. The notes parser supports printed outpatient lists under an ADV heading. Full instructions and schedule notation remain literal; optional fields stay blank or null when unstated. Always compare the full instructions and row count with the source.

After confirming a review, choose **Save review locally** to store the reviewed header and medication fields in `careguide_reviews.sqlite3`. The version 1 SQLite schema in `review_store.py` uses `prescription_reviews` and `prescription_medicines`. SQLite stores as-needed as 1, 0 or NULL; refills as a nonnegative integer or NULL. The JSON export uses true, false or null for as-needed. The database does not store the upload, preview, original OCR text or unconfirmed drafts. It is local and excluded from Git. No hosted team database was changed.

See [SCORING.md](SCORING.md) for the evaluation method.

Unsupported for structured extraction: handwriting, arbitrary layouts, certificates, lab reports, multilingual documents and clinical interpretation. These can fall back to text review. Preprocessing cannot reliably repair blur or perspective distortion.

## Run the review screen

```powershell
rtk proxy "E:\shaun\projects\CareGuide AI\ocr\.venv\Scripts\python.exe" -X utf8 "E:\shaun\projects\CareGuide AI\ocr\server.py"
```

Open http://127.0.0.1:8787. Upload the mock and extract. The browser automatically detects supported single-product labels, numbered medicine tables and tablet/capsule lists under a Treatment advised heading. Tables require a name, dosage and duration per row. Notes retain full recognized instructions, including wrapped lines, and allow unstated durations to stay blank. Other documents fall back to text review and cannot be confirmed as medication drafts. Changing the image, settings, fields or rows invalidates confirmation. Draft downloads contain original OCR; reviewed exports preserve it alongside corrections.

The local server binds to loopback, limits image uploads to 10 MB and 20 megapixels, serializes extraction and gives Tesseract a 30-second timeout. Uploads/results are held in memory, not written to disk. Tesseract uses temporary files while running and pytesseract cleans them up. Browser downloads are explicit; clearing/reloading removes the screen's working state. The server is a development tool, not a production hosting service. No Tailscale forwarding is added for OCR.

## CLI

Your previous command still processes sample.png:

```powershell
rtk proxy "E:\shaun\projects\CareGuide AI\ocr\.venv\Scripts\python.exe" -X utf8 "E:\shaun\projects\CareGuide AI\ocr\read_text.py"
```

Supply a PDF or image path as an argument. Use `--page 2` for the second PDF page, or `--layout table` to force a numbered table. Optional `--output-dir` selects an output directory. CLI writes/overwrites extracted_text.txt, extracted_fields.json and extraction_draft.json. CLI outputs are always unconfirmed drafts.

## Installation on another computer

Create a Python 3.11+ virtual environment and install requirements.txt. Install Tesseract separately and place the English model eng.traineddata in tessdata/. The current machine already has these prerequisites. If needed, set TESSERACT_CMD to the executable and TESSDATA_PREFIX to the language-data folder. Neither binaries nor model files should be committed without an explicit distribution decision and license review.

## Integration boundary

`extractor.extract_document(file_bytes, enhance=True, rotation=0, layout="detect", page=1, preview=False)` returns a JSON-serializable draft. PDF output adds a `source` object; requesting preview also adds `previewJpeg` for the local UI. ValueError means a user-correctable extraction/configuration error. For team integration, map the result into the agreed draft contract and validate it in the team backend. Harshini's app owns correction and confirmation. This review screen is an independent demo.

`careguide-ocr-local-v1` is explicitly local, not an agreed team field contract. It includes rawText, fields with candidates and minimum word confidence, issues, processingMs and settings. Confidence below 70 triggers a provisional warning; it is not calibrated accuracy. Every extraction has status needs_review and confirmed false. Reviewed downloads add reviewedFields, reviewedAt and a human attestation. Backend consumers must not trust a client's confirmed flag as authorization or treat OCR values as a confirmed treatment plan.

Table mode uses `careguide-ocr-table-local-v1`. Its fields describe the document header, and its medicines array holds one field object per cell and one object per row. Row issues refer to zero-based indices in the original extraction. Reviewed downloads preserve those indices and add a separate reviewedMedicines array with the final human edits.

## Evaluation to perform

On the supplied printed mock, the table extractor returned four medicine rows and matched durations and quantities to the source rows. OCR still misread parts of two dosage cells; confidence warnings do not catch every error. This is one development example, not an accuracy measurement. Evaluate separately using manually labelled mocks, including missing cells, row numbering gaps, poor photos, and edits after confirmation. Record exact-field matches, row alignment, missing fields, incorrect populated values, processing time and reviewer corrections.

Sources used: https://github.com/madmaze/pytesseract and https://tesseract-ocr.github.io/tessdoc/ImproveQuality.html.
