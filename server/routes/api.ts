import crypto from 'crypto';
import express, { Request, Response, NextFunction } from 'express';
import { GoogleGenAI, Type } from '@google/genai';
import { db, hashPassword, verifyPassword } from '../db.ts';
import { computeAllPredictions, getMedicineSeriesDetail } from '../ml/forecasting.ts';
import {
  computeExpiryIntelligence,
  computeProcurementRecommendations,
  computeRedistributionProposals,
} from '../ml/intelligence.ts';

export const apiRouter = express.Router();

const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

export type UserRole = 'Administrator' | 'Hospital Manager' | 'Inventory Officer';

export interface AuthUser {
  id: number;
  fullName: string;
  email: string;
  role: UserRole;
  facilityId: number | null;
  facilityName: string | null;
}

interface AuthedRequest extends Request {
  user?: AuthUser;
}

function signToken(userId: number): string {
  const payload = Buffer.from(
    JSON.stringify({ uid: userId, exp: Date.now() + 1000 * 60 * 60 * 12 })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token: string): number | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as {
      uid: number;
      exp: number;
    };
    if (!parsed.uid || Date.now() > parsed.exp) return null;
    return parsed.uid;
  } catch {
    return null;
  }
}

function logActivity(
  actorEmail: string,
  actorRole: string,
  actionType: string,
  entityType: string,
  summary: string,
  severity: 'info' | 'warning' | 'critical' | 'success' = 'info'
) {
  db.prepare(`
    INSERT INTO activity_logs (actor_email, actor_role, action_type, entity_type, summary, severity)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(actorEmail, actorRole, actionType, entityType, summary, severity);
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  const uid = verifyToken(token);
  if (!uid) {
    res.status(401).json({ error: 'Invalid or expired session token.' });
    return;
  }

  const row = db
    .prepare(`
      SELECT u.id, u.full_name, u.email, u.role, u.facility_id, u.is_active, f.name AS facility_name
      FROM users u
      LEFT JOIN facilities f ON f.id = u.facility_id
      WHERE u.id = ?
    `)
    .get(uid) as
    | {
        id: number;
        full_name: string;
        email: string;
        role: UserRole;
        facility_id: number | null;
        is_active: number;
        facility_name: string | null;
      }
    | undefined;

  if (!row || row.is_active !== 1) {
    res.status(401).json({ error: 'User account is inactive or not found.' });
    return;
  }

  req.user = {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    role: row.role,
    facilityId: row.facility_id,
    facilityName: row.facility_name,
  };
  next();
}

function requireRole(...allowed: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.user || !allowed.includes(req.user.role)) {
      res.status(403).json({
        error: `Access restricted. Required role: ${allowed.join(' or ')}.`,
      });
      return;
    }
    next();
  };
}

// Health check
apiRouter.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'MediStock AI' });
});

// ================= AUTHENTICATION =================
apiRouter.post('/auth/login', (req, res) => {
  const { email, password } = req.body as { email?: string; password?: string };
  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const user = db
    .prepare(`
      SELECT u.id, u.full_name, u.email, u.password_hash, u.role, u.facility_id, u.is_active, f.name AS facility_name
      FROM users u
      LEFT JOIN facilities f ON f.id = u.facility_id
      WHERE LOWER(u.email) = LOWER(?)
    `)
    .get(email.trim()) as
    | {
        id: number;
        full_name: string;
        email: string;
        password_hash: string;
        role: UserRole;
        facility_id: number | null;
        is_active: number;
        facility_name: string | null;
      }
    | undefined;

  if (!user || !verifyPassword(password, user.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }
  if (user.is_active !== 1) {
    res.status(403).json({ error: 'Account is deactivated. Contact an Administrator.' });
    return;
  }

  const token = signToken(user.id);
  logActivity(user.email, user.role, 'USER_LOGIN', 'auth', `${user.full_name} signed into command center.`, 'info');

  res.json({
    token,
    user: {
      id: user.id,
      fullName: user.full_name,
      email: user.email,
      role: user.role,
      facilityId: user.facility_id,
      facilityName: user.facility_name,
    },
  });
});

apiRouter.post('/auth/register', (req, res) => {
  const { fullName, email, password, role, facilityId } = req.body as {
    fullName?: string;
    email?: string;
    password?: string;
    role?: string;
    facilityId?: number | null;
  };

  if (!fullName || fullName.trim().length < 2) {
    res.status(400).json({ error: 'Full name must be at least 2 characters.' });
    return;
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Valid email address is required.' });
    return;
  }
  if (!password || password.length < 8) {
    res.status(400).json({ error: 'Password must be at least 8 characters.' });
    return;
  }

  // Self-registration is restricted to Hospital Manager or Inventory Officer (Administrator must be assigned by existing Admin)
  const assignedRole: UserRole =
    role === 'Hospital Manager' ? 'Hospital Manager' : 'Inventory Officer';

  const existing = db
    .prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?)')
    .get(email.trim());
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const passwordHash = hashPassword(password);
  const info = db
    .prepare(`
      INSERT INTO users (full_name, email, password_hash, role, facility_id, is_active)
      VALUES (?, ?, ?, ?, ?, 1)
    `)
    .run(fullName.trim(), email.trim().toLowerCase(), passwordHash, assignedRole, facilityId || null);

  const userId = Number(info.lastInsertRowid);
  const created = db
    .prepare(`
      SELECT u.id, u.full_name, u.email, u.role, u.facility_id, f.name AS facility_name
      FROM users u
      LEFT JOIN facilities f ON f.id = u.facility_id
      WHERE u.id = ?
    `)
    .get(userId) as {
    id: number;
    full_name: string;
    email: string;
    role: UserRole;
    facility_id: number | null;
    facility_name: string | null;
  };

  const token = signToken(userId);
  logActivity(created.email, created.role, 'USER_REGISTERED', 'auth', `New ${created.role} account registered: ${created.full_name}.`, 'success');

  res.status(201).json({
    token,
    user: {
      id: created.id,
      fullName: created.full_name,
      email: created.email,
      role: created.role,
      facilityId: created.facility_id,
      facilityName: created.facility_name,
    },
  });
});

apiRouter.get('/auth/me', requireAuth, (req: AuthedRequest, res) => {
  res.json({ user: req.user });
});

// ================= DASHBOARD =================
apiRouter.get('/dashboard', requireAuth, (req: AuthedRequest, res) => {
  const facilityIdParam = req.query.facilityId ? Number(req.query.facilityId) : undefined;
  const predictions = computeAllPredictions(facilityIdParam);
  const expiryItems = computeExpiryIntelligence(facilityIdParam);
  const proposals = computeRedistributionProposals();

  const totalFacilitiesRow = db.prepare('SELECT COUNT(*) as c FROM facilities').get() as { c: number };
  const totalMedicinesRow = db.prepare('SELECT COUNT(*) as c FROM medicines').get() as { c: number };
  const pendingRedistRow = db
    .prepare("SELECT COUNT(*) as c FROM redistribution_requests WHERE status = 'pending'")
    .get() as { c: number };

  const criticalCount = predictions.filter((p) => p.riskCategory === 'CRITICAL').length;
  const warningCount = predictions.filter((p) => p.riskCategory === 'WARNING').length;
  const nearExpiryCount = expiryItems.filter(
    (e) => e.bucket === 'WITHIN_30' || e.bucket === 'WITHIN_60' || e.bucket === 'EXPIRED'
  ).length;
  const surplusUnits = predictions
    .filter((p) => p.riskCategory === 'SURPLUS')
    .reduce((acc, p) => acc + Math.max(0, p.usableStock - p.minSafetyStock), 0);

  // 30-day aggregate demand trend + 14-day projection
  const histAgg = db
    .prepare(`
      SELECT record_date, SUM(units_consumed) AS total_units
      FROM consumption_history
      ${facilityIdParam ? 'WHERE facility_id = ?' : ''}
      GROUP BY record_date
      ORDER BY record_date DESC
      LIMIT 30
    `)
    .all(...(facilityIdParam ? [facilityIdParam] : [])) as Array<{ record_date: string; total_units: number }>;

  const demandTrend = histAgg.reverse();
  const totalDailyMl = predictions.reduce((acc, p) => acc + p.mlPredictedDailyDemand, 0);
  const demandProjection: Array<{ date: string; predictedUnits: number }> = [];
  if (demandTrend.length > 0) {
    const lastDate = new Date(`${demandTrend[demandTrend.length - 1].record_date}T00:00:00Z`);
    const weekdayWeights = [0.76, 1.12, 1.09, 1.06, 1.08, 1.04, 0.85];
    for (let i = 1; i <= 14; i++) {
      const dt = new Date(lastDate.getTime());
      dt.setUTCDate(dt.getUTCDate() + i);
      const w = weekdayWeights[dt.getUTCDay()];
      demandProjection.push({
        date: dt.toISOString().slice(0, 10),
        predictedUnits: Math.round(totalDailyMl * w),
      });
    }
  }

  // Expiry breakdown counts
  const expiryBuckets = {
    expired: expiryItems.filter((e) => e.bucket === 'EXPIRED').length,
    within30: expiryItems.filter((e) => e.bucket === 'WITHIN_30').length,
    within60: expiryItems.filter((e) => e.bucket === 'WITHIN_60').length,
    within90: expiryItems.filter((e) => e.bucket === 'WITHIN_90').length,
    healthy: expiryItems.filter((e) => e.bucket === 'HEALTHY').length,
  };

  // Facility-wise inventory comparison
  const facilityStats = db
    .prepare(`
      SELECT
        f.id,
        f.facility_code,
        f.name,
        COALESCE(SUM(b.available_quantity), 0) AS total_units,
        COALESCE(SUM(b.min_safety_stock), 0) AS total_safety,
        COUNT(b.id) AS batch_count
      FROM facilities f
      LEFT JOIN inventory_batches b ON b.facility_id = f.id
      GROUP BY f.id
      ORDER BY f.id ASC
    `)
    .all() as Array<{
    id: number;
    facility_code: string;
    name: string;
    total_units: number;
    total_safety: number;
    batch_count: number;
  }>;

  const recentActivities = db
    .prepare('SELECT * FROM activity_logs ORDER BY id DESC LIMIT 12')
    .all();

  res.json({
    kpis: {
      totalFacilities: totalFacilitiesRow.c,
      totalMedicines: totalMedicinesRow.c,
      criticalStockouts: criticalCount,
      warningStockouts: warningCount,
      medicinesNearExpiry: nearExpiryCount,
      surplusUnits,
      pendingRedistributions: pendingRedistRow.c,
      autoMatchedProposals: proposals.length,
    },
    charts: {
      demandTrend,
      demandProjection,
      topStockoutRisks: predictions.slice(0, 8).map((p) => ({
        label: `${p.medicineName.split(' ')[0]} (${p.facilityCode})`,
        mlDaysRemaining: p.mlDaysRemaining,
        ruleDaysRemaining: p.ruleDaysRemaining,
        shortageProbabilityPct: p.mlShortageProbabilityPct,
        riskCategory: p.riskCategory,
      })),
      expiryBuckets,
      facilityComparison: facilityStats.map((fs) => ({
        facilityId: fs.id,
        facilityCode: fs.facility_code,
        name: fs.name,
        totalUnits: fs.total_units,
        totalSafety: fs.total_safety,
        batchCount: fs.batch_count,
        criticalCount: predictions.filter((p) => p.facilityId === fs.id && p.riskCategory === 'CRITICAL').length,
      })),
    },
    recentActivities,
  });
});

// ================= INVENTORY CRUD =================
apiRouter.get('/inventory', requireAuth, (req: AuthedRequest, res) => {
  const facilityId = req.query.facilityId ? Number(req.query.facilityId) : null;
  const category = req.query.category ? String(req.query.category) : null;
  const search = req.query.search ? String(req.query.search).trim().toLowerCase() : '';

  const rows = db
    .prepare(`
      SELECT
        b.id,
        b.medicine_id,
        b.facility_id,
        b.batch_number,
        b.available_quantity,
        b.min_safety_stock,
        b.daily_avg_consumption,
        b.expiry_date,
        b.supplier,
        b.lead_time_days,
        b.updated_at,
        m.medicine_code,
        m.name AS medicine_name,
        m.category,
        m.unit,
        m.unit_cost,
        m.requires_cold_chain,
        f.facility_code,
        f.name AS facility_name
      FROM inventory_batches b
      JOIN medicines m ON m.id = b.medicine_id
      JOIN facilities f ON f.id = b.facility_id
      ORDER BY b.expiry_date ASC, b.available_quantity ASC
    `)
    .all() as Array<{
    id: number;
    medicine_id: number;
    facility_id: number;
    batch_number: string;
    available_quantity: number;
    min_safety_stock: number;
    daily_avg_consumption: number;
    expiry_date: string;
    supplier: string;
    lead_time_days: number;
    updated_at: string;
    medicine_code: string;
    medicine_name: string;
    category: string;
    unit: string;
    unit_cost: number;
    requires_cold_chain: number;
    facility_code: string;
    facility_name: string;
  }>;

  const todayMs = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`).getTime();

  const filtered = rows
    .map((r) => {
      const daysToExpiry = Math.round(
        (new Date(`${r.expiry_date}T00:00:00Z`).getTime() - todayMs) / 86400000
      );
      const daysCover = Number((r.available_quantity / Math.max(0.5, r.daily_avg_consumption)).toFixed(1));
      let status: 'CRITICAL' | 'WARNING' | 'NORMAL' | 'SURPLUS' | 'EXPIRED' = 'NORMAL';
      if (daysToExpiry < 0) status = 'EXPIRED';
      else if (r.available_quantity <= r.min_safety_stock * 0.5 || daysCover <= r.lead_time_days)
        status = 'CRITICAL';
      else if (r.available_quantity <= r.min_safety_stock) status = 'WARNING';
      else if (r.available_quantity >= r.min_safety_stock * 2.1) status = 'SURPLUS';

      return { ...r, daysToExpiry, daysCover, status };
    })
    .filter((r) => {
      if (facilityId && r.facility_id !== facilityId) return false;
      if (category && category !== 'ALL' && r.category !== category) return false;
      if (search) {
        const hay = `${r.medicine_code} ${r.medicine_name} ${r.batch_number} ${r.facility_name} ${r.supplier} ${r.category}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

  const medicines = db.prepare('SELECT * FROM medicines ORDER BY name ASC').all();
  const facilities = db.prepare('SELECT * FROM facilities ORDER BY id ASC').all();

  res.json({ items: filtered, medicines, facilities });
});

apiRouter.post('/inventory', requireAuth, (req: AuthedRequest, res) => {
  const {
    medicineId,
    newMedicine,
    facilityId,
    batchNumber,
    availableQuantity,
    minSafetyStock,
    dailyAvgConsumption,
    expiryDate,
    supplier,
    leadTimeDays,
  } = req.body as {
    medicineId?: number;
    newMedicine?: {
      medicineCode: string;
      name: string;
      category: string;
      unit: string;
      unitCost: number;
      requiresColdChain: boolean;
    };
    facilityId: number;
    batchNumber: string;
    availableQuantity: number;
    minSafetyStock: number;
    dailyAvgConsumption: number;
    expiryDate: string;
    supplier: string;
    leadTimeDays: number;
  };

  if (!facilityId || !batchNumber || availableQuantity == null || minSafetyStock == null || !expiryDate || !supplier) {
    res.status(400).json({ error: 'All required inventory fields must be provided.' });
    return;
  }
  if (Number(availableQuantity) < 0 || Number(minSafetyStock) < 0 || Number(dailyAvgConsumption) <= 0 || Number(leadTimeDays) < 1) {
    res.status(400).json({ error: 'Numeric quantities, consumption, and lead time must be valid positive values.' });
    return;
  }

  let resolvedMedId = medicineId ? Number(medicineId) : 0;
  if (!resolvedMedId && newMedicine) {
    if (!newMedicine.medicineCode || !newMedicine.name || !newMedicine.category || !newMedicine.unit) {
      res.status(400).json({ error: 'New medicine details (code, name, category, unit) are required.' });
      return;
    }
    const existingMed = db
      .prepare('SELECT id FROM medicines WHERE medicine_code = ?')
      .get(newMedicine.medicineCode.trim()) as { id: number } | undefined;
    if (existingMed) {
      resolvedMedId = existingMed.id;
    } else {
      const mInfo = db
        .prepare(`
          INSERT INTO medicines (medicine_code, name, category, unit, unit_cost, requires_cold_chain, supplier, lead_time_days)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          newMedicine.medicineCode.trim().toUpperCase(),
          newMedicine.name.trim(),
          newMedicine.category.trim(),
          newMedicine.unit.trim(),
          Number(newMedicine.unitCost) || 12,
          newMedicine.requiresColdChain ? 1 : 0,
          supplier.trim(),
          Number(leadTimeDays)
        );
      resolvedMedId = Number(mInfo.lastInsertRowid);
    }
  }

  if (!resolvedMedId) {
    res.status(400).json({ error: 'Please select an existing medicine or enter a new medicine.' });
    return;
  }

  try {
    const info = db
      .prepare(`
        INSERT INTO inventory_batches (medicine_id, facility_id, batch_number, available_quantity, min_safety_stock, daily_avg_consumption, expiry_date, supplier, lead_time_days)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        resolvedMedId,
        Number(facilityId),
        batchNumber.trim().toUpperCase(),
        Number(availableQuantity),
        Number(minSafetyStock),
        Number(dailyAvgConsumption),
        expiryDate,
        supplier.trim(),
        Number(leadTimeDays)
      );

    logActivity(
      req.user!.email,
      req.user!.role,
      'BATCH_ADDED',
      'inventory',
      `Added batch ${batchNumber.trim().toUpperCase()} (${availableQuantity} units) at facility #${facilityId}.`,
      'success'
    );
    res.status(201).json({ id: Number(info.lastInsertRowid) });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to create batch.';
    if (message.includes('UNIQUE')) {
      res.status(409).json({ error: 'Batch number already exists for this medicine and facility.' });
      return;
    }
    res.status(500).json({ error: 'Unable to save inventory batch.' });
  }
});

apiRouter.put('/inventory/:id', requireAuth, (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const {
    batchNumber,
    availableQuantity,
    minSafetyStock,
    dailyAvgConsumption,
    expiryDate,
    supplier,
    leadTimeDays,
  } = req.body as {
    batchNumber: string;
    availableQuantity: number;
    minSafetyStock: number;
    dailyAvgConsumption: number;
    expiryDate: string;
    supplier: string;
    leadTimeDays: number;
  };

  if (Number(availableQuantity) < 0 || Number(minSafetyStock) < 0 || Number(dailyAvgConsumption) <= 0 || Number(leadTimeDays) < 1) {
    res.status(400).json({ error: 'Invalid numeric values in batch update.' });
    return;
  }

  const result = db
    .prepare(`
      UPDATE inventory_batches
      SET batch_number = ?, available_quantity = ?, min_safety_stock = ?, daily_avg_consumption = ?,
          expiry_date = ?, supplier = ?, lead_time_days = ?, updated_at = datetime('now')
      WHERE id = ?
    `)
    .run(
      batchNumber.trim().toUpperCase(),
      Number(availableQuantity),
      Number(minSafetyStock),
      Number(dailyAvgConsumption),
      expiryDate,
      supplier.trim(),
      Number(leadTimeDays),
      id
    );

  if (result.changes === 0) {
    res.status(404).json({ error: 'Inventory batch not found.' });
    return;
  }

  logActivity(
    req.user!.email,
    req.user!.role,
    'BATCH_UPDATED',
    'inventory',
    `Updated batch ${batchNumber.trim().toUpperCase()} stock to ${availableQuantity} units.`,
    'info'
  );
  res.json({ updated: true });
});

apiRouter.delete('/inventory/:id', requireAuth, requireRole('Administrator', 'Hospital Manager'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT batch_number FROM inventory_batches WHERE id = ?').get(id) as
    | { batch_number: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Inventory batch not found.' });
    return;
  }
  db.prepare('DELETE FROM inventory_batches WHERE id = ?').run(id);
  logActivity(
    req.user!.email,
    req.user!.role,
    'BATCH_DELETED',
    'inventory',
    `Removed batch ${existing.batch_number} from inventory ledger.`,
    'warning'
  );
  res.json({ deleted: true });
});

// ================= AI STOCKOUT PREDICTION =================
apiRouter.get('/predictions', requireAuth, (req: AuthedRequest, res) => {
  const facilityId = req.query.facilityId ? Number(req.query.facilityId) : undefined;
  const predictions = computeAllPredictions(facilityId);
  const facilities = db.prepare('SELECT id, facility_code, name FROM facilities ORDER BY id ASC').all();
  res.json({ predictions, facilities });
});

apiRouter.get('/predictions/detail', requireAuth, (req: AuthedRequest, res) => {
  const medicineId = Number(req.query.medicineId);
  const facilityId = Number(req.query.facilityId);
  if (!medicineId || !facilityId) {
    res.status(400).json({ error: 'medicineId and facilityId are required.' });
    return;
  }
  const detail = getMedicineSeriesDetail(medicineId, facilityId);
  res.json(detail);
});

// ================= EXPIRY INTELLIGENCE =================
apiRouter.get('/expiry', requireAuth, (req: AuthedRequest, res) => {
  const facilityId = req.query.facilityId ? Number(req.query.facilityId) : undefined;
  const items = computeExpiryIntelligence(facilityId);
  const summary = {
    expiredCount: items.filter((i) => i.bucket === 'EXPIRED').length,
    within30Count: items.filter((i) => i.bucket === 'WITHIN_30').length,
    within60Count: items.filter((i) => i.bucket === 'WITHIN_60').length,
    within90Count: items.filter((i) => i.bucket === 'WITHIN_90').length,
    totalWastageValue: Number(items.reduce((acc, i) => acc + i.estimatedWastageValue, 0).toFixed(2)),
    totalWastageUnits: items.reduce((acc, i) => acc + i.estimatedWastageUnits, 0),
  };
  res.json({ items, summary });
});

// ================= SMART REDISTRIBUTION ENGINE =================
apiRouter.get('/redistribution', requireAuth, (_req: AuthedRequest, res) => {
  const proposals = computeRedistributionProposals();
  const requests = db
    .prepare(`
      SELECT
        r.*,
        m.medicine_code,
        m.name AS medicine_name,
        m.unit,
        ff.name AS from_facility_name,
        tf.name AS to_facility_name
      FROM redistribution_requests r
      JOIN medicines m ON m.id = r.medicine_id
      JOIN facilities ff ON ff.id = r.from_facility_id
      JOIN facilities tf ON tf.id = r.to_facility_id
      ORDER BY r.id DESC
    `)
    .all();

  const routes = db
    .prepare(`
      SELECT fr.*, ff.name AS from_name, tf.name AS to_name
      FROM facility_routes fr
      JOIN facilities ff ON ff.id = fr.from_facility_id
      JOIN facilities tf ON tf.id = fr.to_facility_id
      ORDER BY fr.from_facility_id, fr.to_facility_id
    `)
    .all();

  res.json({ proposals, requests, routes });
});

apiRouter.post('/redistribution', requireAuth, (req: AuthedRequest, res) => {
  const { medicineId, fromFacilityId, toFacilityId, batchNumber, quantity, transitHours, rationale } = req.body as {
    medicineId: number;
    fromFacilityId: number;
    toFacilityId: number;
    batchNumber: string;
    quantity: number;
    transitHours: number;
    rationale: string;
  };

  if (!medicineId || !fromFacilityId || !toFacilityId || !batchNumber || !quantity || quantity <= 0) {
    res.status(400).json({ error: 'Valid medicine, facilities, batch, and positive quantity are required.' });
    return;
  }
  if (fromFacilityId === toFacilityId) {
    res.status(400).json({ error: 'Donor and receiving facilities must be different.' });
    return;
  }

  // Enforce non-expired batch check server-side
  const todayISO = new Date().toISOString().slice(0, 10);
  const batch = db
    .prepare(`
      SELECT available_quantity, min_safety_stock, expiry_date
      FROM inventory_batches
      WHERE medicine_id = ? AND facility_id = ? AND batch_number = ?
    `)
    .get(Number(medicineId), Number(fromFacilityId), batchNumber) as
    | { available_quantity: number; min_safety_stock: number; expiry_date: string }
    | undefined;

  if (!batch) {
    res.status(404).json({ error: 'Specified donor batch was not found.' });
    return;
  }
  if (batch.expiry_date < todayISO) {
    res.status(400).json({ error: 'Transfer blocked: expired batches cannot be redistributed.' });
    return;
  }
  if (batch.available_quantity - Number(quantity) < batch.min_safety_stock) {
    res.status(400).json({
      error: `Transfer exceeds donor safety stock protection (${batch.min_safety_stock} units must remain).`,
    });
    return;
  }

  const code = `RED-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`;
  const info = db
    .prepare(`
      INSERT INTO redistribution_requests (request_code, medicine_id, from_facility_id, to_facility_id, batch_number, quantity, transit_hours, rationale, status, requested_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)
    `)
    .run(
      code,
      Number(medicineId),
      Number(fromFacilityId),
      Number(toFacilityId),
      batchNumber,
      Number(quantity),
      Number(transitHours) || 2.0,
      rationale || 'AI-recommended hospital-to-hospital supply rebalance.',
      req.user!.email
    );

  logActivity(
    req.user!.email,
    req.user!.role,
    'REDISTRIBUTION_PROPOSED',
    'redistribution',
    `Submitted transfer proposal ${code} for ${quantity} units (batch ${batchNumber}).`,
    'info'
  );

  res.status(201).json({ id: Number(info.lastInsertRowid), requestCode: code });
});

apiRouter.post(
  '/redistribution/:id/decision',
  requireAuth,
  requireRole('Administrator', 'Hospital Manager'),
  (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    const { decision } = req.body as { decision: 'approve' | 'reject' | 'complete' };

    const reqRow = db
      .prepare('SELECT * FROM redistribution_requests WHERE id = ?')
      .get(id) as
      | {
          id: number;
          request_code: string;
          medicine_id: number;
          from_facility_id: number;
          to_facility_id: number;
          batch_number: string;
          quantity: number;
          status: string;
        }
      | undefined;

    if (!reqRow) {
      res.status(404).json({ error: 'Redistribution request not found.' });
      return;
    }

    if (decision === 'reject') {
      if (reqRow.status !== 'pending') {
        res.status(400).json({ error: 'Only pending requests can be rejected.' });
        return;
      }
      db.prepare(`
        UPDATE redistribution_requests
        SET status = 'rejected', reviewed_by = ?, reviewed_at = datetime('now')
        WHERE id = ?
      `).run(req.user!.email, id);

      logActivity(
        req.user!.email,
        req.user!.role,
        'REDISTRIBUTION_REJECTED',
        'redistribution',
        `Rejected transfer ${reqRow.request_code}.`,
        'warning'
      );
      res.json({ status: 'rejected' });
      return;
    }

    if (decision === 'approve' || decision === 'complete') {
      if (reqRow.status !== 'pending' && reqRow.status !== 'approved') {
        res.status(400).json({ error: 'Request is already finalized.' });
        return;
      }

      const todayISO = new Date().toISOString().slice(0, 10);
      const donorBatch = db
        .prepare(`
          SELECT * FROM inventory_batches
          WHERE medicine_id = ? AND facility_id = ? AND batch_number = ?
        `)
        .get(reqRow.medicine_id, reqRow.from_facility_id, reqRow.batch_number) as
        | {
            id: number;
            available_quantity: number;
            min_safety_stock: number;
            daily_avg_consumption: number;
            expiry_date: string;
            supplier: string;
            lead_time_days: number;
          }
        | undefined;

      if (!donorBatch || donorBatch.expiry_date < todayISO) {
        res.status(400).json({ error: 'Cannot approve: donor batch is missing or expired.' });
        return;
      }
      if (donorBatch.available_quantity < reqRow.quantity) {
        res.status(400).json({ error: 'Insufficient stock in donor batch to fulfill transfer.' });
        return;
      }

      const nextStatus = decision === 'approve' ? 'approved' : 'completed';

      const tx = db.transaction(() => {
        if (reqRow.status === 'pending') {
          // Deduct from donor & add/upsert to receiver
          db.prepare(`
            UPDATE inventory_batches
            SET available_quantity = available_quantity - ?, updated_at = datetime('now')
            WHERE id = ?
          `).run(reqRow.quantity, donorBatch.id);

          const receiverBatch = db
            .prepare(`
              SELECT id FROM inventory_batches
              WHERE medicine_id = ? AND facility_id = ? AND batch_number = ?
            `)
            .get(reqRow.medicine_id, reqRow.to_facility_id, reqRow.batch_number) as
            | { id: number }
            | undefined;

          if (receiverBatch) {
            db.prepare(`
              UPDATE inventory_batches
              SET available_quantity = available_quantity + ?, updated_at = datetime('now')
              WHERE id = ?
            `).run(reqRow.quantity, receiverBatch.id);
          } else {
            db.prepare(`
              INSERT INTO inventory_batches (medicine_id, facility_id, batch_number, available_quantity, min_safety_stock, daily_avg_consumption, expiry_date, supplier, lead_time_days)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            `).run(
              reqRow.medicine_id,
              reqRow.to_facility_id,
              reqRow.batch_number,
              reqRow.quantity,
              Math.max(15, Math.round(donorBatch.min_safety_stock * 0.8)),
              donorBatch.daily_avg_consumption,
              donorBatch.expiry_date,
              donorBatch.supplier,
              donorBatch.lead_time_days
            );
          }
        }

        db.prepare(`
          UPDATE redistribution_requests
          SET status = ?, reviewed_by = ?, reviewed_at = datetime('now')
          WHERE id = ?
        `).run(nextStatus, req.user!.email, id);
      });

      tx();

      logActivity(
        req.user!.email,
        req.user!.role,
        nextStatus === 'approved' ? 'REDISTRIBUTION_APPROVED' : 'REDISTRIBUTION_COMPLETED',
        'redistribution',
        `${nextStatus === 'approved' ? 'Approved' : 'Completed'} transfer ${reqRow.request_code} (${reqRow.quantity} units). Inventory rebalanced.`,
        'success'
      );
      res.json({ status: nextStatus });
      return;
    }

    res.status(400).json({ error: 'Invalid decision action.' });
  }
);

// ================= INTELLIGENT PROCUREMENT =================
apiRouter.get('/procurement', requireAuth, (req: AuthedRequest, res) => {
  const facilityId = req.query.facilityId ? Number(req.query.facilityId) : undefined;
  const recommendations = computeProcurementRecommendations(facilityId);
  const orders = db
    .prepare(`
      SELECT po.*, m.medicine_code, m.name AS medicine_name, m.unit, f.name AS facility_name
      FROM purchase_orders po
      JOIN medicines m ON m.id = po.medicine_id
      JOIN facilities f ON f.id = po.facility_id
      ORDER BY po.id DESC
    `)
    .all();
  res.json({ recommendations, orders });
});

apiRouter.post('/procurement/orders', requireAuth, (req: AuthedRequest, res) => {
  const { medicineId, facilityId, quantity } = req.body as {
    medicineId: number;
    facilityId: number;
    quantity: number;
  };
  if (!medicineId || !facilityId || !quantity || quantity <= 0) {
    res.status(400).json({ error: 'Medicine, facility, and positive order quantity are required.' });
    return;
  }

  const med = db.prepare('SELECT * FROM medicines WHERE id = ?').get(Number(medicineId)) as
    | { id: number; name: string; unit_cost: number; supplier: string; lead_time_days: number }
    | undefined;
  if (!med) {
    res.status(404).json({ error: 'Medicine not found.' });
    return;
  }

  const delivery = new Date();
  delivery.setUTCDate(delivery.getUTCDate() + med.lead_time_days);
  const expectedDate = delivery.toISOString().slice(0, 10);
  const poNumber = `PO-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
  const totalCost = Number((Number(quantity) * med.unit_cost).toFixed(2));

  const info = db
    .prepare(`
      INSERT INTO purchase_orders (po_number, medicine_id, facility_id, quantity, unit_cost, total_cost, supplier, expected_delivery_date, status, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'ordered', ?)
    `)
    .run(poNumber, med.id, Number(facilityId), Number(quantity), med.unit_cost, totalCost, med.supplier, expectedDate, req.user!.email);

  logActivity(
    req.user!.email,
    req.user!.role,
    'PO_CREATED',
    'procurement',
    `Issued purchase order ${poNumber} for ${quantity} units of ${med.name} ($${totalCost.toLocaleString()}).`,
    'success'
  );

  res.status(201).json({ id: Number(info.lastInsertRowid), poNumber });
});

apiRouter.post(
  '/procurement/orders/:id/deliver',
  requireAuth,
  requireRole('Administrator', 'Hospital Manager', 'Inventory Officer'),
  (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    const po = db.prepare('SELECT * FROM purchase_orders WHERE id = ?').get(id) as
      | {
          id: number;
          po_number: string;
          medicine_id: number;
          facility_id: number;
          quantity: number;
          supplier: string;
          status: string;
        }
      | undefined;
    if (!po) {
      res.status(404).json({ error: 'Purchase order not found.' });
      return;
    }
    if (po.status === 'delivered') {
      res.status(400).json({ error: 'Purchase order is already delivered.' });
      return;
    }

    const med = db.prepare('SELECT lead_time_days FROM medicines WHERE id = ?').get(po.medicine_id) as {
      lead_time_days: number;
    };
    const exp = new Date();
    exp.setUTCDate(exp.getUTCDate() + 365);
    const batchNumber = `POB-${po.id}-${Math.floor(100 + Math.random() * 899)}`;

    const tx = db.transaction(() => {
      db.prepare("UPDATE purchase_orders SET status = 'delivered' WHERE id = ?").run(id);
      db.prepare(`
        INSERT INTO inventory_batches (medicine_id, facility_id, batch_number, available_quantity, min_safety_stock, daily_avg_consumption, expiry_date, supplier, lead_time_days)
        VALUES (?, ?, ?, ?, 30, 5.0, ?, ?, ?)
      `).run(po.medicine_id, po.facility_id, batchNumber, po.quantity, exp.toISOString().slice(0, 10), po.supplier, med.lead_time_days);
    });
    tx();

    logActivity(
      req.user!.email,
      req.user!.role,
      'PO_DELIVERED',
      'procurement',
      `Received delivery for ${po.po_number} (${po.quantity} units added as batch ${batchNumber}).`,
      'success'
    );
    res.json({ delivered: true, batchNumber });
  }
);

// ================= AI DECISION ASSISTANT =================
apiRouter.get('/assistant/briefings', requireAuth, (_req: AuthedRequest, res) => {
  const predictions = computeAllPredictions();
  const proposals = computeRedistributionProposals();
  const expiry = computeExpiryIntelligence();

  const briefings = [
    ...proposals.slice(0, 3).map((p) => ({
      id: `red-${p.proposalKey}`,
      priority: p.priority,
      title: `Mitigate ${p.medicineName} Shortage via Inter-Hospital Transfer`,
      riskExplanation: `${p.toFacilityName} holds ${p.receiverCurrentStock} ${p.unit} (${p.receiverDaysRemaining} days projected supply).`,
      recommendedAction: `Approve transfer of ${p.transferableQuantity} ${p.unit} (batch ${p.donorBatchNumber}) from ${p.fromFacilityName}, subject to final pharmacist batch & transport verification.`,
      affectedFacilities: [p.toFacilityName, p.fromFacilityName],
      expectedBenefit: `Extends ${p.toFacilityName} runway to ${p.postTransferReceiverDays} days while protecting ${p.fromFacilityName} above safety stock (${p.postTransferDonorDays} days), saving ~$${p.estimatedSavings.toLocaleString()}.`,
    })),
    ...predictions
      .filter((p) => p.riskCategory === 'CRITICAL')
      .slice(0, 2)
      .map((p) => ({
        id: `pred-${p.facilityId}-${p.medicineId}`,
        priority: 'CRITICAL' as const,
        title: `Reorder Trigger: ${p.medicineName} at ${p.facilityName}`,
        riskExplanation: `Statistical forecast indicates ${p.mlShortageProbabilityPct}% lead-time stockout probability (${p.mlDaysRemaining} days remaining vs ${p.leadTimeDays}d supplier lead time).`,
        recommendedAction: `Issue supplier purchase order to ${p.supplier} before ${p.mlRecommendedReorderDate ?? 'today'} and review local consumption logs.`,
        affectedFacilities: [p.facilityName],
        expectedBenefit: `Prevents projected stockout on ${p.mlStockoutDate ?? 'near-term horizon'} and restores 30-day safety coverage.`,
      })),
    ...expiry
      .filter((e) => e.bucket === 'EXPIRED' || e.bucket === 'WITHIN_30')
      .slice(0, 2)
      .map((e) => ({
        id: `exp-${e.batchId}`,
        priority: 'HIGH' as const,
        title: `Expiry Safeguard: ${e.medicineName} (Batch ${e.batchNumber})`,
        riskExplanation:
          e.daysUntilExpiry < 0
            ? `Batch expired ${Math.abs(e.daysUntilExpiry)} days ago (${e.availableQuantity} ${e.unit}, ~$${e.estimatedWastageValue.toLocaleString()} value).`
            : `Batch expires in ${e.daysUntilExpiry} days (${e.availableQuantity} ${e.unit}, ~$${e.estimatedWastageValue.toLocaleString()} wastage exposure).`,
        recommendedAction: e.recommendedAction,
        affectedFacilities: [e.facilityName],
        expectedBenefit: 'Ensures clinical safety compliance and eliminates improper inter-facility transfer of compromised stock.',
      })),
  ];

  res.json({ briefings });
});

apiRouter.post('/assistant/analyze', requireAuth, async (req: AuthedRequest, res) => {
  const { question } = req.body as { question?: string };
  if (!question || question.trim().length < 3) {
    res.status(400).json({ error: 'Please enter a supply question for the AI Decision Assistant.' });
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    res.status(503).json({
      error: 'Gemini API key is not configured in Settings > Secrets. Automated quantitative briefings above remain available from live database analytics.',
    });
    return;
  }

  const predictions = computeAllPredictions().slice(0, 12);
  const proposals = computeRedistributionProposals().slice(0, 6);
  const expirySummary = computeExpiryIntelligence()
    .filter((e) => e.bucket !== 'HEALTHY')
    .slice(0, 8);

  const contextSnapshot = {
    criticalAndWarningInventory: predictions.map((p) => ({
      medicine: p.medicineName,
      facility: p.facilityName,
      usableStock: p.usableStock,
      unit: p.unit,
      mlDaysRemaining: p.mlDaysRemaining,
      ruleDaysRemaining: p.ruleDaysRemaining,
      shortageProbabilityPct: p.mlShortageProbabilityPct,
      leadTimeDays: p.leadTimeDays,
      riskCategory: p.riskCategory,
    })),
    redistributionCandidates: proposals.map((r) => ({
      medicine: r.medicineName,
      donor: r.fromFacilityName,
      receiver: r.toFacilityName,
      qty: r.transferableQuantity,
      transitHours: r.transitHours,
      coldChainVerified: r.coldChainVerified,
    })),
    expiryAlerts: expirySummary.map((e) => ({
      medicine: e.medicineName,
      facility: e.facilityName,
      batch: e.batchNumber,
      daysUntilExpiry: e.daysUntilExpiry,
      qty: e.availableQuantity,
      wastageValue: e.estimatedWastageValue,
    })),
  };

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `User question: "${question.trim()}"\n\nLive Supply Snapshot JSON:\n${JSON.stringify(contextSnapshot)}`,
      config: {
        systemInstruction:
          'You are MediStock AI Decision Assistant, an operational healthcare supply chain advisor. Analyze ONLY the supplied Live Supply Snapshot JSON. Never fabricate stock numbers, never claim clinical/medical validation, and always remind users that redistribution or clinical usage requires authorized pharmacist/manager verification and transport/expiry checks. Respond concisely in structured JSON.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING },
            riskExplanation: { type: Type.STRING },
            recommendedActions: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            affectedFacilities: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            priorityLevel: { type: Type.STRING },
            expectedBenefit: { type: Type.STRING },
            governanceNote: { type: Type.STRING },
          },
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    logActivity(
      req.user!.email,
      req.user!.role,
      'AI_ASSISTANT_QUERY',
      'assistant',
      `Queried AI Decision Assistant: "${question.trim().slice(0, 72)}"`,
      'info'
    );
    res.json({ analysis: parsed });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Upstream AI error';
    res.status(502).json({ error: `AI Decision Assistant request failed: ${msg}` });
  }
});

// ================= FACILITIES & USER MANAGEMENT =================
apiRouter.get('/facilities', requireAuth, (_req: AuthedRequest, res) => {
  const facilities = db
    .prepare(`
      SELECT
        f.*,
        COUNT(DISTINCT b.id) AS batch_count,
        COALESCE(SUM(b.available_quantity), 0) AS total_units
      FROM facilities f
      LEFT JOIN inventory_batches b ON b.facility_id = f.id
      GROUP BY f.id
      ORDER BY f.id ASC
    `)
    .all();
  res.json({ facilities });
});

apiRouter.post('/facilities', requireAuth, requireRole('Administrator', 'Hospital Manager'), (req: AuthedRequest, res) => {
  const { facilityCode, name, region, facilityType, bedCapacity, coldChainEnabled, contactEmail } = req.body as {
    facilityCode: string;
    name: string;
    region: string;
    facilityType: string;
    bedCapacity: number;
    coldChainEnabled: boolean;
    contactEmail: string;
  };

  if (!facilityCode || !name || !region || !facilityType || !contactEmail) {
    res.status(400).json({ error: 'All facility fields are required.' });
    return;
  }

  try {
    const info = db
      .prepare(`
        INSERT INTO facilities (facility_code, name, region, facility_type, bed_capacity, cold_chain_enabled, contact_email)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        facilityCode.trim().toUpperCase(),
        name.trim(),
        region.trim(),
        facilityType.trim(),
        Number(bedCapacity) || 120,
        coldChainEnabled ? 1 : 0,
        contactEmail.trim()
      );
    logActivity(
      req.user!.email,
      req.user!.role,
      'FACILITY_CREATED',
      'facility',
      `Registered new healthcare facility: ${name.trim()} (${facilityCode.trim().toUpperCase()}).`,
      'success'
    );
    res.status(201).json({ id: Number(info.lastInsertRowid) });
  } catch {
    res.status(409).json({ error: 'Facility code already exists.' });
  }
});

apiRouter.get('/users', requireAuth, (_req: AuthedRequest, res) => {
  const users = db
    .prepare(`
      SELECT u.id, u.full_name, u.email, u.role, u.facility_id, u.is_active, u.created_at, f.name AS facility_name
      FROM users u
      LEFT JOIN facilities f ON f.id = u.facility_id
      ORDER BY u.id ASC
    `)
    .all();
  res.json({ users });
});

apiRouter.patch('/users/:id/role', requireAuth, requireRole('Administrator'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const { role, isActive, facilityId } = req.body as {
    role?: UserRole;
    isActive?: boolean;
    facilityId?: number | null;
  };

  const validRoles: UserRole[] = ['Administrator', 'Hospital Manager', 'Inventory Officer'];
  if (role && !validRoles.includes(role)) {
    res.status(400).json({ error: 'Invalid role selected.' });
    return;
  }

  const target = db.prepare('SELECT id, email, role, is_active, facility_id FROM users WHERE id = ?').get(id) as
    | { id: number; email: string; role: UserRole; is_active: number; facility_id: number | null }
    | undefined;
  if (!target) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }

  db.prepare(`
    UPDATE users
    SET role = ?, is_active = ?, facility_id = ?
    WHERE id = ?
  `).run(
    role ?? target.role,
    isActive !== undefined ? (isActive ? 1 : 0) : target.is_active,
    facilityId !== undefined ? facilityId : target.facility_id,
    id
  );

  logActivity(
    req.user!.email,
    req.user!.role,
    'USER_UPDATED',
    'user',
    `Updated permissions for ${target.email} (${role ?? target.role}).`,
    'info'
  );
  res.json({ updated: true });
});

// ================= REPORTS & ANALYTICS =================
apiRouter.get('/reports/:type', requireAuth, (req: AuthedRequest, res) => {
  const reportType = req.params.type;
  if (reportType === 'inventory') {
    const rows = db
      .prepare(`
        SELECT b.batch_number, m.medicine_code, m.name AS medicine_name, m.category, f.name AS facility_name,
               b.available_quantity, b.min_safety_stock, b.daily_avg_consumption, b.expiry_date, b.supplier, b.lead_time_days
        FROM inventory_batches b
        JOIN medicines m ON m.id = b.medicine_id
        JOIN facilities f ON f.id = b.facility_id
        ORDER BY f.name, m.name
      `)
      .all();
    res.json({ title: 'Inventory Master Report', rows });
    return;
  }
  if (reportType === 'stockout') {
    const rows = computeAllPredictions().map((p) => ({
      medicine_code: p.medicineCode,
      medicine_name: p.medicineName,
      facility_name: p.facilityName,
      usable_stock: p.usableStock,
      rule_days_remaining: p.ruleDaysRemaining,
      ml_days_remaining: p.mlDaysRemaining,
      ml_shortage_probability_pct: p.mlShortageProbabilityPct,
      ml_stockout_date: p.mlStockoutDate ?? 'Stable (>180d)',
      recommended_reorder_date: p.mlRecommendedReorderDate ?? 'Not Urgent',
      risk_category: p.riskCategory,
    }));
    res.json({ title: 'AI Stockout Prediction Report', rows });
    return;
  }
  if (reportType === 'expiry') {
    const rows = computeExpiryIntelligence().map((e) => ({
      medicine_code: e.medicineCode,
      medicine_name: e.medicineName,
      facility_name: e.facilityName,
      batch_number: e.batchNumber,
      available_quantity: e.availableQuantity,
      expiry_date: e.expiryDate,
      days_until_expiry: e.daysUntilExpiry,
      bucket: e.bucket,
      estimated_wastage_value: e.estimatedWastageValue,
      transfer_eligible: e.transferEligible ? 'Yes' : 'Prohibited',
      recommended_action: e.recommendedAction,
    }));
    res.json({ title: 'Expiry & Wastage Intelligence Report', rows });
    return;
  }
  if (reportType === 'redistribution') {
    const requests = db
      .prepare(`
        SELECT r.request_code, m.name AS medicine_name, ff.name AS donor_facility, tf.name AS receiver_facility,
               r.batch_number, r.quantity, r.transit_hours, r.status, r.requested_by, r.reviewed_by, r.created_at
        FROM redistribution_requests r
        JOIN medicines m ON m.id = r.medicine_id
        JOIN facilities ff ON ff.id = r.from_facility_id
        JOIN facilities tf ON tf.id = r.to_facility_id
        ORDER BY r.id DESC
      `)
      .all();
    res.json({ title: 'Smart Redistribution Audit Report', rows: requests });
    return;
  }
  if (reportType === 'procurement') {
    const rows = computeProcurementRecommendations().map((p) => ({
      medicine_code: p.medicineCode,
      medicine_name: p.medicineName,
      facility_name: p.facilityName,
      supplier: p.supplier,
      current_usable_stock: p.currentUsableStock,
      expected_30d_demand: p.expectedDemand30d,
      pending_po_qty: p.pendingPoQuantity,
      recommended_order_qty: p.recommendedOrderQty,
      estimated_order_cost: p.estimatedOrderCost,
      urgency: p.urgency,
    }));
    res.json({ title: 'Intelligent Procurement Forecast Report', rows });
    return;
  }

  res.status(404).json({ error: 'Unknown report type.' });
});
