import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileDown,
  Globe2,
  Landmark,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { apiFetch } from '../../utils/api';
import { download15thFcVoucherMBookPdf, type V3VoucherPdfInput } from '../../utils/v3VoucherPdf';
import { derivePanchayatCode } from '../../utils/v3GpdpDynamic';

type ContractorStanding = 'GOOD_STANDING' | 'WATCHLIST' | 'BLACKLIST_RECOMMENDED';
type RetentionStatus =
  | 'LOCKED_180_DLP'
  | 'FROZEN_BREACH'
  | 'FORFEITED_RECTIFICATION'
  | 'ELIGIBLE_FOR_RELEASE'
  | 'RELEASED';

interface ContractorLedgerRow {
  id: string;
  contractor_name: string;
  reg_code: string;
  specialty: string;
  completed_works: number;
  warranty_breaches: number;
  total_retention_held_inr: number;
  duplicate_payouts_blocked_inr: number;
  defect_score: number;
  status: ContractorStanding;
}

interface VoucherLedgerRow extends V3VoucherPdfInput {
  retention_status: RetentionStatus;
  blocked_repeat_bill_inr: number;
}

interface TreasuryOverviewPayload {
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
    watchlist_or_blacklist_count: number;
  };
  vouchers: VoucherLedgerRow[];
  contractors: ContractorLedgerRow[];
}

export interface BdoContractorLockCardProps {
  selectedPanchayatCode?: string;
  selectedPanchayatName?: string;
}

function standingBadge(status: ContractorStanding): { label: string; className: string } {
  switch (status) {
    case 'BLACKLIST_RECOMMENDED':
      return {
        label: 'BLACKLIST RECOMMENDED',
        className: 'bg-red-100 text-red-900 border-red-300',
      };
    case 'WATCHLIST':
      return {
        label: 'WATCHLIST',
        className: 'bg-amber-50 text-amber-900 border-amber-300',
      };
    default:
      return {
        label: 'GOOD STANDING',
        className: 'bg-emerald-50 text-emerald-900 border-emerald-200',
      };
  }
}

export function BdoContractorLockCard({
  selectedPanchayatCode,
  selectedPanchayatName = 'Somangalam',
}: BdoContractorLockCardProps) {
  const isParentAll =
    selectedPanchayatCode === 'ALL' ||
    selectedPanchayatCode === 'ALL_42' ||
    selectedPanchayatName === 'ALL_42';

  const [scopeMode, setScopeMode] = useState<'SELECTED_GP' | 'ALL_BLOCK'>(
    isParentAll ? 'ALL_BLOCK' : 'SELECTED_GP'
  );
  const [payload, setPayload] = useState<TreasuryOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ tone: 'success' | 'error' | 'info'; text: string } | null>(
    null
  );

  // Sync default scope when BDO picks a specific GP vs All 42 Roll-Up in the parent command panel
  useEffect(() => {
    setScopeMode(isParentAll ? 'ALL_BLOCK' : 'SELECTED_GP');
  }, [isParentAll, selectedPanchayatName, selectedPanchayatCode]);

  const effectiveGpName = isParentAll ? 'Somangalam' : selectedPanchayatName || 'Somangalam';
  const effectiveGpCode =
    scopeMode === 'ALL_BLOCK'
      ? 'ALL'
      : selectedPanchayatCode && selectedPanchayatCode !== 'ALL' && selectedPanchayatCode !== 'ALL_42'
        ? selectedPanchayatCode
        : derivePanchayatCode(effectiveGpName);

  const loadTreasury = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        panchayat_code: effectiveGpCode,
        panchayat_name: scopeMode === 'ALL_BLOCK' ? 'All 42 Kundrathur GPs' : effectiveGpName,
      });
      const resp = await fetch(`/api/v3/treasury/overview?${qs.toString()}`, { method: 'GET' });
      if (!resp.ok) {
        throw new Error('Failed to load contractor retention shield overview.');
      }
      const data = (await resp.json()) as TreasuryOverviewPayload;
      setPayload(data);
    } catch (err) {
      setToast({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Unable to load contractor scoreboard.',
      });
    } finally {
      setLoading(false);
    }
  }, [effectiveGpCode, effectiveGpName, scopeMode]);

  useEffect(() => {
    void loadTreasury();
    const onExternalUpdate = () => {
      void loadTreasury();
    };
    window.addEventListener('gv:treasury-updated', onExternalUpdate);
    return () => window.removeEventListener('gv:treasury-updated', onExternalUpdate);
  }, [loadTreasury]);

  const handleBdoAction = async (
    voucher: VoucherLedgerRow,
    action: 'FORFEIT_AND_NOTIFY' | 'RELEASE_DEPOSIT'
  ) => {
    setBusyId(`${voucher.id}:${action}`);
    setToast(null);
    try {
      const res = await apiFetch<{ ok?: boolean; error?: string }>(
        `/api/v3/treasury/vouchers/${encodeURIComponent(voucher.id)}/bdo-action`,
        {
          method: 'POST',
          role: 'BDO_OFFICIAL',
          body: { action },
        }
      );
      if (!res.ok || !res.data?.ok) {
        throw new Error(res.error || 'BDO treasury action failed.');
      }
      window.dispatchEvent(new CustomEvent('gv:treasury-updated'));
      await loadTreasury();
      if (action === 'FORFEIT_AND_NOTIFY') {
        setToast({
          tone: 'error',
          text: `Forfeited ₹${voucher.retention_held_inr.toLocaleString('en-IN')} retention deposit on ${voucher.voucher_no} (${voucher.asset_code}) and issued Mandatory Free Rectification Notice to ${voucher.contractor_name}.`,
        });
      } else {
        setToast({
          tone: 'success',
          text: `Released clean 180-day retention deposit of ₹${voucher.retention_held_inr.toLocaleString('en-IN')} for ${voucher.voucher_no} (${voucher.contractor_name}).`,
        });
      }
    } catch (err) {
      setToast({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Unable to complete BDO retention action.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const summary = payload?.summary || {
    total_vouchers: 0,
    active_180_locks: 0,
    frozen_breaches: 0,
    forfeited_count: 0,
    eligible_for_release: 0,
    released_count: 0,
    total_retention_held_inr: 0,
    duplicate_payouts_blocked_inr: 0,
    watchlist_or_blacklist_count: 0,
  };

  const contractors = payload?.contractors || [];
  const vouchers = payload?.vouchers || [];
  const actionableVouchers = vouchers.filter(
    (v) =>
      v.retention_status === 'FROZEN_BREACH' ||
      v.retention_status === 'ELIGIBLE_FOR_RELEASE' ||
      v.retention_status === 'FORFEITED_RECTIFICATION' ||
      v.retention_status === 'RELEASED'
  );

  return (
    <div className="bg-white border-2 border-slate-300 rounded-lg overflow-hidden">
      {/* Header with Scope Toggle */}
      <div className="px-5 py-3.5 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Lock className="w-4 h-4 text-amber-300 shrink-0" />
            <h3 className="text-sm font-bold tracking-tight">
              42-GP Contractor Defect Scoreboard &amp; 180-Day Retention Shield (v3.0B)
            </h3>
          </div>
          <p className="text-[11px] text-slate-300 mt-0.5">
            Live SQLite retention escrow &amp; defect scoring across Kundrathur Block — BDO holds exclusive forfeit/release authority.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center p-0.5 bg-slate-800 border border-slate-700 rounded-md text-[11px]">
            <button
              type="button"
              onClick={() => setScopeMode('SELECTED_GP')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded font-semibold transition-colors ${
                scopeMode === 'SELECTED_GP'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Landmark className="w-3 h-3" />
              Selected GP ({effectiveGpName})
            </button>
            <button
              type="button"
              onClick={() => setScopeMode('ALL_BLOCK')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded font-semibold transition-colors ${
                scopeMode === 'ALL_BLOCK'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Globe2 className="w-3 h-3" />
              All 42 Block GPs
            </button>
          </div>

          <button
            type="button"
            onClick={() => void loadTreasury()}
            disabled={loading}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-semibold text-slate-100"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
            Sync
          </button>
        </div>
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

      {/* 1. Treasury Shield KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 border-b border-slate-200 bg-[#F7F8FA]">
        <div className="p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Retention Pool Held
          </div>
          <div className="mt-1 text-xl font-bold font-mono-tabular text-amber-700">
            ₹{summary.total_retention_held_inr.toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-slate-600 mt-0.5">
            Scope: <strong>{payload?.scope.panchayat_name || effectiveGpName}</strong>
          </div>
        </div>

        <div className="p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Duplicate Contractor Spend Blocked
          </div>
          <div className="mt-1 text-xl font-bold font-mono-tabular text-red-700">
            ₹{summary.duplicate_payouts_blocked_inr.toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-slate-600 mt-0.5">
            {summary.frozen_breaches} frozen breach · {summary.forfeited_count} forfeited
          </div>
        </div>

        <div className="p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Watchlist / Blacklist Contractors
          </div>
          <div className="mt-1 text-xl font-bold font-mono-tabular text-slate-900">
            {summary.watchlist_or_blacklist_count}
          </div>
          <div className="text-[11px] text-slate-600 mt-0.5">
            Auto-scored from 180-day DLP breaches &amp; forfeitures
          </div>
        </div>
      </div>

      {/* 2. Contractor Defect Scoreboard Table */}
      <div className="p-4 space-y-2 border-b border-slate-200">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold text-slate-900">
            Contractor Defect Scoreboard ({contractors.length})
          </span>
          <span className="text-[11px] text-slate-500">
            Defect Score: 0–39 Good · 40–69 Watchlist · 70–100 Blacklist Recommended
          </span>
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-md">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-600">
              <tr>
                <th className="py-2 px-3 font-semibold">Contractor &amp; Reg Code</th>
                <th className="py-2 px-3 font-semibold">Specialty</th>
                <th className="py-2 px-3 font-semibold text-right">Works</th>
                <th className="py-2 px-3 font-semibold text-right">Breaches</th>
                <th className="py-2 px-3 font-semibold text-right">Retention Held</th>
                <th className="py-2 px-3 font-semibold text-right">Duplicate Blocked</th>
                <th className="py-2 px-3 font-semibold min-w-[130px]">Defect Score</th>
                <th className="py-2 px-3 font-semibold text-right">Standing</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white">
              {loading && contractors.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-6 text-center text-slate-500">
                    Loading contractor defect metrics for {effectiveGpName}...
                  </td>
                </tr>
              ) : contractors.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-6 text-center text-slate-500">
                    No contractor records in current scope.
                  </td>
                </tr>
              ) : (
                contractors.map((c) => {
                  const badge = standingBadge(c.status);
                  const barColor =
                    c.defect_score >= 70
                      ? 'bg-red-600'
                      : c.defect_score >= 40
                        ? 'bg-amber-500'
                        : 'bg-emerald-600';

                  return (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-900">{c.contractor_name}</div>
                        <div className="text-[11px] font-mono-tabular text-slate-500">
                          {c.reg_code}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-[11px] text-slate-700 whitespace-nowrap">
                        {c.specialty}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-tabular font-semibold text-slate-900">
                        {c.completed_works}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-tabular font-bold text-red-700">
                        {c.warranty_breaches}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-tabular font-semibold text-amber-800">
                        ₹{c.total_retention_held_inr.toLocaleString('en-IN')}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-tabular font-bold text-red-700">
                        ₹{c.duplicate_payouts_blocked_inr.toLocaleString('en-IN')}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-2 bg-slate-200 rounded-full overflow-hidden">
                            <div
                              className={`h-full ${barColor}`}
                              style={{ width: `${Math.max(4, Math.min(100, c.defect_score))}%` }}
                            />
                          </div>
                          <span className="font-mono-tabular font-bold text-[11px] text-slate-800 w-7 text-right">
                            {c.defect_score}
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 text-[10px] font-bold rounded border ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 3. Pending BDO Retention Actions */}
      <div className="p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-bold text-slate-900 inline-flex items-center gap-1.5">
            <ShieldAlert className="w-4 h-4 text-red-700" />
            BDO Retention Escrow &amp; Rectification Queue ({actionableVouchers.length})
          </span>
          <span className="text-[11px] text-slate-500">
            Forfeit deposits on breached DLP works or release clean 180-day deposits
          </span>
        </div>

        <div className="space-y-2">
          {actionableVouchers.map((v) => {
            const isBreach = v.retention_status === 'FROZEN_BREACH';
            const isEligible = v.retention_status === 'ELIGIBLE_FOR_RELEASE';
            const isForfeited = v.retention_status === 'FORFEITED_RECTIFICATION';

            return (
              <div
                key={v.id}
                className={`p-3 rounded-md border flex flex-wrap items-center justify-between gap-3 text-xs ${
                  isBreach
                    ? 'bg-red-50/70 border-red-300'
                    : isEligible
                      ? 'bg-amber-50/60 border-amber-300'
                      : isForfeited
                        ? 'bg-rose-50/60 border-rose-200'
                        : 'bg-emerald-50/50 border-emerald-200'
                }`}
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5 font-semibold text-slate-900">
                    <span className="font-mono-tabular text-blue-800">{v.voucher_no}</span>
                    <span>·</span>
                    <span>{v.panchayat_name} GP</span>
                    <span>·</span>
                    <span className="font-mono-tabular">{v.asset_code}</span>
                    <span>·</span>
                    <span>{v.contractor_name}</span>
                  </div>
                  <div className="text-[11px] text-slate-700">
                    Retention Deposit ({v.retention_pct}%):{' '}
                    <strong className="font-mono-tabular">
                      ₹{v.retention_held_inr.toLocaleString('en-IN')}
                    </strong>{' '}
                    · Gross: ₹{v.gross_amount_inr.toLocaleString('en-IN')} · DLP Expiry:{' '}
                    <span className="font-mono-tabular">{v.warranty_expiry_date}</span>
                  </div>
                  {v.breach_reason && (
                    <div className="text-[11px] text-red-800">{v.breach_reason}</div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {isBreach && (
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => void handleBdoAction(v, 'FORFEIT_AND_NOTIFY')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold bg-red-700 hover:bg-red-800 disabled:opacity-50 text-white rounded transition-colors whitespace-nowrap"
                    >
                      <AlertTriangle className="w-3.5 h-3.5" />
                      {busyId === `${v.id}:FORFEIT_AND_NOTIFY`
                        ? 'Forfeiting...'
                        : 'Forfeit Deposit & Issue Free Rectification Notice'}
                    </button>
                  )}

                  {isEligible && (
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => void handleBdoAction(v, 'RELEASE_DEPOSIT')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white rounded transition-colors whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {busyId === `${v.id}:RELEASE_DEPOSIT`
                        ? 'Releasing...'
                        : 'Release 180-Day Clean Deposit'}
                    </button>
                  )}

                  {isForfeited && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold bg-rose-100 text-rose-950 border border-rose-300 rounded">
                      <ShieldAlert className="w-3.5 h-3.5" />
                      Deposit Forfeited · Rectification Ordered
                    </span>
                  )}

                  {v.retention_status === 'RELEASED' && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold bg-emerald-100 text-emerald-900 border border-emerald-300 rounded">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      180-Day Deposit Released ✓
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => download15thFcVoucherMBookPdf(v)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 rounded transition-colors whitespace-nowrap"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    Download Voucher PDF
                  </button>
                </div>
              </div>
            );
          })}

          {actionableVouchers.length === 0 && (
            <div className="py-4 text-center text-xs text-slate-500">
              No breached or release-eligible deposits pending in current scope.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
