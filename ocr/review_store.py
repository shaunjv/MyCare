"""Local SQLite handoff schema. Only explicitly saved reviewed fields persist."""
import hashlib
import json
import sqlite3
from contextlib import closing
from datetime import datetime
from pathlib import Path

DB = Path(__file__).with_name("careguide_reviews.sqlite3")
HEADER = (
    "patient", "patient_id", "prescription_date", "prescriber", "specialty", "facility",
    "prescription_reference", "visit_reference", "advice", "follow_up",
    "age", "sex", "gender", "date_of_birth", "registration_number", "qualification",
    "prescriber_department", "facility_department",
)
MEDICINE = (
    "name", "dosage", "strength", "dose", "route", "frequency", "food_timing",
    "duration", "quantity", "medicine_type", "brand_name", "generic_name",
    "instructions", "refills", "as_needed", "indication",
)


def initialize(db=DB):
    with closing(sqlite3.connect(db)) as conn, conn:
        version = conn.execute("PRAGMA user_version").fetchone()[0]
        if version == 1:
            return
        if version != 0:
            raise ValueError("Unsupported local review database version.")
        header = ", ".join(f"{key} TEXT" for key in HEADER)
        medicine = ", ".join(
            f"{key} " + ("INTEGER CHECK(as_needed IN (0, 1))" if key == "as_needed"
                         else "INTEGER CHECK(refills >= 0)" if key == "refills" else "TEXT")
            for key in MEDICINE
        )
        conn.executescript(f"""
            BEGIN;
            CREATE TABLE IF NOT EXISTS prescription_reviews (
                review_id TEXT PRIMARY KEY, document_type TEXT NOT NULL,
                reviewed_at TEXT NOT NULL, source_page INTEGER, source_page_count INTEGER,
                source_method TEXT, {header}
            );
            CREATE TABLE IF NOT EXISTS prescription_medicines (
                review_id TEXT NOT NULL REFERENCES prescription_reviews(review_id) ON DELETE CASCADE,
                position INTEGER NOT NULL CHECK(position > 0), {medicine},
                PRIMARY KEY(review_id, position)
            );
            PRAGMA user_version = 1;
            COMMIT;
        """)


def clean(value, key):
    if value is None or value == "":
        return None
    if key == "as_needed":
        if type(value) is bool:
            return value
        raise ValueError("As needed must be yes, no or unstated.")
    if key == "refills":
        if type(value) is int and 0 <= value <= 9999:
            return value
        if isinstance(value, str) and value.isascii() and value.isdecimal() and len(value) <= 4:
            return int(value)
        raise ValueError("Refills must be a whole number from 0 to 9999, or blank.")
    if not isinstance(value, str) or len(value) > 4000:
        raise ValueError(f"Invalid reviewed value for {key}.")
    return value.strip() or None


def insert(conn, table, values):
    conn.execute(f"INSERT INTO {table} ({', '.join(values)}) VALUES ({', '.join('?' for _ in values)})",
                 tuple(values.values()))


def save_review(payload, db=DB):
    if not isinstance(payload, dict) or payload.get("confirmed") is not True or payload.get("status") != "human_reviewed_mock":
        raise ValueError("Confirm the prescription review before saving.")
    kind = payload.get("documentType")
    if kind not in ("single", "table", "notes"):
        raise ValueError("Only reviewed prescription drafts can be saved.")
    reviewed = payload.get("reviewedFields")
    reviewed_at = payload.get("reviewedAt")
    if not isinstance(reviewed, dict) or not isinstance(reviewed_at, str):
        raise ValueError("Reviewed fields and timestamp are required.")
    if datetime.fromisoformat(reviewed_at.replace("Z", "+00:00")).tzinfo is None:
        raise ValueError("Review timestamp must include a time zone.")
    header = {key: clean(reviewed.get(key), key) for key in HEADER}
    rows = payload.get("reviewedMedicines")
    if kind == "single":
        rows = [{**reviewed, "name": reviewed.get("product")}]
        required = ("name", "frequency", "duration")
        if not header["patient"]:
            raise ValueError("A patient name is required for a single-product review.")
    else:
        required = ("name", "dosage", "duration") if kind == "table" else ("name", "dosage")
    if not isinstance(rows, list) or not 1 <= len(rows) <= 100 or any(not isinstance(row, dict) for row in rows):
        raise ValueError("Save between 1 and 100 reviewed medicine rows.")
    medicines = [{key: clean(row.get(key), key) for key in MEDICINE} for row in rows]
    if any(not row[key] for row in medicines for key in required):
        raise ValueError("Fill the required medicine fields before saving.")
    source = payload.get("source")
    meta = {"source_page": None, "source_page_count": None, "source_method": None}
    if source is not None:
        if not isinstance(source, dict):
            raise ValueError("Invalid PDF source metadata.")
        page, total, method = source.get("page"), source.get("pageCount"), source.get("method")
        if type(page) is not int or type(total) is not int or not 1 <= page <= total <= 20 or method not in ("ocr", "selectable_text"):
            raise ValueError("Invalid PDF source metadata.")
        meta.update(source_page=page, source_page_count=total, source_method=method)
    record = {"document_type": kind, "reviewed_at": reviewed_at, **meta, **header}
    review_id = hashlib.sha256(json.dumps([record, medicines], sort_keys=True).encode("utf-8")).hexdigest()
    initialize(db)
    with closing(sqlite3.connect(db)) as conn, conn:
        conn.execute("PRAGMA foreign_keys = ON")
        conn.execute("BEGIN IMMEDIATE")
        if not conn.execute("SELECT 1 FROM prescription_reviews WHERE review_id=?", (review_id,)).fetchone():
            insert(conn, "prescription_reviews", {"review_id": review_id, **record})
            for i, row in enumerate(medicines, 1):
                insert(conn, "prescription_medicines", {"review_id": review_id, "position": i, **row})
    return review_id


if __name__ == "__main__":
    initialize()
    print(DB)
