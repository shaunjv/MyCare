# MyCare – Weekly Progress Report

**Team Member:** Kedar
**Project:** MyCare
**Reporting Period:** [Add reporting dates]

## 1. Work Completed

### Dataset Preparation
- Prepared a patient dataset containing 20 records.
- Prepared a prescription dataset containing 20 records.

### Data Validation
- Developed a Python validation script (`validate_data.py`).
- Checked required fields, missing values, duplicate patient codes, date formats, age values, and patient references.
- Successfully passed all validation checks.
- Saved results in `validation_results.txt`.

### Database Testing
- Created an isolated SQLite test database.
- Tested patient record insertion and retrieval.
- Tested prescription insertion and patient linkage.
- Tested medicine insertion and retrieval.
- Developed `test_db_functions.py` to test the actual functions in `db.py`.
- Successfully tested all six functions:
  1. `add_patient()`
  2. `get_patient()`
  3. `search_patients()`
  4. `list_all_patients()`
  5. `add_prescription()`
  6. `get_patient_prescriptions()`
- All six function tests passed.
- Saved database testing evidence in text files.

### Documentation and Content
- Created `DATASET_DOCUMENTATION.md`.
- Prepared `MYCARE_FEATURE_CONTENT.md` describing the database structure and project features.
- Updated this weekly progress report.

## 2. Testing Results

| Test Item | Result |
|---|---|
| Patient records validated | 20 |
| Prescription records validated | 20 |
| CSV validation | Passed |
| Patient insertion and retrieval | Passed |
| Patient search | Passed |
| Patient listing | Passed |
| Prescription insertion | Passed |
| Prescription retrieval | Passed |
| Medicine insertion and retrieval | Passed |
| Six Python database functions | Passed |

## 3. Evidence and Deliverables

Files maintained in the project's `sample_data` folder:

- `sample_patients.csv`
- `prescription_test_data.csv`
- `validate_data.py`
- `validation_results.txt`
- `test_database.py`
- `database_test_results.txt`
- `mycare_test.db`
- `test_db_functions.py`
- `db_functions_test_results.txt`
- `DATASET_DOCUMENTATION.md`

Additional project documentation:

- `MYCARE_FEATURE_CONTENT.md`
- `WEEKLY_PROGRESS_REPORT.md`

## 4. Current Status

Sample dataset preparation, CSV validation, isolated database testing, testing of six Python database helper functions, feature content preparation, and documentation have been completed.

## 5. Next Steps

- Perform integration testing as other project modules become available.
- Coordinate with the team to test the complete application workflow.
- Continue maintaining weekly progress and testing evidence.