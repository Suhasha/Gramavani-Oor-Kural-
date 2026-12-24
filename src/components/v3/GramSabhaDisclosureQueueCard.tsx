import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Landmark,
  RefreshCw,
  ShieldCheck,
  UploadCloud,
  Users,
} from 'lucide-react';
import {
  downloadGramSabhaDisclosureAgendaPdf,
  type DisclosureDemandPdfItem,
} from '../../utils/v3DisclosurePdf';

interface InfoDeskSummaryStats {
  total_queries: number;
  grounded_verified_count: number;
  refusal_protected_count: number;
  disclosure_demands_open: number;
  disclosure_demands_resolved: number;
  published_wards_count: number;
}

interface InfoDeskSummaryPayload {
  stats: InfoDeskSummaryStats;
  demands: DisclosureDemandPdfItem[];
}

function getDefaultPublishPreset(wardNumber: number, topic: string): {
  sanctioned_amount_inr: number;
  contractor_name: string;
  work_description: string;
  scheme_source: string;
} {
  if (wardNumber === 3) {
    return {
      sanctioned_amount_inr: 28500,
      contractor_name: 'Kanchi Solar & Civil Infra Works',
      work_description: 'Ward 3 Streetlight & Culvert Upgrade',
      scheme_source: '15th FC Untied Grant (40%)',
    };
  }
  if (wardNumber === 6) {
    return {
      sanctioned_amount_inr: 64000,
      contractor_name: 'Palar Rural Road & Culvert Builders',
      work_description: 'Ward 6 Cement Road & Culvert Strengthening',
      scheme_source: '15th FC Untied Grant (40%) + State Rural Roads',
    };
  }
  return {
    sanctioned_amount_inr: 32000,
    contractor_name: 'Somangalam Approved Civic Works Contractor',
    work_description: topic || `Ward ${wardNumber} Sanctioned Civic Works`,
    scheme_source: '15th FC Tied/Untied Grant',
  };
}

export function GramSabhaDisclosureQueueCard() {
  const [summary, setSummary] = useState<InfoDeskSummaryPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [publishingId, setPublishingId] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadSummary = useCallback(async () => {
    setLoading(true);
    try {
      const resp = await fetch('/api/v3/infodesk/summary');
      if (resp.ok) {
        const data = (await resp.json()) as InfoDeskSummaryPayload;
        setSummary(data);
      }
    } catch {
      setErrorMsg('Unable to refresh Gram Sabha disclosure queue.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSummary();
    const onUpdated = () => {
      void loadSummary();
    };
    window.addEventListener('gv:infodesk-updated', onUpdated);
    return () => {
      window.removeEventListener('gv:infodesk-updated', onUpdated);
    };
  }, [loadSummary]);

  const handlePublishDemand = async (demand: DisclosureDemandPdfItem) => {
    setErrorMsg(null);
    setStatusNotice(null);
    setPublishingId(demand.id);
    const preset = getDefaultPublishPreset(demand.ward_number, demand.requested_topic);

    try {
      const resp = await fetch(`/api/v3/infodesk/disclosure-demands/${encodeURIComponent(demand.id)}/publish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(preset),
      });
      const data = (await resp.json()) as {
        ok: boolean;
        error?: string;
        summary?: InfoDeskSummaryPayload;
      };
      if (!resp.ok || !data.ok) {
        setErrorMsg(data.error || 'Failed to publish ward budget record to e-GramSwaraj.');
        return;
      }
      if (data.summary) {
        setSummary(data.summary);
      } else {
        await loadSummary();
      }
      setStatusNotice(
        `Published ${preset.work_description} (₹${preset.sanctioned_amount_inr.toLocaleString('en-IN')} · ${preset.contractor_name}) on e-GramSwaraj! Re-querying Ward ${demand.ward_number} in Module A now returns a 100% grounded verified answer.`
      );
      window.dispatchEvent(new CustomEvent('gv:infodesk-updated'));
    } catch {
      setErrorMsg('Server unreachable while publishing ward record.');
    } finally {
      setPublishingId(null);
    }
  };

  if (!summary && loading) {
    return (
      <section className="bg-white border border-slate-200 rounded-lg p-5 text-xs text-slate-500">
        Loading Citizen-Triggered Gram Sabha Public Disclosure Demands (Press 5 Transparency Loop)...
      </section>
    );
  }

  if (!summary) return null;

  const { stats, demands } = summary;

  return (
    <section
      aria-label="Citizen-Triggered Gram Sabha Public Disclosure Demands"
      className="bg-white border border-slate-200 rounded-lg overflow-hidden"
    >
      {/* Header & Action Bar */}
      <div className="px-5 py-4 flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 bg-slate-50/70">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Landmark className="w-4 h-4 text-emerald-700 shrink-0" />
            <h2 className="text-base font-bold text-slate-900">
              Citizen-Triggered Gram Sabha Public Disclosure Demands (Press 5 Transparency Loop · v3.0F)
            </h2>
          </div>
          <p className="text-xs text-slate-600">
            Zero-hallucination accountability loop: whenever an unpublished ward budget is queried on 2G voice, refusal triggers a formal Gram Sabha disclosure demand until published live on e-GramSwaraj.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => downloadGramSabhaDisclosureAgendaPdf(demands)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-md transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Download Gram Sabha Disclosure Agenda PDF
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadSummary()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 rounded-md transition-colors whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Top KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 border-b border-slate-200">
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">
            Total Press-5 Voice Queries Answered
          </div>
          <div className="mt-1 text-2xl font-bold font-mono-tabular text-slate-900">
            {stats.total_queries}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-600">
            {stats.grounded_verified_count} verified e-GramSwaraj readouts
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">
            Zero-Hallucination Refusals Protected
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono-tabular text-emerald-700">
              {stats.refusal_protected_count}
            </span>
            <span className="text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
              100% Grounded
            </span>
          </div>
          <div className="mt-0.5 text-[11px] text-slate-600">
            Zero fabricated budgets or estimates
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">
            Open Gram Sabha Disclosure Demands
          </div>
          <div className="mt-1 text-2xl font-bold font-mono-tabular text-amber-700">
            {stats.disclosure_demands_open}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-600">
            Queued for Jan 26, 2027 Gram Sabha
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">
            Records Newly Published
          </div>
          <div className="mt-1 text-2xl font-bold font-mono-tabular text-blue-700">
            {stats.disclosure_demands_resolved}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-600">
            {stats.published_wards_count} ward budget records live on e-GramSwaraj
          </div>
        </div>
      </div>

      {/* Live Status / Error Banners */}
      {statusNotice && (
        <div className="mx-5 mt-4 rounded-md bg-emerald-50 border border-emerald-300 px-3.5 py-2.5 flex items-center gap-2 text-xs text-emerald-950 font-medium">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>{statusNotice}</span>
        </div>
      )}
      {errorMsg && (
        <div className="mx-5 mt-4 rounded-md bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-800">
          {errorMsg}
        </div>
      )}

      {/* Disclosure Demand Table */}
      <div className="overflow-x-auto mt-2">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="bg-[#F7F8FA] border-y border-slate-200 text-slate-600">
              <th className="py-2.5 px-4 font-semibold">Demand Code</th>
              <th className="py-2.5 px-4 font-semibold">Ward</th>
              <th className="py-2.5 px-4 font-semibold">
                Requested Topic &amp; Citizen Voice Query
              </th>
              <th className="py-2.5 px-4 font-semibold text-center">Co-Signs</th>
              <th className="py-2.5 px-4 font-semibold">Status</th>
              <th className="py-2.5 px-4 font-semibold text-right">
                Proactive e-GramSwaraj Resolution
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {demands.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-6 px-4 text-center text-slate-500">
                  No Gram Sabha public disclosure demands logged yet. Query an unpublished ward (Ward 3) in Module A to test the Zero-Hallucination Disclosure Loop.
                </td>
              </tr>
            ) : (
              demands.map((d) => {
                const isPublished = d.status === 'PUBLISHED_ON_EGRAMSWARAJ';
                const preset = getDefaultPublishPreset(d.ward_number, d.requested_topic);
                return (
                  <tr key={d.id} className="hover:bg-slate-50/70 align-top">
                    <td className="py-3 px-4 font-mono-tabular font-bold text-slate-900 whitespace-nowrap">
                      <div>{d.demand_code}</div>
                      <div className="text-[10px] font-normal text-slate-500 mt-0.5">
                        {d.caller_phone}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono-tabular font-semibold text-slate-900 whitespace-nowrap">
                      Ward {d.ward_number}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{d.requested_topic}</div>
                      <div className="text-[11px] text-slate-600 mt-0.5">
                        Voice Query: &ldquo;{d.caller_query_text}&rdquo;
                      </div>
                    </td>
                    <td className="py-3 px-4 text-center whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono-tabular font-bold text-slate-800">
                        <Users className="w-3 h-3 text-slate-600" />
                        {d.co_sign_count}
                      </span>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {isPublished ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-50 border border-emerald-300 text-emerald-900 font-bold text-[11px]">
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                          PUBLISHED ON e-GRAMSWARAJ ✓
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-amber-50 border border-amber-300 text-amber-950 font-bold text-[11px]">
                          QUEUED FOR GRAM SABHA
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {isPublished ? (
                        <div className="text-[11px] font-medium text-emerald-800">
                          Live in Module A Press-5 Desk ✓
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={publishingId !== null}
                          onClick={() => void handlePublishDemand(d)}
                          title={`Publish ${preset.work_description} (₹${preset.sanctioned_amount_inr.toLocaleString('en-IN')})`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white rounded-md transition-colors cursor-pointer"
                        >
                          <UploadCloud className="w-3.5 h-3.5" />
                          {publishingId === d.id
                            ? 'Publishing...'
                            : `Publish Ward Budget to e-GramSwaraj (₹${preset.sanctioned_amount_inr.toLocaleString('en-IN')})`}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
