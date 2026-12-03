-- ============================================================
-- MyCare Project - Patient Records Database
-- Simple and clean SQLite schema
-- ============================================================

-- 1. Patients table
CREATE TABLE IF NOT EXISTS patients (
    patient_id      INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name       TEXT NOT NULL,
    patient_code    TEXT UNIQUE,               -- optional hospital/patient ID
    date_of_birth   TEXT,                      -- store as YYYY-MM-DD
    age             INTEGER,
    sex             TEXT,                      -- Male / Female / Other
    phone           TEXT,
    address         TEXT,
    notes           TEXT,
    created_at      TEXT DEFAULT (datetime('now')),
    updated_at      TEXT DEFAULT (datetime('now'))
);

-- 2. Prescriptions table
CREATE TABLE IF NOT EXISTS prescriptions (
    prescription_id INTEGER PRIMARY KEY AUTOINCREMENT,
    patient_id      INTEGER NOT NULL,
    prescription_date TEXT,                    -- YYYY-MM-DD
    prescriber      TEXT,
    specialty       TEXT,
    facility        TEXT,
    advice          TEXT,
    follow_up       TEXT,
    source          TEXT,                      -- e.g. 'ocr', 'manual'
    reviewed_at     TEXT,
    created_at      TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (patient_id) REFERENCES patients(patient_id) ON DELETE CASCADE
);

-- 3. Medicines inside a prescription
CREATE TABLE IF NOT EXISTS prescription_medicines (
    medicine_id     INTEGER PRIMARY KEY AUTOINCREMENT,
    prescription_id INTEGER NOT NULL,
    position        INTEGER NOT NULL,          -- order of the medicine (1, 2, 3...)
    name            TEXT NOT NULL,
    dosage          TEXT,
    strength        TEXT,
    frequency       TEXT,
    duration        TEXT,
    quantity        TEXT,
    food_timing     TEXT,                      -- before/after food
    instructions    TEXT,
    FOREIGN KEY (prescription_id) REFERENCES prescriptions(prescription_id) ON DELETE CASCADE
);

-- Helpful indexes
CREATE INDEX IF NOT EXISTS idx_patients_name ON patients(full_name);
CREATE INDEX IF NOT EXISTS idx_prescriptions_patient ON prescriptions(patient_id);
CREATE INDEX IF NOT EXISTS idx_medicines_prescription ON prescription_medicines(prescription_id);
