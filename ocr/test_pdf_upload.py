"""Local acceptance checks using generated fictional documents."""
import base64
import io
import unittest

from PIL import Image, ImageDraw, ImageFont
from extractor import MAX_BYTES, extract_document

LABELS = ("Patient: Demo Person", "Product: Sample Gel", "Frequency: Twice daily",
          "Duration: 7 days", "Prescriber: Demo Doctor", "Clinic: Demo Clinic",
          "Prescription reference: DEMO-01", "Route: Topical")


def make_pdf(pages, scan=None):
    objects = [b"<< /Type /Catalog /Pages 2 0 R >>", b"",
               b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"]
    image_id = None
    if scan:
        image_id = len(objects) + 1
        jpeg, w, h = scan
        objects.append(f"<< /Type /XObject /Subtype /Image /Width {w} /Height {h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length {len(jpeg)} >>\nstream\n".encode() + jpeg + b"\nendstream")
    ids = []
    for lines, with_scan in pages:
        ids.append(len(objects) + 1)
        xobject = f"/XObject << /Im {image_id} 0 R >>" if with_scan else ""
        objects.append(f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> {xobject} >> /Contents {len(objects)+2} 0 R >>".encode())
        draw = ["q 520 0 0 420 46 260 cm /Im Do Q"] if with_scan else []
        for index, line in enumerate(lines):
            x, y, content = (54, 744 - index * 28, line) if isinstance(line, str) else line
            safe = content.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
            draw.append(f"BT /F1 14 Tf {x} {y} Td ({safe}) Tj ET")
        stream = "\n".join(draw).encode("ascii")
        objects.append(f"<< /Length {len(stream)} >>\nstream\n".encode() + stream + b"\nendstream")
    kids = " ".join(f"{i} 0 R" for i in ids)
    objects[1] = f"<< /Type /Pages /Count {len(ids)} /Kids [{kids}] >>".encode()
    out = bytearray(b"%PDF-1.4\n")
    offsets = []
    for i, obj in enumerate(objects, 1):
        offsets.append(len(out))
        out.extend(f"{i} 0 obj\n".encode() + obj + b"\nendobj\n")
    xref = len(out)
    out.extend(f"xref\n0 {len(objects)+1}\n0000000000 65535 f \n".encode())
    for offset in offsets:
        out.extend(f"{offset:010d} 00000 n \n".encode())
    out.extend(f"trailer\n<< /Size {len(objects)+1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode())
    return bytes(out)


def scan_image():
    im = Image.new("RGB", (1040, 840), "white")
    draw = ImageDraw.Draw(im)
    font = ImageFont.truetype("arial.ttf", 40)
    for index, line in enumerate(LABELS[:4]):
        draw.text((50, 55 + index * 72), line, font=font, fill="black")
    out = io.BytesIO()
    im.save(out, "JPEG", quality=92)
    return out.getvalue(), im.width, im.height


class PDFUpload(unittest.TestCase):
    def test_reordered_columns_in_printed_and_selectable_forms(self):
        lines = (
            "Prescriber: Dr Vale     Date: 08 Nov 2026 14:30",
            "Patient ID: Z-81     Patient Name: Mira Example",
            "Specialty: General Practice     Clinic: West Clinic",
            "Product: Mock Cream", "Frequency: Daily", "Duration: 4 days",
        )
        image = Image.new("RGB", (1400, 730), "white")
        draw = ImageDraw.Draw(image)
        for index, line in enumerate(lines):
            draw.text((45, 50 + 90 * index), line,
                      font=ImageFont.truetype("arial.ttf", 38), fill="black")
        png = io.BytesIO()
        image.save(png, "PNG")
        expected = {"prescriber": "Dr Vale", "prescription_date": "08 Nov 2026 14:30",
                    "patient_id": "Z-81", "patient": "Mira Example",
                    "specialty": "General Practice", "facility": "West Clinic"}
        for content in (png.getvalue(), make_pdf([(lines, False)])):
            draft = extract_document(content)
            self.assertEqual({k: draft["fields"][k]["value"] for k in expected}, expected)

    def test_selectable_pdf_with_fields_and_preview(self):
        d = extract_document(make_pdf([(LABELS, False)]), preview=True)
        self.assertEqual(d["source"], dict(format="pdf", page=1, pageCount=1, method="selectable_text"))
        self.assertEqual(d["documentType"], "single")
        self.assertEqual(d["fields"]["prescriber"]["value"], "Demo Doctor")
        self.assertEqual(d["fields"]["prescription_reference"]["value"], "DEMO-01")
        self.assertIsNone(d["fields"]["route"]["candidates"][0]["confidence"])
        self.assertEqual(Image.open(io.BytesIO(base64.b64decode(d["previewJpeg"]))).format, "JPEG")
        self.assertFalse(d["confirmed"])

    def test_scan_and_mixed_page_do_not_hide_body(self):
        fixture = make_pdf([(LABELS, False), ((), True), (("Selectable clinic heading",), True)], scan_image())
        for i in (2, 3):
            with self.subTest(page=i):
                d = extract_document(fixture, page=i)
                self.assertEqual(d["source"], dict(format="pdf", page=i, pageCount=3, method="ocr"))
                self.assertEqual(d["fields"]["product"]["value"], "Sample Gel")
                self.assertNotIn("previewJpeg", d)
                self.assertFalse(d["fields"]["prescriber"]["value"])

    def test_native_table_uses_columns_and_keeps_literal_dose(self):
        fixture = make_pdf([([
            (54, 744, "Patient: Demo Person"),
            (54, 700, "Medicine Name"), (250, 700, "Dosage"), (490, 700, "Duration"),
            (54, 670, "1) Demo Medicine 400 pg"), (250, 670, "1 tablet orally twice daily"), (490, 670, "7 days"),
            (54, 640, "2) Other Medicine"), (250, 640, "2 tablets once daily"), (490, 640, "5 days"),
        ], False)])
        d = extract_document(fixture)
        self.assertEqual(d["documentType"], "table")
        self.assertEqual([r["duration"]["value"] for r in d["medicines"]], ["7 days", "5 days"])
        r = d["medicines"][0]
        self.assertEqual([r[k]["value"] for k in ("strength", "dose", "route", "frequency")],
                         ["400 pg", "1 tablet", "orally", "twice daily"])
        self.assertIn("suspicious_unit", {i["code"] for i in d["issues"]})

    def test_blank_and_text_only_never_confirm(self):
        for lines in ((), ("Certificate of attendance", "Issued for Demo Person")):
            d = extract_document(make_pdf([(lines, False)]))
            self.assertEqual(d["documentType"], "document")
            self.assertEqual(d["medicines"], [])
            self.assertFalse(d["confirmed"])
        self.assertIn("no_text", {i["code"] for i in extract_document(make_pdf([((), False)]))["issues"]})

    def test_upload_errors(self):
        single = make_pdf([(LABELS, False)])
        cases = ((b"%PDF-broken", 1, "damaged"), (b"X" * (MAX_BYTES + 1), 1, "10 MB"),
                 (make_pdf([((), False)] * 21), 1, "1 to 20"), (single, 2, "only has 1"),
                 (single, True, "whole number"))
        for content, page, error in cases:
            with self.subTest(page=page, error=error):
                with self.assertRaisesRegex(ValueError, error):
                    extract_document(content, page=page)


if __name__ == "__main__":
    unittest.main()
