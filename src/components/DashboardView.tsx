import React, { useEffect, useState } from 'react';
import { Line, Bar, Doughnut } from 'react-chartjs-2';
import {
  Building2,
  Pill,
  ShieldAlert,
  Clock,
  TrendingUp,
  ArrowLeftRight,
  ArrowUpRight,
} from 'lucide-react';
import './ChartSetup.ts';
import { api } from '../lib/api.ts';
import type { DashboardPayload } from '../types.ts';

function useCountUp(target: number, duration = 650) {
  const [val, setVal] = useState(0);
  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setVal(target);
      return;
    }
    const start = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setVal(Math.round(target * eased));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return val;
}

interface DashboardViewProps {
  facilityFilter: number | null;
  onNavigate: (tab: string) => void;
}

export function DashboardView({ facilityFilter, onNavigate }: DashboardViewProps) {
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    const qs = facilityFilter ? `?facilityId=${facilityFilter}` : '';
    api
      .get<DashboardPayload>(`/api/dashboard${qs}`)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load dashboard.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [facilityFilter]);

  const kpiFacilities = useCountUp(data?.kpis.totalFacilities ?? 0);
  const kpiMedicines = useCountUp(data?.kpis.totalMedicines ?? 0);
  const kpiCritical = useCountUp(data?.kpis.criticalStockouts ?? 0);
  const kpiExpiry = useCountUp(data?.kpis.medicinesNearExpiry ?? 0);
  const kpiSurplus = useCountUp(data?.kpis.surplusUnits ?? 0);
  const kpiRedist = useCountUp(data?.kpis.pendingRedistributions ?? 0);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="neon-panel-static rounded-2xl p-5 h-32 animate-pulse" />
          ))}
        </div>
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          <div className="neon-panel-static rounded-2xl p-6 h-80 animate-pulse" />
          <div className="neon-panel-static rounded-2xl p-6 h-80 animate-pulse" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="neon-panel-critical rounded-2xl p-6 text-sm text-[#FF4D6D]">
        {error || 'Unable to load dashboard telemetry.'}
      </div>
    );
  }

  const trendLabels = [
    ...data.charts.demandTrend.map((d) => d.record_date.slice(5)),
    ...data.charts.demandProjection.map((d) => d.date.slice(5)),
  ];
  const actualSeries = [
    ...data.charts.demandTrend.map((d) => d.total_units),
    ...data.charts.demandProjection.map(() => null),
  ];
  const forecastSeries = [
    ...data.charts.demandTrend.map((d, idx) =>
      idx === data.charts.demandTrend.length - 1 ? d.total_units : null
    ),
    ...data.charts.demandProjection.map((d) => d.predictedUnits),
  ];

  const demandChartData = {
    labels: trendLabels,
    datasets: [
      {
        label: 'Historical Daily Consumption',
        data: actualSeries,
        borderColor: '#00FF9C',
        backgroundColor: 'rgba(0, 255, 156, 0.12)',
        fill: true,
        tension: 0.32,
        pointRadius: 2,
        pointHoverRadius: 5,
      },
      {
        label: '14-Day ML Forecast',
        data: forecastSeries,
        borderColor: '#FFD700',
        backgroundColor: 'rgba(255, 215, 0, 0.08)',
        borderDash: [6, 4],
        fill: true,
        tension: 0.32,
        pointRadius: 2.5,
      },
    ],
  };

  const stockoutChartData = {
    labels: data.charts.topStockoutRisks.map((r) => r.label),
    datasets: [
      {
        label: 'ML Days Remaining',
        data: data.charts.topStockoutRisks.map((r) => r.mlDaysRemaining),
        backgroundColor: data.charts.topStockoutRisks.map((r) =>
          r.riskCategory === 'CRITICAL'
            ? 'rgba(255, 77, 109, 0.85)'
            : r.riskCategory === 'WARNING'
            ? 'rgba(255, 215, 0, 0.85)'
            : 'rgba(0, 255, 156, 0.8)'
        ),
        borderRadius: 6,
      },
      {
        label: 'Rule-Based Estimate',
        data: data.charts.topStockoutRisks.map((r) => r.ruleDaysRemaining),
        backgroundColor: 'rgba(0, 217, 166, 0.38)',
        borderColor: '#00D9A6',
        borderWidth: 1,
        borderRadius: 6,
      },
    ],
  };

  const expiryChartData = {
    labels: ['Expired Quarantine', 'Within 30 Days', '31-60 Days', '61-90 Days', 'Healthy (>90d)'],
    datasets: [
      {
        data: [
          data.charts.expiryBuckets.expired,
          data.charts.expiryBuckets.within30,
          data.charts.expiryBuckets.within60,
          data.charts.expiryBuckets.within90,
          data.charts.expiryBuckets.healthy,
        ],
        backgroundColor: ['#FF4D6D', '#FFD700', '#00D9A6', '#39FF88', 'rgba(0, 255, 156, 0.32)'],
        borderColor: '#050D0B',
        borderWidth: 2,
      },
    ],
  };

  const facilityChartData = {
    labels: data.charts.facilityComparison.map((f) => f.facilityCode),
    datasets: [
      {
        label: 'Available Units',
        data: data.charts.facilityComparison.map((f) => f.totalUnits),
        backgroundColor: 'rgba(0, 255, 156, 0.78)',
        borderRadius: 6,
      },
      {
        label: 'Safety Floor',
        data: data.charts.facilityComparison.map((f) => f.totalSafety),
        backgroundColor: 'rgba(255, 215, 0, 0.65)',
        borderRadius: 6,
      },
    ],
  };

  const kpiCards = [
    {
      label: 'Healthcare Facilities',
      value: kpiFacilities,
      sub: 'Cold-chain & trauma hubs',
      icon: Building2,
      accent: 'text-[#00D9A6]',
      panel: 'neon-panel',
      progress: 100,
      barColor: 'bg-[#00D9A6]',
      target: 'admin',
    },
    {
      label: 'Medicines Tracked',
      value: kpiMedicines,
      sub: 'Active SKU catalog',
      icon: Pill,
      accent: 'text-[#00FF9C]',
      panel: 'neon-panel',
      progress: 100,
      barColor: 'bg-[#00FF9C]',
      target: 'inventory',
    },
    {
      label: 'Critical Stockout Risks',
      value: kpiCritical,
      sub: `${data.kpis.warningStockouts} additional warnings`,
      icon: ShieldAlert,
      accent: 'text-[#FF4D6D] neon-text-critical',
      panel: 'neon-panel-critical',
      progress: Math.min(100, Math.max(18, data.kpis.criticalStockouts * 14)),
      barColor: 'bg-[#FF4D6D]',
      target: 'predictions',
    },
    {
      label: 'Near Expiry Batches',
      value: kpiExpiry,
      sub: 'Expired or < 60 days',
      icon: Clock,
      accent: 'text-[#FFD700] neon-text-gold',
      panel: 'neon-panel-gold',
      progress: Math.min(100, Math.max(15, data.kpis.medicinesNearExpiry * 12)),
      barColor: 'bg-[#FFD700]',
      target: 'expiry',
    },
    {
      label: 'Available Surplus',
      value: kpiSurplus.toLocaleString(),
      sub: 'Units above safety floor',
      icon: TrendingUp,
      accent: 'text-[#00FF9C] neon-text-emerald',
      panel: 'neon-panel',
      progress: 78,
      barColor: 'bg-[#00FF9C]',
      target: 'redistribution',
    },
    {
      label: 'Pending Redistributions',
      value: kpiRedist,
      sub: `${data.kpis.autoMatchedProposals} AI transfer matches`,
      icon: ArrowLeftRight,
      accent: 'text-[#00D9A6]',
      panel: 'neon-panel',
      progress: Math.min(100, Math.max(20, data.kpis.autoMatchedProposals * 18)),
      barColor: 'bg-[#00D9A6]',
      target: 'redistribution',
    },
  ];

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              type="button"
              onClick={() => onNavigate(card.target)}
              className={`${card.panel} rounded-2xl p-5 text-left transition-transform hover:-translate-y-0.5 cursor-pointer flex flex-col justify-between`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#91ADA0] truncate">{card.label}</span>
                <Icon className={`w-4 h-4 shrink-0 ${card.accent}`} />
              </div>
              <div className={`font-mono text-3xl font-bold mt-3 ${card.accent}`}>
                {card.value}
              </div>
              <div className="mt-3 space-y-2">
                <div className="w-full h-1.5 rounded-full bg-[#050D0B] overflow-hidden">
                  <div
                    className={`h-full rounded-full ${card.barColor} transition-all duration-700`}
                    style={{ width: `${card.progress}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-[#91ADA0]">
                  <span className="truncate">{card.sub}</span>
                  <ArrowUpRight className="w-3.5 h-3.5 shrink-0 opacity-70" />
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Primary Charts Row */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 neon-panel-static rounded-2xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="font-display text-base font-semibold text-[#F2FFF8]">
                Medicine Demand Trend & 14-Day Forecast
              </h3>
              <p className="text-xs text-[#91ADA0]">
                Trailing 30-day aggregate consumption with Ridge seasonal projection
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('predictions')}
              className="text-xs font-medium text-[#00FF9C] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Inspect Models
            </button>
          </div>
          <div className="h-72">
            <Line
              data={demandChartData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                interaction: { mode: 'index', intersect: false },
                plugins: {
                  legend: { position: 'top', labels: { boxWidth: 12, color: '#F2FFF8' } },
                },
                scales: {
                  x: { grid: { color: 'rgba(0, 217, 166, 0.08)' } },
                  y: { grid: { color: 'rgba(0, 217, 166, 0.08)' }, beginAtZero: true },
                },
              }}
            />
          </div>
        </div>

        <div className="xl:col-span-5 neon-panel-static rounded-2xl p-6">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="font-display text-base font-semibold text-[#F2FFF8]">
                Stockout Prediction Horizon
              </h3>
              <p className="text-xs text-[#91ADA0]">
                ML model days remaining vs rule-based estimate (lowest 8 SKUs)
              </p>
            </div>
          </div>
          <div className="h-72">
            <Bar
              data={stockoutChartData}
              options={{
                indexAxis: 'y',
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                  legend: { position: 'top', labels: { boxWidth: 12, color: '#F2FFF8' } },
                },
                scales: {
                  x: {
                    grid: { color: 'rgba(0, 217, 166, 0.08)' },
                    title: { display: true, text: 'Days of Supply Remaining', color: '#91ADA0' },
                  },
                  y: { grid: { display: false } },
                },
              }}
            />
          </div>
        </div>
      </div>

      {/* Secondary Charts + Activity Timeline */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 neon-panel-static rounded-2xl p-6">
          <h3 className="font-display text-base font-semibold text-[#F2FFF8]">
            Expiry Monitoring Breakdown
          </h3>
          <p className="text-xs text-[#91ADA0] mb-4">Batch shelf-life distribution</p>
          <div className="h-64 flex items-center justify-center">
            <Doughnut
              data={expiryChartData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                cutout: '64%',
                plugins: {
                  legend: { position: 'bottom', labels: { boxWidth: 10, padding: 12, color: '#F2FFF8' } },
                },
              }}
            />
          </div>
        </div>

        <div className="lg:col-span-4 neon-panel-static rounded-2xl p-6">
          <h3 className="font-display text-base font-semibold text-[#F2FFF8]">
            Facility Inventory Comparison
          </h3>
          <p className="text-xs text-[#91ADA0] mb-4">Total stock vs safety floor per hospital</p>
          <div className="h-64">
            <Bar
              data={facilityChartData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                  legend: { position: 'bottom', labels: { boxWidth: 10, color: '#F2FFF8' } },
                },
                scales: {
                  x: { grid: { display: false } },
                  y: { grid: { color: 'rgba(0, 217, 166, 0.08)' }, beginAtZero: true },
                },
              }}
            />
          </div>
        </div>

        <div className="lg:col-span-4 neon-panel-static rounded-2xl p-6 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-display text-base font-semibold text-[#F2FFF8]">
                Recent Alerts & Activity
              </h3>
              <p className="text-xs text-[#91ADA0]">Audited supply chain events</p>
            </div>
          </div>
          <div className="space-y-3 overflow-y-auto max-h-64 pr-1">
            {data.recentActivities.map((act) => {
              const colorClass =
                act.severity === 'critical'
                  ? 'border-[#FF4D6D]/35 bg-[#FF4D6D]/8'
                  : act.severity === 'warning'
                  ? 'border-[#FFD700]/35 bg-[#FFD700]/8'
                  : act.severity === 'success'
                  ? 'border-[#00FF9C]/35 bg-[#00FF9C]/8'
                  : 'border-[#00D9A6]/25 bg-[#050D0B]/55';
              return (
                <div key={act.id} className={`p-3 rounded-xl border ${colorClass}`}>
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-[#91ADA0]">
                    <span className="truncate">{act.action_type.replace(/_/g, ' ')}</span>
                    <span className="shrink-0">{act.created_at.slice(11, 16)}</span>
                  </div>
                  <p className="text-xs text-[#F2FFF8] mt-1 leading-relaxed">{act.summary}</p>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
