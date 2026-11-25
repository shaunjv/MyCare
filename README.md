# CareGuide / MyCare

Local prototype with two tabs for printed English document extraction and camera movement experiments.

- `ocr/` contains the Python OCR server, PDF support, document review UI, and optional local reviewed-record storage.
- `vision/` contains the React app with elbow flexion and bird dog tracking, voice feedback, and the combined workspace.
- `ocr/printed-english-eval-20/` contains fictional evaluation samples and their answer key.

## Run locally on Windows

Install Node.js, Python 3.11 or later, and Tesseract with English language data. See the component READMEs for detailed setup.

In the project folder, prepare OCR:

```powershell
python -m venv ocr/.venv
ocr/.venv/Scripts/python.exe -m pip install -r ocr/requirements.txt
```

Set TESSERACT_CMD and TESSDATA_PREFIX if the executable or English model uses a custom location. TESSDATA_PREFIX points to the directory containing eng.traineddata.

Start OCR in one terminal:

```powershell
ocr/.venv/Scripts/python.exe -X utf8 ocr/server.py
```

Start the combined app in another:

```powershell
cd vision
npm ci
npm run dev
```

Open http://127.0.0.1:5173/?movement=bird-dog. The OCR tab connects through Vite to the local server on port 8787. Both processes must run for the combined workspace.

## Scope

These are experimental estimates. OCR drafts require human source review. Movement detection requires further evaluation and has no clinical validation. Evaluation scores from the fictional samples describe that sample set.

Local credentials, reviewed patient exports, databases, downloaded models, dependencies, and generated builds are excluded from version control.
