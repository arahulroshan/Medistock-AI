import React, { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Check, X, Snowflake, Truck, ShieldCheck } from 'lucide-react';
import { api } from '../lib/api.ts';
import { StatusBadge } from './StatusBadge.tsx';
import type { AuthUser, RedistributionProposal, RedistributionRequest } from '../types.ts';

interface RedistributionViewProps {
  user: AuthUser;
}

interface RouteRow {
  id: number;
  from_name: string;
  to_name: string;
  distance_km: number;
  transit_hours: number;
  cold_chain_supported: number;
  max_units_per_dispatch: number;
}

export function RedistributionView({ user }: RedistributionViewProps) {
  const [proposals, setProposals] = useState<RedistributionProposal[]>([]);
  const [requests, setRequests] = useState<RedistributionRequest[]>([]);
  const [routes, setRoutes] = useState<RouteRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | number | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<{
        proposals: RedistributionProposal[];
        requests: RedistributionRequest[];
        routes: RouteRow[];
      }>('/api/redistribution');
      setProposals(res.proposals);
      setRequests(res.requests);
      setRoutes(res.routes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load redistribution engine.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handlePropose = async (p: RedistributionProposal) => {
    setBusyId(p.proposalKey);
    setError(null);
    setActionMsg(null);
    try {
      const res = await api.post<{ requestCode: string }>('/api/redistribution', {
        medicineId: p.medicineId,
        fromFacilityId: p.fromFacilityId,
        toFacilityId: p.toFacilityId,
        batchNumber: p.donorBatchNumber,
        quantity: p.transferableQuantity,
        transitHours: p.transitHours,
        rationale: p.explanation,
      });
      setActionMsg(`Transfer proposal ${res.requestCode} queued for authorized approval.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit transfer proposal.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDecision = async (reqId: number, decision: 'approve' | 'reject' | 'complete') => {
    setBusyId(reqId);
    setError(null);
    setActionMsg(null);
    try {
      await api.post(`/api/redistribution/${reqId}/decision`, { decision });
      setActionMsg(
        decision === 'approve'
          ? 'Transfer approved and facility stock balances updated.'
          : decision === 'complete'
          ? 'Transfer marked delivered.'
          : 'Transfer request rejected.'
      );
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Decision action failed.');
    } finally {
      setBusyId(null);
    }
  };

  const canApprove = user.role === 'Administrator' || user.role === 'Hospital Manager';

  return (
    <div className="space-y-6">
      {actionMsg && (
        <div className="neon-panel rounded-xl p-4 text-xs text-[#00FF9C] flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>{actionMsg}</span>
        </div>
      )}
      {error && (
        <div className="neon-panel-critical rounded-xl p-4 text-xs text-[#FF4D6D]">{error}</div>
      )}

      {/* AI-Matched Donor -> Receiver Proposals */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-[#F2FFF8]">
              Smart Hospital-to-Hospital Matching Proposals
            </h2>
            <p className="text-xs text-[#91ADA0]">
              Protects donor safety floors (&ge;125%), enforces &ge;45-day batch expiry, and validates cold-chain transit routes.
            </p>
          </div>
          <span className="text-xs font-mono text-[#00FF9C]">
            {proposals.length} active optimal matches
          </span>
        </div>

        {loading ? (
          <div className="neon-panel-static rounded-2xl p-8 text-center text-xs text-[#91ADA0]">
            Computing inter-facility surplus and shortage graph...
          </div>
        ) : proposals.length === 0 ? (
          <div className="neon-panel-static rounded-2xl p-8 text-center text-xs text-[#91ADA0]">
            All facilities currently maintain balanced stock positions.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {proposals.map((p) => (
              <div key={p.proposalKey} className="neon-panel rounded-2xl p-5 flex flex-col justify-between space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display text-base font-bold text-[#F2FFF8]">
                        {p.medicineName}
                      </h3>
                      <StatusBadge status={p.priority} />
                    </div>
                    <div className="text-[11px] font-mono text-[#91ADA0] mt-1">
                      {p.medicineCode} · Batch {p.donorBatchNumber} (Exp {p.donorBatchExpiry})
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-mono text-xl font-bold text-[#00FF9C] neon-text-emerald">
                      {p.transferableQuantity} {p.unit}
                    </div>
                    <div className="text-[11px] font-mono text-[#FFD700]">
                      ~${p.estimatedSavings.toLocaleString()} value
                    </div>
                  </div>
                </div>

                {/* Donor -> Receiver Visual Strip */}
                <div className="grid grid-cols-11 items-center gap-2 p-3 rounded-xl bg-[#050D0B]/80 border border-[#00FF9C]/20">
                  <div className="col-span-5">
                    <div className="text-[11px] text-[#00FF9C] font-semibold">Donor Surplus</div>
                    <div className="text-xs font-semibold text-[#F2FFF8] truncate">
                      {p.fromFacilityName}
                    </div>
                    <div className="text-[11px] font-mono text-[#91ADA0]">
                      {p.donorCurrentStock} → {p.donorCurrentStock - p.transferableQuantity} ({p.postTransferDonorDays}d)
                    </div>
                  </div>
                  <div className="col-span-1 flex justify-center">
                    <ArrowRight className="w-4 h-4 text-[#00FF9C]" />
                  </div>
                  <div className="col-span-5 text-right">
                    <div className="text-[11px] text-[#FF4D6D] font-semibold">Critical Receiver</div>
                    <div className="text-xs font-semibold text-[#F2FFF8] truncate">
                      {p.toFacilityName}
                    </div>
                    <div className="text-[11px] font-mono text-[#91ADA0]">
                      {p.receiverCurrentStock} → {p.receiverCurrentStock + p.transferableQuantity} ({p.postTransferReceiverDays}d)
                    </div>
                  </div>
                </div>

                <p className="text-xs text-[#91ADA0] leading-relaxed">{p.explanation}</p>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#00FF9C]/15">
                  <div className="flex items-center gap-3 text-[11px] font-mono text-[#00D9A6]">
                    <span className="inline-flex items-center gap-1">
                      <Truck className="w-3.5 h-3.5" />
                      <span>{p.transitHours}h ({p.distanceKm} km)</span>
                    </span>
                    {p.requiresColdChain && (
                      <span className="inline-flex items-center gap-1 text-[#00FF9C]">
                        <Snowflake className="w-3.5 h-3.5" />
                        <span>Cold-Chain Verified</span>
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={busyId === p.proposalKey}
                    onClick={() => handlePropose(p)}
                    className="neon-btn-primary px-4 py-2 rounded-xl text-xs whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                  >
                    {busyId === p.proposalKey ? 'Submitting...' : 'Create Transfer Proposal'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Approval Queue */}
      <div className="neon-panel-static rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#00FF9C]/15 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-semibold text-[#F2FFF8]">
              Authorized Redistribution Approval Queue
            </h3>
            <p className="text-xs text-[#91ADA0]">
              {canApprove
                ? 'Approve or reject pending inter-hospital transfers (stock updates atomically on approval).'
                : 'Viewing queue as Inventory Officer — Administrator or Hospital Manager approval required.'}
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#00FF9C]/15 text-[11px] font-medium text-[#91ADA0] bg-[#050D0B]/60">
                <th className="py-3 px-4">Request ID</th>
                <th className="py-3 px-4">Medicine & Batch</th>
                <th className="py-3 px-4">Route (Donor → Receiver)</th>
                <th className="py-3 px-4 text-right">Qty</th>
                <th className="py-3 px-4">Requested By</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Governance Decision</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#00FF9C]/10 text-xs">
              {requests.map((r) => (
                <tr key={r.id} className="hover:bg-[#00FF9C]/5">
                  <td className="py-3.5 px-4 font-mono text-[#00D9A6]">{r.request_code}</td>
                  <td className="py-3.5 px-4">
                    <div className="font-semibold text-[#F2FFF8]">{r.medicine_name}</div>
                    <div className="text-[11px] font-mono text-[#91ADA0]">Batch {r.batch_number}</div>
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="text-[#F2FFF8]">
                      {r.from_facility_name} → {r.to_facility_name}
                    </div>
                    <div className="text-[11px] font-mono text-[#91ADA0]">
                      Transit {r.transit_hours}h
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono font-bold text-[#00FF9C]">
                    {r.quantity} {r.unit}
                  </td>
                  <td className="py-3.5 px-4 text-[#91ADA0]">{r.requested_by}</td>
                  <td className="py-3.5 px-4">
                    <StatusBadge status={r.status} />
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    {r.status === 'pending' && canApprove ? (
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          disabled={busyId === r.id}
                          onClick={() => handleDecision(r.id, 'approve')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#00FF9C]/15 border border-[#00FF9C]/50 text-[#00FF9C] hover:bg-[#00FF9C]/25 text-xs font-semibold cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Approve</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyId === r.id}
                          onClick={() => handleDecision(r.id, 'reject')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#FF4D6D]/12 border border-[#FF4D6D]/45 text-[#FF4D6D] hover:bg-[#FF4D6D]/22 text-xs font-semibold cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>Reject</span>
                        </button>
                      </div>
                    ) : r.status === 'approved' && canApprove ? (
                      <button
                        type="button"
                        disabled={busyId === r.id}
                        onClick={() => handleDecision(r.id, 'complete')}
                        className="neon-btn-secondary px-3 py-1.5 rounded-lg text-xs cursor-pointer"
                      >
                        Mark Delivered
                      </button>
                    ) : (
                      <span className="text-[11px] font-mono text-[#91ADA0]">
                        {r.reviewed_by ? `By ${r.reviewed_by}` : 'Awaiting Manager'}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Logistics Constraints Reference */}
      <div className="neon-panel-static rounded-2xl p-5">
        <h3 className="font-display text-sm font-semibold text-[#F2FFF8] mb-3">
          Inter-Facility Logistics & Cold-Chain Transit Constraints
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          {routes.slice(0, 8).map((rt) => (
            <div key={rt.id} className="p-3 rounded-xl bg-[#050D0B] border border-[#00FF9C]/18">
              <div className="font-medium text-[#F2FFF8] truncate">
                {rt.from_name.split(' ')[0]} → {rt.to_name.split(' ')[0]}
              </div>
              <div className="font-mono text-[11px] text-[#00D9A6] mt-1">
                {rt.distance_km} km · {rt.transit_hours}h · Max {rt.max_units_per_dispatch}u
              </div>
              <div className="text-[11px] text-[#91ADA0] mt-0.5">
                {rt.cold_chain_supported ? 'Cold-Chain Equipped' : 'Ambient Logistics Only'}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
