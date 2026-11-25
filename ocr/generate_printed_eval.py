"""Build 20 fictional, fully typed English prescription images and answer keys."""
import json
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

from PIL import Image, ImageDraw, ImageFont

BASE = Path(__file__).resolve().parent
OUT = BASE / "printed-english-eval-20"
W, H = 1500, 1450
PEOPLE = ("Alex Demo", "Jordan Example", "Morgan Sample", "Taylor Mock",
          "Casey Test", "Riley Fixture", "Avery Example", "Robin Demo")
FACILITIES = ("Demo Cedar Clinic", "Demo Harbor Hospital", "Demo Orchard Clinic")
PRODUCTS = ("Cedar Sample Gel", "Harbor Demo Gel", "Orchard Mock Gel",
            "Meadow Fixture Gel", "River Example Gel", "Pine Test Gel")
DRUGS = ("Demo Cedar", "Demo Harbor", "Demo Orchard", "Demo River",
         "Demo Meadow", "Demo Pine", "Demo Maple")
MED_KEYS = ("name", "dosage", "strength", "dose", "route", "frequency",
            "food_timing", "duration", "quantity")


def font(size, bold=False, serif=False):
    face = ("timesbd.ttf" if bold else "times.ttf") if serif else ("arialbd.ttf" if bold else "arial.ttf")
    return ImageFont.truetype(face, size)


def render(n, mode):
    im = Image.new("RGB", (W, H), "white")
    d = ImageDraw.Draw(im)
    color = ("#16483e", "#243e6b", "#453352")[n % 3]
    serif = n % 3 == 0
    left, right = 92, W - 92

    def put(x, y, value, size=30, bold=False, fill="#151a1d"):
        d.text((x, y), value, font=font(size, bold, serif), fill=fill)

    def rule(y):
        d.line((left, y, right, y), fill=color, width=2)

    patient = PEOPLE[(n - 1) % len(PEOPLE)]
    header = {
        "patient": patient, "patient_id": f"DEMO-P{n:03d}",
        "prescription_date": f"{n:02d} October 2026",
        "prescriber": f"Dr. {PEOPLE[(n + 2) % len(PEOPLE)]}",
        "specialty": "General Practice" if n % 3 else "",
        "facility": FACILITIES[n % len(FACILITIES)],
        "prescription_reference": f"DEMO-RX{n:03d}" if n % 4 else "",
        "visit_reference": f"DEMO-V{n:03d}" if n % 2 else "",
        "advice": "", "follow_up": "",
    }
    put(left, 54, "FICTIONAL PRESCRIPTION  /  OCR EVALUATION ONLY", 30, True, color)
    put(left, 103, {"single": "Single-product form", "table": "Medication order",
                   "notes": "Outpatient record"}[mode], 49, True)
    rule(181)
    header_rows = [
        (("Patient" if mode == "single" else "Patient Name", "patient"), ("Patient ID", "patient_id")),
        (("Prescription Date", "prescription_date"), ("Prescriber", "prescriber")),
        (("Clinic", "facility"), ("Specialty", "specialty")),
        (("Prescription Reference", "prescription_reference"), ("Visit No", "visit_reference")),
    ]
    for i, pair in enumerate(header_rows):
        for x, (label, key) in zip((left, 790), pair):
            if header[key]:
                put(x, 215 + i * 51, f"{label}: {header[key]}")
    rule(427)
    rows = []
    if mode == "single":
        fields = {
            "product": PRODUCTS[n - 1],
            "frequency": ("Once daily", "Twice daily", "Every 8 hours")[n % 3],
            "duration": f"{n + 2} days",
            "strength": "1%" if n % 2 else "",
            "dose": "One pump" if n % 3 == 0 else "",
            "route": "Topical" if n % 2 else "",
        }
        for i, key in enumerate(fields):
            if fields[key]:
                put(left, 476 + i * 61, f"{key.title()}: {fields[key]}", 36)
        header.update(fields)
    elif mode == "table":
        x = (left, 505, 1170)
        d.rectangle((left, 471, right, 526), fill=color)
        for xpos, title in zip(x, ("Medicine Name", "Dosage", "Duration")):
            put(xpos + 12, 481, title, 29, True, "white")
        for i in range(2 + n % 2):
            y = 557 + i * 136
            name = f"TAB {DRUGS[(n+i) % len(DRUGS)]} {5 + 5*i} mg"
            dose = f"{1+i} tablet" + ("s" if i else "")
            freq = ("once daily", "twice daily", "every 8 hours")[(n+i) % 3]
            food = "after meals" if (n+i) % 2 else ""
            dosage = f"{dose} orally {freq}"
            duration = f"{3+n%4+i} days"
            quantity = f"{10+i*5} tablets" if i == 0 else ""
            put(x[0] + 12, y, f"{i+1}) {name}", 29)
            put(x[1] + 12, y, dosage, 29)
            put(x[2] + 12, y, duration, 29)
            if food:
                put(x[1] + 12, y + 39, f"({food})", 27)
            if quantity:
                put(x[2] + 12, y + 39, f"Tot: {quantity}", 27)
            rule(y + 105)
            rows.append(dict(zip(MED_KEYS, (name, f"{dosage} ({food})" if food else dosage,
                f"{5+5*i} mg", dose, "orally", freq, food, duration, quantity))))
        if n % 2:
            header["advice"] = "Bring this mock document to review."
            header["follow_up"] = "28-10-2026"
            put(left, 1040, "Advice: " + header["advice"])
            put(left, 1090, "Follow Up: " + header["follow_up"])
    else:
        put(left, 474, "Treatment advised" if n % 2 else "ADV", 32, True, color)
        y = 537
        for i in range(2 + n % 2):
            name = f"{'SYP' if i == 1 else 'TAB'} {DRUGS[(n+i) % len(DRUGS)]}"
            strength = "" if i == 1 else f"{5+5*i} mg"
            dose = "5 mL" if i == 1 else ""
            freq = ("1-0-1", "1-1-1", "0-0-1")[(n+i) % 3]
            duration = "" if i == 2 else f"{4+i} days"
            food = "after meals" if i == 0 else ""
            dosage = " ".join(filter(None, (strength or dose, freq, f"X {duration}" if duration else "", food)))
            put(left, y, f"{name} {dosage}", 31)
            y += 62
            if i == 0 and n % 2:
                continuation = "Review the written directions at the next visit."
                put(left + 26, y - 20, continuation, 30)
                dosage += " " + continuation
                y += 42
            rows.append(dict(zip(MED_KEYS, (name, dosage, strength, dose, "", freq, food, duration, ""))))
        header["follow_up"] = "FOLLOW UP ON MONDAY AT 3 PM" if n % 2 else "Review after 2 weeks"
        put(left, y + 35, header["follow_up"], 30)
        if n % 2:
            header["advice"] = "ADVISED TO BRING THIS MOCK DOCUMENT FOR REVIEW."
            put(left, y + 86, header["advice"], 30)
    rule(1325)
    put(left, 1350, f"DEMO DOCUMENT {n:02d}   |   NO CLINICAL USE   |   PAGE 1 OF 1", 23, True, color)
    filename = f"rx-{n:02d}-{mode}.png"
    im.save(OUT / filename)
    return {"file": filename, "language": "English", "style": "fully typed",
            "documentType": mode, "fields": header, "medicines": rows}


def main():
    OUT.mkdir(exist_ok=True)
    records = [render(n, "single" if n <= 6 else "table" if n <= 13 else "notes") for n in range(1, 21)]
    (OUT / "expected-fields.json").write_text(json.dumps(records, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (OUT / "README.txt").write_text(
        "CareGuide OCR evaluation pack: 20 fictional, fully typed English prescription images.\n"
        "6 single-product forms, 7 medication tables, and 7 outpatient notes. No real patient data.\n"
        "The expected-fields.json values were recorded from the source content before OCR. Empty strings mean unstated.\n"
        "Keep this pack separate from the cases used to tune the parser. Compare raw extraction before making corrections.\n"
        "These are synthetic OCR fixtures and cannot establish real-world accuracy. No clinical use.\n", encoding="utf-8")
    archive = OUT.with_suffix(".zip")
    with ZipFile(archive, "w", ZIP_DEFLATED) as z:
        for name in ["README.txt", "expected-fields.json", *(r["file"] for r in records)]:
            z.write(OUT / name, arcname=f"{OUT.name}/{name}")
    print(archive)


if __name__ == "__main__":
    main()
