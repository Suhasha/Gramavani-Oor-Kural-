import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  FileDown,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { apiFetch } from '../../utils/api';
import {
  downloadCagAuditShieldPdf,
  type CagAuditShieldPdfInput,
} from '../../utils/v3AuditWelfarePdf';

interface ShgAuditSummary {
  total: number;
  cag_shield_verified: number;
  contested_closures: number;
  awaiting_audit: number;
  shield_rate_pct: number;
}

interface ShgAuditsResponse {
  summary: ShgAuditSummary;
  audits: CagAuditShieldPdfInput[];
}

export function ShgAuditShieldPanel() {
  const [data, setData] = useState<ShgAuditsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const loadAudits = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/v3/governance/audits', { method: 'GET' });
      if (!res.ok) throw new Error('Unable to load Mahalir Thittam PLF SHG audits.');
      const payload = (await res.json()) as ShgAuditsResponse;
      setData(payload);
    } catch (err) {
      setToast({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Failed to load SHG social audits.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAudits();
    const onUpdated = () => {
      void loadAudits();
    };
    window.addEventListener('gv:governance-updated', onUpdated);
    return () => window.removeEventListener('gv:governance-updated', onUpdated);
  }, [loadAudits]);

  const handleRecordVerdict = async (
    audit: CagAuditShieldPdfInput,
    verdict: 'CONFIRMED' | 'DISPUTED'
  ) => {
    setBusyId(`${audit.id}:${verdict}`);
    setToast(null);
    try {
      const peerConfirm = verdict === 'CONFIRMED' ? Math.max(2, audit.peer_confirm_count || 3) : 1;
      const peerDispute = verdict === 'DISPUTED' ? Math.max(2, audit.peer_dispute_count || 2) : 0;

      const res = await apiFetch<{
        ok?: boolean;
        audit?: CagAuditShieldPdfInput;
        summary?: ShgAuditSummary;
        audits?: CagAuditShieldPdfInput[];
        error?: string;
      }>(`/api/v3/governance/audits/${encodeURIComponent(audit.id)}/record-verdict`, {
        method: 'POST',
        role: 'GP_SECRETARY',
        body: {
          shg_verdict: verdict,
          peer_confirm_count: peerConfirm,
          peer_dispute_count: peerDispute,
        },
      });

      if (!res.ok || !res.data?.ok) {
        throw new Error(res.error || 'Failed to record SHG social audit verdict.');
      }

      if (res.data.summary && res.data.audits) {
        setData({ summary: res.data.summary, audits: res.data.audits });
      } else {
        await loadAudits();
      }

      window.dispatchEvent(new CustomEvent('gv:governance-updated'));

      setToast({
        tone: verdict === 'CONFIRMED' ? 'success' : 'error',
        text:
          verdict === 'CONFIRMED'
            ? `CAG Audit Shield granted for ${audit.audit_code} (${res.data.audit?.shield_hash || 'VERIFIED'}). PAI 2.0 Grant Meter updated live.`
            : `Contested Closure flagged on ${audit.audit_code} — unilateral closure and final payout blocked.`,
      });
    } catch (err) {
      setToast({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Unable to record verdict.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const summary = data?.summary || {
    total: 0,
    cag_shield_verified: 0,
    contested_closures: 0,
    awaiting_audit: 0,
    shield_rate_pct: 0,
  };
  const audits = data?.audits || [];

  return (
    <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      {/* Header */}
      <div className="px-5 py-4 flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 bg-slate-50/70">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
            <h2 className="text-base font-bold text-slate-900">
              Mahalir Thittam (PLF) Certified SHG Social Audit &amp; CAG Audit Shield (v3.0C)
            </h2>
          </div>
          <p className="text-xs text-slate-600">
            Independent 5-member PLF SHG Social Audit Committee (TN G.O. 125) + 3-peer ward voice poll — blocks fake closures while shielding honest GP Secretaries from false complaints.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadAudits()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 rounded-md transition-colors whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Audits
        </button>
      </div>

      {/* Inline Toast */}
      {toast && (
        <div
          className={`px-5 py-2.5 text-xs font-medium border-b flex items-center justify-between gap-3 ${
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

      {/* Top KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 border-b border-slate-200">
        <div className="p-4">
          <div className="text-xs font-medium text-slate-600">CAG Shielded Closures ✓</div>
          <div className="mt-1 text-2xl font-bold font-mono-tabular text-emerald-700">
            {summary.cag_shield_verified}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">Tamper-evident hash issued</div>
        </div>
        <div className="p-4">
          <div className="text-xs font-medium text-slate-600">Contested Closures Blocked 🚨</div>
          <div className="mt-1 text-2xl font-bold font-mono-tabular text-red-700">
            {summary.contested_closures}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">Unilateral payout halted</div>
        </div>
        <div className="p-4">
          <div className="text-xs font-medium text-slate-600">Awaiting SHG Voice Check</div>
          <div className="mt-1 text-2xl font-bold font-mono-tabular text-amber-700">
            {summary.awaiting_audit}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">Ready for 1-click PLF verdict</div>
        </div>
        <div className="p-4">
          <div className="text-xs font-medium text-slate-600">Audit Shield Rate (%)</div>
          <div className="mt-1 text-2xl font-bold font-mono-tabular text-slate-900">
            {summary.shield_rate_pct.toFixed(1)}%
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            Across {summary.total} PLF audited works
          </div>
        </div>
      </div>

      {/* Audit List */}
      <div className="divide-y divide-slate-200">
        {loading && audits.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            Loading Mahalir Thittam PLF social audit records...
          </div>
        ) : audits.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            No PLF social audit items queued for Somangalam GP.
          </div>
        ) : (
          audits.map((audit) => {
            const isVerified = audit.audit_status === 'CAG_SHIELD_VERIFIED';
            const isContested = audit.audit_status === 'CONTESTED_CLOSURE';
            const isAwaiting = audit.audit_status === 'AWAITING_AUDIT';

            return (
              <div
                key={audit.id}
                className={`p-5 flex flex-col lg:flex-row lg:items-start justify-between gap-4 ${
                  isContested ? 'bg-red-50/35' : isVerified ? 'bg-emerald-50/20' : 'bg-white'
                }`}
              >
                <div className="space-y-1.5 min-w-0 flex-1">
                  {/* Quiet Metadata Line */}
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                    <span className="font-mono-tabular font-bold text-blue-800">
                      {audit.audit_code}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular text-slate-700">{audit.ticket_ref}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-slate-900">Ward {audit.ward_number}</span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 font-mono-tabular font-semibold text-slate-700">
                      <Users className="w-3.5 h-3.5 text-slate-500" />
                      {audit.peer_dispute_count >= 2
                        ? `${audit.peer_dispute_count}/3 Disputed`
                        : `${audit.peer_confirm_count}/3 Confirmed`}
                    </span>
                  </div>

                  {/* Work Title Bilingual */}
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">{audit.work_title_en}</h3>
                    <p className="text-xs text-slate-600 mt-0.5">{audit.work_title_ta}</p>
                  </div>

                  {/* Certified SHG Auditor & Status */}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 pt-0.5">
                    <span>
                      Certified SHG Auditor:{' '}
                      <strong className="text-slate-900">{audit.shg_auditor_name}</strong> (
                      {audit.shg_group_name})
                    </span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={`inline-flex items-center gap-1 font-semibold ${
                        isVerified
                          ? 'text-emerald-800'
                          : isContested
                            ? 'text-red-800'
                            : 'text-amber-800'
                      }`}
                    >
                      {isVerified ? (
                        <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                      ) : isContested ? (
                        <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      )}
                      {isVerified
                        ? 'SOCIAL AUDIT & CAG SHIELD VERIFIED ✓'
                        : isContested
                          ? 'CONTESTED CLOSURE 🚨'
                          : 'AWAITING SHG VERDICT'}
                    </span>
                  </div>

                  {audit.notes && (
                    <p className="text-xs text-slate-600 leading-relaxed max-w-3xl">
                      {audit.notes}
                    </p>
                  )}

                  {audit.shield_hash && (
                    <div className="text-[11px] font-mono-tabular text-emerald-800">
                      Shield Hash: <strong>{audit.shield_hash}</strong>
                      {audit.verified_at ? ` · Verified ${audit.verified_at.slice(0, 16).replace('T', ' ')} IST` : ''}
                    </div>
                  )}
                </div>

                {/* Action Controls */}
                <div className="flex flex-wrap lg:flex-col items-stretch lg:items-end gap-2 shrink-0">
                  {(isAwaiting || isContested) && (
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => void handleRecordVerdict(audit, 'CONFIRMED')}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white rounded-md transition-colors whitespace-nowrap"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      {busyId === `${audit.id}:CONFIRMED`
                        ? 'Issuing Shield...'
                        : 'SHG Confirm + Grant CAG Shield ✓'}
                    </button>
                  )}

                  {(isAwaiting || isVerified) && (
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => void handleRecordVerdict(audit, 'DISPUTED')}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white hover:bg-red-50 disabled:opacity-50 text-red-700 border border-red-300 rounded-md transition-colors whitespace-nowrap"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      {busyId === `${audit.id}:DISPUTED`
                        ? 'Flagging...'
                        : 'SHG Dispute (Flag Contested) 🚨'}
                    </button>
                  )}

                  {(isVerified || isContested) && (
                    <button
                      type="button"
                      onClick={() => downloadCagAuditShieldPdf(audit)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-md transition-colors whitespace-nowrap"
                    >
                      <FileDown className="w-3.5 h-3.5" />
                      Download CAG Audit Shield PDF
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
