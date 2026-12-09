import React, { useEffect, useState } from 'react';
import { Line } from 'react-chartjs-2';
import { Cpu, Calculator, CalendarClock, TrendingUp } from 'lucide-react';
import './ChartSetup.ts';
import { api } from '../lib/api.ts';
import { StatusBadge } from './StatusBadge.tsx';
import type { ForecastPrediction } from '../types.ts';

interface PredictionsViewProps {
  facilityFilter: number | null;
}

interface SeriesDetail {
  history: Array<{ date: string; units: number }>;
  forecast30: Array<{
    date: string;
    mlPredicted: number;
    upperBound: number;
    lowerBound: number;
    ruleBaseline: number;
  }>;
  modelMeta: {
    algorithm: string;
    r2: number;
    rmse: number;
    monthlyTrendSlope: number;
  };
}

export function PredictionsView({ facilityFilter }: PredictionsViewProps) {
  const [predictions, setPredictions] = useState<ForecastPrediction[]>([]);
  const [selected, setSelected] = useState<ForecastPrediction | null>(null);
  const [detail, setDetail] = useState<SeriesDetail | null>(null);
  const [riskFilter, setRiskFilter] = useState<string>('ALL');
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);

  useEffect(() => {
    setLoading(true);
    const qs = facilityFilter ? `?facilityId=${facilityFilter}` : '';
    api
      .get<{ predictions: ForecastPrediction[] }>(`/api/predictions${qs}`)
      .then((res) => {
        setPredictions(res.predictions);
        if (res.predictions.length > 0) {
          setSelected(res.predictions[0]);
        }
      })
      .finally(() => setLoading(false));
  }, [facilityFilter]);

  useEffect(() => {
    if (!selected) return;
    setDetailLoading(true);
    api
      .get<SeriesDetail>(
        `/api/predictions/detail?medicineId=${selected.medicineId}&facilityId=${selected.facilityId}`
      )
      .then(setDetail)
      .finally(() => setDetailLoading(false));
  }, [selected]);

  const visible = predictions.filter((p) =>
    riskFilter === 'ALL' ? true : p.riskCategory === riskFilter
  );

  const chartData = detail
    ? {
        labels: [
          ...detail.history.map((h) => h.date.slice(5)),
          ...detail.forecast30.map((f) => f.date.slice(5)),
        ],
        datasets: [
          {
            label: 'Actual Daily Consumption',
            data: [
              ...detail.history.map((h) => h.units),
              ...detail.forecast30.map(() => null),
            ],
            borderColor: '#00FF9C',
            backgroundColor: 'rgba(0, 255, 156, 0.12)',
            tension: 0.25,
            pointRadius: 2,
          },
          {
            label: 'ML Model Forecast (Ridge + Seasonal)',
            data: [
              ...detail.history.map(() => null),
              ...detail.forecast30.map((f) => f.mlPredicted),
            ],
            borderColor: '#FFD700',
            backgroundColor: 'rgba(255, 215, 0, 0.1)',
            fill: false,
            tension: 0.28,
            pointRadius: 2.5,
          },
          {
            label: '90% Upper Demand Bound',
            data: [
              ...detail.history.map(() => null),
              ...detail.forecast30.map((f) => f.upperBound),
            ],
            borderColor: 'rgba(255, 77, 109, 0.55)',
            borderDash: [4, 4],
            pointRadius: 0,
            fill: false,
          },
          {
            label: 'Rule-Based Constant Avg',
            data: [
              ...detail.history.map(() => null),
              ...detail.forecast30.map((f) => f.ruleBaseline),
            ],
            borderColor: '#00D9A6',
            borderDash: [6, 3],
            pointRadius: 0,
            fill: false,
          },
        ],
      }
    : null;

  return (
    <div className="space-y-6">
      {/* Methodology Distinction Banner */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="neon-panel rounded-2xl p-5 flex items-start gap-4">
          <div className="w-10 h-10 rounded-xl bg-[#FFD700]/15 border border-[#FFD700]/45 flex items-center justify-center shrink-0">
            <Cpu className="w-5 h-5 text-[#FFD700]" />
          </div>
          <div>
            <h3 className="font-display text-sm font-bold text-[#FFD700]">
              ML Model Prediction (Ridge Trend + 7-Day Seasonality)
            </h3>
            <p className="text-xs text-[#91ADA0] mt-1 leading-relaxed">
              Trained on 270 days of facility consumption history to estimate monthly slope, day-of-week demand curves, residual RMSE, and Gaussian lead-time shortage probability.
            </p>
          </div>
        </div>

        <div className="neon-panel rounded-2xl p-5 flex items-start gap-4">
          <div className="w-10 h-10 rounded-xl bg-[#00D9A6]/15 border border-[#00D9A6]/45 flex items-center justify-center shrink-0">
            <Calculator className="w-5 h-5 text-[#00D9A6]" />
          </div>
          <div>
            <h3 className="font-display text-sm font-bold text-[#00D9A6]">
              Rule-Based Baseline Estimate
            </h3>
            <p className="text-xs text-[#91ADA0] mt-1 leading-relaxed">
              Deterministic ratio <span className="font-mono text-[#F2FFF8]">Days = Usable Stock / Average Daily Consumption</span> shown alongside ML predictions for transparent comparison.
            </p>
          </div>
        </div>
      </div>

      {/* Selected SKU Interactive Drilldown */}
      {selected && (
        <div className="neon-panel-static rounded-2xl p-6 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="font-display text-xl font-bold text-[#F2FFF8]">
                  {selected.medicineName}
                </h2>
                <StatusBadge status={selected.riskCategory} />
              </div>
              <p className="text-xs text-[#91ADA0] mt-1 font-mono">
                {selected.facilityName} · {selected.medicineCode} · Usable Stock: {selected.usableStock} {selected.unit} · Safety Floor: {selected.minSafetyStock}
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-xl bg-[#050D0B] border border-[#00FF9C]/25">
                <div className="text-[11px] text-[#91ADA0]">ML Days Left</div>
                <div className="font-mono text-lg font-bold text-[#FFD700]">
                  {selected.mlDaysRemaining}d
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[#050D0B] border border-[#00D9A6]/25">
                <div className="text-[11px] text-[#91ADA0]">Rule Estimate</div>
                <div className="font-mono text-lg font-bold text-[#00D9A6]">
                  {selected.ruleDaysRemaining}d
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[#050D0B] border border-[#FF4D6D]/30">
                <div className="text-[11px] text-[#91ADA0]">Shortage Prob.</div>
                <div className="font-mono text-lg font-bold text-[#FF4D6D]">
                  {selected.mlShortageProbabilityPct}%
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[#050D0B] border border-[#00FF9C]/25">
                <div className="text-[11px] text-[#91ADA0]">Model Fit R² / RMSE</div>
                <div className="font-mono text-sm font-bold text-[#00FF9C] mt-1">
                  {selected.mlModelR2} / {selected.mlModelRmse}
                </div>
              </div>
            </div>
          </div>

          <div className="h-72">
            {detailLoading || !chartData ? (
              <div className="h-full flex items-center justify-center text-xs text-[#91ADA0]">
                Evaluating 270-day historical demand model...
              </div>
            ) : (
              <Line
                data={chartData}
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
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-[#00FF9C]/15 text-xs">
            <div className="flex items-center gap-2 text-[#F2FFF8]">
              <CalendarClock className="w-4 h-4 text-[#00FF9C]" />
              <span>
                Predicted Stockout:{' '}
                <strong className="font-mono text-[#FF4D6D]">
                  {selected.mlStockoutDate ?? '> 180 days'}
                </strong>{' '}
                · Recommended Reorder By:{' '}
                <strong className="font-mono text-[#FFD700]">
                  {selected.mlRecommendedReorderDate ?? 'Routine cycle'}
                </strong>
              </span>
            </div>
            <div className="flex items-center gap-2 text-[#91ADA0]">
              <TrendingUp className="w-4 h-4 text-[#00D9A6]" />
              <span>
                30-Day ML Demand: <strong className="font-mono text-[#F2FFF8]">{selected.mlDemandNext30Days} {selected.unit}</strong> ({selected.mlTrendSlopePerMonth >= 0 ? '+' : ''}{selected.mlTrendSlopePerMonth}/mo slope)
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Predictions Matrix Table */}
      <div className="neon-panel-static rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#00FF9C]/15 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-semibold text-[#F2FFF8]">
              Network Stockout Forecast Matrix
            </h3>
            <p className="text-xs text-[#91ADA0]">
              Click any row to inspect the 45-day actual vs 30-day ML forecast curve
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#050D0B] border border-[#00FF9C]/20">
            {['ALL', 'CRITICAL', 'WARNING', 'NORMAL', 'SURPLUS'].map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setRiskFilter(tab)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  riskFilter === tab
                    ? 'bg-[#00FF9C] text-[#050D0B]'
                    : 'text-[#91ADA0] hover:text-[#F2FFF8]'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#00FF9C]/15 text-[11px] font-medium text-[#91ADA0] bg-[#050D0B]/60">
                <th className="py-3 px-4">Medicine & Facility</th>
                <th className="py-3 px-4 text-right">Usable Stock</th>
                <th className="py-3 px-4 text-right">Rule Days</th>
                <th className="py-3 px-4 text-right">ML Days</th>
                <th className="py-3 px-4 text-right">Shortage Prob.</th>
                <th className="py-3 px-4">Expected Stockout</th>
                <th className="py-3 px-4">Reorder By</th>
                <th className="py-3 px-4">Risk Level</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#00FF9C]/10 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-[#91ADA0]">
                    Running ML stockout models...
                  </td>
                </tr>
              ) : (
                visible.map((p) => {
                  const isSelected =
                    selected?.medicineId === p.medicineId && selected?.facilityId === p.facilityId;
                  return (
                    <tr
                      key={`${p.facilityId}-${p.medicineId}`}
                      onClick={() => setSelected(p)}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-[#00FF9C]/12' : 'hover:bg-[#00FF9C]/5'
                      }`}
                    >
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-[#F2FFF8]">{p.medicineName}</div>
                        <div className="text-[11px] text-[#91ADA0]">
                          {p.facilityName} · {p.medicineCode}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-[#F2FFF8]">
                        {p.usableStock} {p.unit}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-[#00D9A6]">
                        {p.ruleDaysRemaining}d
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-bold text-[#FFD700]">
                        {p.mlDaysRemaining}d
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-semibold text-[#FF4D6D]">
                        {p.mlShortageProbabilityPct}%
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[#F2FFF8]">
                        {p.mlStockoutDate ?? 'Stable (>180d)'}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[#FFD700]">
                        {p.mlRecommendedReorderDate ?? 'Routine'}
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusBadge status={p.riskCategory} />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
