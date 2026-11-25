"""Standalone printed English mock extractor. This is not a shared team API."""
import io
import json
import os
import re
import shutil
import subprocess
import sys
import time
import warnings
from pathlib import Path
from PIL import Image, ImageOps, UnidentifiedImageError
import pytesseract
from prescription_table import read_table
from prescription_notes import read_notes
from prescription_fields import enrich, labelled_lines

BASE = Path(__file__).resolve().parent
FIELDS = ("patient", "product", "frequency", "duration")
ALIASES = {"patient": "patient", "patient name": "patient", "name": "patient",
           "product": "product", "medicine": "product", "medication": "product",
           "frequency": "frequency", "application frequency": "frequency",
           "duration": "duration", "treatment duration": "duration"}
MAX_BYTES = 10 * 1024 * 1024
Image.MAX_IMAGE_PIXELS = 20_000_000


def configure():
    executable = os.environ.get("TESSERACT_CMD") or shutil.which("tesseract")
    if not executable:
        for candidate in (Path(r"C:\Program Files\Tesseract-OCR\tesseract.exe"),
                          Path.home() / "AppData/Local/Programs/Tesseract-OCR/tesseract.exe"):
            if candidate.is_file():
                executable = str(candidate)
                break
    if not executable:
        raise ValueError("Install Tesseract or set TESSERACT_CMD to its executable.")
    pytesseract.pytesseract.tesseract_cmd = executable
    data_dir = os.environ.get("TESSDATA_PREFIX") or str(BASE / "tessdata")
    if not (Path(data_dir) / "eng.traineddata").is_file():
        raise ValueError("English model missing: place eng.traineddata in ocr/tessdata.")
    os.environ["TESSDATA_PREFIX"] = data_dir


def parse_lines(lines):
    candidates = {key: [] for key in FIELDS}
    issues = []
    for line, confidence in lines:
        match = re.match(r"^\s*([A-Za-z ]{1,40})\s*[:：]\s*(.*?)\s*$", line)
        if not match:
            continue
        label, value = match.groups()
        key = ALIASES.get(" ".join(label.lower().split()))
        if key:
            candidates[key].append({"value": value, "sourceText": line, "confidence": confidence})
    fields = {}
    for key, items in candidates.items():
        values = list(dict.fromkeys(item["value"] for item in items))
        conflict = len(values) > 1
        value = values[0] if len(values) == 1 else ""
        fields[key] = {"value": value, "candidates": items}
        if conflict:
            issues.append({"field": key, "code": "conflict", "message": f"Conflicting {key} values; check the source image."})
        elif not value:
            issues.append({"field": key, "code": "missing", "message": f"{key.capitalize()} is missing or empty."})
        if any(item["confidence"] is not None and item["confidence"] < 70 for item in items):
            issues.append({"field": key, "code": "low_confidence", "message": f"Check {key}: low OCR confidence."})
        if len(items) > 1 and not conflict:
            issues.append({"field": key, "code": "duplicate", "message": f"Repeated {key} label; check the source."})
    return fields, issues


def extract_document(content, *, enhance=True, rotation=0, layout="detect", page=1, preview=False):
    """PDF or image bytes in; local review draft out."""
    if not content or len(content) > MAX_BYTES:
        raise ValueError("Choose a nonempty PDF, PNG, JPEG or WebP up to 10 MB.")
    if rotation not in (0, 90, 180, 270) or layout not in ("detect", "auto", "block", "table"):
        raise ValueError("Unsupported rotation or layout.")
    if type(page) is not int or not 1 <= page <= 20:
        raise ValueError("Page must be a whole number from 1 to 20.")
    if b"%PDF-" in content[:1024]:
        try:
            worker = subprocess.run(
                [sys.executable, "-X", "utf8", str(BASE / "pdf_extract.py"),
                 json.dumps(dict(page=page, enhance=enhance, rotation=rotation, layout=layout, preview=preview))],
                input=content, capture_output=True, timeout=50, cwd=BASE,
            )
        except subprocess.TimeoutExpired as exc:
            raise ValueError("PDF processing timed out. Try a simpler or smaller PDF.") from exc
        if worker.returncode:
            raise ValueError("Could not open or render this PDF. Check the file and local PDF setup.")
        result = json.loads(worker.stdout)
        if "error" in result:
            raise ValueError(result["error"])
        return result
    if page != 1:
        raise ValueError("Images have only one page.")
    return extract_image(content, enhance=enhance, rotation=rotation, layout=layout)


def extract_image(content, *, enhance=True, rotation=0, layout="detect"):
    configure()
    started = time.perf_counter()
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(io.BytesIO(content)) as original:
                if original.format not in ("PNG", "JPEG", "WEBP"):
                    raise ValueError("Use a valid PDF, PNG, JPEG or WebP.")
                if getattr(original, "n_frames", 1) != 1:
                    raise ValueError("Use a single image, not an animated file.")
                image = ImageOps.exif_transpose(original).convert("RGBA")
                white = Image.new("RGBA", image.size, "white")
                white.alpha_composite(image)
                image = white.convert("RGB")
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError, Image.DecompressionBombWarning) as exc:
        raise ValueError("File unreadable or image larger than 20 megapixels. Choose a valid PDF or image.") from exc
    return extract_pixels(image, enhance=enhance, rotation=rotation, layout=layout, started=started)


def extract_pixels(image, *, enhance, rotation, layout, started):
    configure()
    if rotation:
        image = image.rotate(-rotation, expand=True, fillcolor="white")
    image.thumbnail((3000, 3000))
    if enhance:
        image = ImageOps.autocontrast(ImageOps.grayscale(image))
        if max(image.size) < 1600:
            factor = min(2, 1600 / max(image.size))
            image = image.resize((round(image.width * factor), round(image.height * factor)), Image.Resampling.LANCZOS)
    image = ImageOps.expand(image, border=12, fill="white")
    def recognize(psm):
        try:
            data = pytesseract.image_to_data(image, lang="eng", config=f"--oem 1 --psm {psm}",
                                            output_type=pytesseract.Output.DICT,
                                            timeout=max(0.1, 30 - (time.perf_counter() - started)))
        except pytesseract.TesseractError as exc:
            raise ValueError("Tesseract failed. Check the installation and English language model.") from exc
        except RuntimeError as exc:
            raise ValueError("OCR exceeded 30 seconds. Crop or reduce the image and retry.") from exc
        grouped = {}
        for i, word in enumerate(data["text"]):
            if word.strip():
                key = tuple(data[name][i] for name in ("page_num", "block_num", "par_num", "line_num"))
                grouped.setdefault(key, []).append((word.strip(), float(data["conf"][i])))
        return data, [(" ".join(w for w, _ in words), min(c for _, c in words)) for words in grouped.values()]

    return build_draft(recognize, image.width, enhance=enhance, rotation=rotation, layout=layout, started=started)


def build_draft(recognize, width, *, enhance, rotation, layout, started):
    data, lines = recognize({"block": 6, "auto": 3, "detect": 3, "table": 11}[layout])
    initial_lines = lines
    header_passes = (initial_lines,)
    fields, issues = parse_lines(labelled_lines(lines))
    label_patient = fields["patient"]
    if layout == "detect" and fields["product"]["candidates"] and any(fields[key]["candidates"] for key in ("frequency", "duration")):
        detected = "single"
    elif layout in ("detect", "table"):
        if layout == "detect":
            data, sparse_lines = recognize(11)
            header_passes = (initial_lines, sparse_lines)
            # Keep the richer transcription for document-only review.
            if sum(len(line) for line, _ in sparse_lines) > sum(len(line) for line, _ in lines):
                lines = sparse_lines
        fields, medicines, issues = read_table(data, width)
        if not fields["patient"]["candidates"] and label_patient["value"]:
            value = re.split(r"\s+(?:address|hospital\s+no\.?|uhid|episode\s+no\.?)\s*:|\s*,\s*\d+\s*(?:yrs?|years?)\b", label_patient["value"], maxsplit=1, flags=re.I)[0].strip()
            if value:
                fields["patient"] = {"value": value, "candidates": label_patient["candidates"]}
                issues = [i for i in issues if not (i["field"] == "patient" and i["code"] == "not_extracted")]
                if any(c["confidence"] is not None and c["confidence"] < 70 for c in label_patient["candidates"]):
                    issues.append({"field": "patient", "code": "low_confidence", "message": "Check patient name against the source."})
        detected = "table" if layout == "table" or not any(i["code"] == "table_not_read" for i in issues) else "document"
        if detected == "document":
            medicines, details, notes_issues = read_notes(data, initial_lines)
            issues = [i for i in issues if i["code"] != "table_not_read"]
            if medicines:
                detected = "notes"
                issues.extend(notes_issues)
                issues.insert(0, {"field": None, "code": "notes_review", "message": "Compare each medicine and its full instructions with the source, including conditional and wrapped text. Leave unstated durations blank."})
                fields.update(details)
            else:
                issues.insert(0, {"field": None, "code": "no_supported_medicines",
                                  "message": "No supported medicine list was found. Check the extracted text and source. This document cannot be confirmed as a medication draft."})
        return enrich({"schema": "careguide-ocr-table-local-v1" if detected == "table" else "careguide-ocr-document-local-v1",
                "documentType": detected, "status": "needs_review", "confirmed": False,
                "rawText": "\n".join(line for line, _ in lines), "fields": fields, "medicines": medicines,
                "issues": issues, "processingMs": round((time.perf_counter() - started) * 1000),
                "settings": {"enhance": enhance, "rotation": rotation, "layout": layout},
                "scope": "Printed English OCR review draft; not a treatment plan."}, lines, header_passes)
    else:
        detected = "single"
    if not lines:
        issues.insert(0, {"field": None, "code": "no_text", "message": "No readable text detected. Retake the image."})
    return enrich({"schema": "careguide-ocr-local-v1", "documentType": detected, "status": "needs_review", "confirmed": False,
            "rawText": "\n".join(line for line, _ in lines), "fields": fields, "issues": issues,
            "processingMs": round((time.perf_counter() - started) * 1000),
            "settings": {"enhance": enhance, "rotation": rotation, "layout": layout},
            "scope": "Printed English mock documents with explicit labels; not a treatment plan."}, lines)
