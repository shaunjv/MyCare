"""Isolated PDF worker: render and recognize only the requested page."""
import base64
import io
import json
import math
import sys
import time
import unicodedata
from contextlib import closing

import pypdfium2 as pdfium
from pypdfium2 import raw

from extractor import build_draft, extract_pixels
from prescription_table import physical_lines


def selectable(page, width, height):
    if page.get_rotation():
        return None
    # Even a clean selectable header can sit above a scanned medicine table.
    # Prefer OCR when a sizeable raster object could contain document content.
    for obj in page.get_objects(filter=[raw.FPDF_PAGEOBJ_IMAGE]):
        l, b, r, t = obj.get_bounds()
        if (r - l) * (t - b) >= .08 * width * height:
            return None
    with closing(page.get_textpage()) as tp:
        count = tp.count_chars()
        if not 0 < count <= 25_000:
            return None
        full = tp.get_text_range()
        letters = sum(c.isalnum() for c in full)
        if letters < 8 or full.count("\ufffd") > max(0, len(full) // 100):
            return None
        if sum(unicodedata.category(c) in ("Co", "Cn") or (not c.isprintable() and not c.isspace()) for c in full) > len(full) // 100:
            return None
        data = {key: [] for key in ("text", "left", "top", "height", "conf")}
        chars = []
        page_left, _, _, page_top = page.get_bbox()

        def flush():
            if not chars:
                return
            l = min(c[1] for c in chars)
            b = min(c[2] for c in chars)
            t = max(c[4] for c in chars)
            values = ("".join(c[0] for c in chars), l - page_left, page_top - t, t - b, None)
            for key, value in zip(data, values):
                data[key].append(value)
            chars.clear()

        for i in range(count):
            char = tp.get_text_range(i, 1)
            if not char or char.isspace():
                flush()
                continue
            l, b, r, t = tp.get_charbox(i)
            if not all(math.isfinite(v) for v in (l, b, r, t)):
                return None
            if chars:
                _, pl, pb, pr, pt = chars[-1]
                h = max(t - b, pt - pb, 1)
                if l < pl - h * .25 or l - pr > h * .35 or abs((b + t) - (pb + pt)) > h:
                    flush()
            chars.append((char, l, b, r, t))
        flush()
    groups, h = physical_lines(data)
    lines = []
    for _, words in groups:
        # Large horizontal gaps separate independently labelled columns.
        chunks = [[]]
        for word in words:
            if chunks[-1]:
                prev = chunks[-1][-1]
                estimated_right = prev[0] + len(prev[3]) * h * .55
                if word[0] - estimated_right > 3 * h:
                    chunks.append([])
            chunks[-1].append(word)
        lines.extend((" ".join(w[3] for w in chunk), None) for chunk in chunks if chunk)
    return (data, lines) if lines else None


def process(content, *, page, enhance, rotation, layout, preview):
    started = time.perf_counter()
    try:
        doc = pdfium.PdfDocument(content)
    except pdfium.PdfiumError as exc:
        if getattr(exc, "err_code", None) in (raw.FPDF_ERR_PASSWORD, raw.FPDF_ERR_SECURITY):
            raise ValueError("This PDF is encrypted. Upload an unlocked copy.") from exc
        raise ValueError("This PDF is damaged or unreadable.") from exc
    with doc:
        if raw.FPDF_GetSecurityHandlerRevision(doc) != -1:
            raise ValueError("This PDF is encrypted. Upload an unlocked copy.")
        count = len(doc)
        if not 1 <= count <= 20:
            raise ValueError("PDFs must contain 1 to 20 pages.")
        if page > count:
            raise ValueError(f"This PDF only has {count} page(s).")
        with closing(doc[page - 1]) as source:
            width, height = source.get_size()
            if not all(math.isfinite(v) and 1 <= v <= 14_400 for v in (width, height)):
                raise ValueError("This PDF page has unsupported dimensions.")
            native = None if rotation else selectable(source, width, height)
            image = None
            if not native or preview:
                with closing(source.render(scale=min(3.2, 2950 / max(width, height)), rotation=rotation)) as bitmap:
                    image = bitmap.to_pil().convert("RGB")
            if native:
                draft = build_draft(lambda _: native, width, enhance=enhance, rotation=rotation, layout=layout, started=started)
            else:
                draft = extract_pixels(image, enhance=enhance, rotation=0, layout=layout, started=started)
                draft["settings"]["rotation"] = rotation
            draft["source"] = {"format": "pdf", "page": page, "pageCount": count,
                               "method": "selectable_text" if native else "ocr"}
            if preview:
                image.thumbnail((1600, 1600))
                output = io.BytesIO()
                image.save(output, format="JPEG", quality=90)
                draft["previewJpeg"] = base64.b64encode(output.getvalue()).decode("ascii")
            return draft


if __name__ == "__main__":
    try:
        result = process(sys.stdin.buffer.read(), **json.loads(sys.argv[1]))
    except ValueError as exc:
        result = {"error": str(exc)}
    print(json.dumps(result, ensure_ascii=False))
