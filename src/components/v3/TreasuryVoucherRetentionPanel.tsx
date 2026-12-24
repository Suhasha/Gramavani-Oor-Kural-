import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileDown,
  FileText,
  Lock,
  PlusCircle,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { apiFetch } from '../../utils/api';
import { download15thFcVoucherMBookPdf, type V3VoucherPdfInput } from '../../utils/v3VoucherPdf';

type WorkCategory =
  | 'DRINKING_WATER_OHT'
  | 'SANITATION_DRAINAGE'
  | 'STREETLIGHT'
  | 'ROADS_CULVERT';

type RetentionStatus =
  | 'LOCKED_180_DLP'
  | 'FROZEN_BREACH'
  | 'FORFEITED_RECTIFICATION'
  | 'ELIGIBLE_FOR_RELEASE'
  | 'RELEASED';

interface ContractorRow {
  id: string;
  contractor_name: string;
  reg_code: string;
  specialty: string;
  completed_works: number;
  warranty_breaches: number;
  total_retention_held_inr: number;
  duplicate_payouts_blocked_inr: number;
  defect_score: number;
  status: string;
}

interface VoucherRow extends V3VoucherPdfInput {
  retention_status: RetentionStatus;
  blocked_repeat_bill_inr: number;
  created_at: string;
}

interface UnvoucheredTicket {
  ticket_id: string;
  ward_number: number;
  category: string;
  asset_code: string;
  work_category: WorkCategory;
  description_en: string;
  description_ta: string;
  status: string;
  created_at: string;
}

interface TreasuryOverviewResponse {
  scope: {
    panchayat_code: string;
    panchayat_name: string;
    is_block_wide: boolean;
  };
  summary: {
    total_vouchers: number;
    active_180_locks: number;
    frozen_breaches: number;
    forfeited_count: number;
    eligible_for_release: number;
    released_count: number;
    total_retention_held_inr: number;
    duplicate_payouts_blocked_inr: number;
    gross_certified_inr: number;
    watchlist_or_blacklist_count: number;
  };
  vouchers: VoucherRow[];
  contractors: ContractorRow[];
  unvouchered_tickets: UnvoucheredTicket[];
}

const CATEGORY_OPTIONS: { value: WorkCategory; label: string; assetSuffix: string }[] = [
  { value: 'DRINKING_WATER_OHT', label: 'Drinking Water / OHT (15th FC Tied)', assetSuffix: 'OHT' },
  { value: 'SANITATION_DRAINAGE', label: 'Sanitation / Drainage (15th FC Tied)', assetSuffix: 'DRN' },
  { value: 'STREETLIGHT', label: 'LED Streetlights (15th FC Untied)', assetSuffix: 'LED' },
  { value: 'ROADS_CULVERT', label: 'Roads & Culverts (15th FC Untied)', assetSuffix: 'RD' },
];

function getStatusBadge(status: RetentionStatus): { label: string; className: string } {
  switch (status) {
    case 'LOCKED_180_DLP':
      return {
        label: 'LOCKED 180-DLP',
        className: 'bg-blue-50 text-blue-900 border-blue-200',
      };
    case 'FROZEN_BREACH':
      return {
        label: 'WARRANTY BREACH · ZERO NEW PAYMENT 🚨',
        className: 'bg-red-50 text-red-900 border-red-300',
      };
    case 'FORFEITED_RECTIFICATION':
      return {
        label: 'FORFEITED',
        className: 'bg-rose-100 text-rose-950 border-rose-300',
      };
    case 'ELIGIBLE_FOR_RELEASE':
      return {
        label: 'ELIGIBLE RELEASE',
        className: 'bg-amber-50 text-amber-900 border-amber-300',
      };
    case 'RELEASED':
      return {
        label: 'RELEASED ✓',
        className: 'bg-emerald-50 text-emerald-900 border-emerald-200',
      };
  }
}

export function TreasuryVoucherRetentionPanel() {
  const [data, setData] = useState<TreasuryOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [toast, setToast] = useState<{ tone: 'success' | 'error' | 'info'; text: string } | null>(
    null
  );

  // 1-Click Voucher Creator State
  const [sourceTicketId, setSourceTicketId] = useState<string | null>(null);
  const [wardNumber, setWardNumber] = useState<number>(3);
  const [workCategory, setWorkCategory] = useState<WorkCategory>('DRINKING_WATER_OHT');
  const [assetCode, setAssetCode] = useState<string>('SOMA-W3-OHT-02');
  const [contractorId, setContractorId] = useState<string>('CONT-SOMA-101');
  const [grossAmount, setGrossAmount] = useState<number>(28000);
  const [retentionPct, setRetentionPct] = useState<5 | 10>(10);
  const [workDescription, setWorkDescription] = useState<string>(
    'Ward 3 Tail-End Pipeline Sub-Valve Replacement & OHT Pressure Balancing'
  );
  const [workDescriptionTa, setWorkDescriptionTa] = useState<string>(
    'வார்டு 3 கடைசி வீதி குடிநீர் குழாய் வால்வு மாற்றம் மற்றும் அழுத்த சீரமைப்பு பணி'
  );

  const loadTreasury = useCallback(async () => {
    setLoading(true);
    try {
      const resp = await fetch(
        '/api/v3/treasury/overview?panchayat_code=TN-KANCH-KUND-SOMA&panchayat_name=Somangalam',
        { method: 'GET' }
      );
      if (!resp.ok) {
        throw new Error('Unable to load 15th FC Voucher & Retention Ledger.');
      }
      const payload = (await resp.json()) as TreasuryOverviewResponse;
      setData(payload);
      if (payload.contractors.length > 0) {
        setContractorId((prev) =>
          payload.contractors.some((c) => c.id === prev) ? prev : payload.contractors[0].id
        );
      }
    } catch (err) {
      setToast({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Failed to fetch treasury overview.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTreasury();
    const onExternalUpdate = () => {
      void loadTreasury();
    };
    window.addEventListener('gv:treasury-updated', onExternalUpdate);
    return () => window.removeEventListener('gv:treasury-updated', onExternalUpdate);
  }, [loadTreasury]);

  const notifyTreasurySync = () => {
    window.dispatchEvent(new CustomEvent('gv:treasury-updated'));
  };

  const previewRetention = useMemo(
    () => Math.round((Math.max(0, grossAmount) * retentionPct) / 100),
    [grossAmount, retentionPct]
  );
  const previewNetPayable = useMemo(
    () => Math.max(0, grossAmount - previewRetention),
    [grossAmount, previewRetention]
  );

  const handleAutoFillTicket = (t: UnvoucheredTicket) => {
    setSourceTicketId(t.ticket_id);
    setWardNumber(t.ward_number);
    setWorkCategory(t.work_category);
    setAssetCode(t.asset_code);
    setWorkDescription(t.description_en);
    setWorkDescriptionTa(t.description_ta || t.description_en);
    setRetentionPct(
      t.work_category === 'DRINKING_WATER_OHT' || t.work_category === 'SANITATION_DRAINAGE'
        ? 10
        : 5
    );
    setGrossAmount(
      t.work_category === 'DRINKING_WATER_OHT'
        ? 34000
        : t.work_category === 'SANITATION_DRAINAGE'
          ? 28000
          : t.work_category === 'STREETLIGHT'
            ? 16500
            : 45000
    );
    setToast({
      tone: 'info',
      text: `Auto-filled 15th FC voucher & M-Book fields from Ticket ${t.ticket_id} (Ward ${t.ward_number}).`,
    });
  };

  const handleCreateVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workDescription.trim()) {
      setToast({ tone: 'error', text: 'Enter a work description before certifying the voucher.' });
      return;
    }
    setBusyKey('create');
    setToast(null);
    try {
      const res = await apiFetch<{
        ok?: boolean;
        voucher?: VoucherRow;
        error?: string;
      }>('/api/v3/treasury/vouchers', {
        method: 'POST',
        role: 'GP_SECRETARY',
        body: {
          panchayat_code: 'TN-KANCH-KUND-SOMA',
          panchayat_name: 'Somangalam',
          source_ticket_id: sourceTicketId,
          ward_number: wardNumber,
          asset_code: assetCode.trim() || `SOMA-W${wardNumber}-OHT-01`,
          work_category: workCategory,
          contractor_id: contractorId,
          gross_amount_inr: grossAmount,
          retention_pct: retentionPct,
          work_description_en: workDescription.trim(),
          work_description_ta: workDescriptionTa.trim() || workDescription.trim(),
        },
      });
      if (!res.ok || !res.data?.ok || !res.data.voucher) {
        throw new Error(res.error || 'Failed to generate 15th FC voucher.');
      }
      const created = res.data.voucher;
      setSourceTicketId(null);
      notifyTreasurySync();
      await loadTreasury();
      setToast({
        tone: 'success',
        text: `Certified ${created.voucher_no} (${created.mbook_ref}) · Locked ${created.retention_pct}% retention (₹${created.retention_held_inr.toLocaleString('en-IN')}) for 180-Day DLP.`,
      });
    } catch (err) {
      setToast({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Voucher generation failed.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleSimulateBreach = async (v: VoucherRow) => {
    setBusyKey(`breach:${v.id}`);
    setToast(null);
    try {
      const res = await apiFetch<{ ok?: boolean; error?: string }>(
        `/api/v3/treasury/vouchers/${encodeURIComponent(v.id)}/flag-breach`,
        {
          method: 'POST',
          role: 'GP_SECRETARY',
          body: {
            blocked_repeat_bill_inr: v.gross_amount_inr,
            breach_reason: `Repeat failure reported on ${v.asset_code} (Ward ${v.ward_number}) during active 180-day DLP. Repeat bill of ₹${v.gross_amount_inr.toLocaleString('en-IN')} frozen; contractor defect score updated.`,
          },
        }
      );
      if (!res.ok || !res.data?.ok) {
        throw new Error(res.error || 'Unable to flag 180-day DLP breach.');
      }
      notifyTreasurySync();
      await loadTreasury();
      setToast({
        tone: 'error',
        text: `180-Day Warranty Breach triggered on ${v.voucher_no} (${v.asset_code}) · Repeat payout of ₹${v.gross_amount_inr.toLocaleString('en-IN')} blocked & retention frozen for BDO review.`,
      });
    } catch (err) {
      setToast({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Breach simulation failed.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const summary = data?.summary || {
    total_vouchers: 0,
    active_180_locks: 0,
    frozen_breaches: 0,
    forfeited_count: 0,
    eligible_for_release: 0,
    released_count: 0,
    total_retention_held_inr: 0,
    duplicate_payouts_blocked_inr: 0,
    gross_certified_inr: 0,
    watchlist_or_blacklist_count: 0,
  };

  const vouchers = data?.vouchers || [];
  const contractors = data?.contractors || [];
  const unvouchered = data?.unvouchered_tickets || [];

  return (
    <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      {/* Header */}
      <div className="px-5 py-4 flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 bg-slate-50/70">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <FileText className="w-4 h-4 text-blue-700 shrink-0" />
            <h2 className="text-base font-bold text-slate-900">
              15th FC Tied-Grant Voucher, M-Book Copilot &amp; 180-Day Retention Lock (v3.0B)
            </h2>
            <span className="px-2 py-0.5 text-[11px] font-semibold bg-emerald-50 text-emerald-900 border border-emerald-200 rounded">
              Somangalam GP · e-GramSwaraj Ready
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Auto-drafts bilingual Tamil/English 15th FC Vouchers &amp; Measurement Book (M-Book) PDFs while locking 5%–10% contractor retention deposits for 180 days.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadTreasury()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 rounded-md transition-colors whitespace-nowrap"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Ledger
        </button>
      </div>

      {/* Inline Toast */}
      {toast && (
        <div
          className={`px-5 py-2.5 text-xs font-medium border-b flex items-center justify-between gap-3 ${
            toast.tone === 'error'
              ? 'bg-red-50 border-red-200 text-red-900'
              : toast.tone === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-blue-50 border-blue-200 text-blue-900'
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

      {/* Top KPI Strip (4 Compact Divided Cards) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 border-b border-slate-200">
        <div className="p-4">
          <div className="text-xs font-medium text-slate-600">Statutory Vouchers Generated</div>
          <div className="mt-1 text-2xl font-bold font-mono-tabular text-slate-900">
            {summary.total_vouchers}
          </div>
          <div className="mt-1 text-[11px] text-emerald-800 font-medium">
            ~70% manual register typing saved
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs font-medium text-slate-600">Contractor Retention Held</div>
          <div className="mt-1 text-2xl font-bold font-mono-tabular text-amber-700">
            ₹{summary.total_retention_held_inr.toLocaleString('en-IN')}
          </div>
          <div className="mt-1 text-[11px] text-slate-600">
            5%–10% deposit locked across 180-day DLP
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs font-medium text-slate-600">Duplicate Payouts Blocked</div>
          <div className="mt-1 text-2xl font-bold font-mono-tabular text-red-700">
            ₹{summary.duplicate_payouts_blocked_inr.toLocaleString('en-IN')}
          </div>
          <div className="mt-1 text-[11px] text-slate-600">
            {summary.frozen_breaches + summary.forfeited_count} warranty breach bill(s) frozen
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs font-medium text-slate-600">Active 180-Day Warranty Locks</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono-tabular text-blue-700">
              {summary.active_180_locks}
            </span>
            <span className="text-[11px] font-mono-tabular text-slate-500">
              + {summary.eligible_for_release} eligible release
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-600">
            Oor-Sakshi verified M-Book records
          </div>
        </div>
      </div>

      {/* 1-Click Voucher Creator */}
      <form
        onSubmit={(e) => void handleCreateVoucher(e)}
        className="p-5 bg-[#F7F8FA] border-b border-slate-200 space-y-3.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
            <PlusCircle className="w-4 h-4 text-blue-700" />
            1-Click 15th FC Voucher &amp; M-Book Certification Copilot
          </div>
          {sourceTicketId && (
            <span className="text-[11px] font-semibold font-mono-tabular px-2 py-0.5 bg-blue-50 text-blue-800 border border-blue-200 rounded">
              Linked Ticket: {sourceTicketId}
            </span>
          )}
        </div>

        {/* Auto-Fill Chips from Completed / Unvouchered Tickets */}
        {unvouchered.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="inline-flex items-center gap-1 font-semibold text-slate-600 mr-1">
              <Sparkles className="w-3.5 h-3.5 text-blue-700" />
              Auto-Fill from Ticket:
            </span>
            {unvouchered.slice(0, 4).map((t) => (
              <button
                key={t.ticket_id}
                type="button"
                onClick={() => handleAutoFillTicket(t)}
                className={`px-2.5 py-1 rounded border font-medium transition-colors ${
                  sourceTicketId === t.ticket_id
                    ? 'bg-blue-700 text-white border-blue-700'
                    : 'bg-white hover:bg-blue-50 text-slate-800 border-slate-300'
                }`}
              >
                Auto-Fill from Completed Ticket #{t.ticket_id} (W{t.ward_number})
              </button>
            ))}
          </div>
        )}

        {/* Compact Form Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Ward</label>
            <select
              value={wardNumber}
              onChange={(e) => {
                const nextW = Number(e.target.value);
                setWardNumber(nextW);
                const suf =
                  CATEGORY_OPTIONS.find((c) => c.value === workCategory)?.assetSuffix || 'OHT';
                setAssetCode(`SOMA-W${nextW}-${suf}-01`);
              }}
              className="w-full h-8 px-2 text-xs border border-slate-300 rounded bg-white text-slate-900"
            >
              {Array.from({ length: 9 }, (_, i) => i + 1).map((w) => (
                <option key={w} value={w}>
                  Ward {w}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Asset Code</label>
            <input
              type="text"
              value={assetCode}
              onChange={(e) => setAssetCode(e.target.value)}
              placeholder="SOMA-W3-OHT-02"
              className="w-full h-8 px-2.5 text-xs font-mono-tabular border border-slate-300 rounded bg-white text-slate-900"
            />
          </div>

          <div className="lg:col-span-2">
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Work Category &amp; 15th FC Grant Head
            </label>
            <select
              value={workCategory}
              onChange={(e) => {
                const nextCat = e.target.value as WorkCategory;
                setWorkCategory(nextCat);
                const suf =
                  CATEGORY_OPTIONS.find((c) => c.value === nextCat)?.assetSuffix || 'OHT';
                setAssetCode(`SOMA-W${wardNumber}-${suf}-01`);
              }}
              className="w-full h-8 px-2 text-xs border border-slate-300 rounded bg-white text-slate-900"
            >
              {CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Registered Contractor
            </label>
            <select
              value={contractorId}
              onChange={(e) => setContractorId(e.target.value)}
              className="w-full h-8 px-2 text-xs border border-slate-300 rounded bg-white text-slate-900"
            >
              {contractors.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.contractor_name} ({c.reg_code})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-end">
          <div className="lg:col-span-5">
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Work Description (M-Book Entry)
            </label>
            <input
              type="text"
              value={workDescription}
              onChange={(e) => setWorkDescription(e.target.value)}
              placeholder="Describe certified repair / installation work..."
              className="w-full h-8 px-2.5 text-xs border border-slate-300 rounded bg-white text-slate-900"
            />
          </div>

          <div className="lg:col-span-2">
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Gross Bill (₹)
            </label>
            <input
              type="number"
              min={500}
              max={5000000}
              step={500}
              value={grossAmount}
              onChange={(e) => setGrossAmount(Math.max(0, Number(e.target.value) || 0))}
              className="w-full h-8 px-2.5 text-xs font-mono-tabular border border-slate-300 rounded bg-white text-slate-900"
            />
          </div>

          <div className="lg:col-span-2">
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              180-Day Retention Lock
            </label>
            <div className="grid grid-cols-2 gap-1 p-0.5 bg-slate-200 rounded h-8">
              {([5, 10] as const).map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => setRetentionPct(pct)}
                  className={`text-xs font-bold font-mono-tabular rounded transition-colors ${
                    retentionPct === pct
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {pct}%
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-3 flex flex-col items-stretch">
            <div className="text-[11px] font-mono-tabular text-slate-600 mb-1 flex items-center justify-between">
              <span>Hold: ₹{previewRetention.toLocaleString('en-IN')}</span>
              <span className="font-semibold text-emerald-800">
                Net: ₹{previewNetPayable.toLocaleString('en-IN')}
              </span>
            </div>
            <button
              type="submit"
              disabled={busyKey === 'create'}
              className="h-8 px-3 inline-flex items-center justify-center gap-1.5 text-xs font-semibold bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white rounded transition-colors whitespace-nowrap"
            >
              <Lock className="w-3.5 h-3.5" />
              {busyKey === 'create'
                ? 'Certifying & Locking...'
                : 'Certify Work, Lock Retention & Generate Voucher'}
            </button>
          </div>
        </div>
      </form>

      {/* Vouchers & 180-Day Retention Ledger Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
              <th className="py-2.5 px-4">Voucher &amp; M-Book Ref</th>
              <th className="py-2.5 px-4">Ward &amp; Asset Code</th>
              <th className="py-2.5 px-4">Contractor</th>
              <th className="py-2.5 px-4 text-right">Gross / Retention / Net</th>
              <th className="py-2.5 px-4">180-Day DLP Status</th>
              <th className="py-2.5 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-xs">
            {loading && vouchers.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-slate-500">
                  Loading 15th FC statutory vouchers and retention locks...
                </td>
              </tr>
            ) : vouchers.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-slate-500">
                  No vouchers recorded yet. Use the 1-click copilot above to generate one.
                </td>
              </tr>
            ) : (
              vouchers.map((v) => {
                const badge = getStatusBadge(v.retention_status);
                const isBreach =
                  v.retention_status === 'FROZEN_BREACH' ||
                  v.retention_status === 'FORFEITED_RECTIFICATION';

                return (
                  <tr
                    key={v.id}
                    className={`align-top ${isBreach ? 'bg-red-50/40' : 'hover:bg-slate-50/70'}`}
                  >
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-mono-tabular font-bold text-blue-800">
                        {v.voucher_no}
                      </div>
                      <div className="text-[11px] font-mono-tabular text-slate-600">
                        {v.mbook_ref}
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5">
                        {v.scheme_head}
                      </div>
                    </td>

                    <td className="py-3 px-4 min-w-[220px] max-w-[300px]">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-1.5 py-0.5 text-[10px] font-bold font-mono-tabular bg-slate-900 text-white rounded">
                          Ward {v.ward_number}
                        </span>
                        <span className="font-mono-tabular font-semibold text-slate-900">
                          {v.asset_code}
                        </span>
                      </div>
                      <div className="mt-1 text-slate-800 leading-snug">
                        {v.work_description_en}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500 font-mono-tabular">
                        Completed {v.completion_date} · DLP till {v.warranty_expiry_date}
                      </div>
                    </td>

                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-semibold text-slate-900">{v.contractor_name}</div>
                      <div className="text-[11px] font-mono-tabular text-slate-500">
                        {v.contractor_reg_code || v.contractor_id}
                      </div>
                      {v.oor_sakshi_verified ? (
                        <span className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                          <CheckCircle2 className="w-3 h-3" /> Oor-Sakshi Verified
                        </span>
                      ) : null}
                    </td>

                    <td className="py-3 px-4 text-right whitespace-nowrap font-mono-tabular">
                      <div className="font-semibold text-slate-900">
                        Gross: ₹{v.gross_amount_inr.toLocaleString('en-IN')}
                      </div>
                      <div className="text-[11px] font-semibold text-amber-800">
                        Hold ({v.retention_pct}%): ₹{v.retention_held_inr.toLocaleString('en-IN')}
                      </div>
                      <div className="text-[11px] font-bold text-emerald-800">
                        Net: ₹{v.net_payable_inr.toLocaleString('en-IN')}
                      </div>
                    </td>

                    <td className="py-3 px-4 min-w-[200px] max-w-[260px]">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold rounded border ${badge.className}`}
                      >
                        {isBreach ? (
                          <ShieldAlert className="w-3 h-3 shrink-0" />
                        ) : (
                          <ShieldCheck className="w-3 h-3 shrink-0" />
                        )}
                        {badge.label}
                      </span>
                      {v.breach_reason && (
                        <p className="mt-1 text-[11px] text-red-800 leading-snug">
                          {v.breach_reason}
                        </p>
                      )}
                      {v.blocked_repeat_bill_inr > 0 && (
                        <div className="mt-1 text-[11px] font-mono-tabular font-bold text-red-700">
                          Repeat Bill Blocked: ₹{v.blocked_repeat_bill_inr.toLocaleString('en-IN')}
                        </div>
                      )}
                    </td>

                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex flex-col items-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => download15thFcVoucherMBookPdf(v)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded transition-colors"
                        >
                          <FileDown className="w-3.5 h-3.5" />
                          Download 15th FC + M-Book PDF
                        </button>

                        {v.retention_status === 'LOCKED_180_DLP' && (
                          <button
                            type="button"
                            disabled={busyKey !== null}
                            onClick={() => void handleSimulateBreach(v)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-red-50 hover:bg-red-100 text-red-900 border border-red-300 rounded transition-colors"
                          >
                            <AlertTriangle className="w-3 h-3" />
                            {busyKey === `breach:${v.id}`
                              ? 'Freezing Deposit...'
                              : 'Simulate 180-Day Repeat Breakdown'}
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

      {/* Footer Note */}
      <div className="px-5 py-2.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
        <span>
          Statutory safeguard: 5%–10% retention lock remains frozen automatically if a repeat complaint occurs within 180 days; BDO controls forfeiture &amp; release.
        </span>
        <span className="font-mono-tabular text-slate-500">v3.0B Treasury Sidecar · Live SQLite</span>
      </div>
    </section>
  );
}
