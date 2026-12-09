import Database from 'better-sqlite3';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

const DB_PATH = path.resolve(process.cwd(), 'medistock.db');
const SCHEMA_PATH = path.resolve(process.cwd(), 'database', 'schema.sql');

export const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, originalHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

function addDaysISO(baseDate: Date, offsetDays: number): string {
  const d = new Date(baseDate.getTime());
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

// Deterministic pseudo-random generator for reproducible realistic clinical simulation
function createRng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function initDatabase(): void {
  const schemaSql = fs.readFileSync(SCHEMA_PATH, 'utf-8');
  db.exec(schemaSql);

  const facilityCountRow = db.prepare('SELECT COUNT(*) as count FROM facilities').get() as { count: number };
  if (facilityCountRow.count > 0) {
    return;
  }

  const today = new Date();
  const rng = createRng(20261209);

  const facilities = [
    {
      code: 'FAC-01',
      name: 'Metro General Medical Center',
      region: 'Central Metro District',
      type: 'Tertiary Trauma & ICU Hub',
      beds: 640,
      cold: 1,
      lat: 37.7749,
      lng: -122.4194,
      email: 'supply@metrogeneral.med',
    },
    {
      code: 'FAC-02',
      name: 'Riverside Regional Hospital',
      region: 'East River Logistics Corridor',
      type: 'Regional Distribution & Acute Care',
      beds: 480,
      cold: 1,
      lat: 37.8044,
      lng: -122.2712,
      email: 'pharmacy@riversideregional.med',
    },
    {
      code: 'FAC-03',
      name: 'Northcrest Specialty Clinic',
      region: 'North Bay Medical Zone',
      type: 'Oncology & Cardiac Care Center',
      beds: 220,
      cold: 1,
      lat: 37.9735,
      lng: -122.5311,
      email: 'inventory@northcrest.med',
    },
    {
      code: 'FAC-04',
      name: 'Highland Community Hospital',
      region: 'Highland Valley',
      type: 'Community General Hospital',
      beds: 160,
      cold: 0,
      lat: 37.5485,
      lng: -121.9886,
      email: 'dispensary@highlandcomm.med',
    },
    {
      code: 'FAC-05',
      name: 'Eastbay Trauma & Surgical Institute',
      region: 'Bayfront Emergency Sector',
      type: 'Surgical & Emergency Care',
      beds: 390,
      cold: 1,
      lat: 37.6688,
      lng: -122.0808,
      email: 'logistics@eastbaytrauma.med',
    },
  ];

  const insertFacility = db.prepare(`
    INSERT INTO facilities (facility_code, name, region, facility_type, bed_capacity, cold_chain_enabled, latitude, longitude, contact_email)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const facilityIds: number[] = [];
  for (const f of facilities) {
    const info = insertFacility.run(f.code, f.name, f.region, f.type, f.beds, f.cold, f.lat, f.lng, f.email);
    facilityIds.push(Number(info.lastInsertRowid));
  }

  // Simulated transport matrix across all 5 facilities
  const insertRoute = db.prepare(`
    INSERT INTO facility_routes (from_facility_id, to_facility_id, distance_km, transit_hours, cold_chain_supported, max_units_per_dispatch)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const routePairs: Array<[number, number, number, number, number, number]> = [
    [0, 1, 22, 1.2, 1, 400],
    [0, 2, 31, 1.8, 1, 300],
    [0, 3, 58, 3.2, 0, 200],
    [0, 4, 36, 1.9, 1, 350],
    [1, 2, 34, 1.7, 1, 320],
    [1, 3, 42, 2.4, 0, 240],
    [1, 4, 24, 1.3, 1, 400],
    [2, 3, 74, 3.8, 0, 180],
    [2, 4, 51, 2.7, 1, 260],
    [3, 4, 29, 1.6, 0, 220],
  ];
  for (const [i, j, dist, hrs, cold, maxUnits] of routePairs) {
    insertRoute.run(facilityIds[i], facilityIds[j], dist, hrs, cold, maxUnits);
    insertRoute.run(facilityIds[j], facilityIds[i], dist, hrs, cold, maxUnits);
  }

  // 32 Essential Healthcare Medicines
  const medicines = [
    { code: 'MED-101', name: 'Amoxicillin-Clavulanate 1.2g IV', cat: 'Antibiotics', unit: 'Vials', cost: 14.5, cold: 0, sup: 'BioCare Pharma', lead: 5 },
    { code: 'MED-102', name: 'Vancomycin HCl 1g IV', cat: 'Antibiotics', unit: 'Vials', cost: 28.0, cold: 0, sup: 'MedCore Labs', lead: 6 },
    { code: 'MED-103', name: 'Meropenem 1g Injection', cat: 'Antibiotics', unit: 'Vials', cost: 34.2, cold: 0, sup: 'NovaMed Supply', lead: 7 },
    { code: 'MED-104', name: 'Epinephrine 1mg/mL Emergency', cat: 'Emergency & ICU', unit: 'Ampoules', cost: 19.8, cold: 0, sup: 'Apex Critical Care', lead: 4 },
    { code: 'MED-105', name: 'Norepinephrine Bitartrate 4mg', cat: 'Emergency & ICU', unit: 'Vials', cost: 42.0, cold: 0, sup: 'Apex Critical Care', lead: 5 },
    { code: 'MED-106', name: 'Propofol 10mg/mL Emulsion', cat: 'Emergency & ICU', unit: 'Vials', cost: 24.5, cold: 0, sup: 'VitaPulse Pharma', lead: 4 },
    { code: 'MED-107', name: 'Insulin Glargine 100U/mL', cat: 'Endocrinology', unit: 'Pens', cost: 46.0, cold: 1, sup: 'EndoLife Biologics', lead: 6 },
    { code: 'MED-108', name: 'Insulin Lispro Rapid 100U/mL', cat: 'Endocrinology', unit: 'Vials', cost: 39.5, cold: 1, sup: 'EndoLife Biologics', lead: 6 },
    { code: 'MED-109', name: 'Heparin Sodium 5000U/mL', cat: 'Cardiovascular', unit: 'Vials', cost: 16.4, cold: 0, sup: 'CardioShield Corp', lead: 5 },
    { code: 'MED-110', name: 'Enoxaparin Sodium 40mg/0.4mL', cat: 'Cardiovascular', unit: 'Syringes', cost: 22.9, cold: 0, sup: 'CardioShield Corp', lead: 5 },
    { code: 'MED-111', name: 'Atorvastatin Calcium 40mg', cat: 'Cardiovascular', unit: 'Blisters', cost: 6.2, cold: 0, sup: 'MedCore Labs', lead: 4 },
    { code: 'MED-112', name: 'Amiodarone HCl 150mg/3mL', cat: 'Cardiovascular', unit: 'Ampoules', cost: 27.0, cold: 0, sup: 'CardioShield Corp', lead: 6 },
    { code: 'MED-113', name: 'Ceftriaxone Sodium 1g IV', cat: 'Antibiotics', unit: 'Vials', cost: 11.8, cold: 0, sup: 'BioCare Pharma', lead: 4 },
    { code: 'MED-114', name: 'Piperacillin-Tazobactam 4.5g', cat: 'Antibiotics', unit: 'Vials', cost: 31.0, cold: 0, sup: 'NovaMed Supply', lead: 6 },
    { code: 'MED-115', name: 'Paracetamol 1g IV Infusion', cat: 'Analgesics', unit: 'Bottles', cost: 8.5, cold: 0, sup: 'VitaPulse Pharma', lead: 3 },
    { code: 'MED-116', name: 'Morphine Sulfate 10mg/mL', cat: 'Analgesics', unit: 'Ampoules', cost: 18.2, cold: 0, sup: 'Apex Critical Care', lead: 7 },
    { code: 'MED-117', name: 'Fentanyl Citrate 100mcg/2mL', cat: 'Analgesics', unit: 'Ampoules', cost: 21.4, cold: 0, sup: 'Apex Critical Care', lead: 7 },
    { code: 'MED-118', name: 'Albuterol Sulfate Nebulizer', cat: 'Respiratory', unit: 'Vials', cost: 9.4, cold: 0, sup: 'AeroMed Therapeutics', lead: 4 },
    { code: 'MED-119', name: 'Budesonide 0.5mg/2mL Respules', cat: 'Respiratory', unit: 'Ampoules', cost: 13.7, cold: 0, sup: 'AeroMed Therapeutics', lead: 5 },
    { code: 'MED-120', name: 'Methylprednisolone 125mg', cat: 'Respiratory', unit: 'Vials', cost: 17.5, cold: 0, sup: 'MedCore Labs', lead: 5 },
    { code: 'MED-121', name: 'Influenza Quadrivalent Vaccine', cat: 'Vaccines & Biologics', unit: 'Syringes', cost: 29.0, cold: 1, sup: 'ImmunoVax Global', lead: 8 },
    { code: 'MED-122', name: 'Hepatitis B Recombinant 20mcg', cat: 'Vaccines & Biologics', unit: 'Vials', cost: 32.5, cold: 1, sup: 'ImmunoVax Global', lead: 9 },
    { code: 'MED-123', name: 'Tetanus Toxoid Adsorbed 0.5mL', cat: 'Vaccines & Biologics', unit: 'Syringes', cost: 15.6, cold: 1, sup: 'ImmunoVax Global', lead: 6 },
    { code: 'MED-124', name: 'Bevacizumab 100mg/4mL', cat: 'Oncology & Infusion', unit: 'Vials', cost: 310.0, cold: 1, sup: 'OncoVanguard Bio', lead: 10 },
    { code: 'MED-125', name: 'Paclitaxel 100mg/16.7mL', cat: 'Oncology & Infusion', unit: 'Vials', cost: 185.0, cold: 0, sup: 'OncoVanguard Bio', lead: 9 },
    { code: 'MED-126', name: 'Ondansetron 4mg/2mL IV', cat: 'Oncology & Infusion', unit: 'Ampoules', cost: 7.9, cold: 0, sup: 'VitaPulse Pharma', lead: 4 },
    { code: 'MED-127', name: 'Normal Saline 0.9% 1000mL', cat: 'Emergency & ICU', unit: 'Bags', cost: 4.8, cold: 0, sup: 'FluidTech Medical', lead: 3 },
    { code: 'MED-128', name: 'Lactated Ringers 1000mL', cat: 'Emergency & ICU', unit: 'Bags', cost: 5.2, cold: 0, sup: 'FluidTech Medical', lead: 3 },
    { code: 'MED-129', name: 'Furosemide 20mg/2mL IV', cat: 'Cardiovascular', unit: 'Ampoules', cost: 6.8, cold: 0, sup: 'CardioShield Corp', lead: 4 },
    { code: 'MED-130', name: 'Metformin HCl 500mg ER', cat: 'Endocrinology', unit: 'Tablets', cost: 3.4, cold: 0, sup: 'MedCore Labs', lead: 4 },
    { code: 'MED-131', name: 'Azithromycin 500mg IV', cat: 'Antibiotics', unit: 'Vials', cost: 15.2, cold: 0, sup: 'BioCare Pharma', lead: 5 },
    { code: 'MED-132', name: 'Human Albumin 20% 100mL', cat: 'Emergency & ICU', unit: 'Bottles', cost: 74.0, cold: 1, sup: 'NovaMed Supply', lead: 7 },
  ];

  const insertMedicine = db.prepare(`
    INSERT INTO medicines (medicine_code, name, category, unit, unit_cost, requires_cold_chain, supplier, lead_time_days)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const medIds: number[] = [];
  for (const m of medicines) {
    const info = insertMedicine.run(m.code, m.name, m.cat, m.unit, m.cost, m.cold, m.sup, m.lead);
    medIds.push(Number(info.lastInsertRowid));
  }

  const insertBatch = db.prepare(`
    INSERT INTO inventory_batches (medicine_id, facility_id, batch_number, available_quantity, min_safety_stock, daily_avg_consumption, expiry_date, supplier, lead_time_days)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertHistory = db.prepare(`
    INSERT INTO consumption_history (medicine_id, facility_id, record_date, units_consumed)
    VALUES (?, ?, ?, ?)
  `);

  // Curated hero scenarios + realistic distribution across 5 facilities and 32 medicines
  type ScenarioKey = string; // `${medIndex}-${facIndex}`
  const curatedMap = new Map<
    ScenarioKey,
    { qty: number; safety: number; avg: number; expiryOffset: number; trend: number; extraBatch?: { qty: number; expiryOffset: number } }
  >([
    // Scenario 1: Amoxicillin-Clavulanate 1.2g IV — Metro General Critical (14 units, 8/day), Riverside Surplus (260 units), Northcrest Normal (65 units)
    ['0-0', { qty: 14, safety: 45, avg: 8.5, expiryOffset: 165, trend: 0.018 }],
    ['0-1', { qty: 260, safety: 50, avg: 6.2, expiryOffset: 240, trend: 0.004, extraBatch: { qty: 42, expiryOffset: 22 } }],
    ['0-2', { qty: 68, safety: 30, avg: 4.5, expiryOffset: 190, trend: 0.002 }],
    ['0-3', { qty: 34, safety: 25, avg: 3.1, expiryOffset: 150, trend: 0.001 }],
    ['0-4', { qty: 112, safety: 40, avg: 6.0, expiryOffset: 210, trend: 0.005 }],

    // Scenario 2: Epinephrine 1mg/mL — Metro General Critical (12 units, 5.8/day -> ~2 days!), Eastbay Surplus (195 units)
    ['3-0', { qty: 12, safety: 38, avg: 5.8, expiryOffset: 185, trend: 0.012 }],
    ['3-1', { qty: 84, safety: 35, avg: 4.8, expiryOffset: 210, trend: 0.003 }],
    ['3-4', { qty: 195, safety: 36, avg: 4.9, expiryOffset: 260, trend: -0.002 }],

    // Scenario 3: Insulin Glargine 100U/mL (Cold-chain!) — Northcrest Critical (16 units, 5.2/day), Riverside Surplus (175 units), Highland excluded from cold-chain transfer
    ['6-2', { qty: 16, safety: 32, avg: 5.2, expiryOffset: 140, trend: 0.01 }],
    ['6-1', { qty: 175, safety: 40, avg: 4.4, expiryOffset: 205, trend: 0.002 }],
    ['6-0', { qty: 76, safety: 48, avg: 6.1, expiryOffset: 54, trend: 0.003 }],

    // Scenario 4: Vancomycin HCl 1g IV — Eastbay Critical (19 units, 6.4/day), Metro Surplus (185 units)
    ['1-4', { qty: 19, safety: 40, avg: 6.4, expiryOffset: 190, trend: 0.014 }],
    ['1-0', { qty: 185, safety: 45, avg: 5.6, expiryOffset: 230, trend: 0.001 }],

    // Scenario 5: Norepinephrine Bitartrate — Highland Critical (8 units, 3.6/day), Riverside Surplus (120 units)
    ['4-3', { qty: 8, safety: 20, avg: 3.6, expiryOffset: 175, trend: 0.009 }],
    ['4-1', { qty: 124, safety: 28, avg: 3.4, expiryOffset: 250, trend: 0.002 }],

    // Scenario 6: Expiry buckets & Quarantine batch (Expired -12 days, <=30d, 31-60d, 61-90d)
    ['12-0', { qty: 24, safety: 30, avg: 4.2, expiryOffset: -12, trend: 0.001, extraBatch: { qty: 95, expiryOffset: 195 } }],
    ['14-1', { qty: 64, safety: 30, avg: 5.0, expiryOffset: 18, trend: 0.002 }],
    ['17-2', { qty: 52, safety: 24, avg: 3.8, expiryOffset: 27, trend: 0.003 }],
    ['20-0', { qty: 48, safety: 20, avg: 2.6, expiryOffset: 44, trend: 0.004 }],
    ['23-2', { qty: 14, safety: 8, avg: 1.4, expiryOffset: 52, trend: 0.002 }],
    ['24-2', { qty: 22, safety: 12, avg: 1.9, expiryOffset: 76, trend: 0.003 }],
    ['31-0', { qty: 28, safety: 18, avg: 3.1, expiryOffset: 82, trend: 0.006 }],
  ]);

  const seedTransaction = db.transaction(() => {
    for (let mIdx = 0; mIdx < medicines.length; mIdx++) {
      const med = medicines[mIdx];
      const medId = medIds[mIdx];

      for (let fIdx = 0; fIdx < facilities.length; fIdx++) {
        // Skip cold-chain medicines on Highland (non-cold-chain) unless non-cold
        if (med.cold === 1 && facilities[fIdx].cold === 0) {
          continue;
        }

        const key = `${mIdx}-${fIdx}`;
        const curated = curatedMap.get(key);

        // Not every facility carries every oncology/specialty drug, keep ~75% coverage for realism
        if (!curated && (mIdx >= 23 && mIdx <= 25) && fIdx === 3) {
          continue;
        }

        const facScale = facilities[fIdx].beds / 400;
        const baseAvg = curated
          ? curated.avg
          : Math.max(1.5, Number(((2.2 + (mIdx % 7) * 0.85) * facScale * (0.85 + rng() * 0.35)).toFixed(1)));
        const safety = curated ? curated.safety : Math.max(12, Math.round(baseAvg * (med.lead + 2.5)));

        // Mix of status profiles across non-curated items
        const roll = rng();
        let qty = curated?.qty ?? Math.round(baseAvg * (12 + roll * 22));
        if (!curated && roll < 0.09) {
          qty = Math.max(6, Math.round(baseAvg * (2.2 + rng() * 2.5)));
        } else if (!curated && roll > 0.84) {
          qty = Math.round(safety * (2.4 + rng() * 1.4));
        }

        let expiryOffset = curated?.expiryOffset ?? Math.round(95 + rng() * 260);
        if (!curated && rng() < 0.08) {
          expiryOffset = Math.round(16 + rng() * 68);
        }

        const batchCode = `B${26}${String(mIdx + 1).padStart(2, '0')}-${facilities[fIdx].code.slice(-2)}A`;
        insertBatch.run(
          medId,
          facilityIds[fIdx],
          batchCode,
          qty,
          safety,
          baseAvg,
          addDaysISO(today, expiryOffset),
          med.sup,
          med.lead
        );

        if (curated?.extraBatch) {
          const secondCode = `B${26}${String(mIdx + 1).padStart(2, '0')}-${facilities[fIdx].code.slice(-2)}B`;
          insertBatch.run(
            medId,
            facilityIds[fIdx],
            secondCode,
            curated.extraBatch.qty,
            safety,
            baseAvg,
            addDaysISO(today, curated.extraBatch.expiryOffset),
            med.sup,
            med.lead
          );
        }

        // Generate 270 days (9 months) of daily consumption history
        const trendSlope = curated?.trend ?? (rng() - 0.38) * 0.008;
        const weekdayWeights = [0.76, 1.12, 1.09, 1.06, 1.08, 1.04, 0.85]; // Sun..Sat

        for (let dayOffset = -269; dayOffset <= 0; dayOffset++) {
          const d = new Date(today.getTime());
          d.setUTCDate(d.getUTCDate() + dayOffset);
          const iso = d.toISOString().slice(0, 10);
          const dow = d.getUTCDay();
          const t = dayOffset + 269;
          const seasonal = weekdayWeights[dow];
          const trendFactor = Math.max(0.55, 1 + trendSlope * ((t - 135) / 30));
          const noise = 0.8 + rng() * 0.4;
          const consumed = Math.max(0, Math.round(baseAvg * seasonal * trendFactor * noise));
          insertHistory.run(medId, facilityIds[fIdx], iso, consumed);
        }
      }
    }

    // Seed initial Redistribution Requests (1 pending showcasing the demo scenario, 1 approved/in_transit)
    const insertRedist = db.prepare(`
      INSERT INTO redistribution_requests (request_code, medicine_id, from_facility_id, to_facility_id, batch_number, quantity, transit_hours, rationale, status, requested_by, reviewed_by, reviewed_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertRedist.run(
      'RED-2026-001',
      medIds[0], // Amoxicillin-Clavulanate 1.2g IV
      facilityIds[1], // Riverside Regional (Surplus 260)
      facilityIds[0], // Metro General (Critical 14)
      'B2601-02A',
      90,
      1.2,
      'Metro General Medical Center faces projected stockout in ~1.6 days (14 units remaining vs 8.5/day). Riverside Regional holds 260 valid units (240 days expiry) above its 50-unit safety threshold; transferring 90 units restores 12+ days runway while preserving 170 units at donor.',
      'pending',
      'officer@medistock.ai',
      null,
      null
    );

    insertRedist.run(
      'RED-2026-002',
      medIds[6], // Insulin Glargine 100U/mL
      facilityIds[1], // Riverside Regional
      facilityIds[2], // Northcrest Specialty
      'B2607-02A',
      60,
      1.7,
      'Cold-chain verified transfer from Riverside Regional (175 pens) to Northcrest Specialty Clinic (16 pens remaining, ~3.1 days stock).',
      'pending',
      'manager@medistock.ai',
      null,
      null
    );

    insertRedist.run(
      'RED-2026-003',
      medIds[1], // Vancomycin HCl 1g IV
      facilityIds[0], // Metro General
      facilityIds[4], // Eastbay Trauma
      'B2602-01A',
      65,
      1.9,
      'Approved emergency surgical antibiotic rebalance to Eastbay Trauma Institute.',
      'approved',
      'officer@medistock.ai',
      'admin@medistock.ai',
      new Date().toISOString()
    );

    // Seed initial Purchase Orders
    const insertPO = db.prepare(`
      INSERT INTO purchase_orders (po_number, medicine_id, facility_id, quantity, unit_cost, total_cost, supplier, expected_delivery_date, status, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertPO.run(
      'PO-2026-410',
      medIds[3], // Epinephrine
      facilityIds[0],
      180,
      19.8,
      3564.0,
      'Apex Critical Care',
      addDaysISO(today, 3),
      'ordered',
      'manager@medistock.ai'
    );

    insertPO.run(
      'PO-2026-411',
      medIds[23], // Bevacizumab
      facilityIds[2],
      25,
      310.0,
      7750.0,
      'OncoVanguard Bio',
      addDaysISO(today, 6),
      'pending',
      'admin@medistock.ai'
    );

    // Seed Role-Based Demo Users (password: MediStock@2026)
    const demoPasswordHash = hashPassword('MediStock@2026');
    const insertUser = db.prepare(`
      INSERT INTO users (full_name, email, password_hash, role, facility_id, is_active)
      VALUES (?, ?, ?, ?, ?, 1)
    `);

    insertUser.run('Dr. Elena Vance', 'admin@medistock.ai', demoPasswordHash, 'Administrator', null);
    insertUser.run('Marcus Thorne', 'manager@medistock.ai', demoPasswordHash, 'Hospital Manager', facilityIds[0]);
    insertUser.run('Priya Nair', 'officer@medistock.ai', demoPasswordHash, 'Inventory Officer', facilityIds[1]);

    // Seed initial activity timeline logs
    const insertLog = db.prepare(`
      INSERT INTO activity_logs (actor_email, actor_role, action_type, entity_type, summary, severity)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    insertLog.run('system@medistock.ai', 'Administrator', 'ML_FORECAST_SYNC', 'prediction', 'Trained seasonal Ridge demand models across 150+ facility-medicine consumption series (270-day window).', 'info');
    insertLog.run('system@medistock.ai', 'Administrator', 'STOCKOUT_ALERT', 'inventory', 'Critical stockout risk detected for Amoxicillin-Clavulanate 1.2g IV and Epinephrine 1mg/mL at Metro General Medical Center.', 'critical');
    insertLog.run('system@medistock.ai', 'Administrator', 'EXPIRY_QUARANTINE', 'batch', 'Quarantined expired batch B2613-01A (Ceftriaxone Sodium 1g IV) at Metro General; excluded from redistribution.', 'warning');
    insertLog.run('admin@medistock.ai', 'Administrator', 'REDISTRIBUTION_APPROVED', 'redistribution', 'Approved transfer RED-2026-003 (65 Vials Vancomycin HCl 1g IV) from Metro General to Eastbay Trauma.', 'success');
  });

  seedTransaction();
}
