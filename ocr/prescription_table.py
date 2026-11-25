"""Geometry-based reader for printed, numbered medicine tables."""
import re
from statistics import median
from prescription_fields import split_labelled_line, UNIT

HEADER_FIELDS = ("patient", "patient_id", "prescription_date", "advice", "follow_up")
MEDICINE_FIELDS = ("name", "dosage", "food_timing", "duration", "quantity")


def physical_lines(data):
    words = []
    for i, raw in enumerate(data["text"]):
        if raw.strip():
            words.append((data["left"][i], data["top"][i] + data["height"][i] / 2,
                          data["height"][i], raw.strip(), None if data["conf"][i] is None else float(data["conf"][i])))
    if not words:
        return [], 1
    height = median(w[2] for w in words)
    groups = []
    for word in sorted(words, key=lambda w: w[1]):
        if not groups or word[1] - groups[-1][0] > max(2, height * .55):
            groups.append((word[1], []))
        groups[-1][1].append(word)
    return [(y, sorted(group)) for y, group in groups], height


def item(value="", words=()):
    return {"value": value, "candidates": ([{
        "value": value, "sourceText": " ".join(w[3] for w in words),
        "confidence": min((w[4] for w in words if w[4] is not None), default=None),
    }] if value and words else [])}


def read_table(data, width):
    lines, height = physical_lines(data)
    texts = [(y, " ".join(w[3] for w in ws), ws) for y, ws in lines]
    fields = {key: item() for key in HEADER_FIELDS}
    issues = []
    rows = []

    def warn(code, message, field=None, row=None):
        issues.append({"code": code, "message": message, "field": field, "row": row})

    def capture(key, value, ws):
        value = value.strip()
        if not value:
            return
        existing = fields[key]
        candidate = item(value, ws)["candidates"]
        if existing["candidates"] and any(c["value"] != value for c in existing["candidates"]):
            existing["value"] = ""
            warn("conflict", f"Conflicting {key.replace('_', ' ')} values.", key)
        elif not existing["candidates"]:
            existing["value"] = value
        existing["candidates"].extend(candidate)

    header = None
    for y, line, ws in texts:
        words = [re.sub(r"[^a-z]", "", w[3].lower()) for w in ws]
        drug = next((i for i, w in enumerate(words[:-1]) if w in ("medicine", "drug", "medication") and words[i+1] == "name"), None)
        dose = next((i for i, w in enumerate(words) if w in ("dosage", "dose", "dongs", "dosge")), None)
        duration = next((i for i, w in enumerate(words) if w == "duration"), None)
        if drug is not None and dose is not None and duration is not None and drug < dose < duration:
            header = (y, ws[dose][0], ws[duration][0])
            break

    for i, (y, line, ws) in enumerate(texts):
        if header is None or y < header[0]:
            patient = re.match(r"^\s*(?:patient(?: name)?|name)\s*:\s*(.+?)(?=\s+(?:address|date|id|hospital\s+no|age(?:\s*/\s*sex)?)\s*:|\s*,\s*\d+\s*(?:years?|yrs?)\b|$)", line, re.I)
            identity = re.search(r"\b(?:patient\s+)?id\s*:\s*([\w/-]+)(?:\s*[-–]\s*(.+?)(?=\s+date\s*:|$))?", line, re.I)
            alternate_id = re.search(r"\b(?:UHID|hospital\s+no\.?)\s*:?\s*([A-Z]*\d[\w/-]*)", line, re.I)
            date = next((m for part in split_labelled_line(line)
                         if (m := re.match(r"^\s*(?:prescription\s+date|episode\s+date|consult\s+date\s*/\s*time|date)\s*:\s*(.+)$", part, re.I))), None)
            if identity:
                capture("patient_id", identity[1], ws)
                if identity[2]:
                    capture("patient", identity[2], ws)
            elif alternate_id:
                capture("patient_id", alternate_id[1], ws)
            if patient:
                capture("patient", patient[1], ws)
            if date:
                capture("prescription_date", date[1], ws)
        advice = re.match(r"^\s*advice(?: given)?\s*:\s*(.*)", line, re.I)
        if advice:
            if advice[1].strip():
                capture("advice", advice[1], ws)
            elif i + 1 < len(texts) and texts[i+1][1].lstrip().startswith(("*", "•")):
                capture("advice", texts[i+1][1].lstrip("*• "), texts[i+1][2])
        follow = re.match(r"^\s*follow[ -]?up(?: date)?\s*:\s*(\d{1,4}[-/]\d{1,2}[-/]\d{2,4})", line, re.I)
        if follow:
            capture("follow_up", follow[1], ws)

    if header is None:
        warn("table_not_read", "Could not locate the Medicine Name, Dosage and Duration headings together. Try a clearer image or add rows from the source.")
    else:
        y0, dose_x, end_x = header
        # Column headings can be indented relative to their values.
        dose_x -= max(height, width * .027)
        end_x -= max(height, width * .027)
        bottom = next((y for y, line, _ in texts if y > y0 and re.match(r"^\s*(advice|follow[ -]?up|charts?)\b", line, re.I)), float("inf"))
        body = [(y, ws) for y, ws in lines if y0 + height * .65 < y < bottom]
        anchors = []
        for index, (y, ws) in enumerate(body):
            left = [w for w in ws if w[0] < dose_x]
            name = " ".join(w[3] for w in left)
            match = re.match(r"^\s*(\d{1,2})\s*[).]\s*(\D.*)", name)
            if match:
                anchors.append((index, y, match[1], match[2].strip(), left))
        if not anchors:
            warn("rows_not_read", "Table headings found, but no numbered medicine rows could be read. Add rows from the source or retry.")
        else:
            if [a[2] for a in anchors] != [str(n) for n in range(1, len(anchors)+1)]:
                warn("row_number", "OCR did not read consecutive row numbers. Compare the row count and order with the source.")
            for n, (index, y, _, name, left) in enumerate(anchors):
                limit = anchors[n+1][0] if n+1 < len(anchors) else len(body)
                row = {key: item() for key in MEDICINE_FIELDS}
                row["name"] = item(name, left)
                dose_parts, dose_words = [], []
                for line_y, ws in body[index:limit]:
                    if line_y - y > height * 2.5:
                        break
                    mid = [w for w in ws if dose_x <= w[0] < end_x]
                    right = [w for w in ws if w[0] >= end_x]
                    middle_text = " ".join(w[3] for w in mid)
                    if line_y == y:
                        # Some OCR words span the gutter, e.g. "mg_2 tablets".
                        # Move only a visible numeral tied to a dose form.
                        join = re.search(rf"(?<=\d)\s*{UNIT}_+(\d+(?:[./]\d+)?)?$", name, re.I)
                        if join:
                            amount = join[1]
                            if not amount or re.match(r"^(tablets?|capsules?|drops?|puffs?)\b", middle_text, re.I):
                                clean_name = name[:name.index("_", join.start())]
                                row["name"] = item(clean_name, left)
                                if amount:
                                    middle_text = f"{amount} {middle_text}"
                                    dose_words.extend(left[-1:])
                            warn("column_boundary", f"Row {n+1}: a strength and dosage meet at the column boundary. Verify both against the source.", "dosage", n)
                        elif re.match(r"^(tablets?|capsules?|drops?|puffs?)\b", middle_text, re.I):
                            warn("dose_amount_unclear", f"Row {n+1}: check the missing amount before the dose form.", "dose", n)
                    right_text = " ".join(w[3] for w in right)
                    food = re.search(r"\b(?:before|after|with)\s+(?:food|meals?)\b", middle_text, re.I)
                    if food:
                        row["food_timing"] = item(food[0], mid)
                    elif line_y != y and middle_text:
                        warn("unparsed_cell", f"Row {n+1}: check extra dosage-column text in the source.", "food_timing", n)
                    if middle_text:
                        dose_parts.append(middle_text)
                        dose_words.extend(mid)
                    duration = re.match(r"^\s*(\d+\s*(?:days?|weeks?|months?|hours?))\b", right_text, re.I)
                    quantity = re.search(r"\b(?:tot(?:al)?|qty)\s*[:.]?\s*(\d+(?:\s+[A-Za-z]+)?)\b", right_text, re.I)
                    if duration:
                        row["duration"] = item(duration[1], right)
                    if quantity:
                        row["quantity"] = item(quantity[1], right)
                    elif right_text and not duration:
                        warn("unparsed_cell", f"Row {n+1}: check unreadable quantity text in the source.", "quantity", n)
                row["dosage"] = item(" ".join(dose_parts), dose_words)
                rows.append(row)

    for key in ("patient", "patient_id", "prescription_date"):
        if not fields[key]["value"] and not fields[key]["candidates"]:
            warn("not_extracted", f"Could not extract {key.replace('_', ' ')}. Check the source.", key)
    for n, row in enumerate(rows):
        for key in ("dosage", "duration"):
            if not row[key]["value"]:
                warn("not_extracted", f"Row {n+1}: could not extract {key}. Check the source.", key, n)
    for n, values in [(None, fields), *enumerate(rows)]:
        for key, value in values.items():
            if any(c["confidence"] is not None and c["confidence"] < 70 for c in value["candidates"]):
                prefix = f"Row {n+1}: " if n is not None else ""
                warn("low_confidence", f"{prefix}check {key.replace('_', ' ')} against the source.", key, n)
    return fields, rows, issues
