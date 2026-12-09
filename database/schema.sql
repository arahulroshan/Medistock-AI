-- MediStock AI Database Schema (SQLite / PostgreSQL Compatible)

CREATE TABLE IF NOT EXISTS facilities (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  facility_code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  region TEXT NOT NULL,
  facility_type TEXT NOT NULL,
  bed_capacity INTEGER NOT NULL DEFAULT 150,
  cold_chain_enabled INTEGER NOT NULL DEFAULT 1,
  latitude REAL NOT NULL DEFAULT 0,
  longitude REAL NOT NULL DEFAULT 0,
  contact_email TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS facility_routes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  from_facility_id INTEGER NOT NULL REFERENCES facilities(id) ON DELETE CASCADE,
  to_facility_id INTEGER NOT NULL REFERENCES facilities(id) ON DELETE CASCADE,
  distance_km REAL NOT NULL,
  transit_hours REAL NOT NULL,
  cold_chain_supported INTEGER NOT NULL DEFAULT 1,
  max_units_per_dispatch INTEGER NOT NULL DEFAULT 250,
  UNIQUE(from_facility_id, to_facility_id)
);

CREATE TABLE IF NOT EXISTS medicines (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  medicine_code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  unit TEXT NOT NULL,
  unit_cost REAL NOT NULL DEFAULT 10.0,
  requires_cold_chain INTEGER NOT NULL DEFAULT 0,
  supplier TEXT NOT NULL,
  lead_time_days INTEGER NOT NULL DEFAULT 5,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS inventory_batches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  medicine_id INTEGER NOT NULL REFERENCES medicines(id) ON DELETE CASCADE,
  facility_id INTEGER NOT NULL REFERENCES facilities(id) ON DELETE CASCADE,
  batch_number TEXT NOT NULL,
  available_quantity INTEGER NOT NULL DEFAULT 0,
  min_safety_stock INTEGER NOT NULL DEFAULT 25,
  daily_avg_consumption REAL NOT NULL DEFAULT 5.0,
  expiry_date TEXT NOT NULL,
  supplier TEXT NOT NULL,
  lead_time_days INTEGER NOT NULL DEFAULT 5,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(medicine_id, facility_id, batch_number)
);

CREATE TABLE IF NOT EXISTS consumption_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  medicine_id INTEGER NOT NULL REFERENCES medicines(id) ON DELETE CASCADE,
  facility_id INTEGER NOT NULL REFERENCES facilities(id) ON DELETE CASCADE,
  record_date TEXT NOT NULL,
  units_consumed INTEGER NOT NULL,
  UNIQUE(medicine_id, facility_id, record_date)
);

CREATE TABLE IF NOT EXISTS redistribution_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  request_code TEXT UNIQUE NOT NULL,
  medicine_id INTEGER NOT NULL REFERENCES medicines(id) ON DELETE CASCADE,
  from_facility_id INTEGER NOT NULL REFERENCES facilities(id) ON DELETE CASCADE,
  to_facility_id INTEGER NOT NULL REFERENCES facilities(id) ON DELETE CASCADE,
  batch_number TEXT NOT NULL,
  quantity INTEGER NOT NULL,
  transit_hours REAL NOT NULL,
  rationale TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending', -- pending | approved | in_transit | completed | rejected
  requested_by TEXT NOT NULL,
  reviewed_by TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  reviewed_at TEXT
);

CREATE TABLE IF NOT EXISTS purchase_orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  po_number TEXT UNIQUE NOT NULL,
  medicine_id INTEGER NOT NULL REFERENCES medicines(id) ON DELETE CASCADE,
  facility_id INTEGER NOT NULL REFERENCES facilities(id) ON DELETE CASCADE,
  quantity INTEGER NOT NULL,
  unit_cost REAL NOT NULL,
  total_cost REAL NOT NULL,
  supplier TEXT NOT NULL,
  expected_delivery_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending', -- pending | ordered | delivered | cancelled
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  full_name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'Inventory Officer', -- Administrator | Hospital Manager | Inventory Officer
  facility_id INTEGER REFERENCES facilities(id) ON DELETE SET NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS activity_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_email TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action_type TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  summary TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'info', -- info | warning | critical | success
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_batches_facility_med ON inventory_batches(facility_id, medicine_id);
CREATE INDEX IF NOT EXISTS idx_batches_expiry ON inventory_batches(expiry_date);
CREATE INDEX IF NOT EXISTS idx_consumption_med_fac_date ON consumption_history(medicine_id, facility_id, record_date);
