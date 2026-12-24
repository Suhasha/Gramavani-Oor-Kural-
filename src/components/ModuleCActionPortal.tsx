import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  Landmark,
  Layers,
  LayoutGrid,
  Megaphone,
  PhoneOutgoing,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Users,
  XCircle,
} from 'lucide-react';
import type {
  AssetWarranty,
  GramaVaniRole,
  ResolvedLocation,
  Ticket,
  TicketCoVerifySummary,
  TicketStatus,
  WardAlert,
} from '../types/gramavani';
import { apiFetch } from '../utils/api';
import { useAppLanguage } from '../utils/i18n';
import { BdoBlockCommandPanel } from './BdoBlockCommandPanel';
import { WorkforceDutyRosterPanel } from './v3/WorkforceDutyRosterPanel';
import { TreasuryVoucherRetentionPanel } from './v3/TreasuryVoucherRetentionPanel';
import { LeadershipBroadcastAndWelfareCard } from './v3/LeadershipBroadcastAndWelfareCard';
import { BdoRedSosCommandBanner } from './v3/BdoRedSosCommandBanner';
import { ShgAuditShieldPanel } from './v3/ShgAuditShieldPanel';
import { ESevaiWelfareSlipQueue } from './v3/ESevaiWelfareSlipQueue';
import { PaiGrantUnlockMeterCard } from './v3/PaiGrantUnlockMeterCard';

const WARD_ALERT_PRESETS = [
  {
    id: 'oht_motor',
    label: 'OHT Motor Repair',
    category: 'Drinking Water',
    title_en: 'Overhead Tank (OHT) Submersible Motor Repair',
    title_ta: 'மேல்நிலை நீர்த்தேக்க தொட்டி (OHT) மோட்டார் பழுது நீக்கம்',
    eta_text: '6:00 PM Today',
  },
  {
    id: 'pipeline_valve',
    label: 'Pipeline Valve Maintenance',
    category: 'Drinking Water',
    title_en: 'Main Distribution Pipeline Valve Replacement',
    title_ta: 'பிரதான குடிநீர் குழாய் வால்வு பராமரிப்பு பணி',
    eta_text: '4:30 PM Today',
  },
  {
    id: 'eb_transformer',
    label: 'EB Transformer Shutdown',
    category: 'Power / Streetlights',
    title_en: 'TANGEDCO EB Transformer Scheduled Shutdown',
    title_ta: 'மின்சார வாரிய டிரான்ஸ்பார்மர் பராமரிப்பு மின்தடை',
    eta_text: '2:00 PM Today',
  },
] as const;

interface ModuleCActionPortalProps {
  tickets: Ticket[];
  selectedTicketId: string | null;
  activeRole: GramaVaniRole;
  resolvedLocation?: ResolvedLocation | null;
  onSwitchRole: (role: GramaVaniRole) => void;
  onSelectTicket: (ticketId: string) => void;
  onMarkResolved: (ticketId: string) => Promise<{ ok: boolean; error?: string }>;
  onWarrantyReopen: (ticketId: string) => Promise<{ ok: boolean; error?: string }>;
  onSimulateSlaBreach: (ticketId: string) => Promise<{ ok: boolean; error?: string }>;
  onNavigateToTriangulation: (ticketId: string) => void;
  onNavigateToPhoneVerification: (ticketId: string) => void;
  onNavigateToEscalation: (ticketId: string) => void;
}

function statusMeta(status: TicketStatus): { label: string; className: string } {
  switch (status) {
    case 'HOLD_NEEDS_CORROBORATION':
      return { label: 'Hold · Needs Corroboration / Photo Audit', className: 'text-amber-800' };
    case 'VALIDATED_ROUTED':
      return { label: 'Validated & Routed', className: 'text-blue-700' };
    case 'PENDING_CITIZEN_VERIFICATION':
      return { label: 'Pending Citizen Call Verification', className: 'text-amber-700' };
    case 'CLOSED_VERIFIED':
      return { label: 'Closed (Citizen Verified)', className: 'text-emerald-700' };
    case 'REOPENED_DISPUTED':
      return { label: 'Reopened (Warranty / Disputed)', className: 'text-red-700' };
    case 'SLA_BREACHED':
      return { label: 'SLA Breached (Escalated)', className: 'text-red-700' };
    default:
      return { label: status, className: 'text-slate-700' };
  }
}

export function ModuleCActionPortal({
  tickets,
  selectedTicketId,
  activeRole,
  resolvedLocation,
  onSwitchRole,
  onSelectTicket,
  onMarkResolved,
  onWarrantyReopen,
  onSimulateSlaBreach,
  onNavigateToTriangulation,
  onNavigateToPhoneVerification,
  onNavigateToEscalation,
}: ModuleCActionPortalProps) {
  const { t } = useAppLanguage();
  const [portalTab, setPortalTab] = useState<
    'tickets' | 'workforce_treasury' | 'shg_welfare' | 'bdo_command'
  >('tickets');
  const [viewMode, setViewMode] = useState<'tabbed' | 'stacked'>('tabbed');
  const [filterStatus, setFilterStatus] = useState<'ALL' | 'OPEN' | 'PENDING' | 'CLOSED'>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const effectiveTab =
    portalTab === 'bdo_command' && activeRole !== 'BDO_OFFICIAL' ? 'tickets' : portalTab;

  const canPerformOfficialAction =
    activeRole === 'GP_SECRETARY' || activeRole === 'BDO_OFFICIAL';

  const normalizedSearch = searchQuery.trim().toLowerCase();

  const filteredTickets = tickets.filter((tk) => {
    const matchesStatus =
      filterStatus === 'OPEN'
        ? tk.status === 'HOLD_NEEDS_CORROBORATION' ||
          tk.status === 'VALIDATED_ROUTED' ||
          tk.status === 'REOPENED_DISPUTED' ||
          tk.status === 'SLA_BREACHED'
        : filterStatus === 'PENDING'
          ? tk.status === 'PENDING_CITIZEN_VERIFICATION'
          : filterStatus === 'CLOSED'
            ? tk.status === 'CLOSED_VERIFIED'
            : true;

    if (!matchesStatus) return false;
    if (!normalizedSearch) return true;

    const haystack = [
      tk.ticket_id,
      tk.pcn,
      tk.category,
      tk.citizen_name,
      tk.nearest_gp_name,
      tk.line_department,
      tk.pai_indicator_code,
      `ward ${tk.ward_number}`,
      tk.transcript_english,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(normalizedSearch);
  });

  const activeTicket =
    filteredTickets.find((t) => t.ticket_id === selectedTicketId) ||
    tickets.find((t) => t.ticket_id === selectedTicketId) ||
    filteredTickets[0] ||
    tickets[0] ||
    null;

  const handleAction = async (
    ticketId: string,
    fn: (id: string) => Promise<{ ok: boolean; error?: string }>
  ) => {
    setActionError(null);
    setBusyId(ticketId);
    try {
      const res = await fn(ticketId);
      if (!res.ok && res.error) {
        setActionError(res.error);
      }
      return res;
    } finally {
      setBusyId(null);
    }
  };

  const [wardAlerts, setWardAlerts] = useState<WardAlert[]>([]);
  const [totalDeflectedCalls, setTotalDeflectedCalls] = useState(0);
  const [alertWard, setAlertWard] = useState<number>(6);
  const [alertCategory, setAlertCategory] = useState<string>('Drinking Water');
  const [alertTitleEn, setAlertTitleEn] = useState<string>(WARD_ALERT_PRESETS[0].title_en);
  const [alertTitleTa, setAlertTitleTa] = useState<string>(WARD_ALERT_PRESETS[0].title_ta);
  const [alertEta, setAlertEta] = useState<string>(WARD_ALERT_PRESETS[0].eta_text);
  const [alertBusy, setAlertBusy] = useState(false);
  const [alertError, setAlertError] = useState<string | null>(null);

  const [coVerifySummary, setCoVerifySummary] = useState<TicketCoVerifySummary | null>(null);
  const [coVerifyBusy, setCoVerifyBusy] = useState(false);
  const [coVerifyError, setCoVerifyError] = useState<string | null>(null);

  const [warranties, setWarranties] = useState<AssetWarranty[]>([]);
  const [warrantySummary, setWarrantySummary] = useState<{
    active_count: number;
    breached_count: number;
    estimated_duplicate_spend_blocked_inr: number;
  } | null>(null);
  const [warrantyRegistryOpen, setWarrantyRegistryOpen] = useState(false);

  const loadWarranties = useCallback(async () => {
    const res = await apiFetch<{
      warranties: AssetWarranty[];
      summary: {
        active_count: number;
        breached_count: number;
        estimated_duplicate_spend_blocked_inr: number;
      };
    }>('/api/warranties', { method: 'GET', role: activeRole });
    if (res.ok && res.data) {
      setWarranties(res.data.warranties || []);
      setWarrantySummary(res.data.summary || null);
    }
  }, [activeRole]);

  useEffect(() => {
    void loadWarranties();
  }, [loadWarranties, tickets]);

  const loadWardAlerts = useCallback(async () => {
    const res = await apiFetch<{ alerts: WardAlert[]; total_deflected_calls: number }>(
      '/api/ward-alerts',
      { method: 'GET', role: activeRole }
    );
    if (res.ok && res.data) {
      setWardAlerts(res.data.alerts || []);
      setTotalDeflectedCalls(Number(res.data.total_deflected_calls || 0));
    }
  }, [activeRole]);

  useEffect(() => {
    void loadWardAlerts();
  }, [loadWardAlerts]);

  const loadCoVerifyForTicket = useCallback(
    async (ticketId: string) => {
      setCoVerifyError(null);
      const res = await apiFetch<TicketCoVerifySummary>(
        `/api/tickets/${encodeURIComponent(ticketId)}/co-verify`,
        { method: 'GET', role: activeRole }
      );
      if (res.ok && res.data) {
        setCoVerifySummary(res.data);
      } else {
        setCoVerifySummary(null);
      }
    },
    [activeRole]
  );

  useEffect(() => {
    if (!activeTicket) {
      setCoVerifySummary(null);
      return;
    }
    void loadCoVerifyForTicket(activeTicket.ticket_id);
  }, [activeTicket?.ticket_id, loadCoVerifyForTicket]);

  const handleApplyPreset = (presetId: string) => {
    const found = WARD_ALERT_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setAlertCategory(found.category);
    setAlertTitleEn(found.title_en);
    setAlertTitleTa(found.title_ta);
    setAlertEta(found.eta_text);
  };

  const handlePublishWardAlert = async () => {
    setAlertError(null);
    if (!alertTitleEn.trim()) {
      setAlertError('Please enter an alert message before broadcasting.');
      return;
    }
    setAlertBusy(true);
    try {
      const res = await apiFetch<{ alert: WardAlert }>('/api/ward-alerts', {
        method: 'POST',
        role: activeRole,
        body: {
          ward_number: alertWard,
          category: alertCategory,
          title_en: alertTitleEn.trim(),
          title_ta: alertTitleTa.trim() || alertTitleEn.trim(),
          eta_text: alertEta.trim() || '6:00 PM Today',
          created_by: activeRole === 'BDO_OFFICIAL' ? 'BDO Official' : 'GP Secretary',
        },
      });
      if (!res.ok) {
        setAlertError(res.error || 'Failed to broadcast ward alert.');
      } else {
        await loadWardAlerts();
      }
    } finally {
      setAlertBusy(false);
    }
  };

  const handleResolveWardAlert = async (alertId: string) => {
    setAlertError(null);
    setAlertBusy(true);
    try {
      const res = await apiFetch<{ alert: WardAlert }>(
        `/api/ward-alerts/${encodeURIComponent(alertId)}/resolve`,
        { method: 'PATCH', role: activeRole }
      );
      if (!res.ok) {
        setAlertError(res.error || 'Failed to mark ward alert restored.');
      } else {
        await loadWardAlerts();
      }
    } finally {
      setAlertBusy(false);
    }
  };

  const handleDispatchCoVerify = async (ticketId: string) => {
    setCoVerifyError(null);
    setCoVerifyBusy(true);
    try {
      const res = await apiFetch<TicketCoVerifySummary>(
        `/api/tickets/${encodeURIComponent(ticketId)}/co-verify/dispatch`,
        { method: 'POST', role: activeRole }
      );
      if (!res.ok || !res.data) {
        setCoVerifyError(res.error || 'Failed to dispatch 3-peer Oor-Sakshi voice audit.');
      } else {
        setCoVerifySummary(res.data);
      }
    } finally {
      setCoVerifyBusy(false);
    }
  };

  const handleRespondCoVerify = async (
    ticketId: string,
    auditId: string,
    verdict: 'CONFIRMED' | 'DISPUTED'
  ) => {
    setCoVerifyError(null);
    setCoVerifyBusy(true);
    try {
      const res = await apiFetch<TicketCoVerifySummary>(
        `/api/tickets/${encodeURIComponent(ticketId)}/co-verify/respond`,
        {
          method: 'POST',
          role: activeRole,
          body: { audit_id: auditId, verdict },
        }
      );
      if (!res.ok || !res.data) {
        setCoVerifyError(res.error || 'Failed to record peer audit verdict.');
      } else {
        setCoVerifySummary(res.data);
      }
    } finally {
      setCoVerifyBusy(false);
    }
  };

  const liveTicketsSignature = tickets
    .map((t) => `${t.ticket_id}:${t.status}:${t.escalation_tier}`)
    .join('|');

  const isStacked = viewMode === 'stacked';
  const showBdoSection = activeRole === 'BDO_OFFICIAL' && (isStacked || effectiveTab === 'bdo_command');
  const showTicketsSection = isStacked || effectiveTab === 'tickets';
  const showWorkforceTreasurySection = isStacked || effectiveTab === 'workforce_treasury';
  const showShgWelfareSection = isStacked || effectiveTab === 'shg_welfare';

  const openActionCount = tickets.filter(
    (tk) =>
      tk.status === 'HOLD_NEEDS_CORROBORATION' ||
      tk.status === 'VALIDATED_ROUTED' ||
      tk.status === 'REOPENED_DISPUTED' ||
      tk.status === 'SLA_BREACHED'
  ).length;

  return (
    <div className="space-y-6">
      {/* v3.0E Compact GP Secretary Emergency SOS Strip */}
      {activeRole !== 'BDO_OFFICIAL' && <BdoRedSosCommandBanner mode="gp_compact" />}

      {/* Convenience Workspace Tab Bar + Tabbed View / All Stacked Toggle */}
      <div className="gv-liquid-card rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label={t('Action Portal Sections', 'செயல்பாட்டு தள பிரிவுகள்')}
          className="flex flex-wrap items-center gap-1.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={!isStacked && effectiveTab === 'tickets'}
            onClick={() => {
              setViewMode('tabbed');
              setPortalTab('tickets');
            }}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              !isStacked && effectiveTab === 'tickets'
                ? 'gv-pill-active'
                : 'bg-slate-100/80 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-slate-700/80'
            }`}
          >
            {t('Tickets & Resolution', 'புகார்கள் & தீர்வு')}
            <span
              className={`ml-1.5 gv-tabular-num ${
                !isStacked && effectiveTab === 'tickets' ? 'opacity-90' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              ({tickets.length}
              {openActionCount > 0 ? ` · ${openActionCount} ${t('open', 'நிலுவை')}` : ''})
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={!isStacked && effectiveTab === 'workforce_treasury'}
            onClick={() => {
              setViewMode('tabbed');
              setPortalTab('workforce_treasury');
            }}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              !isStacked && effectiveTab === 'workforce_treasury'
                ? 'gv-pill-active'
                : 'bg-slate-100/80 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-slate-700/80'
            }`}
          >
            {t('Workforce & Treasury', 'பணியாளர்கள் & கருவூலம்')}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={!isStacked && effectiveTab === 'shg_welfare'}
            onClick={() => {
              setViewMode('tabbed');
              setPortalTab('shg_welfare');
            }}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              !isStacked && effectiveTab === 'shg_welfare'
                ? 'gv-pill-active'
                : 'bg-slate-100/80 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-slate-700/80'
            }`}
          >
            {t('SHG Audit & Welfare', 'மகளிர் குழு தணிக்கை & நலத்திட்டம்')}
          </button>

          {activeRole === 'BDO_OFFICIAL' && (
            <button
              type="button"
              role="tab"
              aria-selected={!isStacked && effectiveTab === 'bdo_command'}
              onClick={() => {
                setViewMode('tabbed');
                setPortalTab('bdo_command');
              }}
              className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                !isStacked && effectiveTab === 'bdo_command'
                  ? 'gv-pill-active'
                  : 'bg-slate-100/80 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-slate-700/80'
              }`}
            >
              {t('BDO 42-GP Command', 'BDO 42-ஊராட்சி கட்டுப்பாடு')}
            </button>
          )}
        </div>

        {/* Layout Mode Toggle: Tabbed View | All Stacked */}
        <div
          className="gv-glass-panel inline-flex items-center gap-1 p-1 rounded-lg shrink-0"
          role="group"
          aria-label={t('Action Portal Layout Mode', 'செயல்பாட்டு தள அமைப்பு முறை')}
        >
          <button
            type="button"
            onClick={() => setViewMode('tabbed')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-md transition-all whitespace-nowrap cursor-pointer ${
              viewMode === 'tabbed'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            {t('Tabbed View', 'தாவல் பார்வை')}
          </button>
          <button
            type="button"
            onClick={() => setViewMode('stacked')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-md transition-all whitespace-nowrap cursor-pointer ${
              viewMode === 'stacked'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            {t('All Stacked', 'அனைத்தும் வரிசையாக')}
          </button>
        </div>
      </div>

      {/* BDO-Only GPS-First 42-Panchayat Kundrathur Block Oversight (Kept Mounted for State Preservation) */}
      {activeRole === 'BDO_OFFICIAL' && (
        <div className={showBdoSection ? 'space-y-6 gv-fade-slide-up' : 'hidden'}>
          <BdoBlockCommandPanel
            activeRole={activeRole}
            resolvedLocation={resolvedLocation}
            liveTicketsSignature={liveTicketsSignature}
            onSelectLiveTicket={(ticketId) => {
              onSelectTicket(ticketId);
              if (!isStacked) setPortalTab('tickets');
            }}
          />
        </div>
      )}

      {/* TAB 1: TICKETS & RESOLUTION (Default Active Tab — Clean Workspace Without Stacked Secondary Panels) */}
      <div className={showTicketsSection ? 'space-y-6 gv-fade-slide-up' : 'hidden'}>
        {/* Top KPI Strip */}
        <div className="gv-glass-hero rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200/80 dark:divide-slate-700/70">
          <div className="p-5">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t('Total Horizontal Tickets', 'மொத்த புகார் சீட்டுகள்')}
            </div>
            <div className="mt-1 text-2xl font-bold gv-tabular-num text-slate-900 dark:text-slate-100">{tickets.length}</div>
            <div className="mt-1 text-xs text-slate-600 dark:text-slate-300">
              <span className="gv-tabular-num font-semibold">{tickets.filter((tk) => tk.status === 'HOLD_NEEDS_CORROBORATION').length}</span>{' '}
              {t('on Anti-Spam Hold', 'சரிபார்ப்பு நிறுத்தத்தில்')}
            </div>
          </div>
          <div className="p-5">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t('Awaiting Citizen Call Verification', 'குடிமக்கள் அழைப்பு சரிபார்ப்பு நிலுவை')}
            </div>
            <div className="mt-1 text-2xl font-bold gv-tabular-num text-amber-700 dark:text-amber-400">
              {tickets.filter((tk) => tk.status === 'PENDING_CITIZEN_VERIFICATION').length}
            </div>
            <div className="mt-1 text-xs text-slate-600 dark:text-slate-300">
              {t('Officials cannot self-close', 'அலுவலர்கள் தாமாக மூட முடியாது')}
            </div>
          </div>
          <div className="p-5">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t('Active 14-Day Warranties', 'செயலில் உள்ள 14-நாள் உத்தரவாதங்கள்')}
            </div>
            <div className="mt-1 text-2xl font-bold gv-tabular-num text-emerald-700 dark:text-emerald-400">
              {tickets.filter((tk) => tk.warranty_active).length}
            </div>
            <div className="mt-1 text-xs text-slate-600 dark:text-slate-300">
              {t('Instant reopen if failure recurs', 'மீண்டும் பழுதானால் உடனடி மறுதிறப்பு')}
            </div>
          </div>
          <div className="p-5">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t('SLA Breached / Escalated', 'காலக்கெடு மீறிய / மேல்முறையீடுகள்')}
            </div>
            <div className="mt-1 text-2xl font-bold gv-tabular-num text-red-700 dark:text-red-400">
              {tickets.filter((tk) => tk.status === 'SLA_BREACHED' || tk.escalation_tier >= 2).length}
            </div>
            <div className="mt-1 text-xs text-slate-600 dark:text-slate-300">BDO · SabhaSaar · RTI · NALSA</div>
          </div>
        </div>

        {/* Main Split: Horizontal Ticket Queue + Selected Ticket Routing & Scheme Matcher */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT: Ticket Queue */}
          <div className="lg:col-span-7 gv-liquid-card rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200/80 dark:border-slate-700/70">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {t(
                    'Panchayat & Line-Department Action Queue',
                    'ஊராட்சி & துறை சார்ந்த நடவடிக்கை வரிசை'
                  )}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t(
                    'Horizontally routed to nearest Gram Panchayat and State Line Departments (TWAD, TANGEDCO, RDPR, School Education, Health)',
                    'அருகிலுள்ள கிராம ஊராட்சி மற்றும் மாநில துறைகளுக்கு (குடிநீர், மின்சாரம், ஊரக வளர்ச்சி, கல்வி, சுகாதாரம்) நேரடியாக அனுப்பப்பட்டது'
                  )}
                </p>
              </div>

              <div className="gv-glass-panel flex items-center gap-1 p-1 rounded-lg">
                {(
                  [
                    { id: 'ALL', label: t('All', 'அனைத்தும்') },
                    { id: 'OPEN', label: t('Action Needed', 'நடவடிக்கை தேவை') },
                    { id: 'PENDING', label: t('Pending Call', 'அழைப்பு நிலுவை') },
                    { id: 'CLOSED', label: t('Verified Closed', 'சரிபார்த்து மூடப்பட்டது') },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilterStatus(tab.id)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-all whitespace-nowrap cursor-pointer ${
                      filterStatus === tab.id
                        ? 'gv-pill-active font-semibold'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Non-Destructive Quick Search Bar */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t(
                  'Search by Ticket ID, PCN, Ward, Category, or Line Department...',
                  'புகார் எண், PCN, வார்டு, வகை அல்லது துறை மூலம் தேடுங்கள்...'
                )}
                className="w-full h-9 pl-8 pr-3 text-xs bg-[#F7F8FA] border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-blue-600"
              />
            </div>

            <div className="divide-y divide-slate-200">
              {filteredTickets.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  {t(
                    'No tickets match this filter. Switch back to All tickets or clear search.',
                    'இந்த வடிகட்டிக்கு பொருந்தும் புகார்கள் இல்லை. அனைத்தும் என்பதைத் தேர்ந்தெடுக்கவும்.'
                  )}
                </div>
            ) : (
              filteredTickets.map((ticket) => {
                const isSelected = activeTicket?.ticket_id === ticket.ticket_id;
                const sm = statusMeta(ticket.status);
                return (
                  <div
                    key={ticket.ticket_id}
                    onClick={() => {
                      setActionError(null);
                      onSelectTicket(ticket.ticket_id);
                    }}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        setActionError(null);
                        onSelectTicket(ticket.ticket_id);
                      }
                    }}
                    className={`py-4 px-3 -mx-3 rounded-md cursor-pointer transition-colors ${
                      isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs text-slate-600">
                        <span className="font-mono-tabular font-semibold text-blue-700">
                          {ticket.ticket_id}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular">{ticket.pcn}</span>
                        <span aria-hidden="true">·</span>
                        <span>Ward {ticket.ward_number}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular font-semibold">{ticket.pai_indicator_code}</span>
                      </div>
                      <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${sm.className}`}>
                        {ticket.status !== 'CLOSED_VERIFIED' && (
                          <span
                            className={`gv-pulse-dot ${
                              ticket.status === 'VALIDATED_ROUTED'
                                ? 'text-blue-600 dark:text-sky-400'
                                : ticket.status === 'PENDING_CITIZEN_VERIFICATION' ||
                                    ticket.status === 'HOLD_NEEDS_CORROBORATION'
                                  ? 'text-amber-500'
                                  : 'text-red-500'
                            }`}
                            aria-hidden="true"
                          />
                        )}
                        {sm.label}
                      </span>
                    </div>

                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-1.5">{ticket.category}</h3>

                    <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                      <span>GP: {ticket.nearest_gp_name}</span>
                      <span aria-hidden="true">·</span>
                      <span>Line Dept: {ticket.line_department.split('(')[0].trim()}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular">
                        SLA: {ticket.sla_days_elapsed}/{ticket.sla_limit_days} days
                      </span>
                      {ticket.warranty_active && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-emerald-700 font-mono-tabular">
                            14-Day Warranty ({ticket.warranty_days_left}d left)
                          </span>
                        </>
                      )}
                    </div>

                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                      <span>Triangulation: {ticket.triangulation.layer2_consensus.consensus_label}</span>
                      {ticket.co_verification_status === 'CONTESTED_CLOSURE' && (
                        <span className="font-semibold text-red-700">
                          Oor-Sakshi: Contested Closure ⚠
                        </span>
                      )}
                      {ticket.co_verification_status === 'COMMUNITY_VERIFIED' && (
                        <span className="font-semibold text-emerald-700">
                          Oor-Sakshi: Community Verified ✓
                        </span>
                      )}
                    </div>

                    {ticket.warranty_breach === 1 && (
                      <div className="mt-2.5 inline-flex items-center gap-1.5 px-2.5 py-1 bg-red-100 border border-red-300 text-red-900 rounded text-[11px] font-semibold">
                        <ShieldAlert className="w-3.5 h-3.5 text-red-700 shrink-0" />
                        <span>WARRANTY BREACH (180-Day DLP) · ZERO NEW PAYMENT ALLOWED</span>
                        {ticket.asset_code && <span className="font-mono-tabular">({ticket.asset_code})</span>}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* RIGHT: Selected Ticket Detail, RBAC Official Controls & Automated O&M Scheme Matcher */}
        {activeTicket && (
          <div className="lg:col-span-5 space-y-6">
            <div key={activeTicket.ticket_id} className="gv-glass-hero gv-fade-slide-up rounded-xl p-5 space-y-4">
              <div className="pb-3 border-b border-slate-200/80 dark:border-slate-700/70">
                <div className="flex items-center justify-between text-xs gap-2">
                  <span className="gv-tabular-num font-semibold text-blue-700 dark:text-sky-400">
                    {activeTicket.ticket_id} · {activeTicket.pai_indicator_code}
                  </span>
                  <span className={`inline-flex items-center gap-1.5 font-semibold ${statusMeta(activeTicket.status).className}`}>
                    {activeTicket.status !== 'CLOSED_VERIFIED' && (
                      <span
                        className={`gv-pulse-dot ${
                          activeTicket.status === 'VALIDATED_ROUTED'
                            ? 'text-blue-600 dark:text-sky-400'
                            : activeTicket.status === 'PENDING_CITIZEN_VERIFICATION' ||
                                activeTicket.status === 'HOLD_NEEDS_CORROBORATION'
                              ? 'text-amber-500'
                              : 'text-red-500'
                        }`}
                        aria-hidden="true"
                      />
                    )}
                    {statusMeta(activeTicket.status).label}
                  </span>
                </div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 mt-1">{activeTicket.category}</h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{activeTicket.transcript_english}</p>

                {activeTicket.warranty_breach === 1 && (
                  <div className="mt-3 bg-red-50 border border-red-300 rounded-md p-3 space-y-1.5 text-xs text-red-900">
                    <div className="font-semibold flex items-center gap-1.5 text-red-800">
                      <ShieldAlert className="w-4 h-4 text-red-700 shrink-0" />
                      <span>WARRANTY BREACH (180-Day DLP) · ZERO NEW PAYMENT ALLOWED</span>
                    </div>
                    <div className="text-[11px] text-red-700 font-mono-tabular">
                      Asset Code: {activeTicket.asset_code || 'N/A'} · Warranty Ref ID: {activeTicket.warranty_ref_id || 'N/A'}
                    </div>
                    <p className="text-red-800 text-[11px] leading-relaxed">
                      This asset is within its 180-day Defect Liability Period (DLP). Contractor payout is automatically blocked until repair/replacement is completed at zero cost.
                    </p>
                  </div>
                )}
              </div>

              {/* Dual Horizontal Routing */}
              <div className="space-y-2.5 text-xs">
                <div className="flex items-start gap-2.5">
                  <Landmark className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold text-slate-900">Gram Panchayat Authority</div>
                    <div className="text-slate-600">
                      {activeTicket.panchayat_role} ({activeTicket.nearest_gp_name})
                    </div>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <Building2 className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold text-slate-900">Line Department Co-Assignee</div>
                    <div className="text-slate-600">
                      {activeTicket.line_department} · {activeTicket.nearest_block_name}
                    </div>
                  </div>
                </div>
              </div>

              {actionError && (
                <div className="bg-red-50 border border-red-200 rounded-md p-2.5 text-xs text-red-800">
                  {actionError}
                </div>
              )}

              {/* Closed-Loop Official Action & RBAC Enforcement */}
              <div className="pt-3 border-t border-slate-200 space-y-2.5">
                {activeTicket.status === 'PENDING_CITIZEN_VERIFICATION' ? (
                  <div className="bg-amber-50 border border-amber-200 rounded-md p-3 space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-900">
                      <PhoneOutgoing className="w-4 h-4 text-amber-700" />
                      <span>Outbound AI Verification Call Dispatched to {activeTicket.citizen_name}</span>
                    </div>
                    <p className="text-xs text-amber-800">
                      Ticket remains locked in PENDING_CITIZEN_VERIFICATION until the citizen confirms restoration
                      on their feature phone or landline.
                    </p>
                    <button
                      type="button"
                      onClick={() => onNavigateToPhoneVerification(activeTicket.ticket_id)}
                      className="w-full py-2 px-3 text-xs font-semibold bg-amber-700 hover:bg-amber-800 text-white rounded-md transition-colors"
                    >
                      Answer Speaking Verification Call on Phone Simulator
                    </button>
                  </div>
                ) : activeTicket.status === 'CLOSED_VERIFIED' ? (
                  <div className="bg-emerald-50 border border-emerald-200 rounded-md p-3 space-y-2.5">
                    <div className="flex items-center justify-between text-xs font-semibold text-emerald-900">
                      <span className="inline-flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-emerald-700" />
                        Citizen-Verified Closure · 14-Day Warranty Active
                      </span>
                      <span className="font-mono-tabular">{activeTicket.warranty_days_left} days left</span>
                    </div>
                    <p className="text-xs text-emerald-800">
                      If this asset fails again within 14 days, the citizen can trigger an instant spoken
                      warranty reopen without filing a new complaint.
                    </p>
                    <button
                      type="button"
                      disabled={busyId === activeTicket.ticket_id}
                      onClick={() => handleAction(activeTicket.ticket_id, onWarrantyReopen)}
                      className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold bg-white hover:bg-red-50 text-red-700 border border-red-300 rounded-md transition-colors"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Reopen Under 14-Day Warranty (Failure Recurred)
                    </button>
                  </div>
                ) : activeTicket.status === 'HOLD_NEEDS_CORROBORATION' ? (
                  <div className="bg-amber-50 border border-amber-300 rounded-md p-3.5 space-y-2.5 text-xs text-amber-950">
                    <div className="font-semibold flex items-center gap-1.5">
                      <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0" />
                      <span>Anti-Spam Hold Active — Official Resolution Blocked</span>
                    </div>
                    <p className="text-amber-900 leading-relaxed">
                      {activeTicket.triangulation.hold_reason ||
                        'Requires either a 2nd independent household PCN report within 6 hours or a 48-hour geo-tagged SHG/BRP photo audit before officials can mark resolved.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => onNavigateToTriangulation(activeTicket.ticket_id)}
                      className="w-full py-2 px-3 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-md"
                    >
                      Open Truth Triangulation to Complete 48h Photo Audit
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {!canPerformOfficialAction && (
                      <div className="bg-amber-50 border border-amber-200 rounded-md p-3 text-xs text-amber-950 space-y-2">
                        <div className="font-semibold">
                          Official Role Required (Current: <span className="font-mono-tabular">{activeRole}</span>)
                        </div>
                        <p className="text-amber-900">
                          Marking resolved or simulating SLA breaches is restricted by server RBAC to{' '}
                          <strong>GP Secretary</strong> or <strong>BDO / Official</strong>.
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => onSwitchRole('GP_SECRETARY')}
                            className="px-2.5 py-1.5 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded"
                          >
                            Switch to GP Secretary
                          </button>
                          <button
                            type="button"
                            onClick={() => onSwitchRole('BDO_OFFICIAL')}
                            className="px-2.5 py-1.5 text-xs font-semibold bg-blue-700 hover:bg-blue-800 text-white rounded"
                          >
                            Switch to BDO / Official
                          </button>
                        </div>
                      </div>
                    )}

                    <button
                      type="button"
                      disabled={busyId === activeTicket.ticket_id}
                      onClick={() => handleAction(activeTicket.ticket_id, onMarkResolved)}
                      className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 text-xs font-semibold bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white rounded-md transition-colors"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      {busyId === activeTicket.ticket_id
                        ? 'Triggering Outbound AI Call...'
                        : 'Mark Resolved (Trigger Speaking Citizen Verification Call)'}
                    </button>

                    <button
                      type="button"
                      disabled={
                        busyId === activeTicket.ticket_id || activeTicket.status === 'SLA_BREACHED'
                      }
                      onClick={async () => {
                        const res = await handleAction(activeTicket.ticket_id, onSimulateSlaBreach);
                        if (res.ok) {
                          onNavigateToEscalation(activeTicket.ticket_id);
                        }
                      }}
                      className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-4 text-xs font-semibold bg-white hover:bg-red-50 disabled:opacity-45 text-red-700 border border-red-300 rounded-md transition-colors"
                    >
                      <Clock className="w-3.5 h-3.5" />
                      {activeTicket.status === 'SLA_BREACHED'
                        ? 'SLA Breach Already Applied (Idempotent Guard)'
                        : 'Simulate SLA Breach (+7 Days) & Open Statutory Escalation'}
                    </button>
                  </div>
                )}

                {activeTicket.status === 'SLA_BREACHED' && (
                  <button
                    type="button"
                    onClick={() => onNavigateToEscalation(activeTicket.ticket_id)}
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold bg-red-700 hover:bg-red-800 text-white rounded-md transition-colors"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Inspect SabhaSaar PDF, RTI Form A &amp; NALSA 15100 Packet
                  </button>
                )}
              </div>

              {/* Oor-Sakshi Ward Audit Strip (Anti-Phantom Closure Co-Verification) */}
              {(activeTicket.status === 'PENDING_CITIZEN_VERIFICATION' ||
                activeTicket.status === 'CLOSED_VERIFIED' ||
                (coVerifySummary && coVerifySummary.audits.length > 0)) && (
                <div className="pt-3 border-t border-slate-200 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 inline-flex items-center gap-1.5">
                      <Users className="w-4 h-4 text-blue-700" />
                      Oor-Sakshi Ward Audit
                    </span>
                    <span
                      className={`px-2 py-0.5 text-[11px] font-semibold rounded border ${
                        coVerifySummary?.co_verification_status === 'CONTESTED_CLOSURE'
                          ? 'bg-red-50 text-red-800 border-red-200'
                          : coVerifySummary?.co_verification_status === 'COMMUNITY_VERIFIED'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                      }`}
                    >
                      {coVerifySummary?.co_verification_status === 'CONTESTED_CLOSURE'
                        ? 'Contested Closure ⚠'
                        : coVerifySummary?.co_verification_status === 'COMMUNITY_VERIFIED'
                          ? 'Community Verified ✓'
                          : 'Awaiting Peers'}
                    </span>
                  </div>

                  {coVerifyError && (
                    <div className="bg-red-50 border border-red-200 rounded px-2.5 py-1.5 text-[11px] text-red-800">
                      {coVerifyError}
                    </div>
                  )}

                  {!coVerifySummary || coVerifySummary.audits.length === 0 ? (
                    <div className="bg-[#F7F8FA] border border-slate-200 rounded-md p-3 space-y-2">
                      <p className="text-[11px] text-slate-600 leading-relaxed">
                        Prevent phantom closures by dispatching a 10-second outbound voice verification check to 3 independent Ward {activeTicket.ward_number} peers.
                      </p>
                      <button
                        type="button"
                        disabled={coVerifyBusy || !canPerformOfficialAction}
                        onClick={() => handleDispatchCoVerify(activeTicket.ticket_id)}
                        className="w-full py-2 px-3 text-xs font-semibold bg-slate-900 hover:bg-slate-800 disabled:opacity-45 text-white rounded-md transition-colors"
                      >
                        {coVerifyBusy ? 'Dispatching Peers...' : 'Dispatch 3-Peer Voice Audit'}
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {coVerifySummary.co_verification_status === 'CONTESTED_CLOSURE' && (
                        <div className="bg-red-50 border border-red-200 rounded-md p-2.5 text-[11px] text-red-900 font-medium">
                          2+ independent ward peers disputed this repair. Marked CONTESTED_CLOSURE for BDO escalation review.
                        </div>
                      )}
                      {coVerifySummary.audits.map((audit) => (
                        <div
                          key={audit.id}
                          className="bg-[#F7F8FA] border border-slate-200 rounded-md p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 truncate">
                              {audit.auditor_name}
                            </div>
                            <div className="text-[11px] text-slate-500 font-mono-tabular">
                              {audit.auditor_pcn} · {audit.channel}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={coVerifyBusy}
                              onClick={() =>
                                handleRespondCoVerify(activeTicket.ticket_id, audit.id, 'CONFIRMED')
                              }
                              className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded border transition-colors ${
                                audit.verdict === 'CONFIRMED'
                                  ? 'bg-emerald-700 text-white border-emerald-700'
                                  : 'bg-white text-emerald-800 border-emerald-300 hover:bg-emerald-50'
                              }`}
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              Confirm Fixed
                            </button>
                            <button
                              type="button"
                              disabled={coVerifyBusy}
                              onClick={() =>
                                handleRespondCoVerify(activeTicket.ticket_id, audit.id, 'DISPUTED')
                              }
                              className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded border transition-colors ${
                                audit.verdict === 'DISPUTED'
                                  ? 'bg-red-700 text-white border-red-700'
                                  : 'bg-white text-red-700 border-red-300 hover:bg-red-50'
                              }`}
                            >
                              <XCircle className="w-3 h-3" />
                              Dispute
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Automated O&M Scheme & Grant Matcher Panel */}
            <div className="gv-glass-card rounded-xl p-5 space-y-3.5">
              <div className="pb-2.5 border-b border-slate-200/80 dark:border-slate-700/70">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Automated O&amp;M Scheme &amp; Grant Matcher
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Eligible Central &amp; Tamil Nadu funds mapped to Official PAI 2.0 Indicator{' '}
                  <span className="font-mono-tabular font-semibold text-slate-700 dark:text-slate-200">
                    {activeTicket.pai_indicator_code}
                  </span>
                </p>
              </div>

              <div className="divide-y divide-slate-200/70 dark:divide-slate-700/60">
                {activeTicket.schemes.map((scheme) => (
                  <div key={scheme.scheme_code} className="py-3 first:pt-0 last:pb-0 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">{scheme.scheme_name}</span>
                      <span className="font-mono-tabular font-semibold text-emerald-800 dark:text-emerald-400">
                        {scheme.eligible_cap_inr}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {scheme.level} · {scheme.grant_type}
                    </div>
                    <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed pt-0.5">
                      {scheme.utilization_note}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
      </div>

      {/* TAB 2: WORKFORCE & TREASURY (Kept Mounted via CSS Hidden for 100% State Preservation) */}
      <div className={showWorkforceTreasurySection ? 'space-y-6 gv-fade-slide-up' : 'hidden'}>
        {/* v3.0A Smart Daily Workforce Roster, Provisional Check-Ins & Technician Inspection */}
        <WorkforceDutyRosterPanel />

        {/* v3.0B 15th FC Tied-Grant Voucher, M-Book Copilot & 180-Day Retention Lock */}
        <TreasuryVoucherRetentionPanel />

        {/* 180-Day Asset Warranty Registry Card */}
        <div className="gv-glass-card rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-emerald-700" />
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  {t(
                    '180-Day Asset Warranty & Defect Liability Registry (DLP)',
                    '180-நாள் சொத்து உத்தரவாதம் & பழுது பொறுப்பு பதிவேடு (DLP)'
                  )}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {t(
                    'Automatically tracks 180-day contractor defect liability on resolved infrastructure assets, blocking duplicate payouts on repeat breakdowns.',
                    'சரிசெய்யப்பட்ட சொத்துக்களின் 180-நாள் ஒப்பந்ததாரர் உத்தரவாதத்தைக் கண்காணித்து இரட்டை பணம் வழங்கலைத் தடுக்கிறது.'
                  )}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              {warrantySummary && (
                <div className="flex items-center gap-2 text-xs">
                  <span className="px-2.5 py-1 font-semibold font-mono-tabular bg-emerald-50 text-emerald-800 border border-emerald-200 rounded">
                    {t('Active', 'செயலில்')}: {warrantySummary.active_count}
                  </span>
                  <span className="px-2.5 py-1 font-semibold font-mono-tabular bg-red-50 text-red-800 border border-red-200 rounded">
                    {t('Breached', 'மீறல்')}: {warrantySummary.breached_count}
                  </span>
                  <span className="px-2.5 py-1 font-semibold font-mono-tabular bg-blue-50 text-blue-800 border border-blue-200 rounded hidden sm:inline-block">
                    {t('Blocked Spend', 'சேமித்த நிதி')}: ₹
                    {warrantySummary.estimated_duplicate_spend_blocked_inr.toLocaleString('en-IN')}
                  </span>
                </div>
              )}
              <button
                type="button"
                onClick={() => setWarrantyRegistryOpen(!warrantyRegistryOpen)}
                className="px-3 py-1.5 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 rounded transition-colors"
              >
                {warrantyRegistryOpen
                  ? t('Collapse Registry ▲', 'பதிவேட்டை சுருக்கு ▲')
                  : t('Expand Registry ▼', 'பதிவேட்டை விரிவுபடுத்து ▼')}
              </button>
            </div>
          </div>

          {warrantyRegistryOpen && (
            <div className="space-y-3 pt-2">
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
                      <div className="text-[11px] text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span>
                          Ward {w.ward_number} · {w.category}
                        </span>
                        <span>·</span>
                        <span className="font-mono-tabular">{w.work_order_ref}</span>
                      </div>
                      {isBreached && (
                        <div className="text-[11px] font-semibold text-red-700 pt-1 border-t border-red-200">
                          Repeated breakdown recorded · Zero new contractor payout authorized.
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* TAB 3: SHG AUDIT & WELFARE (Kept Mounted via CSS Hidden for 100% State Preservation) */}
      <div className={showShgWelfareSection ? 'space-y-6 gv-fade-slide-up' : 'hidden'}>
        {/* v3.0C Certified PLF SHG Social Audit & CAG Audit Shield */}
        <ShgAuditShieldPanel />

        {/* v3.0C Win-Win Leadership-Credited Broadcasts & Complaint-to-Benefit Welfare Saturation */}
        <LeadershipBroadcastAndWelfareCard />

        {/* Oor-Arivippu: Proactive Ward Maintenance Voice Broadcasts Card */}
        <div className="gv-glass-card rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 inline-flex items-center gap-1.5">
                <Megaphone className="w-4 h-4 text-blue-700" />
                {t('Oor-Arivippu: Ward Voice Broadcasts', 'ஊர்-அறிவிப்பு: வார்டு குரல் ஒலிபரப்பு')}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {t(
                  'Publish scheduled maintenance alerts so incoming ward callers hear an instant Tamil/English voice notice and avoid duplicate complaints.',
                  'திட்டமிட்ட பராமரிப்பு அறிவிப்புகளை வெளியிடுவதால் அழைப்பாளர்கள் உடனடி தமிழ்/ஆங்கில குரல் தகவல் பெற்று இரட்டை புகார்களைத் தவிர்ப்பர்.'
                )}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-1 text-xs font-semibold font-mono-tabular bg-emerald-50 text-emerald-800 border border-emerald-200 rounded">
                {t('Duplicate Calls Saved', 'தவிர்த்த அழைப்புகள்')}: {totalDeflectedCalls}
              </span>
            </div>
          </div>

          {!canPerformOfficialAction && (
            <div className="bg-amber-50 border border-amber-200 rounded-md px-3 py-2 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2">
              <span>
                {t(
                  'Switch to GP Secretary or BDO / Official to publish or restore ward alerts.',
                  'வார்டு அறிவிப்புகளை வெளியிட ஊராட்சி செயலாளர் அல்லது BDO பொறுப்புக்கு மாறவும்.'
                )}
              </span>
              <button
                type="button"
                onClick={() => onSwitchRole('GP_SECRETARY')}
                className="px-2.5 py-1 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded"
              >
                {t('Switch to GP Secretary', 'ஊராட்சி செயலாளராக மாறு')}
              </button>
            </div>
          )}

          {alertError && (
            <div className="bg-red-50 border border-red-200 rounded-md px-3 py-2 text-xs text-red-800">
              {alertError}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Quick-Publish Form */}
            <div className="lg:col-span-7 space-y-3">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="font-medium text-slate-500 mr-1">{t('Templates:', 'மாதிரிகள்:')}</span>
                {WARD_ALERT_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleApplyPreset(preset.id)}
                    className="px-2 py-1 rounded border border-slate-300 bg-[#F7F8FA] hover:bg-slate-100 text-slate-700 font-medium transition-colors"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    {t('Ward', 'வார்டு')}
                  </label>
                  <select
                    value={alertWard}
                    onChange={(e) => setAlertWard(Number(e.target.value))}
                    className="w-full h-8 px-2 text-xs border border-slate-300 rounded bg-white text-slate-900"
                  >
                    {Array.from({ length: 12 }, (_, idx) => idx + 1).map((w) => (
                      <option key={w} value={w}>
                        Ward {w}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    {t('Category', 'வகை')}
                  </label>
                  <select
                    value={alertCategory}
                    onChange={(e) => setAlertCategory(e.target.value)}
                    className="w-full h-8 px-2 text-xs border border-slate-300 rounded bg-white text-slate-900"
                  >
                    <option value="Drinking Water">Drinking Water</option>
                    <option value="Power / Streetlights">Power / Streetlights</option>
                    <option value="Roads & Drainage">Roads &amp; Drainage</option>
                    <option value="Sanitation">Sanitation</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    {t('Expected ETA', 'எதிர்பார்க்கப்படும் நேரம்')}
                  </label>
                  <input
                    type="text"
                    value={alertEta}
                    onChange={(e) => setAlertEta(e.target.value)}
                    placeholder="6:00 PM Today"
                    className="w-full h-8 px-2.5 text-xs border border-slate-300 rounded bg-white text-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Announcement (English)
                  </label>
                  <input
                    type="text"
                    value={alertTitleEn}
                    onChange={(e) => setAlertTitleEn(e.target.value)}
                    placeholder="Overhead Tank Motor Repair"
                    className="w-full h-8 px-2.5 text-xs border border-slate-300 rounded bg-white text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Announcement (தமிழ்)
                  </label>
                  <input
                    type="text"
                    value={alertTitleTa}
                    onChange={(e) => setAlertTitleTa(e.target.value)}
                    placeholder="மேல்நிலை நீர்த்தேக்க தொட்டி மோட்டார் பழுது"
                    className="w-full h-8 px-2.5 text-xs border border-slate-300 rounded bg-white text-slate-900"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={alertBusy || !canPerformOfficialAction}
                  onClick={handlePublishWardAlert}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-blue-700 hover:bg-blue-800 disabled:opacity-45 text-white rounded-md transition-colors"
                >
                  <Megaphone className="w-3.5 h-3.5" />
                  {alertBusy
                    ? t('Publishing...', 'வெளியிடுகிறது...')
                    : t('Broadcast Ward Alert', 'வார்டு அறிவிப்பு வெளியிடு')}
                </button>
              </div>
            </div>

            {/* Live Active Alerts List */}
            <div className="lg:col-span-5 bg-[#F7F8FA] border border-slate-200 rounded-md p-3.5 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-800">
                <span>
                  {t('Active Ward Alerts', 'செயலில் உள்ள வார்டு அறிவிப்புகள்')} (
                  {wardAlerts.filter((a) => a.is_active).length})
                </span>
                <button
                  type="button"
                  onClick={() => void loadWardAlerts()}
                  className="text-[11px] font-medium text-blue-700 hover:underline"
                >
                  {t('Refresh', 'புதுப்பி')}
                </button>
              </div>

              {wardAlerts.filter((a) => a.is_active).length === 0 ? (
                <div className="text-xs text-slate-500 py-4 text-center">
                  {t(
                    'No active ward maintenance alerts. Publish one to deflect duplicate incoming ward calls.',
                    'செயலில் உள்ள வார்டு அறிவிப்புகள் இல்லை.'
                  )}
                </div>
              ) : (
                <div className="space-y-2">
                  {wardAlerts
                    .filter((a) => a.is_active)
                    .map((alert) => (
                      <div
                        key={alert.id}
                        className="bg-white border border-slate-200 rounded-md p-2.5 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-slate-900">
                            Ward {alert.ward_number} · {alert.category}
                          </span>
                          <span className="font-mono-tabular text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                            {t('Duplicate Calls Saved', 'தவிர்த்த அழைப்புகள்')}:{' '}
                            {alert.deflected_calls_count}
                          </span>
                        </div>
                        <div className="text-xs text-slate-700">{alert.title_en}</div>
                        <div className="text-[11px] text-slate-500">{alert.title_ta}</div>
                        <div className="flex items-center justify-between pt-1">
                          <span className="text-[11px] font-mono-tabular text-amber-800 font-medium">
                            ETA: {alert.eta_text}
                          </span>
                          <button
                            type="button"
                            disabled={alertBusy || !canPerformOfficialAction}
                            onClick={() => handleResolveWardAlert(alert.id)}
                            className="px-2.5 py-1 text-[11px] font-semibold bg-emerald-700 hover:bg-emerald-800 disabled:opacity-45 text-white rounded transition-colors"
                          >
                            {t('Mark Restored', 'சரிசெய்யப்பட்டதாக குறி')}
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* v3.0C Doorstep Welfare Eligibility Slip Queue & Bilingual PDF Print */}
        <ESevaiWelfareSlipQueue />

        {/* v3.0C PAI 2.0 Performance Grant-Unlock Meter & Zero-Smartphone Inclusion Index */}
        <PaiGrantUnlockMeterCard />
      </div>
    </div>
  );
}
