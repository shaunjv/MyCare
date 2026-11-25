"""Optional prescription details backed by literal source evidence."""
import re

HEADERS = {
    "prescriber": r"prescriber(?: name)?|doctor(?: name)?|physician(?: name)?|prescribed by",
    "facility": r"clinic(?: name)?|hospital(?: name)?|facility(?: name)?",
    "prescription_reference": r"(?:prescription|rx)\s*(?:reference(?: no\.?)?|number|no\.?|id|#)",
    "visit_reference": r"visit\s*(?:number|no\.?|id)|episode\s*(?:number|no\.?|id)",
    "specialty": r"specialt[yi]",
    "age": r"(?:patient\s+)?age",
    "sex": r"(?:patient\s+)?sex",
    "gender": r"(?:patient\s+)?gender",
    "date_of_birth": r"(?:patient\s+)?(?:date of birth|dob|d\.o\.b\.?)",
    "registration_number": r"(?:prescriber|doctor|medical council)\s+(?:registration|reg\.?)\s*(?:number|no\.?)?|registration\s*(?:number|no\.?)|reg\.\s*no\.?",
    "qualification": r"(?:prescriber\s+|doctor\s+)?qualifications?",
    "prescriber_department": r"(?:prescriber|doctor)\s+department",
    "facility_department": r"(?:facility|hospital|clinic)\s+department",
}
ROW_LABELS = {
    "brand_name": r"brand(?: name)?",
    "generic_name": r"generic(?: name)?",
    "medicine_type": r"medicine type|dosage form",
    "instructions": r"(?:special |administration )?instructions?",
    "refills": r"refills?|repeats?",
    "as_needed": r"as needed|prn|sos",
    "indication": r"indication|reason",
}
FORMS = r"tablet|tab\.?|capsule|cap\.?|syrup|syp\.?|injection|inj\.?|drops?|cream|ointment|gel|patch|inhaler"
NEIGHBOR = r"specialt[yi]|hospital no\.?|visit no\.?|episode no\.?|address|date|phone|age(?:\s*/\s*sex)?|sex|gender|date of birth|dob|qualification|department"
AMOUNT = r"\d+(?:[.,/]\d+)?\s*"
UNIT = r"(?:mg|mcg|[µμu]g|pg|ng|g|ml|iu|units?|%)"
MEDICATION = {
    "strength": rf"\b{AMOUNT}{UNIT}(?!\w)(?:\s*/\s*(?:{AMOUNT})?(?:ml|g)\b)?",
    "dose": rf"\b{AMOUNT}(?:tablets?|capsules?|drops?|puffs?|patch(?:es)?)\b",
    "route": r"\b(?:by mouth|orally|oral|topically|topical|intravenous(?:ly)?|intramuscular(?:ly)?|subcutaneous(?:ly)?|sublingual(?:ly)?|rectally|inhalation)\b",
    "frequency": r"\b(?:(?:once|twice|three times|four times|\d+ times)\s+(?:daily|a day|per day|weekly|a week)|every\s+\d+\s+(?:hours?|days?)|daily|weekly)\b",
}

# OCR frequently puts two labelled columns on one text line. Match complete
# labels (including the colon) so values such as times keep their punctuation.
_HEADER_LABEL = re.compile(
    r"(?<!\S)(?:" + "|".join(HEADERS.values()) +
    r"|patient(?: name| id)?|name|uhid|hospital no\.?|patient number|id"
    r"|prescription date|episode date|consult date\s*/\s*time|date|address|phone"
    r"|age\s*/\s*sex|product|frequency|duration|strength|dose|route"
    r"|advice(?: given)?|follow[ -]?up(?: date)?)\s*[:：]", re.I)


def split_labelled_line(line):
    labels = list(_HEADER_LABEL.finditer(line))
    if len(labels) < 2:
        return [line]
    starts = [0, *(label.start() for label in labels[1:]), len(line)]
    return [line[a:b].strip() for a, b in zip(starts, starts[1:])]


def labelled_lines(lines):
    return [(part, conf) for line, conf in lines for part in split_labelled_line(line)]


def field(matches, issues, key, row=None):
    values = {m["value"].casefold(): m["value"] for m in reversed(matches)}
    if len(values) > 1:
        issues.append({"field": key, "row": row, "code": "conflict",
                       "message": f"Conflicting {key.replace('_', ' ')} values. Check the source."})
    return {"value": next(iter(values.values())) if len(values) == 1 else "", "candidates": matches}


def evidence(value, source, confidence):
    return {"value": value.strip(), "sourceText": source, "confidence": confidence}


def labelled(source, label, other_labels):
    match = re.search(rf"(?:^|[\s;|])(?:{label})\s*:\s*(\S.*?)(?=\s*[;|]|\s+(?:{other_labels})\s*:|$)", source, re.I)
    return match[1].strip() if match else ""


def medication_details(target, issues, *, name, dosage, source_lines, index=None):
    labels = "|".join(ROW_LABELS.values())
    for key, label in ROW_LABELS.items():
        matches = []
        for source, confidence in source_lines:
            value = labelled(source, label, labels)
            if key == "refills" and value and not re.fullmatch(r"\d+|no|none", value, re.I):
                issues.append({"field": key, "row": index, "code": "refills_unclear", "message": "Refill count unclear. Check the source."})
                continue
            if key == "refills" and value.casefold() in ("no", "none"):
                value = "0"
            if key == "as_needed" and value:
                value = {"yes": "true", "no": "false", "true": "true", "false": "false"}.get(value.casefold(), "")
            if value:
                matches.append(evidence(value, source, confidence))
        if key == "medicine_type" and not matches:
            form = re.match(rf"^({FORMS})(?=\s|$)", name, re.I)
            if form:
                matches.append(evidence(form[1], name, None))
        if key == "instructions" and not matches:
            instruction = re.search(r"\b(?:dissolve|shake well|swallow whole|do not crush)\b[^;|]*", dosage, re.I)
            if instruction:
                matches.append(evidence(instruction[0], dosage, source_lines[0][1] if source_lines else None))
        if key == "as_needed" and dosage:
            for phrase in re.finditer(r"\b(?:(?:not|no)\s+)?(?:SOS|PRN|as needed)\b(?!\s*:)", dosage, re.I):
                negative = re.match(r"(?:not|no)\s", phrase[0], re.I)
                matches.append(evidence("false" if negative else "true", dosage, source_lines[0][1] if source_lines else None))
        target[key] = field(matches, issues, key, index)
        if key == "as_needed":
            value = target[key]["value"]
            target[key]["value"] = {"true": True, "false": False}.get(value)
            if value == "true" and re.search(r"\bdaily\b|\ba day\b|\bevery\s+\d+\s+hours?\b|\b\d+(?:\s*-\s*\d+){2}\b", target.get("frequency", {}).get("value", ""), re.I):
                issues.append({"field": key, "row": index, "code": "scheduled_and_as_needed",
                               "message": "Both a schedule and an as-needed instruction are present. Review the full wording."})


def patient_evidence(lines):
    result = []
    for line, confidence in lines:
        match = re.match(rf"^\s*(?:patient(?: name)?|name)\s*:\s*(.+?)(?=\s+(?:{NEIGHBOR}|patient id)\s*:|\s*,\s*\d+\s*(?:yrs?|years?)\b|$)", line, re.I)
        if match:
            result.append(evidence(match[1], line, confidence))
    return result


def facility_evidence(passes, allow_letterhead):
    explicit, titles, logos = [], [], []
    for lines in passes:
        in_letterhead = True
        for i, (line, confidence) in enumerate(lines):
            match = re.match(r"^\s*(?:clinic|hospital|facility)(?: name)?\s*:\s*(\S.*?)(?=\s+(?:address|phone|date)\s*:|$)", line, re.I)
            if match:
                explicit.append(evidence(match[1], line, confidence))
            if re.match(r"^\s*(?:outpatient record|hospital no\.?\s*:|patient(?: name)?\s*:)", line, re.I):
                in_letterhead = False
            if not allow_letterhead or not in_letterhead or i >= 12 or (confidence is not None and confidence < 70):
                continue
            # Prefer a complete letterhead line (including branch) to a logo token.
            title = re.fullmatch(r"\s*([A-Za-z][A-Za-z .&'’-]{2,75})\s*", line)
            if title and re.search(r"\b(?:hospital|hospitals|clinic|medical cent(?:er|re))\b", title[1], re.I) and len(title[1].split()) >= 2:
                titles.append(evidence(title[1], line, confidence))
            elif logo := re.match(r"^\s*([A-Za-z]+hospitals?)\b", line, re.I):
                logos.append(evidence(logo[1], line, confidence))
    return explicit or titles or logos


def enrich(draft, lines, header_passes=()):
    fields, issues = draft["fields"], draft["issues"]
    lines = labelled_lines(lines)
    header_passes = tuple(labelled_lines(p) for p in header_passes)
    if not draft["rawText"].strip():
        issues[:] = [{"field": None, "code": "no_text", "message": "No readable text found on this page."}]
    for key, aliases in HEADERS.items():
        matches = []
        if key == "facility":
            fields[key] = field(facility_evidence(header_passes or (lines,), draft["documentType"] == "notes"), issues, key)
            continue
        for line, confidence in lines:
            prefix = r"(?:^|\s)" if key in ("visit_reference", "specialty", "age", "sex", "gender", "date_of_birth") else r"^\s*"
            m = re.search(rf"{prefix}(?:{aliases})\s*:\s*(\S.*?)\s*$", line, re.I)
            if m:
                value = re.split(rf"\s+(?:{NEIGHBOR})\s*:", m[1], maxsplit=1, flags=re.I)[0]
                matches.append(evidence(value, line, confidence))
            elif key in ("age", "sex") and (combined := re.search(r"\bage\s*/\s*sex\s*:\s*(\d{1,3}\s*(?:years?|yrs?|months?|mos?))\s*/\s*([A-Za-z]+)\b", line, re.I)):
                matches.append(evidence(combined[1 if key == "age" else 2], line, confidence))
        fields[key] = field(matches, issues, key)
        if key in ("visit_reference", "prescription_reference") and re.search(
                r"[A-Z]O\d|\dO\d", fields[key]["value"], re.I):
            issues.append({"field": key, "code": "ambiguous_identifier",
                           "message": "Check the letter O and digit zero in the reference against the source."})
    if draft["documentType"] != "single":
        grouped = [patient_evidence(p) for p in (header_passes or (lines,))]
        grouped = [p for p in grouped if p]
        if grouped:
            candidates = [c for p in grouped for c in p]
            # Geometry can split a surname from its label. Replace its
            # candidates only when both original line passes can be compared.
            if len(grouped) == 1:
                candidates.extend(fields["patient"]["candidates"])
            issues[:] = [i for i in issues if i["field"] != "patient" or i["code"] not in
                         ("conflict", "not_extracted", "low_confidence")]
            fields["patient"] = field(candidates, issues, "patient")
            if candidates and all(c["confidence"] is not None and c["confidence"] < 70 for c in candidates):
                issues.append({"field": "patient", "code": "low_confidence", "message": "Check patient name against the source."})
    for index, row in enumerate(draft.get("medicines", [])):
        name = row["name"]["value"]
        dosage = row["dosage"]["value"]
        for key, pattern in MEDICATION.items():
            matches = []
            for cell, source in (("name", name), ("dosage", dosage)):
                if cell == "name" and key != "strength":
                    continue
                candidates = row[cell]["candidates"]
                confidence = candidates[0]["confidence"] if candidates else None
                for m in re.finditer(pattern, source, re.I):
                    if key == "strength" and cell == "dosage":
                        # Amounts later in an instruction can be administered doses, not product strength.
                        if draft["documentType"] != "notes" or m.start() != 0:
                            continue
                        if re.fullmatch(rf"{AMOUNT}ml", m[0], re.I):
                            continue
                    matches.append(evidence(m[0], source, confidence))
            row[key] = field(matches, issues, key, index)
        if draft["documentType"] == "notes":
            candidates = row["dosage"]["candidates"]
            confidence = candidates[0]["confidence"] if candidates else None
            if not row["frequency"]["candidates"] and (schedule := re.search(r"\b\d+(?:/\d+)?(?:\s*[-–]\s*\d+(?:/\d+)?){2,3}\b", dosage)):
                row["frequency"] = field([evidence(schedule[0], dosage, confidence)], issues, "frequency", index)
            if not row["dose"]["candidates"] and re.match(r"^(?:syp\.?|syrup)\s", name, re.I) and (volume := re.match(rf"{AMOUNT}ml\b", dosage, re.I)):
                row["dose"] = field([evidence(volume[0], dosage, confidence)], issues, "dose", index)
        if re.search(r"\d\s*pg\b", f"{name} {dosage}", re.I):
            issues.append({"field": "dosage", "row": index, "code": "suspicious_unit",
                           "message": f"Medicine {index+1}: verify the unit ‘pg’ against the source. It was not changed."})
        source_lines = [(dosage, row["dosage"]["candidates"][0]["confidence"] if row["dosage"]["candidates"] else None)]
        if name:
            source_lines.append((name, row["name"]["candidates"][0]["confidence"] if row["name"]["candidates"] else None))
        medication_details(row, issues, name=name, dosage=dosage, source_lines=source_lines, index=index)
    if draft["documentType"] == "single":
        single_labels = {
            "strength": "strength", "dose": "dose", "route": "route",
            "patient_id": r"patient id|uhid|hospital no\.?",
            "prescription_date": r"prescription date|date",
            "advice": r"advice(?: given)?", "follow_up": r"follow[ -]?up(?: date)?",
        }
        for key, label in single_labels.items():
            matches = []
            for line, confidence in lines:
                m = re.match(rf"^\s*(?:{label})\s*:\s*(\S.*?)\s*$", line, re.I)
                if m:
                    matches.append(evidence(m[1], line, confidence))
            fields[key] = field(matches, issues, key)
        if any(re.search(r"\d\s*pg\b", fields[key]["value"], re.I) for key in ("product", "strength", "dose")):
            issues.append({"field": "strength", "code": "suspicious_unit",
                           "message": "Verify the unit ‘pg’ against the source. It was not changed."})
        medication_details(fields, issues, name=fields["product"]["value"], dosage=fields["frequency"]["value"], source_lines=lines)
    return draft
