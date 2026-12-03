# MyCare – Patient Records Database

Simple and clean database for storing patient information and prescriptions.

## Tables

### 1. patients
Stores basic information about each patient.

| Column          | Type    | Description                  |
|-----------------|---------|------------------------------|
| patient_id      | INTEGER | Primary key (auto)           |
| full_name       | TEXT    | Patient's full name          |
| patient_code    | TEXT    | Optional hospital ID         |
| date_of_birth   | TEXT    | YYYY-MM-DD                   |
| age             | INTEGER | Age                          |
| sex             | TEXT    | Male / Female / Other        |
| phone           | TEXT    | Contact number               |
| address         | TEXT    | Address                      |
| notes           | TEXT    | Extra notes                  |
| created_at      | TEXT    | When record was created      |
| updated_at      | TEXT    | Last update time             |

### 2. prescriptions
One prescription given to a patient.

| Column            | Type    | Description                     |
|-------------------|---------|---------------------------------|
| prescription_id   | INTEGER | Primary key                     |
| patient_id        | INTEGER | Linked to patients table        |
| prescription_date | TEXT    | Date of prescription            |
| prescriber        | TEXT    | Doctor name                     |
| specialty         | TEXT    | Doctor specialty                |
| facility          | TEXT    | Clinic / Hospital name          |
| advice            | TEXT    | Doctor advice                   |
| follow_up         | TEXT    | Follow-up instructions          |
| source            | TEXT    | "ocr" or "manual"               |
| reviewed_at       | TEXT    | When it was saved               |

### 3. prescription_medicines
List of medicines inside one prescription.

| Column          | Type    | Description                |
|-----------------|---------|----------------------------|
| medicine_id     | INTEGER | Primary key                |
| prescription_id | INTEGER | Linked to prescriptions    |
| position        | INTEGER | Order (1, 2, 3...)         |
| name            | TEXT    | Medicine name              |
| dosage          | TEXT    | e.g. 500mg                 |
| strength        | TEXT    | Strength                   |
| frequency       | TEXT    | e.g. Twice a day           |
| duration        | TEXT    | e.g. 5 days                |
| quantity        | TEXT    | Quantity                   |
| food_timing     | TEXT    | Before / After food        |
| instructions    | TEXT    | Extra instructions         |

## How to use

```python
from db import initialize_database, add_patient, add_prescription, get_patient_prescriptions

# Create tables
initialize_database()

# Add a patient
patient_id = add_patient(full_name="Anita Verma", age=34, sex="Female")

# Add a prescription with medicines
add_prescription(
    patient_id=patient_id,
    prescription_date="2026-12-03",
    prescriber="Dr. Rao",
    medicines=[
        {"name": "Amoxicillin", "dosage": "250mg", "frequency": "Thrice daily", "duration": "7 days"},
        {"name": "Paracetamol", "dosage": "500mg", "frequency": "As needed", "duration": "3 days"}
    ]
)

# View history
history = get_patient_prescriptions(patient_id)
```
