# MyCare – Dataset Documentation

## 1. Overview
This folder contains structured patient and prescription datasets prepared for the MyCare project. These datasets support development, data validation, and testing.

## 2. Patient Dataset
**File:** `sample_patients.csv`

Contains 20 patient records.

Fields:
- `patient_code` – Unique patient identifier
- `full_name` – Patient name
- `date_of_birth` – Date of birth
- `age` – Patient age
- `sex` – Patient sex
- `phone` – Test contact number
- `address` – Patient location
- `notes` – Additional information

## 3. Prescription Dataset
**File:** `prescription_test_data.csv`

Contains 20 prescription records.

Fields:
- `patient_code` – Linked patient identifier
- `prescription_date` – Date of prescription
- `prescriber` – Prescribing doctor
- `specialty` – Medical specialty
- `facility` – Healthcare facility
- `medicine_name` – Medicine identifier
- `dosage` – Prescribed dosage
- `strength` – Medicine strength
- `frequency` – Frequency of use
- `duration` – Prescription duration
- `quantity` – Total quantity
- `food_timing` – Food-related instructions
- `instructions` – Additional instructions

## 4. Validation
The datasets were checked using `validate_data.py`.

Validation checks include:
- Required field completeness
- Duplicate patient identifiers
- Date format validity
- Age validity
- Prescription-to-patient references

**Result:** All validation checks passed.

- Patients checked: 20
- Prescriptions checked: 20

## 5. Testing Evidence
The validation output is saved in `validation_results.txt`.

## 6. Data Safety
The datasets contain test records prepared for project development and testing. They should not be treated as real patient medical records.

## 7. Contribution
Prepared and validated the patient and prescription datasets, developed the validation script, recorded test results, and documented the dataset structure.