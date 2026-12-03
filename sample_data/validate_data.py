
import csv
from pathlib import Path
from datetime import date

BASE_DIR = Path(__file__).parent

PATIENT_FILE = BASE_DIR / "sample_patients.csv"
PRESCRIPTION_FILE = BASE_DIR / "prescription_test_data.csv"


def read_csv(filename):
    with open(filename, "r", newline="", encoding="utf-8-sig") as file:
        return list(csv.DictReader(file))


def validate_patients(patients):
    errors = []
    patient_codes = set()

    required_fields = [
        "patient_code",
        "full_name",
        "date_of_birth",
        "age",
        "sex"
    ]

    for row_number, patient in enumerate(patients, start=2):
        for field in required_fields:
            if not patient.get(field, "").strip():
                errors.append(f"Patient row {row_number}: Missing {field}")

        code = patient.get("patient_code", "").strip()

        if code in patient_codes:
            errors.append(f"Duplicate patient code: {code}")

        patient_codes.add(code)

        try:
            dob = date.fromisoformat(patient["date_of_birth"])
            if dob > date.today():
                errors.append(f"Future date of birth: {code}")
        except (ValueError, KeyError):
            errors.append(f"Invalid date of birth: {code}")

        try:
            age = int(patient["age"])
            if age < 0 or age > 120:
                errors.append(f"Invalid age: {code}")
        except (ValueError, KeyError):
            errors.append(f"Invalid age: {code}")

    return errors, patient_codes


def validate_prescriptions(prescriptions, patient_codes):
    errors = []

    required_fields = [
        "patient_code",
        "prescription_date",
        "prescriber",
        "medicine_name",
        "dosage"
    ]

    for row_number, prescription in enumerate(prescriptions, start=2):
        for field in required_fields:
            if not prescription.get(field, "").strip():
                errors.append(
                    f"Prescription row {row_number}: Missing {field}"
                )

        code = prescription.get("patient_code", "").strip()

        if code not in patient_codes:
            errors.append(
                f"Prescription row {row_number}: Unknown patient {code}"
            )

        try:
            date.fromisoformat(prescription["prescription_date"])
        except (ValueError, KeyError):
            errors.append(
                f"Prescription row {row_number}: Invalid prescription date"
            )

    return errors


def main():
    patients = read_csv(PATIENT_FILE)
    prescriptions = read_csv(PRESCRIPTION_FILE)

    patient_errors, patient_codes = validate_patients(patients)
    prescription_errors = validate_prescriptions(
        prescriptions, patient_codes
    )

    all_errors = patient_errors + prescription_errors

    print("\n========== MYCARE DATA VALIDATION ==========")
    print(f"Patients checked: {len(patients)}")
    print(f"Prescriptions checked: {len(prescriptions)}")

    if all_errors:
        print("\nISSUES FOUND:")
        for error in all_errors:
            print("-", error)
    else:
        print("\nAll validation checks passed!")

    print("\n============================================")


if __name__ == "__main__":
    main()
