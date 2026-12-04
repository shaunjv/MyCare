# MyCare – Feature Content

## 1. About MyCare

MyCare is a patient records and prescription management system designed to organize patient information and maintain prescription history in a structured digital format.

## 2. Patient Record Management

The system's patient database is designed to store:
- Patient name and unique patient code
- Date of birth and age
- Sex
- Contact number
- Address
- Additional notes

Patient records can be organized and retrieved using database operations.

## 3. Prescription Management

MyCare supports structured prescription records containing:
- Prescription date
- Prescribing doctor
- Medical specialty
- Healthcare facility
- Medical advice
- Follow-up information

## 4. Medicine Information

Each prescription can contain multiple medicine entries, including:
- Medicine name
- Dosage and strength
- Frequency
- Duration
- Quantity
- Food timing
- Additional instructions

## 5. Prescription History

Prescription records are linked to their respective patient records. This database structure supports retrieving a patient's prescription history.

## 6. OCR Integration

The database includes fields for prescription source and review information. These can support future integration with Optical Character Recognition (OCR), allowing extracted prescription information to be reviewed before being stored.

OCR integration should be considered a separate module until the complete connection is implemented and tested.

## 7. Data Organization

MyCare uses an SQLite database with three primary tables:
1. Patients
2. Prescriptions
3. Prescription Medicines

Foreign-key relationships connect prescriptions to patients and medicines to prescriptions.

## 8. Project Objective

The objective of MyCare is to provide an organized foundation for managing patient records and prescription information while supporting future improvements and module integration.