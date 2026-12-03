# MyCare – Patient Records Database

This folder contains a clean and simple database design for storing **patient records** and **prescriptions**.

## What is included

- `sql/01_schema.sql` → Database structure (tables)
- `python/db.py` → Easy Python functions to add/search patients and prescriptions
- `docs/DATABASE_DESIGN.md` → Explanation of the design

## How to use

1. Copy the `mycare_db` folder into the MyCare project.
2. Open a terminal and go into the `python` folder.
3. Run:

```bash
python db.py
```

This will create the database file `mycare_patients.db` and show an example.

## Main Functions

- `add_patient(...)` → Add a new patient
- `get_patient(id)` → Get one patient
- `search_patients(name)` → Search by name
- `list_all_patients()` → See all patients
- `add_prescription(...)` → Add prescription + medicines
- `get_patient_prescriptions(id)` → See full history of a patient

This design is independent and can later be connected to the OCR part of the project.
