import React, { useCallback, useEffect, useState } from 'react';
import { ShoppingCart, PackageCheck, DollarSign } from 'lucide-react';
import { api } from '../lib/api.ts';
import { StatusBadge } from './StatusBadge.tsx';
import type { ProcurementRecommendation, PurchaseOrder } from '../types.ts';

interface ProcurementViewProps {
  facilityFilter: number | null;
}

export function ProcurementView({ facilityFilter }: ProcurementViewProps) {
  const [recommendations, setRecommendations] = useState<ProcurementRecommendation[]>([]);
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | number | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    const qs = facilityFilter ? `?facilityId=${facilityFilter}` : '';
    try {
      const res = await api.get<{
        recommendations: ProcurementRecommendation[];
        orders: PurchaseOrder[];
      }>(`/api/procurement${qs}`);
      setRecommendations(res.recommendations);
      setOrders(res.orders);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load procurement recommendations.');
    } finally {
      setLoading(false);
    }
  }, [facilityFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const issuePO = async (rec: ProcurementRecommendation) => {
    const key = `${rec.facilityId}-${rec.medicineId}`;
    setBusyKey(key);
    setMsg(null);
    setError(null);
    try {
      const res = await api.post<{ poNumber: string }>('/api/procurement/orders', {
        medicineId: rec.medicineId,
        facilityId: rec.facilityId,
        quantity: rec.recommendedOrderQty,
      });
      setMsg(`Issued purchase order ${res.poNumber} for ${rec.recommendedOrderQty} ${rec.unit} of ${rec.medicineName}.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create purchase order.');
    } finally {
      setBusyKey(null);
    }
  };

  const markDelivered = async (poId: number) => {
    setBusyKey(poId);
    setMsg(null);
    setError(null);
    try {
      const res = await api.post<{ batchNumber: string }>(`/api/procurement/orders/${poId}/deliver`, {});
      setMsg(`Delivery confirmed — stock added to inventory as batch ${res.batchNumber}.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to mark delivery.');
    } finally {
      setBusyKey(null);
    }
  };

  const totalRecommendedSpend = recommendations.reduce((acc, r) => acc + r.estimatedOrderCost, 0);
  const immediateCount = recommendations.filter((r) => r.urgency === 'IMMEDIATE').length;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="neon-panel-critical rounded-2xl p-5">
          <div className="text-xs text-[#91ADA0]">Immediate Reorders</div>
          <div className="font-mono text-3xl font-bold text-[#FF4D6D] mt-2">{immediateCount}</div>
          <div className="text-[11px] text-[#91ADA0] mt-1">Below lead-time + safety cover</div>
        </div>
        <div className="neon-panel-gold rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#91ADA0]">Recommended Order Budget</span>
            <DollarSign className="w-4 h-4 text-[#FFD700]" />
          </div>
          <div className="font-mono text-3xl font-bold text-[#FFD700] neon-text-gold mt-2">
            ${totalRecommendedSpend.toLocaleString()}
          </div>
          <div className="text-[11px] text-[#91ADA0] mt-1">
            Across {recommendations.length} procurement line items
          </div>
        </div>
        <div className="neon-panel rounded-2xl p-5">
          <div className="text-xs text-[#91ADA0]">Active Purchase Orders</div>
          <div className="font-mono text-3xl font-bold text-[#00FF9C] mt-2">
            {orders.filter((o) => o.status !== 'delivered' && o.status !== 'cancelled').length}
          </div>
          <div className="text-[11px] text-[#91ADA0] mt-1">Netted against recommended quantities</div>
        </div>
      </div>

      {msg && (
        <div className="neon-panel rounded-xl p-4 text-xs text-[#00FF9C]">{msg}</div>
      )}
      {error && (
        <div className="neon-panel-critical rounded-xl p-4 text-xs text-[#FF4D6D]">{error}</div>
      )}

      {/* Recommended Purchase Quantities */}
      <div className="neon-panel-static rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#00FF9C]/15">
          <h3 className="font-display text-base font-semibold text-[#F2FFF8]">
            Intelligent Procurement Recommendations
          </h3>
          <p className="text-xs text-[#91ADA0]">
            Calculated from 30-day ML demand + safety stock + supplier lead-time demand - usable stock - pending POs
          </p>
        </div>

        <div className="overflow-x-auto max-h-96 overflow-y-auto">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 bg-[#091712]">
              <tr className="border-b border-[#00FF9C]/15 text-[11px] font-medium text-[#91ADA0]">
                <th className="py-3 px-4">Medicine & Facility</th>
                <th className="py-3 px-4">Supplier (Lead)</th>
                <th className="py-3 px-4 text-right">Usable / Safety</th>
                <th className="py-3 px-4 text-right">30d ML Demand</th>
                <th className="py-3 px-4 text-right">Pending PO</th>
                <th className="py-3 px-4 text-right">Order Qty & Cost</th>
                <th className="py-3 px-4">Urgency</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#00FF9C]/10 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-[#91ADA0]">
                    Calculating optimal reorder quantities...
                  </td>
                </tr>
              ) : (
                recommendations.slice(0, 25).map((r) => {
                  const key = `${r.facilityId}-${r.medicineId}`;
                  return (
                    <tr key={key} className="hover:bg-[#00FF9C]/5">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#F2FFF8]">{r.medicineName}</div>
                        <div className="text-[11px] text-[#91ADA0]">{r.facilityName}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-[#F2FFF8]">{r.supplier}</div>
                        <div className="text-[11px] font-mono text-[#91ADA0]">{r.leadTimeDays} days</div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-[#F2FFF8]">
                        {r.currentUsableStock} / {r.minSafetyStock}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-[#00D9A6]">
                        {r.expectedDemand30d} {r.unit}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-[#91ADA0]">
                        {r.pendingPoQuantity}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="font-mono font-bold text-[#00FF9C]">
                          {r.recommendedOrderQty} {r.unit}
                        </div>
                        <div className="text-[11px] font-mono text-[#FFD700]">
                          ${r.estimatedOrderCost.toLocaleString()}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <StatusBadge status={r.urgency} />
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          disabled={busyKey === key}
                          onClick={() => issuePO(r)}
                          className="neon-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                        >
                          <ShoppingCart className="w-3.5 h-3.5" />
                          <span>{busyKey === key ? 'Issuing...' : 'Issue PO'}</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Purchase Orders Ledger */}
      <div className="neon-panel-static rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#00FF9C]/15">
          <h3 className="font-display text-base font-semibold text-[#F2FFF8]">
            Purchase Order Tracking
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#00FF9C]/15 text-[11px] font-medium text-[#91ADA0] bg-[#050D0B]/60">
                <th className="py-3 px-4">PO Number</th>
                <th className="py-3 px-4">Medicine & Facility</th>
                <th className="py-3 px-4 text-right">Quantity</th>
                <th className="py-3 px-4 text-right">Total Cost</th>
                <th className="py-3 px-4">Expected ETA</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Receiving</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#00FF9C]/10 text-xs">
              {orders.map((po) => (
                <tr key={po.id} className="hover:bg-[#00FF9C]/5">
                  <td className="py-3 px-4 font-mono text-[#00D9A6]">{po.po_number}</td>
                  <td className="py-3 px-4">
                    <div className="font-semibold text-[#F2FFF8]">{po.medicine_name}</div>
                    <div className="text-[11px] text-[#91ADA0]">{po.facility_name}</div>
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-[#F2FFF8]">
                    {po.quantity} {po.unit}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-[#FFD700]">
                    ${po.total_cost.toLocaleString()}
                  </td>
                  <td className="py-3 px-4 font-mono text-[#91ADA0]">{po.expected_delivery_date}</td>
                  <td className="py-3 px-4">
                    <StatusBadge status={po.status} />
                  </td>
                  <td className="py-3 px-4 text-right">
                    {po.status !== 'delivered' && po.status !== 'cancelled' ? (
                      <button
                        type="button"
                        disabled={busyKey === po.id}
                        onClick={() => markDelivered(po.id)}
                        className="neon-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs cursor-pointer"
                      >
                        <PackageCheck className="w-3.5 h-3.5 text-[#00FF9C]" />
                        <span>Mark Delivered</span>
                      </button>
                    ) : (
                      <span className="text-[11px] font-mono text-[#00FF9C]">Received</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
