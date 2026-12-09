import React, { useEffect, useState } from 'react';
import { BrainCircuit, Send, ShieldAlert, Info } from 'lucide-react';
import { api } from '../lib/api.ts';
import { StatusBadge } from './StatusBadge.tsx';

interface Briefing {
  id: string;
  priority: string;
  title: string;
  riskExplanation: string;
  recommendedAction: string;
  affectedFacilities: string[];
  expectedBenefit: string;
}

interface GeminiAnalysis {
  summary: string;
  riskExplanation: string;
  recommendedActions: string[];
  affectedFacilities: string[];
  priorityLevel: string;
  expectedBenefit: string;
  governanceNote: string;
}

const PROMPT_SUGGESTIONS = [
  'Which critical shortages at Metro General can be solved today via redistribution?',
  'Summarize top expiry wastage risks and which batches must stay quarantined.',
  'Recommend an immediate 7-day procurement and transfer action plan across all 5 hospitals.',
];

export function AssistantView() {
  const [briefings, setBriefings] = useState<Briefing[]>([]);
  const [question, setQuestion] = useState('');
  const [analysis, setAnalysis] = useState<GeminiAnalysis | null>(null);
  const [loadingBriefings, setLoadingBriefings] = useState(true);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<{ briefings: Briefing[] }>('/api/assistant/briefings')
      .then((res) => setBriefings(res.briefings))
      .finally(() => setLoadingBriefings(false));
  }, []);

  const askAssistant = async (promptText: string) => {
    const q = promptText.trim();
    if (!q) return;
    setQuestion(q);
    setAsking(true);
    setError(null);
    try {
      const res = await api.post<{ analysis: GeminiAnalysis }>('/api/assistant/analyze', {
        question: q,
      });
      setAnalysis(res.analysis);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach AI Decision Assistant.');
    } finally {
      setAsking(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Governance Notice */}
      <div className="neon-panel rounded-2xl p-4 flex items-start gap-3">
        <Info className="w-5 h-5 text-[#00D9A6] shrink-0 mt-0.5" />
        <p className="text-xs text-[#91ADA0] leading-relaxed">
          <strong className="text-[#F2FFF8]">Operational Decision Support Only:</strong> Briefings and AI recommendations are derived strictly from live inventory quantities, statistical demand models, and expiry records. They do not constitute medical validation; all stock transfers and reorders require authorized pharmacist or manager verification.
        </p>
      </div>

      {/* Interactive Gemini AI Query Console */}
      <div className="neon-panel-static rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#00FF9C]/15 border border-[#00FF9C]/45 flex items-center justify-center">
            <BrainCircuit className="w-5 h-5 text-[#00FF9C]" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-[#F2FFF8]">
              AI Supply Decision Assistant
            </h2>
            <p className="text-xs text-[#91ADA0]">
              Ask operational questions grounded in live SQLite inventory, stockout models, and transfer routes
            </p>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            askAssistant(question);
          }}
          className="flex flex-col sm:flex-row gap-3"
        >
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about shortage risks, donor surpluses, cold-chain constraints, or reorder priority..."
            className="flex-1 neon-input rounded-xl px-4 py-3 text-sm"
          />
          <button
            type="submit"
            disabled={asking || question.trim().length < 3}
            className="neon-btn-primary px-5 py-3 rounded-xl text-xs inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            <span>{asking ? 'Analyzing...' : 'Run Analysis'}</span>
          </button>
        </form>

        <div className="flex flex-wrap gap-2">
          {PROMPT_SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              disabled={asking}
              onClick={() => askAssistant(s)}
              className="text-left px-3 py-1.5 rounded-lg bg-[#050D0B] border border-[#00D9A6]/30 text-[11px] text-[#00D9A6] hover:border-[#00FF9C] hover:text-[#00FF9C] transition-colors cursor-pointer"
            >
              {s}
            </button>
          ))}
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-[#FF4D6D]/12 border border-[#FF4D6D]/45 text-xs text-[#FF4D6D] flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {analysis && (
          <div className="p-5 rounded-2xl bg-[#050D0B]/90 border border-[#00FF9C]/40 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-base font-bold text-[#00FF9C]">
                Live AI Decision Brief
              </h3>
              <StatusBadge status={analysis.priorityLevel || 'HIGH'} />
            </div>
            <p className="text-sm text-[#F2FFF8] leading-relaxed">{analysis.summary}</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-3.5 rounded-xl bg-[#091712] border border-[#00FF9C]/15 space-y-1.5">
                <div className="font-semibold text-[#FFD700]">Risk Explanation</div>
                <p className="text-[#91ADA0] leading-relaxed">{analysis.riskExplanation}</p>
              </div>
              <div className="p-3.5 rounded-xl bg-[#091712] border border-[#00FF9C]/15 space-y-1.5">
                <div className="font-semibold text-[#00FF9C]">Expected Benefit</div>
                <p className="text-[#91ADA0] leading-relaxed">{analysis.expectedBenefit}</p>
              </div>
            </div>
            {analysis.recommendedActions?.length > 0 && (
              <div className="text-xs space-y-1.5">
                <div className="font-semibold text-[#F2FFF8]">Recommended Actions</div>
                <ul className="list-disc list-inside space-y-1 text-[#91ADA0]">
                  {analysis.recommendedActions.map((act, idx) => (
                    <li key={idx}>{act}</li>
                  ))}
                </ul>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#00FF9C]/15 text-[11px] text-[#91ADA0]">
              <span>Affected Facilities: {analysis.affectedFacilities?.join(', ')}</span>
              <span>{analysis.governanceNote}</span>
            </div>
          </div>
        )}
      </div>

      {/* Automated Quantitative Risk Briefings */}
      <div className="space-y-4">
        <h3 className="font-display text-base font-bold text-[#F2FFF8]">
          Automated Priority Risk Briefings
        </h3>
        {loadingBriefings ? (
          <div className="neon-panel-static rounded-2xl p-8 text-center text-xs text-[#91ADA0]">
            Compiling operational briefings...
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {briefings.map((b) => (
              <div key={b.id} className="neon-panel rounded-2xl p-5 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <h4 className="font-display text-sm font-bold text-[#F2FFF8]">{b.title}</h4>
                  <StatusBadge status={b.priority} />
                </div>
                <div className="space-y-2 text-xs">
                  <div>
                    <span className="text-[#FFD700] font-semibold">Risk: </span>
                    <span className="text-[#91ADA0]">{b.riskExplanation}</span>
                  </div>
                  <div>
                    <span className="text-[#00FF9C] font-semibold">Recommended Action: </span>
                    <span className="text-[#F2FFF8]">{b.recommendedAction}</span>
                  </div>
                  <div>
                    <span className="text-[#00D9A6] font-semibold">Expected Benefit: </span>
                    <span className="text-[#91ADA0]">{b.expectedBenefit}</span>
                  </div>
                </div>
                <div className="pt-2 border-t border-[#00FF9C]/15 text-[11px] font-mono text-[#91ADA0]">
                  Affected: {b.affectedFacilities.join(' · ')}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
