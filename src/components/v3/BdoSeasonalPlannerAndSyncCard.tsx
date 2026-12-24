import { useCallback, useEffect, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CloudRain,
  Database,
  Droplets,
  FileDown,
  FileJson,
  FileSpreadsheet,
  Globe2,
  Landmark,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Wind,
} from 'lucide-react';
import { apiFetch } from '../../utils/api';
import { derivePanchayatCode } from '../../utils/v3GpdpDynamic';
import {
  downloadPortalCsv,
  downloadPortalJson,
  downloadSeasonalPreventiveOrderPdf,
  type PortalExportMetadata,
  type SeasonalPreventivePlanPdfItem,
} from '../../utils/v3PortalSyncExport';

export interface BdoSeasonalPlannerAndSyncCardProps {
  selectedPanchayatCode?: string;
  selectedPanchayatName?: string;
}

type SeasonFilter =
  | 'ALL'
  | 'PRE_MONSOON_DRAINAGE'
  | 'PRE_SUMMER_WATER_OHT'
  | 'CYCLONE_STREETLIGHT_SAFETY';

type PortalTarget = 'E_GRAM_SWARAJ' | 'JJMIS' | 'CM_HELPLINE_1100';

interface SeasonalPlanSummary {
  total: number;
  recommended: number;
  approved: number;
  dispatched: number;
  total_estimated_inr: number;
}

interface SeasonalPlannerResponse {
  scope: {
    panchayat_code: string;
    panchayat_name: string;
    is_block_wide: boolean;
  };
  summary: SeasonalPlanSummary;
  plans: SeasonalPreventivePlanPdfItem[];
}

interface PortalSyncLogRow {
  id: string;
  sync_batch_id: string;
  portal_target: PortalTarget;
  panchayat_scope: string;
  panchayat_label: string;
  format: 'JSON' | 'CSV';
  record_count: number;
  schema_version: string;
  exported_at: string;
}

interface PortalPreviewResponse {
  portal: PortalTarget;
  schema_version: string;
  panchayat_scope: string;
  panchayat_label: string;
  record_count: number;
  portal_counts: Record<PortalTarget, number>;
  sample_records: Record<string, unknown>[];
  full_records: Record<string, unknown>[];
  recent_sync_logs: PortalSyncLogRow[];
}

const SEASON_CHIPS: readonly { id: SeasonFilter; label: string }[] = [
  { id: 'ALL', label: 'All Seasons' },
  { id: 'PRE_MONSOON_DRAINAGE', label: 'Pre-Monsoon Drainage' },
  { id: 'PRE_SUMMER_WATER_OHT', label: 'Pre-Summer Water/OHT' },
  { id: 'CYCLONE_STREETLIGHT_SAFETY', label: 'Cyclone Streetlights' },
];

const PORTAL_CARDS: readonly {
  id: PortalTarget;
  title: string;
  schema: string;
  subtitle: string;
  accentClass: string;
  badgeClass: string;
}[] = [
  {
    id: 'E_GRAM_SWARAJ',
    title: 'e-GramSwaraj Sync Pack',
    schema: 'eGS-PFMS-v2.4',
    subtitle: '15th FC Vouchers, Retention Holds & CAG Audits',
    accentClass: 'border-blue-300 bg-blue-50/40',
    badgeClass: 'bg-blue-100 text-blue-900 border-blue-200',
  },
  {
    id: 'JJMIS',
    title: 'Jal Jeevan Mission IMIS (JJMIS) Sync Pack',
    schema: 'JJM-IMIS-OHT-v3.1',
    subtitle: 'OHT Uptime Heartbeats & Water Repairs',
    accentClass: 'border-cyan-300 bg-cyan-50/40',
    badgeClass: 'bg-cyan-100 text-cyan-900 border-cyan-200',
  },
  {
    id: 'CM_HELPLINE_1100',
    title: 'CM Helpline 1100 Sync Pack',
    schema: 'TN-CM1100-API-v2.0',
    subtitle: 'Verified Closures, 2G Voice Intake & Call Deflections',
    accentClass: 'border-emerald-300 bg-emerald-50/40',
    badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-200',
  },
];

function priorityBadge(priority: string): string {
  switch (priority) {
    case 'CRITICAL':
      return 'bg-red-100 text-red-900 border-red-300';
    case 'HIGH':
      return 'bg-amber-100 text-amber-900 border-amber-300';
    default:
      return 'bg-blue-50 text-blue-900 border-blue-200';
  }
}

function planStatusBadge(status: string): { label: string; className: string } {
  switch (status) {
    case 'APPROVED_WORK_ORDER':
      return {
        label: 'APPROVED WORK ORDER ✓',
        className: 'bg-emerald-100 text-emerald-900 border-emerald-300',
      };
    case 'DISPATCHED_TO_GP':
      return {
        label: 'DISPATCHED TO GP',
        className: 'bg-indigo-100 text-indigo-900 border-indigo-300',
      };
    default:
      return {
        label: 'RECOMMENDED',
        className: 'bg-amber-50 text-amber-900 border-amber-300',
      };
  }
}

function seasonIcon(season: string) {
  switch (season) {
    case 'PRE_MONSOON_DRAINAGE':
      return <CloudRain className="w-3.5 h-3.5 text-indigo-700 shrink-0" />;
    case 'PRE_SUMMER_WATER_OHT':
      return <Droplets className="w-3.5 h-3.5 text-blue-700 shrink-0" />;
    default:
      return <Wind className="w-3.5 h-3.5 text-amber-700 shrink-0" />;
  }
}

export function BdoSeasonalPlannerAndSyncCard({
  selectedPanchayatCode,
  selectedPanchayatName = 'Somangalam',
}: BdoSeasonalPlannerAndSyncCardProps) {
  const isParentAll =
    selectedPanchayatCode === 'ALL' ||
    selectedPanchayatCode === 'ALL_42' ||
    selectedPanchayatName === 'ALL_42';

  const [activeTab, setActiveTab] = useState<'PLANNER' | 'SYNC'>('PLANNER');
  const [scopeMode, setScopeMode] = useState<'SELECTED_GP' | 'ALL_BLOCK'>(
    isParentAll ? 'ALL_BLOCK' : 'SELECTED_GP'
  );
  const [seasonFilter, setSeasonFilter] = useState<SeasonFilter>('ALL');

  const [plannerData, setPlannerData] = useState<SeasonalPlannerResponse | null>(null);
  const [plannerLoading, setPlannerLoading] = useState(true);
  const [busyPlanId, setBusyPlanId] = useState<string | null>(null);
  const [generatingPlans, setGeneratingPlans] = useState(false);

  const [selectedPortal, setSelectedPortal] = useState<PortalTarget>('E_GRAM_SWARAJ');
  const [previewExpanded, setPreviewExpanded] = useState(true);
  const [syncPreview, setSyncPreview] = useState<PortalPreviewResponse | null>(null);
  const [syncLoading, setSyncLoading] = useState(true);
  const [exportingKey, setExportingKey] = useState<string | null>(null);

  const [toast, setToast] = useState<{ tone: 'success' | 'error' | 'info'; text: string } | null>(
    null
  );

  // Sync default scope whenever BDO switches GP in parent command panel
  useEffect(() => {
    setScopeMode(isParentAll ? 'ALL_BLOCK' : 'SELECTED_GP');
  }, [isParentAll, selectedPanchayatCode, selectedPanchayatName]);

  const effectiveGpName = isParentAll ? 'Somangalam' : selectedPanchayatName || 'Somangalam';
  const effectiveGpCode =
    scopeMode === 'ALL_BLOCK'
      ? 'ALL'
      : selectedPanchayatCode && selectedPanchayatCode !== 'ALL' && selectedPanchayatCode !== 'ALL_42'
        ? selectedPanchayatCode
        : derivePanchayatCode(effectiveGpName);
  const effectiveScopeLabel =
    scopeMode === 'ALL_BLOCK' ? 'All 42 Kundrathur Block GPs' : `${effectiveGpName} GP`;

  const loadPlanner = useCallback(async () => {
    setPlannerLoading(true);
    try {
      const qs = new URLSearchParams({
        panchayat_code: effectiveGpCode,
        panchayat_name: scopeMode === 'ALL_BLOCK' ? 'ALL_42' : effectiveGpName,
        season: seasonFilter,
      });
      const resp = await fetch(`/api/v3/bdo/seasonal-planner?${qs.toString()}`);
      if (!resp.ok) throw new Error('Failed to load 30-day seasonal preventive work orders.');
      const json = (await resp.json()) as SeasonalPlannerResponse;
      setPlannerData(json);
    } catch (err) {
      setToast({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Unable to load seasonal planner.',
      });
    } finally {
      setPlannerLoading(false);
    }
  }, [effectiveGpCode, effectiveGpName, scopeMode, seasonFilter]);

  const loadSyncPreview = useCallback(async () => {
    setSyncLoading(true);
    try {
      const qs = new URLSearchParams({
        portal: selectedPortal,
        panchayat_code: effectiveGpCode,
        panchayat_name: scopeMode === 'ALL_BLOCK' ? 'ALL_42' : effectiveGpName,
      });
      const resp = await fetch(`/api/v3/bdo/portal-sync/preview?${qs.toString()}`);
      if (!resp.ok) throw new Error('Failed to load portal sync schema preview.');
      const json = (await resp.json()) as PortalPreviewResponse;
      setSyncPreview(json);
    } catch (err) {
      setToast({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Unable to load portal sync pack.',
      });
    } finally {
      setSyncLoading(false);
    }
  }, [effectiveGpCode, effectiveGpName, scopeMode, selectedPortal]);

  useEffect(() => {
    void loadPlanner();
  }, [loadPlanner]);

  useEffect(() => {
    void loadSyncPreview();
    const onExternalUpdate = () => {
      void loadSyncPreview();
    };
    window.addEventListener('gv:workforce-updated', onExternalUpdate);
    window.addEventListener('gv:treasury-updated', onExternalUpdate);
    window.addEventListener('gv:governance-updated', onExternalUpdate);
    return () => {
      window.removeEventListener('gv:workforce-updated', onExternalUpdate);
      window.removeEventListener('gv:treasury-updated', onExternalUpdate);
      window.removeEventListener('gv:governance-updated', onExternalUpdate);
    };
  }, [loadSyncPreview]);

  const handleGeneratePlans = async () => {
    setGeneratingPlans(true);
    setToast(null);
    try {
      const res = await apiFetch<{
        ok?: boolean;
        created_count?: number;
        summary?: SeasonalPlanSummary;
        plans?: SeasonalPreventivePlanPdfItem[];
        error?: string;
      }>('/api/v3/bdo/seasonal-planner/generate', {
        method: 'POST',
        role: 'BDO_OFFICIAL',
        body: {
          panchayat_code: effectiveGpCode,
          panchayat_name: scopeMode === 'ALL_BLOCK' ? 'ALL_42' : effectiveGpName,
          season: seasonFilter,
        },
      });
      if (!res.ok || !res.data?.ok) {
        throw new Error(res.error || 'Unable to generate preventive orders.');
      }
      await loadPlanner();
      window.dispatchEvent(new CustomEvent('gv:bdo-sync-updated'));
      setToast({
        tone: 'success',
        text:
          (res.data.created_count || 0) > 0
            ? `Generated ${res.data.created_count} new 30-day seasonal preventive work order(s) for ${effectiveScopeLabel}.`
            : `All 30-day seasonal preventive work orders are already synchronized for ${effectiveScopeLabel}.`,
      });
    } catch (err) {
      setToast({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Failed to refresh preventive work orders.',
      });
    } finally {
      setGeneratingPlans(false);
    }
  };

  const handlePlanStatus = async (
    plan: SeasonalPreventivePlanPdfItem,
    nextStatus: 'APPROVED_WORK_ORDER' | 'DISPATCHED_TO_GP'
  ) => {
    setBusyPlanId(`${plan.id}:${nextStatus}`);
    setToast(null);
    try {
      const res = await apiFetch<{ ok?: boolean; plan?: SeasonalPreventivePlanPdfItem; error?: string }>(
        `/api/v3/bdo/seasonal-planner/${encodeURIComponent(plan.id)}/status`,
        {
          method: 'POST',
          role: 'BDO_OFFICIAL',
          body: { status: nextStatus },
        }
      );
      if (!res.ok || !res.data?.ok) {
        throw new Error(res.error || 'Unable to update preventive work order status.');
      }
      await loadPlanner();
      window.dispatchEvent(new CustomEvent('gv:bdo-sync-updated'));
      setToast({
        tone: 'success',
        text:
          nextStatus === 'APPROVED_WORK_ORDER'
            ? `Approved preventive work order ${plan.order_code} (${plan.asset_code}) for ${plan.panchayat_name} GP.`
            : `Dispatched ${plan.order_code} (${plan.asset_code}) directly to ${plan.panchayat_name} GP Secretary desk.`,
      });
    } catch (err) {
      setToast({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Status update failed.',
      });
    } finally {
      setBusyPlanId(null);
    }
  };

  const handlePortalExport = async (portalTarget: PortalTarget, format: 'JSON' | 'CSV') => {
    const key = `${portalTarget}:${format}`;
    setExportingKey(key);
    setToast(null);
    try {
      const res = await apiFetch<{
        ok?: boolean;
        sync_log?: PortalSyncLogRow;
        filename?: string;
        metadata?: PortalExportMetadata;
        records?: Record<string, unknown>[];
        recent_sync_logs?: PortalSyncLogRow[];
        error?: string;
      }>('/api/v3/bdo/portal-sync/export', {
        method: 'POST',
        role: 'BDO_OFFICIAL',
        body: {
          portal_target: portalTarget,
          panchayat_code: effectiveGpCode,
          panchayat_name: scopeMode === 'ALL_BLOCK' ? 'ALL_42' : effectiveGpName,
          format,
        },
      });
      if (!res.ok || !res.data?.ok || !res.data.records) {
        throw new Error(res.error || `Failed to export ${portalTarget} sync pack.`);
      }

      const filename = res.data.filename || `GramaVani_${portalTarget}.${format.toLowerCase()}`;
      if (format === 'CSV') {
        downloadPortalCsv(filename, res.data.records);
      } else {
        downloadPortalJson(
          filename,
          res.data.metadata || {
            portal_target: portalTarget,
            schema_version: syncPreview?.schema_version || 'v2.0',
          },
          res.data.records
        );
      }

      if (res.data.recent_sync_logs) {
        setSyncPreview((prev) =>
          prev ? { ...prev, recent_sync_logs: res.data!.recent_sync_logs! } : prev
        );
      }
      window.dispatchEvent(new CustomEvent('gv:bdo-sync-updated'));
      setToast({
        tone: 'success',
        text: `Exported ${res.data.records.length} verified records (${format}) as ${filename} · Batch ${res.data.sync_log?.sync_batch_id || 'LOGGED'}.`,
      });
    } catch (err) {
      setToast({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Portal sync export failed.',
      });
    } finally {
      setExportingKey(null);
    }
  };

  const plans = plannerData?.plans || [];
  const planSummary = plannerData?.summary || {
    total: 0,
    recommended: 0,
    approved: 0,
    dispatched: 0,
    total_estimated_inr: 0,
  };
  const recentLogs = syncPreview?.recent_sync_logs || [];
  const sampleRecords = syncPreview?.sample_records || [];
  const sampleHeaders = sampleRecords.length > 0 ? Object.keys(sampleRecords[0]) : [];

  return (
    <div className="bg-white border-2 border-indigo-200 rounded-lg overflow-hidden shadow-2xs">
      {/* Header + Scope Toggle Pill */}
      <div className="px-5 py-3.5 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <CalendarClock className="w-4 h-4 text-indigo-300 shrink-0" />
            <h3 className="text-sm font-bold tracking-tight">
              30-Day Seasonal Preventive Planner &amp; 1-Click Multi-Portal Sync Pack (v3.0D)
            </h3>
          </div>
          <p className="text-[11px] text-slate-300 mt-0.5">
            Proactive monsoon/summer/cyclone maintenance work orders &amp; schema-ready exports for e-GramSwaraj, JJMIS, and CM Helpline 1100
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center p-0.5 bg-slate-800 border border-slate-700 rounded-full text-[11px]">
            <button
              type="button"
              onClick={() => setScopeMode('SELECTED_GP')}
              className={`inline-flex items-center gap-1 px-3 py-1 rounded-full font-semibold transition-colors ${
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
              className={`inline-flex items-center gap-1 px-3 py-1 rounded-full font-semibold transition-colors ${
                scopeMode === 'ALL_BLOCK'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Globe2 className="w-3 h-3" />
              All 42 Block GPs
            </button>
          </div>
        </div>
      </div>

      {/* 2-Tab Navigation Bar */}
      <div className="px-5 pt-3 bg-[#F7F8FA] border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setActiveTab('PLANNER')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold border-b-2 transition-colors ${
              activeTab === 'PLANNER'
                ? 'border-blue-700 text-blue-800 bg-white rounded-t-md'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <CalendarClock className="w-3.5 h-3.5" />
            30-Day Seasonal Preventive Planner
            <span className="ml-1 px-1.5 py-0.5 text-[10px] font-mono-tabular rounded bg-blue-100 text-blue-900">
              {planSummary.total}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('SYNC')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold border-b-2 transition-colors ${
              activeTab === 'SYNC'
                ? 'border-indigo-700 text-indigo-800 bg-white rounded-t-md'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Database className="w-3.5 h-3.5" />
            1-Click Multi-Portal Sync Pack (e-GramSwaraj · JJMIS · CM 1100)
          </button>
        </div>

        <div className="pb-2 text-[11px] font-medium text-slate-600">
          Active Scope: <strong className="text-slate-900">{effectiveScopeLabel}</strong>
        </div>
      </div>

      {/* Toast Feedback */}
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

      {/* TAB 1: 30-DAY SEASONAL PREVENTIVE PLANNER */}
      {activeTab === 'PLANNER' && (
        <div className="p-5 space-y-4">
          {/* Season Filter Chips + Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {SEASON_CHIPS.map((chip) => {
                const active = seasonFilter === chip.id;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setSeasonFilter(chip.id)}
                    className={`px-3 py-1.5 rounded-full text-[11px] font-semibold border transition-colors ${
                      active
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-300 hover:border-blue-600'
                    }`}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={generatingPlans}
                onClick={() => void handleGeneratePlans()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 disabled:opacity-50"
              >
                <Sparkles className={`w-3.5 h-3.5 text-indigo-700 ${generatingPlans ? 'animate-spin' : ''}`} />
                {generatingPlans ? 'Generating...' : 'Refresh Seasonal Orders'}
              </button>

              <button
                type="button"
                disabled={plans.length === 0}
                onClick={() =>
                  downloadSeasonalPreventiveOrderPdf(
                    effectiveScopeLabel,
                    effectiveGpCode === 'ALL' ? 'ALL_42_KUNDRATHUR' : effectiveGpCode,
                    plans
                  )
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-xs font-semibold text-white transition-colors"
              >
                <FileDown className="w-3.5 h-3.5" />
                Download 30-Day Preventive Order PDF
              </button>
            </div>
          </div>

          {/* Summary Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <div className="bg-[#F7F8FA] border border-slate-200 rounded-md px-3 py-2">
              <div className="text-[10px] font-semibold uppercase text-slate-500">Recommended</div>
              <div className="text-base font-bold font-mono-tabular text-amber-700">
                {planSummary.recommended}
              </div>
            </div>
            <div className="bg-[#F7F8FA] border border-slate-200 rounded-md px-3 py-2">
              <div className="text-[10px] font-semibold uppercase text-slate-500">Approved Orders</div>
              <div className="text-base font-bold font-mono-tabular text-emerald-700">
                {planSummary.approved}
              </div>
            </div>
            <div className="bg-[#F7F8FA] border border-slate-200 rounded-md px-3 py-2">
              <div className="text-[10px] font-semibold uppercase text-slate-500">Dispatched to GP</div>
              <div className="text-base font-bold font-mono-tabular text-indigo-700">
                {planSummary.dispatched}
              </div>
            </div>
            <div className="bg-[#F7F8FA] border border-slate-200 rounded-md px-3 py-2">
              <div className="text-[10px] font-semibold uppercase text-slate-500">30-Day Est. Outlay</div>
              <div className="text-base font-bold font-mono-tabular text-slate-900">
                ₹{planSummary.total_estimated_inr.toLocaleString('en-IN')}
              </div>
            </div>
          </div>

          {/* Preventive Work Orders List */}
          {plannerLoading && plans.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">
              Loading 30-day seasonal preventive work orders for {effectiveScopeLabel}...
            </div>
          ) : plans.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500 border border-dashed border-slate-300 rounded-md">
              No seasonal preventive orders match this filter. Click &ldquo;Refresh Seasonal Orders&rdquo; above.
            </div>
          ) : (
            <div className="space-y-2.5">
              {plans.map((plan) => {
                const stBadge = planStatusBadge(plan.status);
                const isRecommended = plan.status === 'RECOMMENDED';
                const isApproved = plan.status === 'APPROVED_WORK_ORDER';

                return (
                  <div
                    key={plan.id}
                    className="border border-slate-200 rounded-md p-3.5 bg-white hover:border-slate-300 transition-colors space-y-2"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs">
                          {seasonIcon(plan.season_window)}
                          <span className="font-mono-tabular font-bold text-blue-800">
                            {plan.order_code}
                          </span>
                          <span className="text-slate-400">·</span>
                          <span className="font-semibold text-slate-900">
                            {plan.panchayat_name} GP · Ward {plan.ward_number}
                          </span>
                          <span className="font-mono-tabular text-[11px] bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded text-slate-800">
                            {plan.asset_code}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 text-[10px] font-bold rounded border ${priorityBadge(plan.priority)}`}
                          >
                            {plan.priority}
                          </span>
                          <span
                            className={`px-2 py-0.5 text-[10px] font-bold rounded border ${stBadge.className}`}
                          >
                            {stBadge.label}
                          </span>
                        </div>

                        <div className="text-xs font-bold text-slate-900">{plan.work_title_en}</div>
                        <div className="text-[11px] text-slate-600">{plan.work_title_ta}</div>
                        <div className="text-[11px] text-slate-600 bg-[#F7F8FA] border border-slate-200 rounded px-2.5 py-1.5">
                          <strong className="text-slate-800">Historical Risk Trigger:</strong>{' '}
                          {plan.risk_trigger_reason}
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-1.5 shrink-0 text-right">
                        <div className="text-sm font-bold font-mono-tabular text-slate-900">
                          ₹{Number(plan.estimated_cost_inr || 0).toLocaleString('en-IN')}
                        </div>
                        <div className="text-[11px] font-medium text-slate-700">
                          {plan.funding_head}
                        </div>
                        <div className="text-[11px] font-mono-tabular text-slate-500">
                          Target: {plan.target_completion_date}
                        </div>

                        <div className="pt-1 flex items-center gap-1.5">
                          {isRecommended && (
                            <button
                              type="button"
                              disabled={busyPlanId !== null}
                              onClick={() => void handlePlanStatus(plan, 'APPROVED_WORK_ORDER')}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-semibold bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white rounded transition-colors"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              {busyPlanId === `${plan.id}:APPROVED_WORK_ORDER`
                                ? 'Approving...'
                                : 'Approve Work Order'}
                            </button>
                          )}

                          {isApproved && (
                            <button
                              type="button"
                              disabled={busyPlanId !== null}
                              onClick={() => void handlePlanStatus(plan, 'DISPATCHED_TO_GP')}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-semibold bg-indigo-700 hover:bg-indigo-800 disabled:opacity-50 text-white rounded transition-colors"
                            >
                              <Send className="w-3.5 h-3.5" />
                              {busyPlanId === `${plan.id}:DISPATCHED_TO_GP`
                                ? 'Dispatching...'
                                : 'Dispatch to GP Secretary'}
                            </button>
                          )}

                          {plan.status === 'DISPATCHED_TO_GP' && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-indigo-50 text-indigo-800 border border-indigo-200 rounded">
                              <ShieldCheck className="w-3.5 h-3.5" />
                              Queued at GP Desk ✓
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: 1-CLICK MULTI-PORTAL SYNC PACK */}
      {activeTab === 'SYNC' && (
        <div className="p-5 space-y-4">
          {/* 3 Official Portal Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {PORTAL_CARDS.map((card) => {
              const active = selectedPortal === card.id;
              const recCount = syncPreview?.portal_counts?.[card.id] ?? 0;

              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => {
                    if (selectedPortal === card.id) {
                      setPreviewExpanded((v) => !v);
                    } else {
                      setSelectedPortal(card.id);
                      setPreviewExpanded(true);
                    }
                  }}
                  className={`text-left p-3.5 rounded-lg border-2 transition-all space-y-2 ${
                    active
                      ? `${card.accentClass} ring-1 ring-slate-900/10`
                      : 'border-slate-200 bg-white hover:border-slate-400'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`px-2 py-0.5 text-[10px] font-mono-tabular font-bold rounded border ${card.badgeClass}`}
                    >
                      {card.schema}
                    </span>
                    <span className="text-xs font-mono-tabular font-bold text-slate-900">
                      {recCount} records
                    </span>
                  </div>
                  <div className="text-xs font-bold text-slate-900">{card.title}</div>
                  <div className="text-[11px] text-slate-600">{card.subtitle}</div>
                  <div className="flex items-center justify-between pt-1 text-[11px] font-semibold text-blue-800">
                    <span>{active ? 'Active Schema Preview' : 'Click to Preview & Export'}</span>
                    {active ? (
                      previewExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )
                    ) : null}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Export Action Strip + Collapsible Live Schema Preview */}
          <div className="border border-slate-200 rounded-md overflow-hidden">
            <div className="px-4 py-3 bg-[#F7F8FA] border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-slate-900 flex items-center gap-2">
                  <span>
                    Live Schema Preview:{' '}
                    {PORTAL_CARDS.find((c) => c.id === selectedPortal)?.title}
                  </span>
                  <span className="font-mono-tabular text-[10px] px-2 py-0.5 bg-white border border-slate-300 rounded text-slate-700">
                    {syncPreview?.schema_version || 'Loading...'}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Scope: <strong>{syncPreview?.panchayat_label || effectiveScopeLabel}</strong> ·{' '}
                  <span className="font-mono-tabular">{syncPreview?.record_count ?? 0}</span> live SQLite records ready for 1-click portal upload
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={exportingKey !== null || syncLoading}
                  onClick={() => void handlePortalExport(selectedPortal, 'CSV')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-xs font-semibold text-white transition-colors"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  {exportingKey === `${selectedPortal}:CSV`
                    ? 'Exporting CSV...'
                    : 'Export .CSV (Excel/Tamil UTF-8)'}
                </button>

                <button
                  type="button"
                  disabled={exportingKey !== null || syncLoading}
                  onClick={() => void handlePortalExport(selectedPortal, 'JSON')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-xs font-semibold text-white transition-colors"
                >
                  <FileJson className="w-3.5 h-3.5" />
                  {exportingKey === `${selectedPortal}:JSON`
                    ? 'Exporting JSON...'
                    : 'Export .JSON (Portal API Schema)'}
                </button>

                <button
                  type="button"
                  onClick={() => void loadSyncPreview()}
                  disabled={syncLoading}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncLoading ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            {previewExpanded && (
              <div className="overflow-x-auto bg-white">
                {syncLoading && sampleRecords.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-500">
                    Building schema preview from live SQLite records...
                  </div>
                ) : sampleRecords.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-500">
                    No records found in current scope for this portal.
                  </div>
                ) : (
                  <table className="w-full text-left text-[11px] border-collapse">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        {sampleHeaders.map((h) => (
                          <th key={h} className="py-2 px-3 font-mono-tabular font-semibold whitespace-nowrap">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {sampleRecords.map((row, idx) => (
                        <tr key={idx} className="hover:bg-slate-50">
                          {sampleHeaders.map((h) => (
                            <td key={h} className="py-2 px-3 font-mono-tabular text-slate-800 whitespace-nowrap">
                              {String(row[h] ?? '')}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                {sampleRecords.length > 0 && (
                  <div className="px-3 py-1.5 bg-slate-50 border-t border-slate-200 text-[10px] text-slate-500">
                    Showing first {sampleRecords.length} of {syncPreview?.record_count ?? sampleRecords.length} formatted schema rows — full payload included in .CSV / .JSON download.
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Compact Recent Portal Sync Audit Trail */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-900 inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                Recent Portal Sync Audit Trail ({recentLogs.length})
              </span>
              <span className="text-[11px] text-slate-500">
                Immutable SQLite export ledger (`v3_portal_sync_logs`)
              </span>
            </div>

            <div className="border border-slate-200 rounded-md overflow-x-auto">
              <table className="w-full text-left text-[11px] border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2 px-3 font-semibold">Batch ID</th>
                    <th className="py-2 px-3 font-semibold">Target Portal</th>
                    <th className="py-2 px-3 font-semibold">Scope</th>
                    <th className="py-2 px-3 font-semibold">Schema</th>
                    <th className="py-2 px-3 font-semibold text-right">Records</th>
                    <th className="py-2 px-3 font-semibold">Format</th>
                    <th className="py-2 px-3 font-semibold text-right">Exported (IST)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {recentLogs.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-5 text-center text-slate-500">
                        No portal sync batches exported yet. Click Export .CSV or .JSON above.
                      </td>
                    </tr>
                  ) : (
                    recentLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50">
                        <td className="py-2 px-3 font-mono-tabular font-semibold text-blue-800 whitespace-nowrap">
                          {log.sync_batch_id}
                        </td>
                        <td className="py-2 px-3 font-semibold text-slate-900 whitespace-nowrap">
                          {log.portal_target.replace(/_/g, ' ')}
                        </td>
                        <td className="py-2 px-3 text-slate-700 whitespace-nowrap">
                          {log.panchayat_label}
                        </td>
                        <td className="py-2 px-3 font-mono-tabular text-slate-600 whitespace-nowrap">
                          {log.schema_version}
                        </td>
                        <td className="py-2 px-3 text-right font-mono-tabular font-bold text-slate-900">
                          {log.record_count}
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap">
                          <span
                            className={`px-1.5 py-0.5 text-[10px] font-bold rounded border ${
                              log.format === 'CSV'
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-slate-100 text-slate-800 border-slate-300'
                            }`}
                          >
                            .{log.format}
                          </span>
                        </td>
                        <td className="py-2 px-3 text-right font-mono-tabular text-slate-500 whitespace-nowrap">
                          {log.exported_at.slice(0, 19).replace('T', ' ')}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
