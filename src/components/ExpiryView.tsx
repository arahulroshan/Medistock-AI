import React, { useEffect, useState } from 'react';
import { Bar } from 'react-chartjs-2';
import { ShieldBan, AlertTriangle, DollarSign, CheckCircle2 } from 'lucide-react';
import './ChartSetup.ts';
import { api } from '../lib/api.ts';
import { StatusBadge } from './StatusBadge.tsx';
import type { ExpiryBatchInsight } from '../types.ts';

interface ExpiryViewProps {
  facilityFilter: number | null;
}

export function ExpiryView({ facilityFilter }: ExpiryViewProps) {
  const [items, setItems] = useState<ExpiryBatchInsight[]>([]);
  const [summary, setSummary] = useState({
    expiredCount: 0,
    within30Count: 0,
    within60Count: 0,
    within90Count: 0,
    totalWastageValue: 0,
    totalWastageUnits: 0,
  });
  const [bucketFilter, setBucketFilter] = useState<string>('ALL');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const qs = facilityFilter ? `?facilityId=${facilityFilter}` : '';
    api
      .get<{ items: ExpiryBatchInsight[]; summary: typeof summary }>(`/api/expiry${qs}`)
      .then((res) => {
        setItems(res.items);
        setSummary(res.summary);
      })
      .finally(() => setLoading(false));
  }, [facilityFilter]);

  const filtered = items.filter((item) => {
    if (bucketFilter === 'ALL') return item.bucket !== 'HEALTHY';
    return item.bucket === bucketFilter;
  });

  const wastageByBucket = ['EXPIRED', 'WITHIN_30', 'WITHIN_60', 'WITHIN_90'].map((b) =>
    Number(
      items
        .filter((i) => i.bucket === b)
        .reduce((acc, i) => acc + i.estimatedWastageValue, 0)
        .toFixed(2)
    )
  );

  const chartData = {
    labels: ['Expired Quarantine', 'Within 30 Days', '31-60 Days', '61-90 Days'],
    datasets: [
      {
        label: 'Potential Wastage Exposure ($)',
        data: wastageByBucket,
        backgroundColor: ['#FF4D6D', '#FFD700', '#00D9A6', '#39FF88'],
        borderRadius: 8,
      },
    ],
  };

  return (
    <div className="space-y-6">
      {/* Safety Policy Banner */}
      <div className="neon-panel-critical rounded-2xl p-4 flex items-center gap-3">
        <ShieldBan className="w-5 h-5 text-[#FF4D6D] shrink-0" />
        <p className="text-xs text-[#F2FFF8]">
          <strong className="text-[#FF4D6D]">Zero-Transfer Safety Guardrail:</strong> Expired batches and batches with under 45 days of remaining shelf life are automatically blocked from inter-hospital redistribution recommendations.
        </p>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="neon-panel-critical rounded-2xl p-5">
          <div className="text-xs text-[#91ADA0]">Expired Quarantine</div>
          <div className="font-mono text-3xl font-bold text-[#FF4D6D] mt-2">
            {summary.expiredCount}
          </div>
          <div className="text-[11px] text-[#91ADA0] mt-1">Blocked from clinical use</div>
        </div>
        <div className="neon-panel-gold rounded-2xl p-5">
          <div className="text-xs text-[#91ADA0]">Expiring ≤ 30 Days</div>
          <div className="font-mono text-3xl font-bold text-[#FFD700] mt-2">
            {summary.within30Count}
          </div>
          <div className="text-[11px] text-[#91ADA0] mt-1">Immediate FEFO issue</div>
        </div>
        <div className="neon-panel rounded-2xl p-5">
          <div className="text-xs text-[#91ADA0]">Expiring 31–60 Days</div>
          <div className="font-mono text-3xl font-bold text-[#00D9A6] mt-2">
            {summary.within60Count}
          </div>
          <div className="text-[11px] text-[#91ADA0] mt-1">Accelerated utilization</div>
        </div>
        <div className="neon-panel rounded-2xl p-5">
          <div className="text-xs text-[#91ADA0]">Expiring 61–90 Days</div>
          <div className="font-mono text-3xl font-bold text-[#39FF88] mt-2">
            {summary.within90Count}
          </div>
          <div className="text-[11px] text-[#91ADA0] mt-1">Monitor rotation</div>
        </div>
        <div className="neon-panel-gold rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#91ADA0]">Est. Wastage Exposure</span>
            <DollarSign className="w-4 h-4 text-[#FFD700]" />
          </div>
          <div className="font-mono text-3xl font-bold text-[#FFD700] neon-text-gold mt-2">
            ${summary.totalWastageValue.toLocaleString()}
          </div>
          <div className="text-[11px] text-[#91ADA0] mt-1">
            {summary.totalWastageUnits} units at risk before consumption
          </div>
        </div>
      </div>

      {/* Chart + Table */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-4 neon-panel-static rounded-2xl p-6">
          <h3 className="font-display text-base font-semibold text-[#F2FFF8]">
            Wastage Value by Expiry Window
          </h3>
          <p className="text-xs text-[#91ADA0] mb-4">
            Projected unconsumed stock value before batch expiration
          </p>
          <div className="h-64">
            <Bar
              data={chartData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                  x: { grid: { display: false } },
                  y: { grid: { color: 'rgba(0, 217, 166, 0.08)' }, beginAtZero: true },
                },
              }}
            />
          </div>
        </div>

        <div className="xl:col-span-8 neon-panel-static rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#00FF9C]/15 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-semibold text-[#F2FFF8]">
                Batch-Wise Expiry Monitoring
              </h3>
              <p className="text-xs text-[#91ADA0]">Actionable shelf-life & safe handling guidance</p>
            </div>
            <div className="flex items-center gap-1 p-1 rounded-xl bg-[#050D0B] border border-[#00FF9C]/20">
              {[
                { key: 'ALL', label: 'All At-Risk' },
                { key: 'EXPIRED', label: 'Expired' },
                { key: 'WITHIN_30', label: '≤ 30d' },
                { key: 'WITHIN_60', label: '31-60d' },
                { key: 'WITHIN_90', label: '61-90d' },
                { key: 'HEALTHY', label: '> 90d' },
              ].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setBucketFilter(t.key)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                    bucketFilter === t.key
                      ? 'bg-[#00FF9C] text-[#050D0B]'
                      : 'text-[#91ADA0] hover:text-[#F2FFF8]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto max-h-96 overflow-y-auto">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 bg-[#091712]">
                <tr className="border-b border-[#00FF9C]/15 text-[11px] font-medium text-[#91ADA0]">
                  <th className="py-3 px-4">Medicine & Batch</th>
                  <th className="py-3 px-4">Facility</th>
                  <th className="py-3 px-4 text-right">Qty</th>
                  <th className="py-3 px-4">Expiry</th>
                  <th className="py-3 px-4 text-right">Est. Wastage</th>
                  <th className="py-3 px-4">Transfer Eligible</th>
                  <th className="py-3 px-4">Recommended Safe Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#00FF9C]/10 text-xs">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-[#91ADA0]">
                      Scanning batch expiry dates...
                    </td>
                  </tr>
                ) : filtered.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-[#91ADA0]">
                      No batches in this expiry window.
                    </td>
                  </tr>
                ) : (
                  filtered.map((item) => (
                    <tr key={item.batchId} className="hover:bg-[#00FF9C]/5">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#F2FFF8]">{item.medicineName}</div>
                        <div className="text-[11px] font-mono text-[#00D9A6]">{item.batchNumber}</div>
                      </td>
                      <td className="py-3 px-4 text-[#F2FFF8]">{item.facilityName}</td>
                      <td className="py-3 px-4 text-right font-mono text-[#F2FFF8]">
                        {item.availableQuantity} {item.unit}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-mono text-[#F2FFF8]">{item.expiryDate}</div>
                        <div
                          className={`text-[11px] font-mono ${
                            item.daysUntilExpiry < 0 ? 'text-[#FF4D6D]' : 'text-[#FFD700]'
                          }`}
                        >
                          {item.daysUntilExpiry < 0
                            ? `${Math.abs(item.daysUntilExpiry)}d expired`
                            : `${item.daysUntilExpiry}d left`}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-[#FFD700]">
                        ${item.estimatedWastageValue.toLocaleString()}
                      </td>
                      <td className="py-3 px-4">
                        {item.transferEligible ? (
                          <span className="inline-flex items-center gap-1 text-[#00FF9C] font-medium">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Eligible</span>
                          </span>
                        ) : (
                          <StatusBadge status="EXPIRED" />
                        )}
                      </td>
                      <td className="py-3 px-4 text-[#91ADA0] max-w-xs">{item.recommendedAction}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
