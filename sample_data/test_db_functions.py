
import sys
import sqlite3
from pathlib import Path

# Import the actual db.py functions
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import db

# Use a separate test database
db.DB_PATH = Path(__file__).with_name("db_functions_test.db")

# Create tables using the existing project schema
schema_path = Path(__file__).resolve().parent.parent / "01_schema.sql"

with sqlite3.connect(db.DB_PATH) as conn:
    conn.execute("PRAGMA foreign_keys = ON")
    conn.executescript(schema_path.read_text(encoding="utf-8"))

print("Testing MyCare database functions...")

# 1. Add patient
patient_id = db.add_patient(
    full_name="Function Test Patient",
    patient_code="FUNCTEST001",
    age=25,
    sex="Male"
)
assert patient_id > 0
print("PASS: add_patient")

# 2. Get patient
patient = db.get_patient(patient_id)
assert patient["full_name"] == "Function Test Patient"
print("PASS: get_patient")

# 3. Search patients
results = db.search_patients("Function Test")
assert any(p["patient_id"] == patient_id for p in results)
print("PASS: search_patients")

# 4. List all patients
all_patients = db.list_all_patients()
assert any(p["patient_id"] == patient_id for p in all_patients)
print("PASS: list_all_patients")

# 5. Add prescription and medicine
prescription_id = db.add_prescription(
    patient_id=patient_id,
    prescription_date="2026-12-03",
    prescriber="Dr Test",
    medicines=[
        {
            "name": "Test Medicine",
            "dosage": "500mg",
            "frequency": "Once daily",
            "duration": "5 days"
        }
    ]
)
assert prescription_id > 0
print("PASS: add_prescription")

# 6. Get patient prescriptions
prescriptions = db.get_patient_prescriptions(patient_id)
assert len(prescriptions) == 1
assert prescriptions[0]["medicines"][0]["name"] == "Test Medicine"
print("PASS: get_patient_prescriptions")

print("\nALL SIX FUNCTION TESTS PASSED!")
