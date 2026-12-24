import { useCallback, useEffect, useState } from 'react';
import {
  FileDown,
  Gift,
  Megaphone,
  PhoneForwarded,
  PlusCircle,
  RefreshCw,
} from 'lucide-react';
import { apiFetch } from '../../utils/api';
import {
  downloadWelfareEligibilitySlipPdf,
  type WelfareSlipPdfInput,
} from '../../utils/v3AuditWelfarePdf';

interface LeadershipBroadcast {
  id: string;
  panchayat_code: string;
  panchayat_name: string;
  ward_number: number;
  asset_label: string;
  president_name: string;
  ward_member_name: string;
  eta_text: string;
  message_ta: string;
  message_en: string;
  calls_deflected: number;
  active: number;
  created_at: string;
}

interface BroadcastsResponse {
  total_calls_deflected: number;
  est_bpo_savings_inr: number;
  broadcasts: LeadershipBroadcast[];
}

interface WelfareSlipsResponse {
  summary: {
    total: number;
    queued_esevai: number;
    slip_printed: number;
    delivered: number;
  };
  slips: WelfareSlipPdfInput[];
}

const WELFARE_SCHEMES = [
  'Magalir Urimai Thittam (₹1,000/mo DBT)',
  'Old Age Pension (OAP — ₹1,200/mo)',
  'PM-KISAN Samman Nidhi (₹6,000/yr)',
  'SBM-G Individual Household Latrine (IHHL — ₹12,000)',
] as const;

export function LeadershipBroadcastAndWelfareCard() {
  const [broadcastData, setBroadcastData] = useState<BroadcastsResponse | null>(null);
  const [welfareData, setWelfareData] = useState<WelfareSlipsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [toast, setToast] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  // Broadcast creator state
  const [bcWard, setBcWard] = useState<number>(3);
  const [bcAsset, setBcAsset] = useState<string>('Ward 3 OHT Tail-End Booster Valve Repair');
  const [bcPresident, setBcPresident] = useState<string>('Tmt. Anitha Sundaram');
  const [bcWardMember, setBcWardMember] = useState<string>('Thiru. Senthil Kumar');
  const [bcEta, setBcEta] = useState<string>('Today 5:30 PM');

  // Quick-queue welfare slip state
  const [slipCitizen, setSlipCitizen] = useState<string>('');
  const [slipPcn, setSlipPcn] = useState<string>('');
  const [slipWard, setSlipWard] = useState<number>(4);
  const [slipScheme, setSlipScheme] = useState<string>(WELFARE_SCHEMES[0]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [bcRes, wfRes] = await Promise.all([
        fetch('/api/v3/governance/broadcasts'),
        fetch('/api/v3/governance/welfare-slips'),
      ]);
      if (bcRes.ok) {
        setBroadcastData((await bcRes.json()) as BroadcastsResponse);
      }
      if (wfRes.ok) {
        setWelfareData((await wfRes.json()) as WelfareSlipsResponse);
      }
    } catch {
      setToast({ tone: 'error', text: 'Unable to load broadcasts and welfare saturation data.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
    const onUpdated = () => {
      void loadAll();
    };
    window.addEventListener('gv:governance-updated', onUpdated);
    return () => window.removeEventListener('gv:governance-updated', onUpdated);
  }, [loadAll]);

  const handlePublishBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bcAsset.trim()) return;
    setBusyKey('publish-bc');
    setToast(null);
    try {
      const res = await apiFetch<BroadcastsResponse & { ok?: boolean; error?: string }>(
        '/api/v3/governance/broadcasts',
        {
          method: 'POST',
          role: 'GP_SECRETARY',
          body: {
            ward_number: bcWard,
            asset_label: bcAsset.trim(),
            president_name: bcPresident.trim() || 'Tmt. Anitha Sundaram',
            ward_member_name: bcWardMember.trim() || `Ward ${bcWard} Member`,
            eta_text: bcEta.trim() || 'Today 6:00 PM',
          },
        }
      );
      if (!res.ok || !res.data?.ok) {
        throw new Error(res.error || 'Failed to publish leadership-credited broadcast.');
      }
      setBroadcastData({
        total_calls_deflected: res.data.total_calls_deflected,
        est_bpo_savings_inr: res.data.est_bpo_savings_inr,
        broadcasts: res.data.broadcasts,
      });
      window.dispatchEvent(new CustomEvent('gv:governance-updated'));
      setToast({
        tone: 'success',
        text: `Published Ward ${bcWard} Oor-Arivippu crediting ${bcPresident} & ${bcWardMember}.`,
      });
    } catch (err) {
      setToast({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Unable to publish broadcast.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleLogDeflection = async (b: LeadershipBroadcast) => {
    setBusyKey(`deflect:${b.id}`);
    setToast(null);
    try {
      const res = await apiFetch<BroadcastsResponse & { ok?: boolean; error?: string }>(
        `/api/v3/governance/broadcasts/${encodeURIComponent(b.id)}/log-deflection`,
        {
          method: 'POST',
          role: 'GP_SECRETARY',
        }
      );
      if (!res.ok || !res.data?.ok) {
        throw new Error(res.error || 'Failed to log call deflection.');
      }
      setBroadcastData({
        total_calls_deflected: res.data.total_calls_deflected,
        est_bpo_savings_inr: res.data.est_bpo_savings_inr,
        broadcasts: res.data.broadcasts,
      });
      window.dispatchEvent(new CustomEvent('gv:governance-updated'));
    } catch (err) {
      setToast({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Unable to log deflection.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleQueueWelfareSlip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (slipCitizen.trim().length < 2) {
      setToast({ tone: 'error', text: 'Enter citizen name before queueing a welfare slip.' });
      return;
    }
    setBusyKey('queue-slip');
    setToast(null);
    try {
      const res = await apiFetch<WelfareSlipsResponse & { ok?: boolean; error?: string }>(
        '/api/v3/governance/welfare-slips',
        {
          method: 'POST',
          role: 'GP_SECRETARY',
          body: {
            citizen_name: slipCitizen.trim(),
            pcn_number: slipPcn.trim() || `PCN-SOMA-${Math.floor(1100 + Math.random() * 8800)}`,
            ward_number: slipWard,
            scheme_name_en: slipScheme,
          },
        }
      );
      if (!res.ok || !res.data?.ok) {
        throw new Error(res.error || 'Failed to queue doorstep welfare slip.');
      }
      setWelfareData({ summary: res.data.summary, slips: res.data.slips });
      setSlipCitizen('');
      setSlipPcn('');
      window.dispatchEvent(new CustomEvent('gv:governance-updated'));
      setToast({
        tone: 'success',
        text: `Queued Doorstep Welfare Slip for ${slipCitizen.trim()} (Ward ${slipWard}) — ready at e-Sevai Desk.`,
      });
    } catch (err) {
      setToast({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Unable to queue welfare slip.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const broadcasts = broadcastData?.broadcasts || [];
  const totalDeflected = broadcastData?.total_calls_deflected || 0;
  const bpoSavings = broadcastData?.est_bpo_savings_inr || totalDeflected * 45;

  const wfSummary = welfareData?.summary || {
    total: 0,
    queued_esevai: 0,
    slip_printed: 0,
    delivered: 0,
  };
  const slips = welfareData?.slips || [];

  return (
    <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      {/* Header */}
      <div className="px-5 py-4 flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 bg-slate-50/70">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Megaphone className="w-4 h-4 text-blue-700 shrink-0" />
            <h2 className="text-base font-bold text-slate-900">
              Win-Win Panchayat Copilot: Leadership-Credited Broadcasts &amp; Welfare Saturation (v3.0C)
            </h2>
          </div>
          <p className="text-xs text-slate-600">
            Turns routine outage calls into public credit for elected Gram Panchayat leaders while converting every citizen call into proactive welfare benefit saturation.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadAll()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 rounded-md transition-colors whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Sync Copilot
        </button>
      </div>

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

      {/* 2-Column Executive Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        {/* LEFT COLUMN: Leadership-Credited Oor-Arivippu Broadcasts */}
        <div className="lg:col-span-7 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Leadership-Credited Oor-Arivippu Broadcasts
              </h3>
              <p className="text-xs text-slate-500">
                Spoken 2G Tamil greeting credits Village Panchayat President &amp; Ward Member before call deflection
              </p>
            </div>
            <div className="text-right font-mono-tabular text-xs">
              <div className="font-bold text-emerald-800">{totalDeflected} Calls Deflected</div>
              <div className="text-[11px] text-slate-500">
                Est. ₹{bpoSavings.toLocaleString('en-IN')} avoided (₹45/call)
              </div>
            </div>
          </div>

          {/* Compact Creator Form */}
          <form
            onSubmit={(e) => void handlePublishBroadcast(e)}
            className="bg-[#F7F8FA] border border-slate-200 rounded-md p-3.5 space-y-2.5 text-xs"
          >
            <div className="grid grid-cols-1 sm:grid-cols-6 gap-2">
              <div className="sm:col-span-1">
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Ward</label>
                <select
                  value={bcWard}
                  onChange={(e) => setBcWard(Number(e.target.value))}
                  className="w-full h-8 px-2 text-xs border border-slate-300 rounded bg-white text-slate-900"
                >
                  {Array.from({ length: 9 }, (_, i) => i + 1).map((w) => (
                    <option key={w} value={w}>
                      W{w}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Asset / Repair Label
                </label>
                <input
                  type="text"
                  required
                  value={bcAsset}
                  onChange={(e) => setBcAsset(e.target.value)}
                  className="w-full h-8 px-2.5 text-xs border border-slate-300 rounded bg-white text-slate-900"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Restoration ETA
                </label>
                <input
                  type="text"
                  required
                  value={bcEta}
                  onChange={(e) => setBcEta(e.target.value)}
                  className="w-full h-8 px-2.5 text-xs border border-slate-300 rounded bg-white text-slate-900"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
              <div className="sm:col-span-4">
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Village Panchayat President
                </label>
                <input
                  type="text"
                  required
                  value={bcPresident}
                  onChange={(e) => setBcPresident(e.target.value)}
                  className="w-full h-8 px-2.5 text-xs border border-slate-300 rounded bg-white text-slate-900"
                />
              </div>
              <div className="sm:col-span-4">
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Ward Member Name
                </label>
                <input
                  type="text"
                  required
                  value={bcWardMember}
                  onChange={(e) => setBcWardMember(e.target.value)}
                  className="w-full h-8 px-2.5 text-xs border border-slate-300 rounded bg-white text-slate-900"
                />
              </div>
              <div className="sm:col-span-4">
                <button
                  type="submit"
                  disabled={busyKey === 'publish-bc'}
                  className="w-full h-8 px-3 inline-flex items-center justify-center gap-1.5 text-xs font-semibold bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white rounded transition-colors whitespace-nowrap"
                >
                  <Megaphone className="w-3.5 h-3.5" />
                  {busyKey === 'publish-bc' ? 'Publishing...' : 'Publish Credited Broadcast'}
                </button>
              </div>
            </div>
          </form>

          {/* Active Broadcasts List */}
          <div className="divide-y divide-slate-200">
            {broadcasts.map((b) => (
              <div key={b.id} className="py-3.5 first:pt-1 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-slate-700">
                    <span className="font-bold text-slate-900">Ward {b.ward_number}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-slate-900">{b.asset_label}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular text-amber-800 font-medium">
                      ETA: {b.eta_text}
                    </span>
                  </div>
                  <span className="font-mono-tabular font-semibold text-emerald-800">
                    {b.calls_deflected} deflected · ₹{(b.calls_deflected * 45).toLocaleString('en-IN')} saved
                  </span>
                </div>

                <div className="text-[11px] text-slate-600">
                  Credited Leadership:{' '}
                  <strong className="text-slate-900">{b.president_name}</strong> (President) &amp;{' '}
                  <strong className="text-slate-900">{b.ward_member_name}</strong> (Ward {b.ward_number} Member)
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded p-2.5 space-y-1">
                  <div className="text-[11px] font-semibold text-slate-700">
                    Spoken Tamil 2G Caller Greeting Preview:
                  </div>
                  <p className="text-xs text-slate-900 leading-relaxed">{b.message_ta}</p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <span className="text-[11px] text-slate-500 font-mono-tabular">
                    {b.panchayat_name} · 2G IVR Press-1 Deflection Active
                  </span>
                  <button
                    type="button"
                    disabled={busyKey !== null}
                    onClick={() => void handleLogDeflection(b)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white rounded transition-colors whitespace-nowrap"
                  >
                    <PhoneForwarded className="w-3.5 h-3.5" />
                    {busyKey === `deflect:${b.id}`
                      ? 'Logging...'
                      : 'Simulate Citizen Press-1 Deflection (+1)'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* RIGHT COLUMN: Complaint-to-Benefit Welfare Saturation Summary */}
        <div className="lg:col-span-5 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 inline-flex items-center gap-1.5">
                <Gift className="w-4 h-4 text-emerald-700" />
                Complaint-to-Benefit Welfare Saturation
              </h3>
              <p className="text-xs text-slate-500">
                Auto-matches callers to unavailed Tamil Nadu &amp; Central DBT schemes
              </p>
            </div>
            <div className="text-right font-mono-tabular text-xs">
              <div className="font-bold text-slate-900">{wfSummary.total} Matched</div>
              <div className="text-[11px] text-emerald-800">
                {wfSummary.delivered} Delivered · {wfSummary.queued_esevai} Queued
              </div>
            </div>
          </div>

          {/* Quick-Queue Welfare Slip Form */}
          <form
            onSubmit={(e) => void handleQueueWelfareSlip(e)}
            className="bg-[#F7F8FA] border border-slate-200 rounded-md p-3.5 space-y-2.5 text-xs"
          >
            <div className="font-semibold text-slate-800 inline-flex items-center gap-1.5">
              <PlusCircle className="w-3.5 h-3.5 text-emerald-700" />
              Queue Doorstep Welfare Eligibility Slip
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Citizen Name
                </label>
                <input
                  type="text"
                  required
                  value={slipCitizen}
                  onChange={(e) => setSlipCitizen(e.target.value)}
                  placeholder="e.g., Meena Sundaram"
                  className="w-full h-8 px-2.5 text-xs border border-slate-300 rounded bg-white text-slate-900"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Ward</label>
                <select
                  value={slipWard}
                  onChange={(e) => setSlipWard(Number(e.target.value))}
                  className="w-full h-8 px-2 text-xs border border-slate-300 rounded bg-white text-slate-900"
                >
                  {Array.from({ length: 9 }, (_, i) => i + 1).map((w) => (
                    <option key={w} value={w}>
                      Ward {w}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Citizen PCN
                </label>
                <input
                  type="text"
                  value={slipPcn}
                  onChange={(e) => setSlipPcn(e.target.value)}
                  placeholder="PCN-SOMA-1091"
                  className="w-full h-8 px-2.5 text-xs font-mono-tabular border border-slate-300 rounded bg-white text-slate-900"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Matched Scheme
                </label>
                <select
                  value={slipScheme}
                  onChange={(e) => setSlipScheme(e.target.value)}
                  className="w-full h-8 px-2 text-xs border border-slate-300 rounded bg-white text-slate-900"
                >
                  {WELFARE_SCHEMES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <button
              type="submit"
              disabled={busyKey === 'queue-slip'}
              className="w-full h-8 px-3 inline-flex items-center justify-center gap-1.5 text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white rounded transition-colors whitespace-nowrap"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              {busyKey === 'queue-slip' ? 'Queueing Slip...' : 'Queue Welfare Slip for e-Sevai Print'}
            </button>
          </form>

          {/* Compact Preview List */}
          <div className="divide-y divide-slate-200">
            {slips.slice(0, 4).map((slip) => (
              <div key={slip.id} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-slate-900">{slip.citizen_name}</span>
                    <span aria-hidden="true" className="text-slate-400">·</span>
                    <span className="font-mono-tabular text-[11px] text-slate-600">
                      {slip.pcn_number} · W{slip.ward_number}
                    </span>
                  </div>
                  <div className="text-slate-800 font-medium truncate">{slip.scheme_name_en}</div>
                  <div className="text-[11px] text-slate-500">
                    {slip.status === 'DELIVERED_AT_DOORSTEP'
                      ? 'Delivered at Doorstep ✓'
                      : slip.status === 'SLIP_PRINTED'
                        ? 'Printed at e-Sevai'
                        : 'Queued at e-Sevai'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => downloadWelfareEligibilitySlipPdf(slip)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 rounded transition-colors whitespace-nowrap shrink-0"
                >
                  <FileDown className="w-3 h-3" />
                  Download Slip PDF
                </button>
              </div>
            ))}
          </div>

          <div className="pt-2 border-t border-slate-200 text-[11px] text-slate-600">
            Full bilingual print queue and doorstep handover tracking is live in the{' '}
            <strong className="text-slate-900">e-Sevai Desk</strong> tab under Citizen Telephony.
          </div>
        </div>
      </div>
    </section>
  );
}
