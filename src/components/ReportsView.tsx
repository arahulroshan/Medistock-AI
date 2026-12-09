import React, { useEffect, useState } from 'react';
import { FileSpreadsheet, FileText } from 'lucide-react';
import { api, downloadCSV, downloadPDF } from '../lib/api.ts';

type ReportType = 'inventory' | 'stockout' | 'expiry' | 'redistribution' | 'procurement';

const REPORT_CARDS: Array<{
  type: ReportType;
  label: string;
  description: string;
}> = [
  {
    type: 'inventory',
    label: 'Inventory Report',
    description: 'Complete batch ledger with safety stocks, consumption rates, and supplier lead times.',
  },
  {
    type: 'stockout',
    label: 'Stockout Prediction Report',
    description: 'ML days remaining vs rule-based estimate, shortage probability, and reorder dates.',
  },
  {
    type: 'expiry',
    label: 'Expiry Report',
    description: '30/60/90-day shelf-life buckets, quarantined batches, and financial wastage exposure.',
  },
  {
    type: 'redistribution',
    label: 'Redistribution Report',
    description: 'Inter-hospital transfer proposals, transit times, and approval audit trail.',
  },
  {
    type: 'procurement',
    label: 'Procurement Report',
    description: 'Demand-led reorder quantities, pending PO netting, and supplier spend estimates.',
  },
];

export function ReportsView() {
  const [activeType, setActiveType] = useState<ReportType>('inventory');
  const [title, setTitle] = useState('Inventory Master Report');
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    api
      .get<{ title: string; rows: Array<Record<string, unknown>> }>(`/api/reports/${activeType}`)
      .then((res) => {
        setTitle(res.title);
        setRows(res.rows);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load report.'))
      .finally(() => setLoading(false));
  }, [activeType]);

  const columns = rows.length > 0 ? Object.keys(rows[0]) : [];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {REPORT_CARDS.map((card) => {
          const active = activeType === card.type;
          return (
            <button
              key={card.type}
              type="button"
              onClick={() => setActiveType(card.type)}
              className={`text-left p-4 rounded-2xl transition-all cursor-pointer ${
                active
                  ? 'neon-panel border-[#00FF9C] shadow-[0_0_24px_rgba(0,255,156,0.25)]'
                  : 'neon-panel-static opacity-80 hover:opacity-100'
              }`}
            >
              <div className={`text-xs font-bold ${active ? 'text-[#00FF9C]' : 'text-[#F2FFF8]'}`}>
                {card.label}
              </div>
              <p className="text-[11px] text-[#91ADA0] mt-1.5 leading-snug">{card.description}</p>
            </button>
          );
        })}
      </div>

      <div className="neon-panel-static rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#00FF9C]/15 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-[#F2FFF8]">{title}</h2>
            <p className="text-xs font-mono text-[#91ADA0]">
              {rows.length} database records ready for export
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={rows.length === 0}
              onClick={() => downloadCSV(`medistock_${activeType}_report.csv`, rows)}
              className="neon-btn-secondary px-4 py-2 rounded-xl text-xs inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <FileSpreadsheet className="w-4 h-4 text-[#00FF9C]" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              disabled={rows.length === 0}
              onClick={() => downloadPDF(`medistock_${activeType}_report.pdf`, title, rows)}
              className="neon-btn-primary px-4 py-2 rounded-xl text-xs inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <FileText className="w-4 h-4" />
              <span>Export PDF</span>
            </button>
          </div>
        </div>

        {error ? (
          <div className="p-6 text-xs text-[#FF4D6D]">{error}</div>
        ) : (
          <div className="overflow-x-auto max-h-[480px] overflow-y-auto">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 bg-[#091712]">
                <tr className="border-b border-[#00FF9C]/15 text-[11px] font-medium text-[#91ADA0]">
                  {columns.map((col) => (
                    <th key={col} className="py-3 px-4 whitespace-nowrap">
                      {col.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#00FF9C]/10 text-xs">
                {loading ? (
                  <tr>
                    <td colSpan={Math.max(1, columns.length)} className="py-10 text-center text-[#91ADA0]">
                      Building report dataset...
                    </td>
                  </tr>
                ) : (
                  rows.slice(0, 60).map((row, idx) => (
                    <tr key={idx} className="hover:bg-[#00FF9C]/5">
                      {columns.map((col) => (
                        <td key={col} className="py-3 px-4 font-mono text-[#F2FFF8] whitespace-nowrap">
                          {row[col] == null ? '—' : String(row[col])}
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
