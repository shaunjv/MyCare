"""Conservative extraction from a printed Treatment advised section."""
import re
from prescription_table import physical_lines, item, MEDICINE_FIELDS
from prescription_fields import FORMS

START = re.compile(rf"^(?:{FORMS})\s+", re.I)
HEADING = re.compile(r"^[^\w]*(?:treatment\s+advised|adv\.?)\s*:?$", re.I)
SCHEDULE = re.compile(r"\b\d+(?:/\d+)?(?:\s*[-–]\s*\d+(?:/\d+)?){2,3}\b")
STRENGTH = re.compile(r"\b\d+(?:[.,]\d+)?\s*(?:mg|mcg|[µμu]g|pg|g|ml)\b", re.I)
DURATION = re.compile(r"\b(?:for|x)\s*(\d+\s+(?:days?|weeks?|months?))\b", re.I)
FOOD = re.compile(r"\b(?:before|after|with)\s+(?:food|meals?|breakfast|lunch|dinner)\b", re.I)


def read_notes(data, transcription=()):
    groups, height = physical_lines(data)
    lines = [(y, " ".join(w[3] for w in words), words) for y, words in groups]
    primary = _read_lines(lines, height)
    # Page segmentation sometimes reads the whole section more cleanly than
    # the sparse word pass. Select one result; never combine medicine rows.
    alternate = _read_lines([(i * 2, line, [(0, 0, 1, line, confidence)])
                             for i, (line, confidence) in enumerate(transcription)], 1)
    chosen, other = (alternate, primary) if len(alternate[0]) > len(primary[0]) else (primary, alternate)
    rows, details, issues = chosen
    if rows:
        details = {**other[1], **details}
        if other[0] and len(other[0]) != len(rows):
            issues.append({"field": None, "code": "row_count_disagreement",
                           "message": "OCR passes found different medicine counts. Check every row against the source."})
    return rows, details, issues


def _read_lines(lines, height):
    start = next((i for i, (_, line, _) in enumerate(lines)
                  if HEADING.match(line)), None)
    if start is None:
        return [], {}, []
    entries, details, issues = [], {}, []
    advice = []
    previous_y = None
    in_medicines = True
    for y, line, words in lines[start + 1:]:
        if re.match(r"^(?:dr\.\s|(?:reg\.\s*no|signature|website|page\s+\d|tests|investigations)\b)", line, re.I):
            break
        if re.match(r"^(?:review\s+after|follow[ -]?up)\b", line, re.I):
            in_medicines = False
            details.setdefault("follow_up", item(line, words))
        elif re.match(r"^(?:advice\s*:|advised\s+to\b|can\s+continue\b)", line, re.I):
            in_medicines = False
            advice.append((line, words))
        elif in_medicines and START.match(line):
            entries.append((line, list(words)))
        elif in_medicines and entries and previous_y is not None and y - previous_y <= 2.8 * height:
            original, source = entries[-1]
            entries[-1] = (original + " " + line, source + words)
        elif entries:
            in_medicines = False
        previous_y = y
    if advice:
        details["advice"] = item(" ".join(line for line, _ in advice), [w for _, words in advice for w in words])
    rows = []
    for n, (text, source) in enumerate(entries):
        row = {key: item() for key in MEDICINE_FIELDS}
        name_end = START.match(text).end()
        split = min((m.start() for pattern in (STRENGTH, SCHEDULE) if (m := pattern.search(text, name_end))
                     and m.start() > name_end), default=None)
        if split is not None:
            row["name"] = item(text[:split].strip(), source)
            row["dosage"] = item(text[split:], source)
        else:
            row["dosage"] = item(text, source)
            issues.append({"field": "name", "row": n, "code": "ambiguous_name",
                           "message": f"Row {n+1}: could not separate medicine name from instructions. Check the source."})
        duration = DURATION.search(text)
        food = FOOD.search(text)
        if duration:
            row["duration"] = item(duration[1], source)
        if food:
            row["food_timing"] = item(food[0], source)
        if any(w[4] is not None and w[4] < 70 for w in source):
            issues.append({"field": "dosage", "row": n, "code": "low_confidence",
                           "message": f"Row {n+1}: check the medicine and full instructions against the source."})
        rows.append(row)
    return rows, details, issues
