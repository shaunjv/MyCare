
import sqlite3
from pathlib import Path

# Create a separate database for testing
TEST_DB = Path(__file__).with_name("mycare_test.db")

conn = sqlite3.connect(TEST_DB)
conn.execute("PRAGMA foreign_keys = ON")

# Create the required tables
schema = Path(__file__).parent.parent / "01_schema.sql"
conn.executescript(schema.read_text(encoding="utf-8"))
conn.execute("DELETE FROM patients WHERE patient_code = 'TEST999'")
# Test 1: Add a patient
conn.execute("""
    INSERT INTO patients (full_name, patient_code, age, sex)
    VALUES (?, ?, ?, ?)
""", ("Test Patient", "TEST999", 25, "Male"))

patient_id = conn.execute(
    "SELECT patient_id FROM patients WHERE patient_code = 'TEST999'"
).fetchone()[0]

# Test 2: Add a prescription
conn.execute("""
    INSERT INTO prescriptions (patient_id, prescription_date, prescriber)
    VALUES (?, ?, ?)
""", (patient_id, "2026-12-03", "Dr Test"))

prescription_id = conn.execute(
    "SELECT prescription_id FROM prescriptions WHERE patient_id = ?",
    (patient_id,)
).fetchone()[0]

# Test 3: Add a medicine
conn.execute("""
    INSERT INTO prescription_medicines
    (prescription_id, position, name, dosage)
    VALUES (?, ?, ?, ?)
""", (prescription_id, 1, "Test Medicine", "1 tablet"))

conn.commit()

# Verify records
print("Patient:", conn.execute(
    "SELECT full_name FROM patients WHERE patient_id = ?", (patient_id,)
).fetchone()[0])

print("Prescription:", conn.execute(
    "SELECT prescriber FROM prescriptions WHERE prescription_id = ?",
    (prescription_id,)
).fetchone()[0])

print("Medicine:", conn.execute(
    "SELECT name FROM prescription_medicines WHERE prescription_id = ?",
    (prescription_id,)
).fetchone()[0])

print("\nAll database tests passed!")

conn.close()
