import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BellOff,
  BellRing,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Landmark,
  Megaphone,
  PhoneCall,
  RefreshCw,
  Scale,
  Send,
  ShieldCheck,
  Users,
} from 'lucide-react';
import type {
  BroadcastRecord,
  Citizen,
  GramaVaniRole,
  PaiIndicator,
  Ticket,
} from '../types/gramavani';
import { speakVoiceResponse } from '../utils/audioEngine';
import { apiFetch } from '../utils/api';
import { useAppLanguage } from '../utils/i18n';
import { buildPai42Dataset } from '../utils/v3Pai42Data';
import {
  downloadLokAdalatPacketPdf,
  downloadRtiFormAPdf,
  downloadSabhaSaarPdf,
  generateGramSabhaResolutionPdf,
  type GramSabhaAgendaData,
} from '../utils/pdfGenerator';
import { PaiGrantUnlockMeterCard } from './v3/PaiGrantUnlockMeterCard';
import { GramSabhaDisclosureQueueCard } from './v3/GramSabhaDisclosureQueueCard';
import { Pai42AnalyticsDashboard } from './v3/Pai42AnalyticsDashboard';

interface ModuleDScorecardProps {
  panchayatName: string;
  panchayatLgdCode: string;
  blockName: string;
  districtName: string;
  indicators: PaiIndicator[];
  tickets: Ticket[];
  citizens: Citizen[];
  broadcasts: BroadcastRecord[];
  activeRole: GramaVaniRole;
  onSwitchRole: (role: GramaVaniRole) => void;
  selectedTicketId: string | null;
  onSelectTicket: (ticketId: string) => void;
  onSimulateSlaBreach: (ticketId: string) => Promise<{ ok: boolean; error?: string }>;
  onConsentEscalation: (ticketId: string, tier: 3 | 4) => Promise<{ ok: boolean; error?: string }>;
  onSendBroadcast: (payload: {
    topic: BroadcastRecord['topic'];
    title: string;
    message_ta: string;
    message_en: string;
    target_wards: string;
    channel: BroadcastRecord['channel'];
  }) => Promise<{ ok: boolean; error?: string }>;
  onToggleCitizenDnd: (pcn: string, nextOptOut: boolean) => Promise<void>;
  onDialNalsaHelpline: (ticketId: string) => void;
}

const BROADCAST_TEMPLATES: Record<
  BroadcastRecord['topic'],
  { label: string; title: string; message_ta: string; message_en: string; wards: string; purposeTag: string }
> = {
  WATER_TIMING: {
    label: 'Daily Water Release Timing',
    title: 'Evening Tail-End Pressure Boost Water Release — Ward 3',
    message_ta:
      'சோமங்கலம் வார்டு 3 அறிவிப்பு: இன்று மாலை 5:30 முதல் 7:00 மணி வரை மாரியம்மன் கோவில் தெரு கடைசி குழாய்க்கு கூடுதல் அழுத்த குடிநீர் திறக்கப்படும்.',
    message_en:
      'Somangalam Ward 3 Alert: Boosted drinking water supply will be released to Mariamman Koil St tail-end taps today 5:30 PM – 7:00 PM.',
    wards: 'Ward 3 (Tail-End Zone)',
    purposeTag: 'GOVT_CIVIC_UTILITY_SCHEDULE',
  },
  WATER_QUALITY: {
    label: 'Water Quality Test Status',
    title: 'OHT-SOM-02 Bacteriological & Chlorine Test Passed',
    message_ta:
      'குடிநீர் தர சோதனை முடிவு: OHT-SOM-02 குடிநீர் பரிசோதனையில் பாதுகாப்பானது என உறுதி செய்யப்பட்டது (Residual Chlorine 0.4 ppm).',
    message_en:
      'Water Quality Update: OHT-SOM-02 FTK water sample tested safe for consumption (Residual Chlorine 0.4 ppm, zero coliform).',
    wards: 'All Wards (1–9)',
    purposeTag: 'GOVT_PUBLIC_HEALTH_WATER_QUALITY',
  },
  SCHEME_CHECKLIST: {
    label: 'Scheme Document Checklist',
    title: 'Kalaignar Kanavu Illam & MGNREGS Job Card Camp',
    message_ta:
      'அறிவிப்பு: வெள்ளி காலை 10 மணிக்கு ஊராட்சி மன்ற அலுவலகத்தில் MGNREGS அட்டை மற்றும் திட்ட ஆவண சரிபார்ப்பு முகாம். ரேஷன் அட்டை, வங்கி பாஸ்புக் கொண்டு வரவும்.',
    message_en:
      'Notice: Friday 10 AM MGNREGS & Housing Scheme checklist camp at Panchayat Bhawan. Bring Ration Card and Bank Passbook.',
    wards: 'All Wards (1–9)',
    purposeTag: 'GOVT_WELFARE_SCHEME_ADVISORY',
  },
  MONSOON_SHELTER: {
    label: 'Pre-Monsoon Disaster Shelter',
    title: 'Northeast Monsoon Heavy Rain Alert & Shelter Readiness',
    message_ta:
      'மழை எச்சரிக்கை: வார்டு 5 & 7 தாழ்வான பகுதி மக்கள் கவனமாக இருக்கவும். சமுதாயக் கூடம் பேரிடர் முகாம் குடிநீர் மற்றும் மின்சார வசதியுடன் தயாராக உள்ளது.',
    message_en:
      'Monsoon Alert: Residents in Ward 5 & 7 low-lying zones stay alert. Community Hall relief shelter is stocked with drinking water and backup power.',
    wards: 'Wards 5, 7 (Flood Zones)',
    purposeTag: 'GOVT_DISASTER_EARLY_WARNING',
  },
};

export function ModuleDScorecard({
  panchayatName,
  panchayatLgdCode,
  blockName,
  districtName,
  indicators,
  tickets,
  citizens,
  broadcasts,
  activeRole,
  onSwitchRole,
  selectedTicketId,
  onSelectTicket,
  onSimulateSlaBreach,
  onConsentEscalation,
  onSendBroadcast,
  onToggleCitizenDnd,
  onDialNalsaHelpline,
}: ModuleDScorecardProps) {
  const { lang, t } = useAppLanguage();
  const [selectedGpName, setSelectedGpName] = useState<string>('ALL_42');
  const [subView, setSubView] = useState<'scorecard' | 'escalation' | 'broadcasts' | 'gram_sabha'>('scorecard');
  const [onlyGaps, setOnlyGaps] = useState(false);

  const pai42Dataset = useMemo(
    () => buildPai42Dataset(indicators, tickets),
    [indicators, tickets]
  );

  const isBlockOverview = selectedGpName === 'ALL_42';
  const activeGpRecord = isBlockOverview
    ? null
    : pai42Dataset.byName[selectedGpName] || pai42Dataset.stats.somangalamGp;

  const activeScopeIndicators = activeGpRecord
    ? activeGpRecord.indicators
    : pai42Dataset.blockAverageIndicators;
  const activeScopePanchayatName = activeGpRecord
    ? lang === 'ta'
      ? activeGpRecord.gpNameTa
      : activeGpRecord.gpName
    : t('All 42 Kundrathur Block GPs (Mean)', 'குன்றத்தூர் வட்டாரம் அனைத்து 42 ஊராட்சிகள் (சராசரி)');
  const activeScopeLgdCode = activeGpRecord ? activeGpRecord.lgdCode : 'BLK-42-KUND';

  const [bcTopic, setBcTopic] = useState<BroadcastRecord['topic']>('WATER_TIMING');
  const [bcSending, setBcSending] = useState(false);
  const [bcError, setBcError] = useState<string | null>(null);
  const [togglingPcn, setTogglingPcn] = useState<string | null>(null);

  const [busyEscalation, setBusyEscalation] = useState(false);
  const [escalationError, setEscalationError] = useState<string | null>(null);
  const [showSabhaSaarModal, setShowSabhaSaarModal] = useState(false);
  const [showRtiPreview, setShowRtiPreview] = useState(false);

  const [gramSabhaData, setGramSabhaData] = useState<GramSabhaAgendaData | null>(null);
  const [loadingAgenda, setLoadingAgenda] = useState(false);
  const [agendaError, setAgendaError] = useState<string | null>(null);
  const [upvotingTicketId, setUpvotingTicketId] = useState<string | null>(null);

  const fetchGramSabhaAgenda = useCallback(async () => {
    setLoadingAgenda(true);
    setAgendaError(null);
    const res = await apiFetch<GramSabhaAgendaData>(`/api/gram-sabha/agenda?panchayat=${encodeURIComponent(panchayatName)}`, {
      method: 'GET',
      role: activeRole,
    });
    setLoadingAgenda(false);
    if (res.ok && res.data) {
      setGramSabhaData(res.data);
    } else {
      setAgendaError(res.error || 'Failed to load Gram Sabha agenda.');
    }
  }, [panchayatName, activeRole]);

  useEffect(() => {
    if (subView === 'gram_sabha') {
      fetchGramSabhaAgenda();
    }
  }, [subView, fetchGramSabhaAgenda]);

  const handleUpvoteTicket = async (ticketId: string) => {
    setUpvotingTicketId(ticketId);
    try {
      const res = await apiFetch(`/api/tickets/${ticketId}/upvote`, {
        method: 'POST',
        role: activeRole,
        body: {
          voter_identifier: 'PORTAL-EVALUATOR-' + Date.now(),
          panchayat_code: panchayatLgdCode,
        },
      });
      if (res.ok) {
        await fetchGramSabhaAgenda();
      }
    } finally {
      setUpvotingTicketId(null);
    }
  };

  const canOfficialAct = activeRole === 'GP_SECRETARY' || activeRole === 'BDO_OFFICIAL';

  const escalationTicket =
    tickets.find((t) => t.ticket_id === selectedTicketId) ||
    tickets.find((t) => t.ticket_id === 'GV-2026-0289') ||
    tickets[0] ||
    null;

  const panchayatInfo = {
    district: districtName,
    block: blockName,
    gram_panchayat: panchayatName,
    lgd_code: panchayatLgdCode,
  };

  const avgOnPaper =
    activeScopeIndicators.reduce((acc, i) => acc + i.on_paper_score, 0) /
    Math.max(activeScopeIndicators.length, 1);
  const avgLiveUptime =
    activeScopeIndicators.reduce((acc, i) => acc + i.live_uptime_score, 0) /
    Math.max(activeScopeIndicators.length, 1);
  const gapDelta = avgOnPaper - avgLiveUptime;
  const flaggedDenominatorCount = activeScopeIndicators.filter(
    (i) => i.denominator_gap_flagged
  ).length;
  const dndExcludedCount = citizens.filter((c) => c.dnd_opt_out).length;

  const displayedIndicators = onlyGaps
    ? activeScopeIndicators.filter(
        (i) => i.denominator_gap_flagged || i.on_paper_score - i.live_uptime_score >= 8
      )
    : activeScopeIndicators;

  const activeTemplate = BROADCAST_TEMPLATES[bcTopic];

  const handleTriggerBroadcast = async () => {
    setBcError(null);
    setBcSending(true);
    try {
      const res = await onSendBroadcast({
        topic: bcTopic,
        title: activeTemplate.title,
        message_ta: activeTemplate.message_ta,
        message_en: activeTemplate.message_en,
        target_wards: activeTemplate.wards,
        channel: 'Voice IVR + SMS',
      });
      if (!res.ok) {
        setBcError(res.error || 'Failed to dispatch broadcast.');
      } else {
        speakVoiceResponse(activeTemplate.message_ta, 'ta-IN');
      }
    } finally {
      setBcSending(false);
    }
  };

  const handleSimulateBreach = async () => {
    if (!escalationTicket) return;
    setEscalationError(null);
    setBusyEscalation(true);
    try {
      const res = await onSimulateSlaBreach(escalationTicket.ticket_id);
      if (!res.ok && res.error) {
        setEscalationError(res.error);
      } else {
        setSubView('escalation');
      }
    } finally {
      setBusyEscalation(false);
    }
  };

  const handleConsentTier = async (tier: 3 | 4) => {
    if (!escalationTicket) return;
    setEscalationError(null);
    setBusyEscalation(true);
    try {
      const res = await onConsentEscalation(escalationTicket.ticket_id, tier);
      if (!res.ok && res.error) {
        setEscalationError(res.error);
      } else if (tier === 3) {
        setShowRtiPreview(true);
      }
    } finally {
      setBusyEscalation(false);
    }
  };

  const handleDndToggle = async (c: Citizen) => {
    setTogglingPcn(c.pcn);
    try {
      await onToggleCitizenDnd(c.pcn, !c.dnd_opt_out);
    } finally {
      setTogglingPcn(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* v3.0M All-42 Kundrathur Block PAI 2.0 Selector, Comfortability Classes & Statistical Charts */}
      <Pai42AnalyticsDashboard
        dataset={pai42Dataset}
        selectedGpName={selectedGpName}
        onSelectGp={setSelectedGpName}
      />

      {/* PAI 2.0 Theme 6 Headline Metric Strip (Dynamically Updates for Selected GP or All-42 Block Overview) */}
      <div
        key={`kpi-${selectedGpName}`}
        className="gv-glass-hero gv-fade-slide-up rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200/80 dark:divide-slate-700/70"
      >
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t('On-Paper PAI 2.0 Portal Score', 'காகிதத்தில் PAI 2.0 மதிப்பெண்')}
          </div>
          <div className="mt-1 text-2xl font-bold gv-tabular-num text-slate-900 dark:text-slate-100">
            {avgOnPaper.toFixed(1)}%
          </div>
          <div className="mt-1 text-xs text-slate-600 dark:text-slate-300">
            {activeGpRecord
              ? `${activeScopePanchayatName} · LGD ${activeScopeLgdCode}`
              : t(
                  '42-GP Block Mean across 18 Theme 6 indicators',
                  '18 கருப்பொருள் 6 குறியீடுகளில் 42-ஊராட்சி சராசரி'
                )}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t('Citizen-Verified Live Uptime', 'குடிமக்கள் சரிபார்த்த நேரடி செயல்பாடு')}
          </div>
          <div className="mt-1 text-2xl font-bold gv-tabular-num text-blue-700 dark:text-sky-400">
            {avgLiveUptime.toFixed(1)}%
          </div>
          <div className="mt-1 text-xs text-slate-600 dark:text-slate-300">
            {activeGpRecord ? (
              <span className="inline-flex flex-wrap items-center gap-1.5">
                <span className="gv-tabular-num">
                  {t('PAI Block Rank', 'PAI வட்டார தரம்')}: #{activeGpRecord.paiRank}/42
                </span>
                <span aria-hidden="true">·</span>
                {activeGpRecord.grantUnlocked ? (
                  <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
                    <span className="gv-pulse-dot text-emerald-500" aria-hidden="true" />
                    {t('Grant Tier Unlocked ✓', 'மானிய தகுதி திறந்தது ✓')}
                  </span>
                ) : (
                  <span>{t('Below 75 Grant Tier', '75 மானிய எல்லைக்குக் கீழ்')}</span>
                )}
              </span>
            ) : (
              t(
                'Real-time ground truth via Oor-Kural (Somangalam Live Blended)',
                'ஊர்-குரல் நேரடி கள உண்மை (சோமங்கலம் நேரடி இணைப்பு)'
              )
            )}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t('Paper-to-Ground Truth Gap', 'காகிதத்திற்கும் கள உண்மைக்கும் இடைவெளி')}
          </div>
          <div className="mt-1 text-2xl font-bold gv-tabular-num text-amber-700 dark:text-amber-400">
            -{gapDelta.toFixed(1)} pts
          </div>
          <div className="mt-1 text-xs text-slate-600 dark:text-slate-300">
            <span className="gv-tabular-num font-semibold">{flaggedDenominatorCount}</span>{' '}
            {t('indicators with denominator loopholes', 'குறியீடுகளில் கணக்கீட்டு இடைவெளி')}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t('SabhaSaar & Statutory Escalations', 'சபாசார் & சட்டப்பூர்வ மேல்முறையீடுகள்')}
          </div>
          <div className="mt-1 text-2xl font-bold gv-tabular-num text-red-700 dark:text-red-400">
            {tickets.filter((tk) => tk.escalation_tier >= 2).length}
          </div>
          <div className="mt-1 text-xs text-slate-600 dark:text-slate-300">
            {t('Direct PDF dockets & NALSA 15100', 'நேரடி PDF ஆவணங்கள் & NALSA 15100')}
          </div>
        </div>
      </div>

      {/* v3.0C PAI 2.0 Performance Grant-Unlock Meter & Zero-Smartphone Inclusion Index (Bound Live to 42-GP Dropdown) */}
      <PaiGrantUnlockMeterCard
        key={selectedGpName}
        panchayat={activeGpRecord}
        allPanchayats={pai42Dataset.panchayats}
        selectedGpId={selectedGpName}
      />

      {/* Selected Neighboring GP Gram Sabha Disclosure Queue (when a non-Somangalam GP 2-42 is selected) */}
      {activeGpRecord && !activeGpRecord.isSomangalam && (
        <section className="gv-glass-card rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200/80 dark:border-slate-700/70 bg-slate-50/70 dark:bg-slate-900/40 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-blue-700">
                <Landmark className="w-4 h-4 shrink-0" />
                <span>
                  {t('Selected Gram Panchayat Disclosure Queue', 'தேர்ந்தெடுத்த ஊராட்சி வெளிப்படைத்தன்மை வரிசை')}
                </span>
              </div>
              <h3 className="text-sm font-bold text-slate-900">
                {activeScopePanchayatName} (LGD {activeGpRecord.lgdCode}) —{' '}
                {t('Gram Sabha Public Disclosure Queue', 'கிராம சபை பொது வெளிப்படைத்தன்மை வரிசை')}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setSelectedGpName('Somangalam')}
              className="px-3 py-1.5 text-xs font-semibold bg-white hover:bg-slate-50 text-blue-700 border border-blue-200 rounded-md whitespace-nowrap"
            >
              {t('View Somangalam Live Press-5 Queue', 'சோமங்கலம் நேரடி அழுத்தவும்-5 வரிசை பார்')}
            </button>
          </div>
          <div className="divide-y divide-slate-200">
            {activeGpRecord.disclosureQueue.map((item) => (
              <div
                key={item.demandCode}
                className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2 text-slate-600">
                    <span className="font-mono-tabular font-bold text-slate-900">
                      {item.demandCode}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">
                      {t('Ward', 'வார்டு')} {item.wardNumber}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">
                      ₹{item.sanctionedInr.toLocaleString('en-IN')}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">
                      {item.coSigns} {t('co-signs', 'கையொப்பங்கள்')}
                    </span>
                  </div>
                  <div className="font-semibold text-slate-900">
                    {lang === 'ta' ? item.topicTa : item.topicEn}
                  </div>
                </div>
                <span
                  className={`font-semibold ${
                    item.status === 'PUBLISHED_ON_EGRAMSWARAJ'
                      ? 'text-emerald-700'
                      : 'text-amber-800'
                  }`}
                >
                  {item.status === 'PUBLISHED_ON_EGRAMSWARAJ'
                    ? t('Published on e-GramSwaraj ✓', 'இ-கிராம்சுவராஜில் வெளியிடப்பட்டது ✓')
                    : t('Queued for Gram Sabha', 'கிராம சபை வரிசையில் உள்ளது')}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* v3.0F Citizen-Triggered Gram Sabha Public Disclosure Demands (Live Press 5 Transparency Loop) */}
      <GramSabhaDisclosureQueueCard />

      {/* Sub-module Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="gv-glass-panel flex flex-wrap items-center gap-1 p-1 rounded-lg">
          <button
            type="button"
            onClick={() => setSubView('scorecard')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-all whitespace-nowrap cursor-pointer ${
              subView === 'scorecard'
                ? 'gv-pill-active'
                : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {t('18-Indicator PAI 2.0 Theme 6 Scorecard', '18-குறியீட்டு PAI 2.0 கருப்பொருள் 6 மதிப்பெண்')}
          </button>
          <button
            type="button"
            onClick={() => setSubView('escalation')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-all whitespace-nowrap cursor-pointer ${
              subView === 'escalation'
                ? 'gv-pill-active'
                : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {t('4-Tier SLA Escalation & PDF Dockets', '4-நிலை காலக்கெடு மேல்முறையீடு & PDF ஆவணங்கள்')}
          </button>
          <button
            type="button"
            onClick={() => setSubView('broadcasts')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-all whitespace-nowrap cursor-pointer ${
              subView === 'broadcasts'
                ? 'gv-pill-active'
                : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {t('TRAI 2026 Broadcast Console & DND', 'TRAI 2026 ஒலிபரப்பு & DND கட்டுப்பாடு')}
          </button>
          <button
            type="button"
            onClick={() => setSubView('gram_sabha')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-all whitespace-nowrap cursor-pointer ${
              subView === 'gram_sabha'
                ? 'gv-pill-active'
                : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {t('Gram Sabha Auto-Agenda', 'கிராம சபை தானியங்கி நிகழ்ச்சி நிரல்')}
          </button>
        </div>

        {subView === 'scorecard' && (
          <button
            type="button"
            onClick={() => setOnlyGaps((v) => !v)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-all whitespace-nowrap cursor-pointer ${
              onlyGaps
                ? 'bg-amber-700 text-white border-amber-700 shadow-xs'
                : 'gv-glass-panel text-slate-700 dark:text-slate-200 hover:border-amber-400'
            }`}
          >
            {onlyGaps
              ? t('Showing Denominator & Uptime Gaps Only', 'இடைவெளி உள்ள குறியீடுகள் மட்டும்')
              : t('Filter: Highlight Denominator Gaps', 'வடிகட்டி: இடைவெளிகளை மட்டும் காட்டு')}
          </button>
        )}
      </div>

      {/* VIEW 1: Official 18 PAI 2.0 Theme 6 Indicators */}
      {subView === 'scorecard' && (
        <div
          key={`matrix-${selectedGpName}`}
          className="gv-glass-hero gv-fade-slide-up rounded-xl overflow-hidden"
        >
          <div className="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {t(
                  'Official PAI 2.0 LSDG Theme 6 — Self-Sufficient Infrastructure Live Uptime Matrix',
                  'அதிகாரப்பூர்வ PAI 2.0 கருப்பொருள் 6 — சுயசார்பு உட்கட்டமைப்பு நேரடி செயல்பாட்டு அட்டவணை'
                )}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {activeScopePanchayatName} (LGD {activeScopeLgdCode}) · {blockName} Block · {districtName} District
              </p>
            </div>
            <span className="text-xs text-slate-500 font-mono-tabular">
              {t('Showing', 'காண்பிக்கிறது')} {displayedIndicators.length} / {activeScopeIndicators.length}{' '}
              {t('indicators', 'குறியீடுகள்')}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#F7F8FA] border-b border-slate-200 text-slate-600">
                  <th className="py-2.5 px-4 font-semibold">{t('Code / Ref', 'குறியீடு / எண்')}</th>
                  <th className="py-2.5 px-4 font-semibold">
                    {t('Theme 6 Indicator', 'கருப்பொருள் 6 குறியீடு')}
                  </th>
                  <th className="py-2.5 px-4 font-semibold text-right">
                    {t('On-Paper', 'காகிதத்தில்')}
                  </th>
                  <th className="py-2.5 px-4 font-semibold text-right">
                    {t('Live Uptime', 'நேரடி நிலை')}
                  </th>
                  <th className="py-2.5 px-4 font-semibold w-44">
                    {t('Paper vs. Live Bar', 'காகிதம் vs நேரடி ஒப்பீடு')}
                  </th>
                  <th className="py-2.5 px-4 font-semibold">
                    {t('Denominator & Ground Truth Audit Note', 'கள உண்மை தணிக்கை குறிப்பு')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {displayedIndicators.map((ind) => {
                  const delta = ind.on_paper_score - ind.live_uptime_score;
                  const isT610 = ind.code === 'T6-10';
                  return (
                    <tr
                      key={ind.code}
                      className={`hover:bg-slate-50 align-top ${isT610 ? 'bg-amber-50/40' : ''}`}
                    >
                      <td className="py-3 px-4 font-mono-tabular font-semibold text-slate-900 whitespace-nowrap">
                        <div>{ind.code}</div>
                        <div className="text-[10px] font-normal text-slate-500">
                          {ind.mandatory_status} [{ind.official_ref_id}]
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{ind.name}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {ind.category}
                          {ind.open_verified_issues > 0 && (
                            <span className="text-amber-800 font-medium">
                              {' '}
                              · {ind.open_verified_issues} open verified ticket(s)
                            </span>
                          )}
                          {ind.sla_deductions > 0 && (
                            <span className="text-red-700 font-semibold font-mono-tabular">
                              {' '}
                              · -{ind.sla_deductions.toFixed(1)} SLA penalty
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono-tabular text-right text-slate-600 whitespace-nowrap">
                        {ind.on_paper_score.toFixed(1)}%
                      </td>
                      <td
                        className={`py-3 px-4 font-mono-tabular text-right font-semibold whitespace-nowrap ${
                          delta >= 15
                            ? 'text-red-700'
                            : delta >= 7
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                        }`}
                      >
                        {ind.live_uptime_score.toFixed(1)}%
                      </td>
                      <td className="py-3 px-4">
                        <div className="space-y-1.5 pt-1">
                          <div className="w-full h-2 bg-slate-200/80 dark:bg-slate-700/80 rounded-full overflow-hidden">
                            <div
                              className="gv-bar-fill h-full bg-slate-400 dark:bg-slate-500 rounded-full"
                              style={{ width: `${Math.min(100, ind.on_paper_score)}%` }}
                              title={`On-Paper: ${ind.on_paper_score}%`}
                            />
                          </div>
                          <div className="w-full h-2 bg-slate-200/80 dark:bg-slate-700/80 rounded-full overflow-hidden">
                            <div
                              className={`gv-bar-fill gv-bar-shimmer h-full rounded-full ${
                                delta >= 15
                                  ? 'bg-red-600'
                                  : delta >= 7
                                    ? 'bg-amber-500'
                                    : 'bg-blue-700 dark:bg-sky-500'
                              }`}
                              style={{ width: `${Math.min(100, ind.live_uptime_score)}%` }}
                              title={`Live Uptime: ${ind.live_uptime_score}%`}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-600 leading-snug">
                        {ind.denominator_gap_flagged && (
                          <span className="font-semibold text-amber-900">
                            {isT610 ? 'Anganwadi Denominator Loophole · ' : 'Denominator Gap · '}
                          </span>
                        )}
                        {ind.denominator_note}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW 2: 4-Tier SLA Escalation & Direct jsPDF Downloads */}
      {subView === 'escalation' && escalationTicket && (
        <div className="space-y-6 gv-fade-slide-up">
          <div className="gv-glass-card rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                <span className="font-mono-tabular font-semibold text-blue-700">
                  {escalationTicket.ticket_id}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">{escalationTicket.pcn}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular font-semibold text-red-700">
                  Elapsed: {escalationTicket.sla_days_elapsed} days (SLA Limit:{' '}
                  {escalationTicket.sla_limit_days}d)
                </span>
              </div>
              <h2 className="text-base font-semibold text-slate-900">{escalationTicket.category}</h2>
              <p className="text-xs text-slate-600">
                Assigned: {escalationTicket.line_department} · {escalationTicket.panchayat_role}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <select
                aria-label="Select ticket for SLA escalation"
                value={escalationTicket.ticket_id}
                onChange={(e) => {
                  setEscalationError(null);
                  onSelectTicket(e.target.value);
                }}
                className="h-9 px-3 text-xs bg-white border border-slate-300 rounded-md text-slate-900"
              >
                {tickets.map((t) => (
                  <option key={t.ticket_id} value={t.ticket_id}>
                    {t.ticket_id} · {t.pai_indicator_code} · {t.category.slice(0, 30)} ({t.sla_days_elapsed}d)
                  </option>
                ))}
              </select>

              {!canOfficialAct ? (
                <button
                  type="button"
                  onClick={() => onSwitchRole('BDO_OFFICIAL')}
                  className="px-3.5 py-2 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-md whitespace-nowrap"
                >
                  Switch Role to BDO to Simulate SLA
                </button>
              ) : (
                <button
                  type="button"
                  disabled={
                    busyEscalation ||
                    escalationTicket.status === 'SLA_BREACHED' ||
                    escalationTicket.status === 'CLOSED_VERIFIED'
                  }
                  onClick={handleSimulateBreach}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 disabled:opacity-45 rounded-md transition-colors whitespace-nowrap"
                >
                  <Clock className="w-3.5 h-3.5" />
                  {escalationTicket.status === 'SLA_BREACHED'
                    ? 'SLA Breach Applied (Tier 2 Active)'
                    : 'Simulate SLA Breach (+7 Days)'}
                </button>
              )}
            </div>
          </div>

          {escalationError && (
            <div className="bg-red-50 border border-red-200 rounded-md p-3 text-xs text-red-800">
              {escalationError}
            </div>
          )}

          {/* 4-Tier Escalation Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Tier 1 */}
            <div className="gv-liquid-card gv-glass-card-hover rounded-xl p-5 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-slate-900 dark:text-slate-100">Tier 1 · Block Development Officer (BDO) Alert</span>
                <span
                  className={`inline-flex items-center gap-1.5 ${
                    escalationTicket.escalation_tier >= 1 ? 'text-red-700 dark:text-red-400' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {escalationTicket.escalation_tier >= 1 && (
                    <span className="gv-pulse-dot text-red-500" aria-hidden="true" />
                  )}
                  {escalationTicket.escalation_tier >= 1 ? 'Triggered' : 'Standby'}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Automatically escalates stalled GP/Line-Department tickets past SLA limit to the{' '}
                {escalationTicket.nearest_block_name} review queue.
              </p>
              {escalationTicket.escalation_tier >= 1 && (
                <div className="text-xs font-medium text-emerald-800 dark:text-emerald-400 pt-1">
                  BDO notified · Escalation logged against {escalationTicket.ticket_id}.
                </div>
              )}
            </div>

            {/* Tier 2 */}
            <div className="gv-liquid-card gv-glass-card-hover rounded-xl p-5 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-slate-900">Tier 2 · PAI Deduction &amp; SabhaSaar Gram Sabha Audit</span>
                <span
                  className={`inline-flex items-center gap-1.5 gv-tabular-num ${
                    escalationTicket.escalation_tier >= 2 ? 'text-red-700 dark:text-red-400' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {escalationTicket.escalation_tier >= 2 && (
                    <span className="gv-pulse-dot text-red-500" aria-hidden="true" />
                  )}
                  {escalationTicket.escalation_tier >= 2 ? 'Active (-6.0 pts)' : 'Standby'}
                </span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Deducts Live Uptime points once (idempotent) on the PAI 2.0 Theme 6 Scorecard and generates
                a mandatory <strong>SabhaSaar Gram Sabha Social Audit Agenda</strong> PDF docket.
              </p>
              {escalationTicket.sabhasaar_agenda_id ? (
                <div className="pt-1 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => downloadSabhaSaarPdf(escalationTicket, panchayatInfo)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-md transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download SabhaSaar Audit (.pdf)
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowSabhaSaarModal((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white border border-slate-300 hover:border-slate-400 text-slate-800 rounded-md"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    {showSabhaSaarModal ? 'Hide Preview' : 'Preview Docket'}
                  </button>
                </div>
              ) : (
                <div className="text-xs text-slate-500 pt-1">
                  Simulate SLA Breach (+7 Days) above to generate the SabhaSaar Social Audit PDF.
                </div>
              )}
            </div>

            {/* Tier 3: Citizen-Consented RTI Form A */}
            <div className="gv-glass-card gv-glass-card-hover rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-slate-900 dark:text-slate-100">Tier 3 · Citizen-Consented Auto-Drafted RTI Form A</span>
                <span className={escalationTicket.rti_consented ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}>
                  {escalationTicket.rti_consented ? 'Consent Recorded' : 'Opt-In Required'}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Requires explicit citizen voice/DTMF opt-in consent. Generates a ready-to-file RTI Form A
                (Section 6(1), RTI Act 2005) PDF addressed to the Line Department PIO.
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {!escalationTicket.rti_consented ? (
                  <button
                    type="button"
                    disabled={busyEscalation}
                    onClick={() => handleConsentTier(3)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-blue-700 hover:bg-blue-800 text-white rounded-md transition-colors cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Record Citizen Opt-In &amp; Draft RTI Form A
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => downloadRtiFormAPdf(escalationTicket, panchayatInfo)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-blue-700 hover:bg-blue-800 text-white rounded-md transition-colors cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download RTI Form A (.pdf)
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowRtiPreview((v) => !v)}
                      className="px-3 py-2 text-xs font-semibold bg-white/90 dark:bg-slate-800/90 border border-slate-300 dark:border-slate-600 hover:border-slate-400 text-slate-800 dark:text-slate-100 rounded-md cursor-pointer"
                    >
                      {showRtiPreview ? 'Hide Draft' : 'Preview Draft'}
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Tier 4: Permanent Lok Adalat & NALSA 15100 */}
            <div className="gv-glass-card gv-glass-card-hover rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-slate-900">
                  Tier 4 · Permanent Lok Adalat &amp; NALSA Free Legal Aid (15100)
                </span>
                <span className={escalationTicket.nalsa_consented ? 'text-emerald-700' : 'text-amber-700'}>
                  {escalationTicket.nalsa_consented ? 'Referral Ready' : 'Opt-In Required'}
                </span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                For unresolved essential public utility failures (Section 22C, Legal Services Authorities
                Act). Generates a downloadable DLSA / Permanent Lok Adalat packet + live speaking dial to{' '}
                <strong>15100</strong>.
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {!escalationTicket.nalsa_consented ? (
                  <button
                    type="button"
                    disabled={busyEscalation}
                    onClick={() => handleConsentTier(4)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-md transition-colors"
                  >
                    <Scale className="w-3.5 h-3.5" />
                    Citizen Opt-In: Generate Lok Adalat Packet
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => downloadLokAdalatPacketPdf(escalationTicket, panchayatInfo)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-md transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download Lok Adalat Packet (.pdf)
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onDialNalsaHelpline(escalationTicket.ticket_id)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 text-white rounded-md transition-colors whitespace-nowrap"
                >
                  <PhoneCall className="w-3.5 h-3.5" />
                  One-Click Dial NALSA 15100
                </button>
              </div>
            </div>
          </div>

          {/* SabhaSaar Docket Preview */}
          {showSabhaSaarModal && escalationTicket.sabhasaar_agenda_id && (
            <div className="bg-white border border-slate-300 rounded-lg p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    SabhaSaar — Gram Sabha Social Audit Agenda Docket
                  </h3>
                  <p className="text-xs text-slate-600 font-mono-tabular">
                    Docket ID: {escalationTicket.sabhasaar_agenda_id} · {panchayatName} ({blockName} Block,{' '}
                    {districtName})
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => downloadSabhaSaarPdf(escalationTicket, panchayatInfo)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-md"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download .pdf File
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="space-y-1.5">
                  <div>
                    <span className="text-slate-500">Ticket Reference:</span>{' '}
                    <strong className="font-mono-tabular">{escalationTicket.ticket_id}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Citizen PCN:</span>{' '}
                    <strong className="font-mono-tabular">{escalationTicket.pcn}</strong> (Zero raw Aadhaar)
                  </div>
                  <div>
                    <span className="text-slate-500">Official PAI 2.0 Indicator:</span>{' '}
                    <strong>
                      {escalationTicket.pai_indicator_code} — {escalationTicket.pai_indicator_name}
                    </strong>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <div>
                    <span className="text-slate-500">SLA Breach Status:</span>{' '}
                    <strong className="text-red-700 font-mono-tabular">
                      {escalationTicket.sla_days_elapsed} days elapsed (Limit: {escalationTicket.sla_limit_days}d)
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Accountable Departments:</span>{' '}
                    <strong>{escalationTicket.line_department}</strong> &amp; {escalationTicket.panchayat_role}
                  </div>
                  <div>
                    <span className="text-slate-500">Matched Eligible Grant:</span>{' '}
                    <strong>{escalationTicket.schemes[0]?.scheme_name}</strong>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Citizen-Consented RTI Draft Preview */}
          {showRtiPreview && escalationTicket.rti_consented && escalationTicket.rti_draft_ref && (
            <div className="bg-white border border-slate-300 rounded-lg p-6 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200">
                <div className="font-semibold text-slate-900">
                  RTI Application (Section 6(1), RTI Act, 2005) —{' '}
                  <span className="font-mono-tabular text-blue-700">{escalationTicket.rti_draft_ref}</span>
                </div>
                <button
                  type="button"
                  onClick={() => downloadRtiFormAPdf(escalationTicket, panchayatInfo)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-blue-700 hover:bg-blue-800 text-white rounded-md"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download RTI Form A (.pdf)
                </button>
              </div>
              <div className="font-mono-tabular text-slate-700 space-y-1.5 leading-relaxed bg-[#F7F8FA] p-4 rounded border border-slate-200">
                <div>
                  To: The Public Information Officer (PIO), {escalationTicket.line_department} / BDO {blockName}
                </div>
                <div>
                  Applicant PCN: {escalationTicket.pcn} ({escalationTicket.citizen_name}, Ward{' '}
                  {escalationTicket.ward_number}, {panchayatName})
                </div>
                <div>
                  Subject: Status of Grievance {escalationTicket.ticket_id} ({escalationTicket.category}) — SLA
                  Breached ({escalationTicket.sla_days_elapsed} days)
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* VIEW 3: TRAI 2026 Third Amendment Proactive Broadcast Console & Per-Citizen DND Opt-Out */}
      {subView === 'broadcasts' && (
        <div className="space-y-6 gv-fade-slide-up">
          {/* TRAI 2026 Third Amendment Compliance Strip */}
          <div className="gv-glass-card rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <div className="flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              <div>
                <div className="text-slate-500">TRAI 2026 Verified CLI Series</div>
                <div className="font-mono-tabular font-semibold text-slate-900 mt-0.5">
                  1600-425-6000 (1600-GRAMAVANI)
                </div>
              </div>
            </div>
            <div>
              <div className="text-slate-500">Declared A2P Purpose Tag</div>
              <div className="font-mono-tabular font-semibold text-blue-700 mt-0.5">
                {activeTemplate.purposeTag}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Compliance Standard</div>
              <div className="font-semibold text-slate-900 mt-0.5">
                TRAI Third Amendment (2026) · DPDP Opt-Out
              </div>
            </div>
            <div>
              <div className="text-slate-500">DND Opt-Out Excluded Households</div>
              <div className="font-mono-tabular font-semibold text-amber-800 mt-0.5">
                {dndExcludedCount} registered household(s) excluded
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* LEFT: Broadcast Composer + DND Opt-Out Controls */}
            <div className="lg:col-span-6 space-y-5">
              <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
                <div className="pb-3 border-b border-slate-200">
                  <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                    <Megaphone className="w-4 h-4 text-blue-700" />
                    Proactive Tamil Voice IVR &amp; SMS Broadcast Console
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Speaks Tamil outbound broadcast aloud AND delivers a TRAI-verified SMS to the Live Inbox
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {(
                    Object.entries(BROADCAST_TEMPLATES) as [
                      BroadcastRecord['topic'],
                      (typeof BROADCAST_TEMPLATES)['WATER_TIMING'],
                    ][]
                  ).map(([key, tpl]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setBcTopic(key)}
                      className={`p-3 text-left text-xs rounded-md border transition-colors ${
                        bcTopic === key
                          ? 'bg-blue-50 border-blue-700 text-blue-900 font-semibold'
                          : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      {tpl.label}
                    </button>
                  ))}
                </div>

                <div className="space-y-2.5 bg-[#F7F8FA] border border-slate-200 rounded-md p-4 text-xs">
                  <div className="font-semibold text-slate-900">{activeTemplate.title}</div>
                  <div className="text-slate-500">
                    Target: {activeTemplate.wards} · Channel: Voice IVR + SMS · DND Excluded:{' '}
                    <span className="font-mono-tabular font-semibold text-amber-800">
                      {dndExcludedCount}
                    </span>
                  </div>
                  <div className="pt-1.5 border-t border-slate-200">
                    <div className="font-semibold text-slate-700 mb-0.5">Tamil Outbound Voice Script:</div>
                    <p className="text-slate-900 leading-relaxed">{activeTemplate.message_ta}</p>
                  </div>
                  <div className="pt-1.5 border-t border-slate-200">
                    <div className="font-semibold text-slate-700 mb-0.5">English Reference:</div>
                    <p className="text-slate-700 leading-relaxed">{activeTemplate.message_en}</p>
                  </div>
                </div>

                {bcError && (
                  <div className="bg-red-50 border border-red-200 text-red-800 rounded-md p-2.5 text-xs">
                    {bcError}
                  </div>
                )}

                {!canOfficialAct ? (
                  <div className="bg-amber-50 border border-amber-200 rounded-md p-3 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2">
                    <span>
                      Sending A2P broadcasts requires <strong>GP Secretary</strong> or{' '}
                      <strong>BDO Official</strong> role.
                    </span>
                    <button
                      type="button"
                      onClick={() => onSwitchRole('BDO_OFFICIAL')}
                      className="px-3 py-1.5 font-semibold bg-slate-900 text-white rounded"
                    >
                      Switch to BDO Official
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={bcSending}
                    onClick={handleTriggerBroadcast}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white rounded-md transition-colors"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {bcSending
                      ? 'Dispatching Voice IVR & SMS...'
                      : 'Dispatch Tamil Voice IVR + Live SMS Broadcast'}
                  </button>
                )}
              </div>

              {/* Per-Citizen Live DND / Opt-Out Preference Registry */}
              <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
                <div className="flex items-center justify-between pb-2.5 border-b border-slate-200">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Citizen DND / Broadcast Opt-Out Preferences
                    </h3>
                    <p className="text-xs text-slate-500">
                      Toggle DND opt-out to immediately exclude a citizen from non-emergency broadcasts
                    </p>
                  </div>
                  <span className="text-xs font-mono-tabular text-amber-800 font-semibold">
                    {dndExcludedCount} Opted Out
                  </span>
                </div>

                <div className="divide-y divide-slate-200">
                  {citizens.map((c) => (
                    <div
                      key={c.pcn}
                      className="py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-slate-900">
                          {c.full_name}{' '}
                          <span className="font-mono-tabular font-normal text-slate-500">
                            ({c.pcn} · W{c.ward_number})
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {c.dnd_opt_out
                            ? 'Excluded from non-emergency A2P civic broadcasts'
                            : 'Subscribed to GP water & scheme voice alerts'}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={togglingPcn === c.pcn}
                        onClick={() => handleDndToggle(c)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold rounded border transition-colors whitespace-nowrap ${
                          c.dnd_opt_out
                            ? 'bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100'
                            : 'bg-white text-emerald-800 border-emerald-300 hover:bg-emerald-50'
                        }`}
                      >
                        {c.dnd_opt_out ? (
                          <>
                            <BellOff className="w-3.5 h-3.5" />
                            DND Opt-Out ON
                          </>
                        ) : (
                          <>
                            <BellRing className="w-3.5 h-3.5" />
                            Subscribed
                          </>
                        )}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* RIGHT: Dispatched Broadcast Audit Log */}
            <div className="lg:col-span-6 bg-white border border-slate-200 rounded-lg p-5 space-y-3">
              <div className="pb-3 border-b border-slate-200 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">
                  Dispatched Broadcast History (TRAI 2026 Audit Trail)
                </h3>
                <span className="text-xs font-mono-tabular text-slate-500">
                  {broadcasts.length} broadcasts
                </span>
              </div>

              <div className="divide-y divide-slate-200">
                {broadcasts.map((bc) => (
                  <div key={bc.broadcast_id} className="py-3.5 first:pt-1 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-900">{bc.title}</span>
                      <span className="font-mono-tabular text-emerald-700 font-semibold">
                        {bc.reached_households} HH reached
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono-tabular text-slate-500">
                      <span>{bc.broadcast_id}</span>
                      <span>·</span>
                      <span>CLI {bc.cli_series}</span>
                      <span>·</span>
                      <span className="text-blue-700">{bc.a2p_purpose_tag}</span>
                      <span>·</span>
                      <span>Ref: {bc.consent_audit_ref}</span>
                      <span>·</span>
                      <span className="text-amber-800 font-semibold">
                        {bc.dnd_excluded_households} DND excluded
                      </span>
                    </div>
                    <p className="text-xs text-slate-800 leading-relaxed">{bc.message_ta}</p>
                    <p className="text-xs text-slate-600">{bc.message_en}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 4: Gram Sabha Auto-Agenda (Constitutional Escalation) */}
      {subView === 'gram_sabha' && (
        <div className="space-y-6 gv-fade-slide-up">
          <div className="gv-glass-card rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-semibold text-blue-700">
                <Landmark className="w-4 h-4" />
                <span>Tamil Nadu Statutory Gram Sabha Social Audit Agenda</span>
              </div>
              <h2 className="text-base font-semibold text-slate-900">
                {panchayatName} — Statutory Gram Sabha Auto-Agenda
              </h2>
              <p className="text-xs text-slate-600">
                Next Statutory Meeting Date: <strong className="text-slate-900">{gramSabhaData?.statutory_gram_sabha_date || '2026-05-01 (May Day)'}</strong> · Total Escalated Resolutions: <strong className="font-mono-tabular text-slate-900">{gramSabhaData?.total_escalated_items || 0}</strong>
              </p>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => fetchGramSabhaAgenda()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-white border border-slate-300 hover:border-slate-400 text-slate-800 rounded-md"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Refresh Agenda
              </button>
              <button
                type="button"
                disabled={!gramSabhaData || gramSabhaData.agenda_items.length === 0}
                onClick={() => gramSabhaData && generateGramSabhaResolutionPdf(gramSabhaData)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white rounded-md transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                Download Gram Sabha Resolution Sheet (.pdf)
              </button>
            </div>
          </div>

          {agendaError && (
            <div className="bg-red-50 border border-red-200 rounded-md p-3 text-xs text-red-800">
              {agendaError}
            </div>
          )}

          {loadingAgenda ? (
            <div className="bg-white border border-slate-200 rounded-lg p-10 text-center text-xs text-slate-500">
              Loading Statutory Gram Sabha Agenda...
            </div>
          ) : !gramSabhaData || gramSabhaData.agenda_items.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-lg p-10 text-center text-xs text-slate-600 space-y-2">
              <div className="font-semibold text-slate-900">No Escalated Items in Current Gram Sabha Agenda</div>
              <p>Tickets that receive 5+ community upvotes, exceed SLA limits, or breach 180-day warranties automatically populate this statutory social audit agenda.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4">
              {gramSabhaData.agenda_items.map((item) => (
                <div key={item.ticket_id} className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1.5 max-w-2xl">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-bold font-mono-tabular text-blue-700">
                        GS-RES-{String(item.agenda_serial).padStart(2, '0')}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular font-semibold text-slate-900">{item.ticket_id}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-slate-700">Ward {item.ward_number}</span>
                      <span className="px-2 py-0.5 text-[10px] font-semibold bg-amber-100 text-amber-900 rounded-full">
                        {item.gram_sabha_reason}
                      </span>
                    </div>
                    <div className="text-sm font-semibold text-slate-900">{item.category}</div>
                    <div className="text-xs text-slate-600">
                      Reported by: <strong className="text-slate-900">{item.citizen_name}</strong> · Line Department: {item.line_department}
                    </div>
                    <div className="flex items-center gap-3 pt-1 text-xs font-semibold text-slate-800">
                      <span className="inline-flex items-center gap-1 bg-blue-50 text-blue-800 px-2 py-0.5 rounded font-mono-tabular">
                        <Users className="w-3.5 h-3.5" />
                        {item.upvote_count} Citizens Co-Signed (Upvotes)
                      </span>
                      <span className="text-slate-500 font-normal">Status: {item.status.replace(/_/g, ' ')}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      disabled={upvotingTicketId === item.ticket_id}
                      onClick={() => handleUpvoteTicket(item.ticket_id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 text-white rounded-md transition-colors"
                    >
                      <Users className="w-3.5 h-3.5" />
                      {upvotingTicketId === item.ticket_id ? 'Recording...' : '+1 Ward Co-Sign'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectTicket(item.ticket_id);
                        setSubView('escalation');
                      }}
                      className="px-3.5 py-2 text-xs font-semibold bg-white border border-slate-300 hover:border-slate-400 text-slate-800 rounded-md"
                    >
                      Inspect Ticket
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Contextual warning when SLA breach is active */}
      {subView === 'scorecard' && tickets.some((t) => t.status === 'SLA_BREACHED') && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-red-900">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-red-700 shrink-0" />
            <span>
              One or more Theme 6 tickets have breached statutory SLA and deducted Live Uptime points.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSubView('escalation')}
            className="px-3 py-1.5 font-semibold bg-red-700 hover:bg-red-800 text-white rounded-md"
          >
            Inspect 4-Tier Escalation &amp; Download PDF Dockets
          </button>
        </div>
      )}
    </div>
  );
}
