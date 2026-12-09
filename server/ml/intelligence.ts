import { db } from '../db.ts';
import { computeAllPredictions } from './forecasting.ts';

export interface ExpiryBatchInsight {
  batchId: number;
  medicineId: number;
  medicineCode: string;
  medicineName: string;
  category: string;
  unit: string;
  unitCost: number;
  facilityId: number;
  facilityName: string;
  batchNumber: string;
  availableQuantity: number;
  dailyAvgConsumption: number;
  expiryDate: string;
  daysUntilExpiry: number;
  bucket: 'EXPIRED' | 'WITHIN_30' | 'WITHIN_60' | 'WITHIN_90' | 'HEALTHY';
  estimatedWastageUnits: number;
  estimatedWastageValue: number;
  transferEligible: boolean;
  recommendedAction: string;
}

export interface RedistributionProposal {
  proposalKey: string;
  medicineId: number;
  medicineCode: string;
  medicineName: string;
  category: string;
  unit: string;
  unitCost: number;
  requiresColdChain: boolean;
  fromFacilityId: number;
  fromFacilityName: string;
  toFacilityId: number;
  toFacilityName: string;
  donorBatchNumber: string;
  donorBatchExpiry: string;
  donorCurrentStock: number;
  donorSafetyStock: number;
  receiverCurrentStock: number;
  receiverSafetyStock: number;
  receiverDaysRemaining: number;
  transferableQuantity: number;
  postTransferDonorDays: number;
  postTransferReceiverDays: number;
  transitHours: number;
  distanceKm: number;
  coldChainVerified: boolean;
  estimatedSavings: number;
  priority: 'CRITICAL' | 'HIGH' | 'MEDIUM';
  explanation: string;
}

export interface ProcurementRecommendation {
  medicineId: number;
  medicineCode: string;
  medicineName: string;
  category: string;
  unit: string;
  unitCost: number;
  facilityId: number;
  facilityName: string;
  supplier: string;
  leadTimeDays: number;
  currentUsableStock: number;
  minSafetyStock: number;
  pendingPoQuantity: number;
  expectedDemand30d: number;
  leadTimeDemand: number;
  recommendedOrderQty: number;
  estimatedOrderCost: number;
  urgency: 'IMMEDIATE' | 'SOON' | 'PLANNED';
  rationale: string;
}

export function computeExpiryIntelligence(filterFacilityId?: number): ExpiryBatchInsight[] {
  const todayISO = new Date().toISOString().slice(0, 10);
  const todayMs = new Date(`${todayISO}T00:00:00Z`).getTime();

  const rows = db
    .prepare(`
      SELECT
        b.id AS batch_id,
        b.medicine_id,
        b.facility_id,
        b.batch_number,
        b.available_quantity,
        b.daily_avg_consumption,
        b.expiry_date,
        m.medicine_code,
        m.name AS medicine_name,
        m.category,
        m.unit,
        m.unit_cost,
        f.name AS facility_name
      FROM inventory_batches b
      JOIN medicines m ON m.id = b.medicine_id
      JOIN facilities f ON f.id = b.facility_id
      ${filterFacilityId ? 'WHERE b.facility_id = ?' : ''}
      ORDER BY b.expiry_date ASC
    `)
    .all(...(filterFacilityId ? [filterFacilityId] : [])) as Array<{
    batch_id: number;
    medicine_id: number;
    facility_id: number;
    batch_number: string;
    available_quantity: number;
    daily_avg_consumption: number;
    expiry_date: string;
    medicine_code: string;
    medicine_name: string;
    category: string;
    unit: string;
    unit_cost: number;
    facility_name: string;
  }>;

  return rows.map((r) => {
    const expMs = new Date(`${r.expiry_date}T00:00:00Z`).getTime();
    const daysUntilExpiry = Math.round((expMs - todayMs) / 86400000);

    let bucket: ExpiryBatchInsight['bucket'] = 'HEALTHY';
    if (daysUntilExpiry < 0) bucket = 'EXPIRED';
    else if (daysUntilExpiry <= 30) bucket = 'WITHIN_30';
    else if (daysUntilExpiry <= 60) bucket = 'WITHIN_60';
    else if (daysUntilExpiry <= 90) bucket = 'WITHIN_90';

    const consumableBeforeExpiry = Math.max(0, daysUntilExpiry) * Math.max(0.5, r.daily_avg_consumption);
    const estWastageUnits =
      daysUntilExpiry < 0
        ? r.available_quantity
        : Math.max(0, Math.round(r.available_quantity - consumableBeforeExpiry));
    const estWastageValue = Number((estWastageUnits * r.unit_cost).toFixed(2));

    // Strict safety rule: NEVER recommend transferring expired or <45d expiry batches
    const transferEligible = daysUntilExpiry >= 45;

    let recommendedAction = 'Normal FEFO monitoring.';
    if (daysUntilExpiry < 0) {
      recommendedAction = 'QUARANTINE & DISPOSE IMMEDIATELY — Transfer strictly prohibited (expired).';
    } else if (daysUntilExpiry <= 30) {
      recommendedAction =
        'Prioritize local FEFO dispensing & pharmacist review. Do NOT transfer between facilities (<30d shelf life).';
    } else if (daysUntilExpiry <= 60) {
      recommendedAction =
        'Accelerate clinical utilization within facility; evaluate short-haul consumption shift if >45d remains.';
    } else if (daysUntilExpiry <= 90) {
      recommendedAction = 'Flag for 90-day FEFO rotation and adjust next purchase order quantity downward.';
    }

    return {
      batchId: r.batch_id,
      medicineId: r.medicine_id,
      medicineCode: r.medicine_code,
      medicineName: r.medicine_name,
      category: r.category,
      unit: r.unit,
      unitCost: r.unit_cost,
      facilityId: r.facility_id,
      facilityName: r.facility_name,
      batchNumber: r.batch_number,
      availableQuantity: r.available_quantity,
      dailyAvgConsumption: r.daily_avg_consumption,
      expiryDate: r.expiry_date,
      daysUntilExpiry,
      bucket,
      estimatedWastageUnits: estWastageUnits,
      estimatedWastageValue: estWastageValue,
      transferEligible,
      recommendedAction,
    };
  });
}

export function computeRedistributionProposals(): RedistributionProposal[] {
  const predictions = computeAllPredictions();
  const todayISO = new Date().toISOString().slice(0, 10);
  const todayMs = new Date(`${todayISO}T00:00:00Z`).getTime();

  const routes = db
    .prepare(`
      SELECT from_facility_id, to_facility_id, distance_km, transit_hours, cold_chain_supported, max_units_per_dispatch
      FROM facility_routes
    `)
    .all() as Array<{
    from_facility_id: number;
    to_facility_id: number;
    distance_km: number;
    transit_hours: number;
    cold_chain_supported: number;
    max_units_per_dispatch: number;
  }>;

  const routeLookup = new Map<string, (typeof routes)[number]>();
  for (const r of routes) {
    routeLookup.set(`${r.from_facility_id}->${r.to_facility_id}`, r);
  }

  // Valid donor batches (> 45 days expiry remaining, strictly non-expired)
  const validBatches = db
    .prepare(`
      SELECT medicine_id, facility_id, batch_number, available_quantity, expiry_date
      FROM inventory_batches
      WHERE available_quantity > 0
      ORDER BY expiry_date DESC
    `)
    .all() as Array<{
    medicine_id: number;
    facility_id: number;
    batch_number: string;
    available_quantity: number;
    expiry_date: string;
  }>;

  const byMedicine = new Map<number, typeof predictions>();
  for (const p of predictions) {
    const arr = byMedicine.get(p.medicineId) ?? [];
    arr.push(p);
    byMedicine.set(p.medicineId, arr);
  }

  const proposals: RedistributionProposal[] = [];

  for (const [medicineId, items] of byMedicine.entries()) {
    const receivers = items
      .filter((i) => i.riskCategory === 'CRITICAL' || i.riskCategory === 'WARNING')
      .sort((a, b) => a.mlDaysRemaining - b.mlDaysRemaining);

    const donors = items
      .filter((i) => i.usableStock > Math.ceil(i.minSafetyStock * 1.35) && i.mlDaysRemaining > 18)
      .sort((a, b) => b.usableStock - b.minSafetyStock - (a.usableStock - a.minSafetyStock));

    for (const recv of receivers) {
      const targetReplenish = Math.max(
        recv.minSafetyStock * 2 - recv.usableStock,
        Math.round(recv.mlPredictedDailyDemand * (recv.leadTimeDays + 10) - recv.usableStock)
      );
      if (targetReplenish <= 5) continue;

      for (const donor of donors) {
        if (donor.facilityId === recv.facilityId) continue;

        const route = routeLookup.get(`${donor.facilityId}->${recv.facilityId}`);
        if (!route) continue;
        if (recv.requiresColdChain && route.cold_chain_supported === 0) continue;

        // Protect donor safety stock (keep at least 1.25x safety stock)
        const protectedFloor = Math.ceil(donor.minSafetyStock * 1.25);
        const donorExcess = donor.usableStock - protectedFloor;
        if (donorExcess < 10) continue;

        // Pick safest longest-shelf-life batch at donor (> 45 days expiry)
        const donorBatch = validBatches.find((b) => {
          if (b.medicine_id !== medicineId || b.facility_id !== donor.facilityId) return false;
          const daysExp = Math.round((new Date(`${b.expiry_date}T00:00:00Z`).getTime() - todayMs) / 86400000);
          return daysExp >= 45 && b.available_quantity >= 10;
        });
        if (!donorBatch) continue;

        const qty = Math.min(
          targetReplenish,
          donorExcess,
          donorBatch.available_quantity,
          route.max_units_per_dispatch
        );
        if (qty < 8) continue;

        const postDonorDays = Number(
          ((donor.usableStock - qty) / Math.max(0.5, donor.mlPredictedDailyDemand)).toFixed(1)
        );
        const postRecvDays = Number(
          ((recv.usableStock + qty) / Math.max(0.5, recv.mlPredictedDailyDemand)).toFixed(1)
        );

        const priority: RedistributionProposal['priority'] =
          recv.riskCategory === 'CRITICAL' ? 'CRITICAL' : recv.mlDaysRemaining < 10 ? 'HIGH' : 'MEDIUM';

        proposals.push({
          proposalKey: `${medicineId}:${donor.facilityId}->${recv.facilityId}`,
          medicineId,
          medicineCode: recv.medicineCode,
          medicineName: recv.medicineName,
          category: recv.category,
          unit: recv.unit,
          unitCost: recv.unitCost,
          requiresColdChain: recv.requiresColdChain,
          fromFacilityId: donor.facilityId,
          fromFacilityName: donor.facilityName,
          toFacilityId: recv.facilityId,
          toFacilityName: recv.facilityName,
          donorBatchNumber: donorBatch.batch_number,
          donorBatchExpiry: donorBatch.expiry_date,
          donorCurrentStock: donor.usableStock,
          donorSafetyStock: donor.minSafetyStock,
          receiverCurrentStock: recv.usableStock,
          receiverSafetyStock: recv.minSafetyStock,
          receiverDaysRemaining: recv.mlDaysRemaining,
          transferableQuantity: qty,
          postTransferDonorDays: postDonorDays,
          postTransferReceiverDays: postRecvDays,
          transitHours: route.transit_hours,
          distanceKm: route.distance_km,
          coldChainVerified: !recv.requiresColdChain || route.cold_chain_supported === 1,
          estimatedSavings: Number((qty * recv.unitCost).toFixed(2)),
          priority,
          explanation: `${recv.facilityName} has ${recv.usableStock} ${recv.unit} (~${recv.mlDaysRemaining} days cover). ${donor.facilityName} holds ${donor.usableStock} ${recv.unit} (safety floor ${protectedFloor}); transferring ${qty} ${recv.unit} from batch ${donorBatch.batch_number} (exp ${donorBatch.expiry_date}) via ${route.transit_hours}h ${recv.requiresColdChain ? 'cold-chain ' : ''}route extends receiver runway to ${postRecvDays} days while keeping donor at ${postDonorDays} days.`,
        });
        break; // One best donor per receiver-medicine pair
      }
    }
  }

  return proposals.sort((a, b) => {
    const pRank = { CRITICAL: 0, HIGH: 1, MEDIUM: 2 };
    if (pRank[a.priority] !== pRank[b.priority]) return pRank[a.priority] - pRank[b.priority];
    return a.receiverDaysRemaining - b.receiverDaysRemaining;
  });
}

export function computeProcurementRecommendations(filterFacilityId?: number): ProcurementRecommendation[] {
  const predictions = computeAllPredictions(filterFacilityId);

  const pendingPOs = db
    .prepare(`
      SELECT medicine_id, facility_id, SUM(quantity) AS pending_qty
      FROM purchase_orders
      WHERE status IN ('pending', 'ordered')
      GROUP BY medicine_id, facility_id
    `)
    .all() as Array<{ medicine_id: number; facility_id: number; pending_qty: number }>;

  const poMap = new Map<string, number>();
  for (const p of pendingPOs) {
    poMap.set(`${p.facility_id}:${p.medicine_id}`, Number(p.pending_qty));
  }

  const recommendations: ProcurementRecommendation[] = [];

  for (const pred of predictions) {
    const pendingQty = poMap.get(`${pred.facilityId}:${pred.medicineId}`) ?? 0;
    const leadTimeDemand = Math.round(pred.mlPredictedDailyDemand * pred.leadTimeDays);
    const targetPosition = pred.mlDemandNext30Days + pred.minSafetyStock + leadTimeDemand;
    const netNeed = targetPosition - pred.usableStock - pendingQty;

    if (netNeed <= 0 && pred.riskCategory !== 'CRITICAL') {
      continue;
    }

    const recommendedQty = Math.max(10, Math.ceil(netNeed / 5) * 5);
    const urgency: ProcurementRecommendation['urgency'] =
      pred.riskCategory === 'CRITICAL'
        ? 'IMMEDIATE'
        : pred.riskCategory === 'WARNING'
        ? 'SOON'
        : 'PLANNED';

    recommendations.push({
      medicineId: pred.medicineId,
      medicineCode: pred.medicineCode,
      medicineName: pred.medicineName,
      category: pred.category,
      unit: pred.unit,
      unitCost: pred.unitCost,
      facilityId: pred.facilityId,
      facilityName: pred.facilityName,
      supplier: pred.supplier,
      leadTimeDays: pred.leadTimeDays,
      currentUsableStock: pred.usableStock,
      minSafetyStock: pred.minSafetyStock,
      pendingPoQuantity: pendingQty,
      expectedDemand30d: pred.mlDemandNext30Days,
      leadTimeDemand,
      recommendedOrderQty: recommendedQty,
      estimatedOrderCost: Number((recommendedQty * pred.unitCost).toFixed(2)),
      urgency,
      rationale: `30d ML demand (${pred.mlDemandNext30Days}) + safety stock (${pred.minSafetyStock}) + ${pred.leadTimeDays}d lead demand (${leadTimeDemand}) minus usable (${pred.usableStock}) & pending POs (${pendingQty}).`,
    });
  }

  const rank = { IMMEDIATE: 0, SOON: 1, PLANNED: 2 };
  return recommendations.sort((a, b) => rank[a.urgency] - rank[b.urgency] || b.estimatedOrderCost - a.estimatedOrderCost);
}
