import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, FileDown, Gift, RefreshCw } from 'lucide-react';
import { apiFetch } from '../../utils/api';
import {
  downloadWelfareEligibilitySlipPdf,
  type WelfareSlipPdfInput,
} from '../../utils/v3AuditWelfarePdf';

interface WelfareSlipsResponse {
  summary: {
    total: number;
    queued_esevai: number;
    slip_printed: number;
    delivered: number;
  };
  slips: WelfareSlipPdfInput[];
}

export function ESevaiWelfareSlipQueue() {
  const [data, setData] = useState<WelfareSlipsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const loadSlips = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/v3/governance/welfare-slips');
      if (!res.ok) throw new Error('Unable to fetch welfare slip queue.');
      const payload = (await res.json()) as WelfareSlipsResponse;
      setData(payload);
    } catch (err) {
      setToast({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Failed to load doorstep welfare slips.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSlips();
    const onUpdated = () => {
      void loadSlips();
    };
    window.addEventListener('gv:governance-updated', onUpdated);
    return () => window.removeEventListener('gv:governance-updated', onUpdated);
  }, [loadSlips]);

  const updateSlipStatus = async (
    slip: WelfareSlipPdfInput,
    status: 'SLIP_PRINTED' | 'DELIVERED_AT_DOORSTEP'
  ) => {
    setBusyId(`${slip.id}:${status}`);
    setToast(null);
    try {
      const res = await apiFetch<WelfareSlipsResponse & { ok?: boolean; error?: string }>(
        `/api/v3/governance/welfare-slips/${encodeURIComponent(slip.id)}/status`,
        {
          method: 'POST',
          role: 'ESEVAI_OPERATOR',
          body: {
            status,
            delivered_by:
              status === 'DELIVERED_AT_DOORSTEP'
                ? `Ward ${slip.ward_number} Member & e-Sevai Desk`
                : 'e-Sevai Operator (Somangalam)',
          },
        }
      );
      if (!res.ok || !res.data?.ok) {
        throw new Error(res.error || 'Failed to update slip status.');
      }
      setData({ summary: res.data.summary, slips: res.data.slips });
      window.dispatchEvent(new CustomEvent('gv:governance-updated'));
      setToast({
        tone: 'success',
        text:
          status === 'DELIVERED_AT_DOORSTEP'
            ? `Marked ${slip.slip_code} (${slip.citizen_name}) delivered at doorstep ✓ — PAI 2.0 Grant Meter updated.`
            : `Printed bilingual welfare slip PDF for ${slip.citizen_name} (${slip.slip_code}).`,
      });
    } catch (err) {
      setToast({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Status update failed.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handlePrintSlip = async (slip: WelfareSlipPdfInput) => {
    downloadWelfareEligibilitySlipPdf(slip);
    if (slip.status === 'QUEUED_ESEVAI') {
      await updateSlipStatus(slip, 'SLIP_PRINTED');
    }
  };

  const summary = data?.summary || {
    total: 0,
    queued_esevai: 0,
    slip_printed: 0,
    delivered: 0,
  };
  const slips = data?.slips || [];

  return (
    <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      {/* Header */}
      <div className="px-5 py-4 flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 bg-slate-50/70">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Gift className="w-4 h-4 text-emerald-700 shrink-0" />
            <h3 className="text-sm font-bold text-slate-900">
              Doorstep Welfare Eligibility Slip Queue (Complaint-to-Benefit Saturation)
            </h3>
          </div>
          <p className="text-xs text-slate-600">
            Zero-smartphone citizens matched to unavailed welfare schemes during GramaVani voice calls — print bilingual Tamil/English slips here for doorstep handover.
          </p>
        </div>

        <div className="flex items-center gap-4 text-xs shrink-0">
          <div className="font-mono-tabular text-slate-700">
            <span className="font-semibold text-amber-800">{summary.queued_esevai} Queued</span>
            <span className="mx-1.5 text-slate-400">·</span>
            <span className="font-semibold text-blue-800">{summary.slip_printed} Printed</span>
            <span className="mx-1.5 text-slate-400">·</span>
            <span className="font-semibold text-emerald-800">{summary.delivered} Delivered ✓</span>
          </div>
          <button
            type="button"
            onClick={() => void loadSlips()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 rounded-md transition-colors whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {toast && (
        <div
          className={`px-5 py-2 text-xs font-medium border-b flex items-center justify-between gap-3 ${
            toast.tone === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          <span>{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-[11px] font-semibold underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Operational Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="bg-[#F7F8FA] border-b border-slate-200 text-slate-600">
              <th className="py-2.5 px-4 font-semibold">Citizen &amp; PCN</th>
              <th className="py-2.5 px-4 font-semibold">Matched Scheme (Tamil + English)</th>
              <th className="py-2.5 px-4 font-semibold">Required Documents</th>
              <th className="py-2.5 px-4 font-semibold">Status</th>
              <th className="py-2.5 px-4 font-semibold text-right">e-Sevai &amp; Doorstep Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {loading && slips.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-6 text-center text-slate-500">
                  Loading Doorstep Welfare Eligibility Slip queue...
                </td>
              </tr>
            ) : slips.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-6 text-center text-slate-500">
                  No welfare slips currently queued.
                </td>
              </tr>
            ) : (
              slips.map((slip) => {
                const isDelivered = slip.status === 'DELIVERED_AT_DOORSTEP';
                const isPrinted = slip.status === 'SLIP_PRINTED';

                return (
                  <tr
                    key={slip.id}
                    className={`align-top ${isDelivered ? 'bg-emerald-50/25' : 'hover:bg-slate-50/70'}`}
                  >
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-semibold text-slate-900">{slip.citizen_name}</div>
                      <div className="text-[11px] font-mono-tabular text-blue-800">
                        {slip.pcn_number} · Ward {slip.ward_number}
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono-tabular">
                        {slip.slip_code} · {slip.trigger_complaint_ref}
                      </div>
                    </td>

                    <td className="py-3 px-4 min-w-[230px] max-w-[300px]">
                      <div className="font-semibold text-slate-900">{slip.scheme_name_en}</div>
                      <div className="text-[11px] text-slate-700 mt-0.5">{slip.scheme_name_ta}</div>
                      <div className="text-[11px] font-mono-tabular font-semibold text-emerald-800 mt-0.5">
                        {slip.benefit_value_label}
                      </div>
                    </td>

                    <td className="py-3 px-4 min-w-[200px] max-w-[260px] text-[11px] text-slate-600 leading-snug">
                      {slip.required_docs}
                    </td>

                    <td className="py-3 px-4 whitespace-nowrap">
                      <div
                        className={`text-xs font-semibold ${
                          isDelivered
                            ? 'text-emerald-800'
                            : isPrinted
                              ? 'text-blue-800'
                              : 'text-amber-800'
                        }`}
                      >
                        {isDelivered
                          ? 'DELIVERED AT DOORSTEP ✓'
                          : isPrinted
                            ? 'SLIP PRINTED'
                            : 'QUEUED AT e-SEVAI'}
                      </div>
                      {slip.delivered_by && (
                        <div className="text-[11px] text-slate-500 mt-0.5">{slip.delivered_by}</div>
                      )}
                    </td>

                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex flex-col items-end gap-1.5">
                        <button
                          type="button"
                          disabled={busyId !== null}
                          onClick={() => void handlePrintSlip(slip)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white rounded transition-colors whitespace-nowrap"
                        >
                          <FileDown className="w-3.5 h-3.5" />
                          Print Bilingual Slip PDF
                        </button>

                        {!isDelivered && (
                          <button
                            type="button"
                            disabled={busyId !== null}
                            onClick={() => void updateSlipStatus(slip, 'DELIVERED_AT_DOORSTEP')}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white rounded transition-colors whitespace-nowrap"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {busyId === `${slip.id}:DELIVERED_AT_DOORSTEP`
                              ? 'Updating...'
                              : 'Mark Delivered at Doorstep ✓'}
                          </button>
                        )}
                      </div>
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
