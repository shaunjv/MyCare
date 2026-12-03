"""
MyCare - Simple Patient Records Database Helper
Uses SQLite. Easy to understand and use.
"""

import sqlite3
from pathlib import Path
from contextlib import closing
from typing import Optional, List, Dict, Any

# Database file will be created in the same folder as this script
DB_PATH = Path(__file__).with_name("mycare_patients.db")


def get_connection():
    """Create a connection to the database."""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row          # so we can use column names
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def initialize_database():
    """Create all tables if they don't exist."""
    schema_file = Path(__file__).parent.parent / "sql" / "01_schema.sql"
    with open(schema_file, "r", encoding="utf-8") as f:
        schema_sql = f.read()

    with closing(get_connection()) as conn:
        conn.executescript(schema_sql)
        conn.commit()
    print(f"Database ready: {DB_PATH}")


# ------------------------------------------------------------------
# Patients
# ------------------------------------------------------------------

def add_patient(
    full_name: str,
    patient_code: Optional[str] = None,
    date_of_birth: Optional[str] = None,
    age: Optional[int] = None,
    sex: Optional[str] = None,
    phone: Optional[str] = None,
    address: Optional[str] = None,
    notes: Optional[str] = None,
) -> int:
    """Add a new patient. Returns the new patient_id."""
    with closing(get_connection()) as conn:
        cur = conn.execute(
            """
            INSERT INTO patients (
                full_name, patient_code, date_of_birth, age,
                sex, phone, address, notes
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (full_name, patient_code, date_of_birth, age, sex, phone, address, notes),
        )
        conn.commit()
        return cur.lastrowid


def get_patient(patient_id: int) -> Optional[Dict]:
    """Get one patient by ID."""
    with closing(get_connection()) as conn:
        row = conn.execute(
            "SELECT * FROM patients WHERE patient_id = ?", (patient_id,)
        ).fetchone()
        return dict(row) if row else None


def search_patients(name: str) -> List[Dict]:
    """Search patients by name (partial match)."""
    with closing(get_connection()) as conn:
        rows = conn.execute(
            "SELECT * FROM patients WHERE full_name LIKE ? ORDER BY full_name",
            (f"%{name}%",),
        ).fetchall()
        return [dict(r) for r in rows]


def list_all_patients() -> List[Dict]:
    """Get all patients."""
    with closing(get_connection()) as conn:
        rows = conn.execute(
            "SELECT * FROM patients ORDER BY full_name"
        ).fetchall()
        return [dict(r) for r in rows]


# ------------------------------------------------------------------
# Prescriptions
# ------------------------------------------------------------------

def add_prescription(
    patient_id: int,
    prescription_date: Optional[str] = None,
    prescriber: Optional[str] = None,
    specialty: Optional[str] = None,
    facility: Optional[str] = None,
    advice: Optional[str] = None,
    follow_up: Optional[str] = None,
    source: str = "manual",
    medicines: Optional[List[Dict[str, Any]]] = None,
) -> int:
    """
    Add a prescription for a patient.
    medicines = list of dicts, example:
    [
        {"name": "Paracetamol", "dosage": "500mg", "frequency": "Twice a day", "duration": "5 days"},
        {"name": "Amoxicillin", "dosage": "250mg", "frequency": "Thrice a day", "duration": "7 days"}
    ]
    """
    with closing(get_connection()) as conn:
        cur = conn.execute(
            """
            INSERT INTO prescriptions (
                patient_id, prescription_date, prescriber, specialty,
                facility, advice, follow_up, source, reviewed_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
            """,
            (patient_id, prescription_date, prescriber, specialty,
             facility, advice, follow_up, source),
        )
        prescription_id = cur.lastrowid

        if medicines:
            for i, med in enumerate(medicines, start=1):
                conn.execute(
                    """
                    INSERT INTO prescription_medicines (
                        prescription_id, position, name, dosage, strength,
                        frequency, duration, quantity, food_timing, instructions
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        prescription_id,
                        i,
                        med.get("name"),
                        med.get("dosage"),
                        med.get("strength"),
                        med.get("frequency"),
                        med.get("duration"),
                        med.get("quantity"),
                        med.get("food_timing"),
                        med.get("instructions"),
                    ),
                )
        conn.commit()
        return prescription_id


def get_patient_prescriptions(patient_id: int) -> List[Dict]:
    """Get all prescriptions of a patient (with medicines)."""
    with closing(get_connection()) as conn:
        prescriptions = conn.execute(
            """
            SELECT * FROM prescriptions
            WHERE patient_id = ?
            ORDER BY prescription_date DESC, created_at DESC
            """,
            (patient_id,),
        ).fetchall()

        result = []
        for p in prescriptions:
            p_dict = dict(p)
            meds = conn.execute(
                """
                SELECT * FROM prescription_medicines
                WHERE prescription_id = ?
                ORDER BY position
                """,
                (p["prescription_id"],),
            ).fetchall()
            p_dict["medicines"] = [dict(m) for m in meds]
            result.append(p_dict)
        return result


# ------------------------------------------------------------------
# Quick test
# ------------------------------------------------------------------

if __name__ == "__main__":
    initialize_database()

    # Example usage
    pid = add_patient(
        full_name="Rahul Sharma",
        age=28,
        sex="Male",
        phone="9876543210"
    )
    print(f"Added patient with ID: {pid}")

    presc_id = add_prescription(
        patient_id=pid,
        prescription_date="2026-12-01",
        prescriber="Dr. Mehta",
        facility="City Clinic",
        medicines=[
            {"name": "Paracetamol", "dosage": "500mg", "frequency": "Twice daily", "duration": "5 days"},
            {"name": "Vitamin C", "dosage": "500mg", "frequency": "Once daily", "duration": "10 days"},
        ]
    )
    print(f"Added prescription with ID: {presc_id}")

    print("\nPatient prescriptions:")
    for p in get_patient_prescriptions(pid):
        print(p)
