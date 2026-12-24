import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Droplets,
  Filter,
  Globe2,
  Lamp,
  MapPin,
  RefreshCw,
  Route,
  Search,
  ShieldCheck,
  Sparkles,
  Waves,
} from 'lucide-react';
import type {
  AssetWarranty,
  BdoBlockOverviewResponse,
  BdoBlockTicket,
  BdoCategoryBucket,
  BdoPanchayatSummary,
  GramaVaniRole,
  ResolvedLocation,
  TicketStatus,
} from '../types/gramavani';
import { apiFetch } from '../utils/api';
import { generateGpdpProposalPdf, type GpdpProposalData } from '../utils/pdfGenerator';
import { BdoContractorLockCard } from './v3/BdoContractorLockCard';
import { BdoRoiTelemetryCard } from './v3/BdoRoiTelemetryCard';
import { BdoSeasonalPlannerAndSyncCard } from './v3/BdoSeasonalPlannerAndSyncCard';
import { BdoRedSosCommandBanner } from './v3/BdoRedSosCommandBanner';
import {
  buildDynamicGpdpForPanchayat,
  derivePanchayatCode,
  downloadDynamicPanchayatGpdpPdf,
  type DynamicGpdpDraft,
} from '../utils/v3GpdpDynamic';

interface BdoBlockCommandPanelProps {
  activeRole: GramaVaniRole;
  resolvedLocation?: ResolvedLocation | null;
  liveTicketsSignature: string;
  onSelectLiveTicket?: (ticketId: string) => void;
}

const CATEGORIES: readonly BdoCategoryBucket[] = [
  'Drinking Water',
  'Roads',
  'Streetlights',
  'Sanitation',
  'Drainage',
];

type BdoStatusFilter =
  | 'ALL'
  | 'VALIDATED_ROUTED'
  | 'PENDING_CITIZEN_VERIFICATION'
  | 'SLA_BREACHED'
  | 'ANTI_SPAM_HOLD'
  | 'CLOSED_VERIFIED';

function matchGpsToKundrathurGp(
  resolvedLocation: ResolvedLocation | null | undefined,
  panchayats: BdoPanchayatSummary[]
): string | null {
  if (!resolvedLocation?.nearest_gp?.gp_name || panchayats.length === 0) return null;
  const cleaned = resolvedLocation.nearest_gp.gp_name
    .split(',')[0]
    .replace(/\s+gram\s+panchayat$/i, '')
    .replace(/\s+panchayat$/i, '')
    .replace(/\s+gp$/i, '')
    .trim()
    .toLowerCase();

  if (!cleaned) return null;
  if (cleaned === 'kundrathur' || cleaned === 'kunnathur') {
    const found = panchayats.find((p) => p.panchayat_name.toLowerCase() === 'kunnathur');
    return found ? found.panchayat_name : null;
  }

  const exact = panchayats.find((p) => p.panchayat_name.toLowerCase() === cleaned);
  if (exact) return exact.panchayat_name;

  const partial = panchayats.find(
    (p) =>
      cleaned.includes(p.panchayat_name.toLowerCase()) ||
      p.panchayat_name.toLowerCase().includes(cleaned)
  );
  return partial ? partial.panchayat_name : null;
}

function categoryIcon(cat: BdoCategoryBucket) {
  switch (cat) {
    case 'Drinking Water':
      return <Droplets className="w-3.5 h-3.5 text-blue-700" />;
    case 'Roads':
      return <Route className="w-3.5 h-3.5 text-slate-700" />;
    case 'Streetlights':
      return <Lamp className="w-3.5 h-3.5 text-amber-600" />;
    case 'Sanitation':
      return <Sparkles className="w-3.5 h-3.5 text-emerald-700" />;
    case 'Drainage':
      return <Waves className="w-3.5 h-3.5 text-indigo-700" />;
  }
}

function categoryBarColor(cat: BdoCategoryBucket): string {
  switch (cat) {
    case 'Drinking Water':
      return 'bg-blue-600';
    case 'Roads':
      return 'bg-slate-700';
    case 'Streetlights':
      return 'bg-amber-500';
    case 'Sanitation':
      return 'bg-emerald-600';
    case 'Drainage':
      return 'bg-indigo-600';
  }
}

function ticketStatusBadge(status: TicketStatus): { label: string; className: string } {
  switch (status) {
    case 'VALIDATED_ROUTED':
      return {
        label: 'Validated & Routed',
        className: 'bg-blue-50 text-blue-800 border-blue-200',
      };
    case 'PENDING_CITIZEN_VERIFICATION':
      return {
        label: 'Pending Verification',
        className: 'bg-amber-50 text-amber-800 border-amber-200',
      };
    case 'SLA_BREACHED':
      return {
        label: 'SLA Breached',
        className: 'bg-red-50 text-red-800 border-red-200',
      };
    case 'HOLD_NEEDS_CORROBORATION':
      return {
        label: 'Anti-Spam Hold',
        className: 'bg-orange-50 text-orange-800 border-orange-200',
      };
    case 'REOPENED_DISPUTED':
      return {
        label: 'Reopened / Disputed',
        className: 'bg-rose-50 text-rose-800 border-rose-200',
      };
    case 'CLOSED_VERIFIED':
      return {
        label: 'Closed Verified',
        className: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      };
    default:
      return {
        label: status,
        className: 'bg-slate-100 text-slate-700 border-slate-200',
      };
  }
}

export function BdoBlockCommandPanel({
  activeRole,
  resolvedLocation,
  liveTicketsSignature,
  onSelectLiveTicket,
}: BdoBlockCommandPanelProps) {
  const [overview, setOverview] = useState<BdoBlockOverviewResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGp, setSelectedGp] = useState<string>('Somangalam');
  const [hasUserPickedGp, setHasUserPickedGp] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | BdoCategoryBucket>('ALL');
  const [statusFilter, setStatusFilter] = useState<BdoStatusFilter>('ALL');

  const [warranties, setWarranties] = useState<AssetWarranty[]>([]);
  const [warrantySummary, setWarrantySummary] = useState<{
    active_count: number;
    breached_count: number;
    estimated_duplicate_spend_blocked_inr: number;
  } | null>(null);

  const [gpdpData, setGpdpData] = useState<GpdpProposalData | null>(null);
  const [gpdpLoading, setGpdpLoading] = useState(false);
  const [noticeToast, setNoticeToast] = useState<string | null>(null);

  const loadWarrantiesAndGpdp = useCallback(async () => {
    if (activeRole !== 'BDO_OFFICIAL') return;
    const isNonSomangalam = selectedGp !== 'Somangalam' && selectedGp !== 'ALL_42';

    if (isNonSomangalam) {
      try {
        const qs = new URLSearchParams({
          panchayat_code: derivePanchayatCode(selectedGp),
          panchayat_name: selectedGp,
        });
        const resp = await fetch(`/api/v3/treasury/overview?${qs.toString()}`);
        if (resp.ok) {
          const data = (await resp.json()) as {
            vouchers?: {
              id: string;
              asset_code: string;
              panchayat_code: string;
              ward_number: number;
              work_category: string;
              contractor_name: string;
              voucher_no: string;
              source_ticket_id?: string | null;
              completion_date: string;
              warranty_expiry_date: string;
              retention_status: string;
              blocked_repeat_bill_inr?: number;
            }[];
            summary?: {
              active_180_locks: number;
              frozen_breaches: number;
              forfeited_count: number;
              duplicate_payouts_blocked_inr: number;
            };
          };
          const nowMs = Date.now();
          const mappedWarranties: AssetWarranty[] = (data.vouchers || []).map((v) => {
            const expMs = Date.parse(`${v.warranty_expiry_date}T00:00:00Z`);
            const daysRemaining = Number.isNaN(expMs)
              ? 0
              : Math.max(0, Math.ceil((expMs - nowMs) / 86400000));
            const isBreached =
              v.retention_status === 'FROZEN_BREACH' ||
              v.retention_status === 'FORFEITED_RECTIFICATION';
            return {
              id: v.id,
              asset_code: v.asset_code,
              panchayat_code: v.panchayat_code,
              ward_number: v.ward_number,
              category: v.work_category.replace(/_/g, ' '),
              contractor_name: v.contractor_name,
              work_order_ref: v.voucher_no,
              resolved_ticket_id: v.source_ticket_id || v.voucher_no,
              warranty_start_date: v.completion_date,
              warranty_end_date: v.warranty_expiry_date,
              breach_count: isBreached ? 1 : 0,
              status: isBreached ? 'BREACHED' : 'ACTIVE_WARRANTY',
              days_remaining: daysRemaining,
            };
          });
          setWarranties(mappedWarranties);
          setWarrantySummary({
            active_count: Number(data.summary?.active_180_locks || 0),
            breached_count:
              Number(data.summary?.frozen_breaches || 0) +
              Number(data.summary?.forfeited_count || 0),
            estimated_duplicate_spend_blocked_inr: Number(
              data.summary?.duplicate_payouts_blocked_inr || 0
            ),
          });
        }
      } catch {
        // Keep previous state cleanly on transient fetch error
      }
      return;
    }

    const wRes = await apiFetch<{
      warranties: AssetWarranty[];
      summary: {
        active_count: number;
        breached_count: number;
        estimated_duplicate_spend_blocked_inr: number;
      };
    }>('/api/warranties', { role: activeRole });
    if (wRes.ok && wRes.data) {
      setWarranties(wRes.data.warranties || []);
      setWarrantySummary(wRes.data.summary || null);
    }

    setGpdpLoading(true);
    const gRes = await apiFetch<GpdpProposalData>(
      `/api/bdo/gpdp-draft?panchayat=${encodeURIComponent(selectedGp === 'ALL_42' ? 'Somangalam' : selectedGp)}`,
      { role: activeRole }
    );
    setGpdpLoading(false);
    if (gRes.ok && gRes.data) {
      setGpdpData(gRes.data);
    }
  }, [activeRole, selectedGp]);

  useEffect(() => {
    void loadWarrantiesAndGpdp();
    const onTreasuryUpdated = () => {
      void loadWarrantiesAndGpdp();
    };
    window.addEventListener('gv:treasury-updated', onTreasuryUpdated);
    return () => window.removeEventListener('gv:treasury-updated', onTreasuryUpdated);
  }, [loadWarrantiesAndGpdp, selectedGp]);

  const handleIssueNotice = (contractorName: string, assetCode: string) => {
    setNoticeToast(`Defect Rectification Notice successfully issued to ${contractorName} for asset ${assetCode} under 180-Day DLP.`);
    setTimeout(() => setNoticeToast(null), 5000);
  };

  const fetchBlockOverview = useCallback(async () => {
    if (activeRole !== 'BDO_OFFICIAL') return;
    setLoading(true);
    setErrorMsg(null);
    const res = await apiFetch<BdoBlockOverviewResponse>('/api/bdo/block-overview', {
      role: activeRole,
    });
    setLoading(false);
    if (!res.ok || !res.data) {
      setErrorMsg(res.error || 'Unable to load Kundrathur Block 42-Panchayat overview.');
      return;
    }
    setOverview(res.data);
  }, [activeRole]);

  useEffect(() => {
    void fetchBlockOverview();
  }, [fetchBlockOverview, liveTicketsSignature]);

  const gpsMatchedGp = useMemo(
    () => matchGpsToKundrathurGp(resolvedLocation, overview?.panchayats || []),
    [resolvedLocation, overview?.panchayats]
  );

  // GPS-First Auto-Selection on Open (and when GPS resolves before manual selection)
  useEffect(() => {
    if (!overview || hasUserPickedGp) return;
    if (gpsMatchedGp) {
      setSelectedGp(gpsMatchedGp);
    } else {
      setSelectedGp('Somangalam');
    }
  }, [overview, gpsMatchedGp, hasUserPickedGp]);

  const orderedPanchayats = useMemo(() => {
    if (!overview) return [];
    const q = searchQuery.trim().toLowerCase();
    const list = overview.panchayats.filter((p) =>
      q ? p.panchayat_name.toLowerCase().includes(q) : true
    );
    if (!gpsMatchedGp) return list;
    return [...list].sort((a, b) => {
      if (a.panchayat_name === gpsMatchedGp) return -1;
      if (b.panchayat_name === gpsMatchedGp) return 1;
      return 0;
    });
  }, [overview, searchQuery, gpsMatchedGp]);

  const scopedTickets = useMemo(() => {
    if (!overview) return [];
    if (selectedGp === 'ALL_42') return overview.block_tickets;
    return overview.block_tickets.filter((t) => t.panchayat_name === selectedGp);
  }, [overview, selectedGp]);

  const activeSummary = useMemo(() => {
    if (!overview) return null;
    if (selectedGp === 'ALL_42') {
      const totals = overview.panchayats.reduce(
        (acc, p) => {
          acc.total += p.total;
          acc.open_routed += p.open_routed;
          acc.pending_verification += p.pending_verification;
          acc.sla_breached += p.sla_breached;
          acc.anti_spam_hold += p.anti_spam_hold;
          acc.closed_verified += p.closed_verified;
          return acc;
        },
        {
          panchayat_name: 'All 42 Gram Panchayats (Block Roll-Up)',
          total: 0,
          open_routed: 0,
          pending_verification: 0,
          sla_breached: 0,
          anti_spam_hold: 0,
          closed_verified: 0,
          resolution_rate: 0,
        }
      );
      totals.resolution_rate =
        totals.total > 0 ? Math.round((totals.closed_verified / totals.total) * 100) : 100;
      return totals;
    }
    return (
      overview.panchayats.find((p) => p.panchayat_name === selectedGp) ||
      overview.panchayats[0] ||
      null
    );
  }, [overview, selectedGp]);

  const categoryBreakdown = useMemo(() => {
    const counts: Record<BdoCategoryBucket, number> = {
      'Drinking Water': 0,
      Roads: 0,
      Streetlights: 0,
      Sanitation: 0,
      Drainage: 0,
    };
    for (const t of scopedTickets) {
      counts[t.category] = (counts[t.category] || 0) + 1;
    }
    return counts;
  }, [scopedTickets]);

  const filteredTickets = useMemo(() => {
    return scopedTickets.filter((t) => {
      if (categoryFilter !== 'ALL' && t.category !== categoryFilter) return false;
      if (statusFilter === 'VALIDATED_ROUTED' && t.status !== 'VALIDATED_ROUTED') return false;
      if (
        statusFilter === 'PENDING_CITIZEN_VERIFICATION' &&
        t.status !== 'PENDING_CITIZEN_VERIFICATION'
      )
        return false;
      if (statusFilter === 'SLA_BREACHED' && t.status !== 'SLA_BREACHED') return false;
      if (
        statusFilter === 'ANTI_SPAM_HOLD' &&
        t.status !== 'HOLD_NEEDS_CORROBORATION' &&
        t.status !== 'REOPENED_DISPUTED'
      )
        return false;
      if (statusFilter === 'CLOSED_VERIFIED' && t.status !== 'CLOSED_VERIFIED') return false;
      return true;
    });
  }, [scopedTickets, categoryFilter, statusFilter]);

  const handleSelectGp = (gp: string) => {
    setHasUserPickedGp(true);
    setSelectedGp(gp);
  };

  const isDynamicNonSomangalamGp = selectedGp !== 'Somangalam' && selectedGp !== 'ALL_42';

  const dynamicGpdpDraft: DynamicGpdpDraft | null = useMemo(() => {
    if (!isDynamicNonSomangalamGp || !activeSummary) return null;
    return buildDynamicGpdpForPanchayat({
      code: derivePanchayatCode(selectedGp),
      panchayat_name: selectedGp,
      total: activeSummary.total,
      open_routed: activeSummary.open_routed,
      pending_verification: activeSummary.pending_verification,
      sla_breached: activeSummary.sla_breached,
      anti_spam_hold: activeSummary.anti_spam_hold,
      closed_verified: activeSummary.closed_verified,
      resolution_rate: activeSummary.resolution_rate,
    });
  }, [isDynamicNonSomangalamGp, activeSummary, selectedGp]);

  const activeGpdpView: GpdpProposalData | null = isDynamicNonSomangalamGp
    ? dynamicGpdpDraft
    : gpdpData;

  return (
    <section
      aria-label="BDO Kundrathur Block 42-Panchayat Oversight Command"
      className="bg-white border-2 border-blue-200 rounded-lg overflow-hidden shadow-xs"
    >
      {/* v3.0E Un-suppressible Red SOS Command Banner */}
      <div className="p-3 bg-slate-50 border-b border-slate-200">
        <BdoRedSosCommandBanner mode="bdo" />
      </div>

      {/* Top Banner */}
      <div className="bg-slate-900 text-white px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <Building2 className="w-4 h-4 text-blue-300 shrink-0" />
            <h2 className="text-sm font-semibold tracking-tight">
              BDO Block Oversight Command · All 42 Gram Panchayats (Kundrathur Block)
            </h2>
            <span className="text-[10px] font-semibold uppercase tracking-wide bg-blue-600/30 border border-blue-400/40 text-blue-100 px-2 py-0.5 rounded">
              BDO Official Exclusive View
            </span>
          </div>
          <p className="text-xs text-slate-300">
            GPS-first block roll-up across Kancheepuram District — merges live Somangalam SQLite tickets with block-wide oversight records without altering PAI 2.0 scores
          </p>
        </div>

        <div className="flex items-center gap-2">
          {gpsMatchedGp && (
            <button
              type="button"
              onClick={() => handleSelectGp(gpsMatchedGp)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-emerald-600/20 border border-emerald-400/40 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-600/30 transition-colors"
            >
              <MapPin className="w-3.5 h-3.5" />
              Live GPS: {gpsMatchedGp} GP
            </button>
          )}
          <button
            type="button"
            onClick={() => void fetchBlockOverview()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-semibold text-slate-100 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="m-4 bg-red-50 border border-red-200 text-red-800 rounded-md p-3 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {!overview && loading ? (
        <div className="p-8 text-center text-xs text-slate-500">
          Loading all 42 Kundrathur Block Gram Panchayats...
        </div>
      ) : overview && activeSummary ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
          {/* LEFT COLUMN: Search + All 42 Roll-Up + Pinned GPS Panchayat + 42 GP Selector */}
          <div className="lg:col-span-4 p-4 bg-[#F7F8FA] space-y-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search all 42 Kundrathur Block GPs..."
                aria-label="Search all 42 Kundrathur Block Gram Panchayats"
                className="w-full h-9 pl-8 pr-3 text-xs bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
              />
            </div>

            <button
              type="button"
              onClick={() => handleSelectGp('ALL_42')}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-md border text-left text-xs font-semibold transition-colors ${
                selectedGp === 'ALL_42'
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-800 border-slate-300 hover:border-blue-600'
              }`}
            >
              <span className="inline-flex items-center gap-2">
                <Globe2 className="w-4 h-4 shrink-0" />
                <span>All 42 GPs (Block Roll-Up)</span>
              </span>
              <span
                className={`font-mono-tabular text-[11px] px-2 py-0.5 rounded ${
                  selectedGp === 'ALL_42'
                    ? 'bg-slate-700 text-slate-100'
                    : 'bg-slate-100 text-slate-700'
                }`}
              >
                {overview.block_tickets.length} Total
              </span>
            </button>

            <div className="flex items-center justify-between text-[11px] text-slate-500 px-1">
              <span>
                Showing <strong className="text-slate-800">{orderedPanchayats.length}</strong> of{' '}
                {overview.total_panchayats} GPs
              </span>
              <span>Open · SLA</span>
            </div>

            <div
              role="listbox"
              aria-label="Kundrathur Block 42 Gram Panchayats"
              className="space-y-1.5 max-h-[540px] overflow-y-auto pr-1"
            >
              {orderedPanchayats.map((gp) => {
                const isSelected = selectedGp === gp.panchayat_name;
                const isGpsPinned = gpsMatchedGp === gp.panchayat_name;
                const openCount = gp.open_routed + gp.pending_verification + gp.anti_spam_hold;

                return (
                  <button
                    key={gp.panchayat_name}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => handleSelectGp(gp.panchayat_name)}
                    className={`w-full text-left px-3 py-2 rounded-md border transition-colors ${
                      isSelected
                        ? 'bg-blue-50 border-blue-600 shadow-2xs'
                        : 'bg-white border-slate-200 hover:border-slate-400'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-semibold text-slate-900 truncate">
                            {gp.panchayat_name}
                          </span>
                          {isGpsPinned && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold bg-emerald-100 text-emerald-900 border border-emerald-300 px-1.5 py-0.5 rounded">
                              <MapPin className="w-2.5 h-2.5" />
                              Live GPS Location
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono-tabular mt-0.5">
                          {gp.total} tickets · {gp.resolution_rate}% resolved
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0 font-mono-tabular text-[11px]">
                        <span
                          title="Open / Active tickets"
                          className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-900 font-semibold"
                        >
                          {openCount}
                        </span>
                        <span
                          title="SLA Breached tickets"
                          className={`px-1.5 py-0.5 rounded font-semibold ${
                            gp.sla_breached > 0
                              ? 'bg-red-100 text-red-800'
                              : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {gp.sla_breached}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}

              {orderedPanchayats.length === 0 && (
                <div className="text-center py-6 text-xs text-slate-500">
                  No Gram Panchayat matches "{searchQuery}".
                </div>
              )}
            </div>
          </div>

          {/* RIGHT COLUMN: Header + Filters + Category Strip + Status Strip + Complaint Table */}
          <div className="lg:col-span-8 p-5 space-y-4">
            {/* Selected Panchayat Header & Filters */}
            <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-200">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-bold text-slate-900">
                    {selectedGp === 'ALL_42'
                      ? 'All 42 Gram Panchayats (Block Roll-Up)'
                      : `${activeSummary.panchayat_name} Gram Panchayat`}
                  </h3>
                  {gpsMatchedGp === selectedGp && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded">
                      <MapPin className="w-3 h-3" />
                      Current GPS Panchayat
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  {overview.block_name} · {overview.district_name} ·{' '}
                  <span className="font-semibold text-emerald-700 font-mono-tabular">
                    {activeSummary.resolution_rate}% Citizen-Verified Resolution
                  </span>{' '}
                  ({activeSummary.total} grievances)
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <div className="inline-flex items-center gap-1.5">
                  <Filter className="w-3.5 h-3.5 text-slate-500" />
                  <label htmlFor="bdo-cat-filter" className="sr-only">
                    Filter by Complaint Type
                  </label>
                  <select
                    id="bdo-cat-filter"
                    value={categoryFilter}
                    onChange={(e) =>
                      setCategoryFilter(e.target.value as 'ALL' | BdoCategoryBucket)
                    }
                    className="h-8 px-2.5 border border-slate-300 rounded-md bg-white text-slate-800 text-xs font-medium"
                  >
                    <option value="ALL">All Categories</option>
                    {CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <label htmlFor="bdo-status-filter" className="sr-only">
                  Filter by Status
                </label>
                <select
                  id="bdo-status-filter"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as BdoStatusFilter)}
                  className="h-8 px-2.5 border border-slate-300 rounded-md bg-white text-slate-800 text-xs font-medium"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="VALIDATED_ROUTED">Validated & Routed</option>
                  <option value="PENDING_CITIZEN_VERIFICATION">Pending Citizen Verification</option>
                  <option value="SLA_BREACHED">SLA Breached</option>
                  <option value="ANTI_SPAM_HOLD">Anti-Spam Hold / Reopened</option>
                  <option value="CLOSED_VERIFIED">Closed Verified</option>
                </select>
              </div>
            </div>

            {/* Complaint Type Classification Strip */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <span>Complaint Type Classification (Click to Filter)</span>
                {categoryFilter !== 'ALL' && (
                  <button
                    type="button"
                    onClick={() => setCategoryFilter('ALL')}
                    className="text-blue-700 hover:underline normal-case font-semibold"
                  >
                    Clear category filter
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {CATEGORIES.map((cat) => {
                  const count = categoryBreakdown[cat] || 0;
                  const pct =
                    scopedTickets.length > 0
                      ? Math.round((count / scopedTickets.length) * 100)
                      : 0;
                  const active = categoryFilter === cat;

                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategoryFilter(active ? 'ALL' : cat)}
                      className={`p-2.5 rounded-md border text-left transition-colors ${
                        active
                          ? 'bg-blue-50 border-blue-600 ring-1 ring-blue-600'
                          : 'bg-[#F7F8FA] border-slate-200 hover:border-slate-400'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        {categoryIcon(cat)}
                        <span className="text-sm font-bold font-mono-tabular text-slate-900">
                          {count}
                        </span>
                      </div>
                      <div className="text-[11px] font-semibold text-slate-800 mt-1 truncate">
                        {cat}
                      </div>
                      <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden mt-1.5">
                        <div
                          className={`h-full ${categoryBarColor(cat)}`}
                          style={{ width: `${Math.max(count > 0 ? 12 : 0, pct)}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Status Summary Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
              {(
                [
                  {
                    key: 'VALIDATED_ROUTED' as const,
                    label: 'Validated & Routed',
                    count: activeSummary.open_routed,
                    accent: 'text-blue-700',
                  },
                  {
                    key: 'PENDING_CITIZEN_VERIFICATION' as const,
                    label: 'Pending Verification',
                    count: activeSummary.pending_verification,
                    accent: 'text-amber-700',
                  },
                  {
                    key: 'SLA_BREACHED' as const,
                    label: 'SLA Breached',
                    count: activeSummary.sla_breached,
                    accent: 'text-red-700',
                  },
                  {
                    key: 'ANTI_SPAM_HOLD' as const,
                    label: 'Reopened / Hold',
                    count: activeSummary.anti_spam_hold,
                    accent: 'text-orange-700',
                  },
                  {
                    key: 'CLOSED_VERIFIED' as const,
                    label: 'Closed Verified',
                    count: activeSummary.closed_verified,
                    accent: 'text-emerald-700',
                  },
                ] as const
              ).map((item) => {
                const active = statusFilter === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setStatusFilter(active ? 'ALL' : item.key)}
                    className={`px-3 py-2 rounded-md border text-left transition-colors ${
                      active
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white border-slate-200 hover:border-slate-400'
                    }`}
                  >
                    <div
                      className={`text-base font-bold font-mono-tabular ${
                        active ? 'text-white' : item.accent
                      }`}
                    >
                      {item.count}
                    </div>
                    <div
                      className={`text-[11px] font-medium truncate ${
                        active ? 'text-slate-200' : 'text-slate-600'
                      }`}
                    >
                      {item.label}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Per-Panchayat Complaint Table */}
            <div className="border border-slate-200 rounded-md overflow-hidden">
              <div className="bg-[#F7F8FA] px-3 py-2 border-b border-slate-200 flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-800">
                  {selectedGp === 'ALL_42'
                    ? 'Block-Wide Grievance Register'
                    : `${activeSummary.panchayat_name} GP Grievance Register`}{' '}
                  <span className="font-mono-tabular text-slate-500">
                    ({filteredTickets.length} shown)
                  </span>
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-600">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                  Read-only BDO audit feed
                </span>
              </div>

              <div className="overflow-x-auto max-h-[340px] overflow-y-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-2 px-3 font-semibold">Ticket ID</th>
                      <th className="py-2 px-3 font-semibold">Complaint Type</th>
                      {selectedGp === 'ALL_42' && (
                        <th className="py-2 px-3 font-semibold">Panchayat</th>
                      )}
                      <th className="py-2 px-3 font-semibold">Ward</th>
                      <th className="py-2 px-3 font-semibold">Status</th>
                      <th className="py-2 px-3 font-semibold">Tier</th>
                      <th className="py-2 px-3 font-semibold">Line Department</th>
                      <th className="py-2 px-3 font-semibold text-right">SLA</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {filteredTickets.slice(0, 60).map((t: BdoBlockTicket) => {
                      const badge = ticketStatusBadge(t.status);
                      const breached =
                        t.status === 'SLA_BREACHED' || t.sla_days_elapsed > t.sla_limit_days;
                      const isLive = t.source === 'LIVE_SQLITE';

                      return (
                        <tr
                          key={t.ticket_id}
                          onClick={() => {
                            if (isLive && onSelectLiveTicket) {
                              onSelectLiveTicket(t.ticket_id);
                            }
                          }}
                          className={`hover:bg-slate-50 ${isLive ? 'cursor-pointer' : ''}`}
                        >
                          <td className="py-2 px-3 align-top whitespace-nowrap">
                            <div className="font-mono-tabular font-semibold text-blue-700">
                              {t.ticket_id}
                            </div>
                            {isLive && (
                              <span className="inline-block text-[10px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-1.5 rounded mt-0.5">
                                Live SQLite
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3 align-top max-w-[230px]">
                            <div className="font-semibold text-slate-900">{t.category}</div>
                            <div className="text-[11px] text-slate-600 line-clamp-2 mt-0.5">
                              {t.description}
                            </div>
                          </td>
                          {selectedGp === 'ALL_42' && (
                            <td className="py-2 px-3 align-top whitespace-nowrap font-medium text-slate-800">
                              {t.panchayat_name}
                            </td>
                          )}
                          <td className="py-2 px-3 align-top whitespace-nowrap font-mono-tabular text-slate-700">
                            W{t.ward_number}
                          </td>
                          <td className="py-2 px-3 align-top whitespace-nowrap">
                            <span
                              className={`inline-block px-2 py-0.5 text-[11px] font-semibold rounded border ${badge.className}`}
                            >
                              {badge.label}
                            </span>
                          </td>
                          <td className="py-2 px-3 align-top whitespace-nowrap font-mono-tabular text-slate-700">
                            T{t.escalation_tier}
                          </td>
                          <td className="py-2 px-3 align-top text-[11px] text-slate-700 max-w-[180px]">
                            {t.line_department}
                          </td>
                          <td className="py-2 px-3 align-top text-right whitespace-nowrap font-mono-tabular">
                            <span
                              className={`font-semibold ${
                                breached ? 'text-red-700' : 'text-slate-800'
                              }`}
                            >
                              {t.sla_days_elapsed}/{t.sla_limit_days}d
                            </span>
                          </td>
                        </tr>
                      );
                    })}

                    {filteredTickets.length === 0 && (
                      <tr>
                        <td
                          colSpan={selectedGp === 'ALL_42' ? 8 : 7}
                          className="py-6 text-center text-xs text-slate-500"
                        >
                          No grievances match the selected Category and Status filters.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              {filteredTickets.length > 60 && (
                <div className="px-3 py-1.5 bg-[#F7F8FA] border-t border-slate-200 text-[11px] text-slate-600">
                  Showing first 60 of {filteredTickets.length} block grievances — narrow by Panchayat, Category, or Status above.
                </div>
              )}
            </div>

            {/* 0. v3.0B 42-GP Contractor Defect Scoreboard & 180-Day Retention Shield */}
            <BdoContractorLockCard
              selectedPanchayatCode={selectedGp === 'ALL_42' ? 'ALL' : derivePanchayatCode(selectedGp)}
              selectedPanchayatName={selectedGp === 'ALL_42' ? 'ALL_42' : selectedGp}
            />

            {/* 0b. v3.0D Live B2G Fiscal ROI Telemetry & 30-Day Seasonal Planner + Multi-Portal Sync */}
            <BdoRoiTelemetryCard
              selectedPanchayatCode={selectedGp === 'ALL_42' ? 'ALL' : derivePanchayatCode(selectedGp)}
              selectedPanchayatName={selectedGp === 'ALL_42' ? 'ALL_42' : selectedGp}
            />
            <BdoSeasonalPlannerAndSyncCard
              selectedPanchayatCode={selectedGp === 'ALL_42' ? 'ALL' : derivePanchayatCode(selectedGp)}
              selectedPanchayatName={selectedGp === 'ALL_42' ? 'ALL_42' : selectedGp}
            />

            {/* 1. Contractor Defect-Liability & Warranty Watch */}
            <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-700" />
                    Contractor Defect-Liability &amp; Warranty Watch (180-Day DLP · {selectedGp === 'ALL_42' ? 'Somangalam' : selectedGp})
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Monitors active 180-day warranties on completed infrastructure assets and flags repeat contractor failures to block duplicate payouts.
                  </p>
                </div>
                {warrantySummary && (
                  <div className="flex items-center gap-2 text-xs">
                    <span className="px-2.5 py-1 font-semibold font-mono-tabular bg-emerald-50 text-emerald-800 border border-emerald-200 rounded">
                      Active: {warrantySummary.active_count}
                    </span>
                    <span className="px-2.5 py-1 font-semibold font-mono-tabular bg-red-50 text-red-800 border border-red-200 rounded">
                      Breached: {warrantySummary.breached_count}
                    </span>
                    <span className="px-2.5 py-1 font-semibold font-mono-tabular bg-blue-50 text-blue-800 border border-blue-200 rounded">
                      Blocked Spend: ₹{warrantySummary.estimated_duplicate_spend_blocked_inr.toLocaleString('en-IN')}
                    </span>
                  </div>
                )}
              </div>

              {noticeToast && (
                <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-md p-3 text-xs">
                  {noticeToast}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {warranties.map((w) => {
                  const isBreached = w.status === 'BREACHED' || w.breach_count > 0;
                  return (
                    <div
                      key={w.id}
                      className={`border rounded-md p-3.5 space-y-2 text-xs ${
                        isBreached ? 'bg-red-50/60 border-red-300' : 'bg-[#F7F8FA] border-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-tabular font-semibold text-slate-900">
                          {w.asset_code}
                        </span>
                        <span
                          className={`px-2 py-0.5 text-[10px] font-semibold rounded uppercase ${
                            isBreached
                              ? 'bg-red-100 text-red-800 border border-red-200'
                              : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                          }`}
                        >
                          {isBreached ? 'Breached / DLP Active' : `Active (${w.days_remaining}d left)`}
                        </span>
                      </div>
                      <div className="font-medium text-slate-800">{w.contractor_name}</div>
                      <div className="text-[11px] text-slate-600">
                        Ward {w.ward_number} · {w.category} · <span className="font-mono-tabular">{w.work_order_ref}</span>
                      </div>
                      {isBreached ? (
                        <button
                          type="button"
                          onClick={() => handleIssueNotice(w.contractor_name, w.asset_code)}
                          className="w-full mt-2 py-1.5 px-2.5 text-xs font-semibold bg-red-700 hover:bg-red-800 text-white rounded transition-colors"
                        >
                          Issue Defect Rectification Notice
                        </button>
                      ) : (
                        <div className="text-[11px] text-emerald-700 font-medium pt-1">
                          DLP active · Zero repeat payout allowed.
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 2. Auto-GPDP Budget & Scheme Proposal */}
            <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 inline-flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-blue-700" />
                    Auto-GPDP Budget &amp; Scheme Proposal · Active GPDP Draft:{' '}
                    {selectedGp === 'ALL_42' ? 'Somangalam' : selectedGp}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Clusters citizen grievances into ranked Gram Panchayat Development Plan (GPDP) priority works mapped to JJM, SBM-G, MGNREGA, and 15th FC grants.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!activeGpdpView || (!isDynamicNonSomangalamGp && gpdpLoading)}
                  onClick={() => {
                    if (isDynamicNonSomangalamGp && dynamicGpdpDraft) {
                      downloadDynamicPanchayatGpdpPdf(dynamicGpdpDraft);
                    } else if (gpdpData) {
                      generateGpdpProposalPdf(gpdpData);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white rounded-md transition-colors"
                >
                  <Building2 className="w-4 h-4" />
                  Download GPDP Work Proposal (.pdf)
                </button>
              </div>

              {!isDynamicNonSomangalamGp && gpdpLoading ? (
                <div className="py-8 text-center text-xs text-slate-500">Generating scheme-mapped GPDP draft...</div>
              ) : activeGpdpView ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3 text-xs bg-[#F7F8FA] border border-slate-200 rounded-md p-3">
                    <div>
                      <span className="font-semibold text-slate-800">Active GPDP Draft:</span>{' '}
                      {activeGpdpView.panchayat_name} &nbsp;|&nbsp;
                      <span className="font-semibold text-slate-800">Financial Year:</span>{' '}
                      {activeGpdpView.financial_year} &nbsp;|&nbsp;
                      <span className="font-semibold text-slate-800">Analyzed Complaints:</span>{' '}
                      {activeGpdpView.total_citizen_complaints_analyzed}
                      {dynamicGpdpDraft && (
                        <>
                          {' '}
                          &nbsp;|&nbsp;
                          <span className="font-semibold text-slate-800">PAI 2.0:</span>{' '}
                          <span className="font-mono-tabular">{dynamicGpdpDraft.pai_2_score}/100</span>
                        </>
                      )}
                    </div>
                    <div className="font-mono-tabular font-bold text-emerald-800 text-sm">
                      Total Outlay: ₹{activeGpdpView.total_estimated_budget_inr.toLocaleString('en-IN')}
                    </div>
                  </div>

                  {dynamicGpdpDraft && (
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 text-[11px]">
                      <div className="bg-blue-50/70 border border-blue-200 rounded px-2.5 py-1.5">
                        <div className="text-blue-900 font-semibold">15th FC Tied — Water (30%)</div>
                        <div className="font-mono-tabular font-bold text-slate-900">
                          ₹{dynamicGpdpDraft.grant_splits.fc15_tied_water_inr.toLocaleString('en-IN')}
                        </div>
                      </div>
                      <div className="bg-emerald-50/70 border border-emerald-200 rounded px-2.5 py-1.5">
                        <div className="text-emerald-900 font-semibold">15th FC Tied — Sanitation (30%)</div>
                        <div className="font-mono-tabular font-bold text-slate-900">
                          ₹{dynamicGpdpDraft.grant_splits.fc15_tied_sanitation_inr.toLocaleString('en-IN')}
                        </div>
                      </div>
                      <div className="bg-slate-50 border border-slate-200 rounded px-2.5 py-1.5">
                        <div className="text-slate-700 font-semibold">15th FC Untied (40%)</div>
                        <div className="font-mono-tabular font-bold text-slate-900">
                          ₹{dynamicGpdpDraft.grant_splits.fc15_untied_inr.toLocaleString('en-IN')}
                        </div>
                      </div>
                      <div className="bg-amber-50/70 border border-amber-200 rounded px-2.5 py-1.5">
                        <div className="text-amber-900 font-semibold">JJM O&amp;M + MGNREGA Top-Up</div>
                        <div className="font-mono-tabular font-bold text-slate-900">
                          ₹{dynamicGpdpDraft.grant_splits.jjm_mgnrega_convergence_inr.toLocaleString('en-IN')}
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="border border-slate-200 rounded-md overflow-hidden">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                        <tr>
                          <th className="py-2 px-3 font-semibold">Rank</th>
                          <th className="py-2 px-3 font-semibold">Ward &amp; Proposed Work</th>
                          <th className="py-2 px-3 font-semibold">Volume</th>
                          <th className="py-2 px-3 font-semibold">Recommended Scheme</th>
                          <th className="py-2 px-3 font-semibold text-right">Est. Cost (₹)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 bg-white">
                        {activeGpdpView.proposals.map((p) => (
                          <tr key={p.rank} className="hover:bg-slate-50">
                            <td className="py-2.5 px-3 font-mono-tabular font-bold text-blue-700">
                              #{p.rank}
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="font-semibold text-slate-900">{p.work_title_en}</div>
                              <div className="text-[11px] text-slate-600">{p.work_title_ta}</div>
                            </td>
                            <td className="py-2.5 px-3 font-mono-tabular">{p.complaint_volume} tickets</td>
                            <td className="py-2.5 px-3 text-[11px] font-medium text-slate-800">{p.recommended_scheme}</td>
                            <td className="py-2.5 px-3 text-right font-mono-tabular font-semibold text-slate-900">
                              ₹{p.estimated_cost_inr.toLocaleString('en-IN')}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
