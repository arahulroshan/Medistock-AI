export type UserRole = 'Administrator' | 'Hospital Manager' | 'Inventory Officer';
export type RiskLevel = 'CRITICAL' | 'WARNING' | 'NORMAL' | 'SURPLUS';

export interface AuthUser {
  id: number;
  fullName: string;
  email: string;
  role: UserRole;
  facilityId: number | null;
  facilityName: string | null;
}

export interface Facility {
  id: number;
  facility_code: string;
  name: string;
  region: string;
  facility_type: string;
  bed_capacity: number;
  cold_chain_enabled: number;
  contact_email: string;
  batch_count?: number;
  total_units?: number;
}

export interface Medicine {
  id: number;
  medicine_code: string;
  name: string;
  category: string;
  unit: string;
  unit_cost: number;
  requires_cold_chain: number;
  supplier: string;
  lead_time_days: number;
}

export interface InventoryItem {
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
  daysToExpiry: number;
  daysCover: number;
  status: RiskLevel | 'EXPIRED';
}

export interface ForecastPrediction {
  medicineId: number;
  medicineCode: string;
  medicineName: string;
  category: string;
  unit: string;
  unitCost: number;
  requiresColdChain: boolean;
  facilityId: number;
  facilityCode: string;
  facilityName: string;
  currentStock: number;
  usableStock: number;
  expiredStock: number;
  minSafetyStock: number;
  leadTimeDays: number;
  supplier: string;
  nearestExpiryDate: string;
  daysToNearestExpiry: number;
  ruleAvgDailyConsumption: number;
  ruleDaysRemaining: number;
  ruleStockoutDate: string | null;
  mlPredictedDailyDemand: number;
  mlTrendSlopePerMonth: number;
  mlDaysRemaining: number;
  mlStockoutDate: string | null;
  mlRecommendedReorderDate: string | null;
  mlShortageProbabilityPct: number;
  mlDemandNext30Days: number;
  mlModelR2: number;
  mlModelRmse: number;
  riskCategory: RiskLevel;
  riskReasons: string[];
}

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

export interface RedistributionRequest {
  id: number;
  request_code: string;
  medicine_id: number;
  medicine_code: string;
  medicine_name: string;
  unit: string;
  from_facility_id: number;
  from_facility_name: string;
  to_facility_id: number;
  to_facility_name: string;
  batch_number: string;
  quantity: number;
  transit_hours: number;
  rationale: string;
  status: 'pending' | 'approved' | 'in_transit' | 'completed' | 'rejected';
  requested_by: string;
  reviewed_by: string | null;
  created_at: string;
  reviewed_at: string | null;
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

export interface PurchaseOrder {
  id: number;
  po_number: string;
  medicine_id: number;
  medicine_code: string;
  medicine_name: string;
  unit: string;
  facility_id: number;
  facility_name: string;
  quantity: number;
  unit_cost: number;
  total_cost: number;
  supplier: string;
  expected_delivery_date: string;
  status: 'pending' | 'ordered' | 'delivered' | 'cancelled';
  created_by: string;
  created_at: string;
}

export interface ActivityLog {
  id: number;
  actor_email: string;
  actor_role: string;
  action_type: string;
  entity_type: string;
  summary: string;
  severity: 'info' | 'warning' | 'critical' | 'success';
  created_at: string;
}

export interface DashboardPayload {
  kpis: {
    totalFacilities: number;
    totalMedicines: number;
    criticalStockouts: number;
    warningStockouts: number;
    medicinesNearExpiry: number;
    surplusUnits: number;
    pendingRedistributions: number;
    autoMatchedProposals: number;
  };
  charts: {
    demandTrend: Array<{ record_date: string; total_units: number }>;
    demandProjection: Array<{ date: string; predictedUnits: number }>;
    topStockoutRisks: Array<{
      label: string;
      mlDaysRemaining: number;
      ruleDaysRemaining: number;
      shortageProbabilityPct: number;
      riskCategory: RiskLevel;
    }>;
    expiryBuckets: {
      expired: number;
      within30: number;
      within60: number;
      within90: number;
      healthy: number;
    };
    facilityComparison: Array<{
      facilityId: number;
      facilityCode: string;
      name: string;
      totalUnits: number;
      totalSafety: number;
      batchCount: number;
      criticalCount: number;
    }>;
  };
  recentActivities: ActivityLog[];
}

export interface UserAccount {
  id: number;
  full_name: string;
  email: string;
  role: UserRole;
  facility_id: number | null;
  facility_name: string | null;
  is_active: number;
  created_at: string;
}
