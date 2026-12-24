import { useCallback, useEffect, useState } from 'react';
import { ModuleACitizenPhone } from './components/ModuleACitizenPhone';
import { ModuleBTriangulation } from './components/ModuleBTriangulation';
import { ModuleCActionPortal } from './components/ModuleCActionPortal';
import { ModuleDScorecard } from './components/ModuleDScorecard';
import { DEMO_SCENARIOS, TopBar } from './components/TopBar';
import type {
  BootstrapPayload,
  BroadcastRecord,
  DemoScenarioPreset,
  GramaVaniRole,
  ModuleTab,
  ResolvedLocation,
  SmsMessage,
  Ticket,
} from './types/gramavani';
import { apiFetch, clearRoleSessionCache, ensureRoleSessionToken } from './utils/api';
import { playSmsNotificationTone, speakVoiceResponse } from './utils/audioEngine';
import { LanguageProvider, useAppLanguage } from './utils/i18n';
import { V3ThemeProvider } from './context/V3ThemeContext';

function AppShell() {
  const { t } = useAppLanguage();
  const [data, setData] = useState<BootstrapPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ModuleTab>('telephony');
  const [activeRole, setActiveRole] = useState<GramaVaniRole>('CITIZEN');
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [activeScenarioId, setActiveScenarioId] = useState<DemoScenarioPreset['id'] | null>(null);
  const [resetting, setResetting] = useState(false);
  const [dialOverride, setDialOverride] = useState<string | null>(null);
  const [liveSmsMessages, setLiveSmsMessages] = useState<SmsMessage[]>([]);
  const [resolvedLocation, setResolvedLocation] = useState<ResolvedLocation | null>(null);

  const pushSms = useCallback((sms: SmsMessage) => {
    setLiveSmsMessages((prev) => [sms, ...prev].slice(0, 25));
  }, []);

  const loadBootstrap = useCallback(async () => {
    const res = await apiFetch<BootstrapPayload>('/api/bootstrap', {
      method: 'GET',
      role: activeRole,
    });
    if (!res.ok || !res.data) {
      setError(res.error || 'Unable to reach GramaVani API');
      setLoading(false);
      return;
    }

    const json = res.data;
    setData(json);
    setSelectedTicketId((prev) => prev || json.tickets[0]?.ticket_id || null);
    setError(null);
    setLoading(false);

    // Initialize default cell-tower location resolution once if not yet resolved
    setResolvedLocation((prev) => {
      if (prev) return prev;
      const gp = json.control_directory[0];
      if (!gp) return null;
      return {
        caller_lat: json.panchayat.center_lat,
        caller_lng: json.panchayat.center_lng,
        location_mode: 'CELL_TOWER_EST',
        nearest_gp: gp,
        distance_to_gp_km: 0.42,
        distance_to_block_km: 7.45,
        within_local_belt: true,
        routing_summary: `Cell-Tower snapped to ${gp.gp_name} (${gp.block_name} Block)`,
      };
    });
  }, [activeRole]);

  useEffect(() => {
    ensureRoleSessionToken(activeRole);
  }, [activeRole]);

  useEffect(() => {
    loadBootstrap();
  }, [loadBootstrap]);

  const handleChangeRole = useCallback((nextRole: GramaVaniRole) => {
    setActiveRole(nextRole);
    ensureRoleSessionToken(nextRole);
  }, []);

  const handleResetDemo = async () => {
    setResetting(true);
    try {
      await apiFetch('/api/demo/reset', { method: 'POST', role: activeRole });
      clearRoleSessionCache();
      await ensureRoleSessionToken(activeRole);
      setActiveScenarioId(null);
      setSelectedTicketId(null);
      setLiveSmsMessages([]);
      setDialOverride(null);
      await loadBootstrap();
    } finally {
      setResetting(false);
    }
  };

  const handleLaunchScenario = (scenarioId: DemoScenarioPreset['id']) => {
    setActiveScenarioId(scenarioId);
    if (scenarioId === 'case3') {
      setSelectedTicketId('GV-2026-0289');
      setActiveTab('portal');
    } else {
      setActiveTab('telephony');
    }
  };

  const handleTicketCreated = async (ticket: Ticket) => {
    setSelectedTicketId(ticket.ticket_id);
    await loadBootstrap();
  };

  const handlePhotoAuditComplete = async (ticketId: string, photoDataUrl?: string) => {
    await apiFetch(`/api/tickets/${encodeURIComponent(ticketId)}/photo-audit`, {
      method: 'POST',
      role: activeRole,
      body: { photo_data_url: photoDataUrl, brp_verified: true },
    });
    await loadBootstrap();
  };

  const handleMarkResolved = async (ticketId: string) => {
    const res = await apiFetch<{ ticket: Ticket; outbound_call_queued?: boolean }>(
      `/api/tickets/${encodeURIComponent(ticketId)}/mark-resolved`,
      {
        method: 'POST',
        role: activeRole,
      }
    );
    if (!res.ok) {
      return { ok: false, error: res.error || 'Could not mark ticket resolved.' };
    }
    await loadBootstrap();
    // Auto-trigger speaking Outbound Citizen Verification Call on Module A (Zero Silent Flows)
    setSelectedTicketId(ticketId);
    setDialOverride('OUTBOUND_VERIFY');
    setActiveTab('telephony');
    return { ok: true };
  };

  const handleCitizenVerified = async (ticketId: string, confirmed: boolean) => {
    await apiFetch(`/api/tickets/${encodeURIComponent(ticketId)}/citizen-verify`, {
      method: 'POST',
      role: activeRole,
      body: { confirmed },
    });
    await loadBootstrap();
    setSelectedTicketId(ticketId);
  };

  const handleWarrantyReopen = async (ticketId: string) => {
    const res = await apiFetch<{ ticket: Ticket }>(
      `/api/tickets/${encodeURIComponent(ticketId)}/warranty-reopen`,
      {
        method: 'POST',
        role: activeRole,
      }
    );
    if (!res.ok || !res.data) {
      return { ok: false, error: res.error || 'Could not reopen ticket under 14-day warranty.' };
    }
    const reopened = res.data.ticket;
    speakVoiceResponse(
      `14-day warranty invoked for ticket ${reopened.ticket_id}. Your grievance has been immediately reopened and escalated to the Block Development Officer.`,
      'en-IN'
    );
    pushSms({
      sms_id: `SMS-WAR-${Date.now()}`,
      to: reopened.pcn,
      sender: '1600-GRAMAVANI',
      body: `14-Day Warranty Reopen Confirmed: Ticket ${reopened.ticket_id} (${reopened.pai_indicator_code}) reopened & escalated to ${reopened.nearest_block_name}.`,
      timestamp: new Date().toISOString(),
      type: 'TICKET_CONFIRMATION',
    });
    playSmsNotificationTone();
    await loadBootstrap();
    return { ok: true };
  };

  const handleSimulateSlaBreach = async (ticketId: string) => {
    const res = await apiFetch(`/api/tickets/${encodeURIComponent(ticketId)}/simulate-sla-breach`, {
      method: 'POST',
      role: activeRole,
    });
    if (!res.ok) {
      return { ok: false, error: res.error || 'Could not simulate SLA breach.' };
    }
    setSelectedTicketId(ticketId);
    await loadBootstrap();
    return { ok: true };
  };

  const handleConsentEscalation = async (ticketId: string, tier: 3 | 4) => {
    const res = await apiFetch(`/api/tickets/${encodeURIComponent(ticketId)}/consent-escalation`, {
      method: 'POST',
      role: activeRole,
      body: { tier },
    });
    if (!res.ok) {
      return { ok: false, error: res.error || 'Could not record escalation consent.' };
    }
    await loadBootstrap();
    return { ok: true };
  };

  const handleSendBroadcast = async (payload: {
    topic: BroadcastRecord['topic'];
    title: string;
    message_ta: string;
    message_en: string;
    target_wards: string;
    channel: BroadcastRecord['channel'];
  }) => {
    const res = await apiFetch<{ broadcast: BroadcastRecord }>('/api/broadcasts', {
      method: 'POST',
      role: activeRole,
      body: payload,
    });
    if (!res.ok || !res.data) {
      return { ok: false, error: res.error || 'Could not dispatch broadcast.' };
    }
    const bc = res.data.broadcast;
    pushSms({
      sms_id: `SMS-BC-${bc.broadcast_id}`,
      to: bc.target_wards,
      sender: bc.cli_series,
      body: `[${bc.a2p_purpose_tag}] ${bc.title}\n${bc.message_en}\n(${bc.reached_households} HH reached · ${bc.dnd_excluded_households} DND excluded)`,
      timestamp: bc.sent_at,
      type: 'BROADCAST',
    });
    playSmsNotificationTone();
    await loadBootstrap();
    return { ok: true };
  };

  const handleToggleCitizenDnd = async (pcn: string, nextOptOut: boolean) => {
    await apiFetch(`/api/citizens/${encodeURIComponent(pcn)}/dnd`, {
      method: 'POST',
      role: activeRole,
      body: { dnd_opt_out: nextOptOut },
    });
    await loadBootstrap();
  };

  const handleDialNalsaHelpline = (ticketId: string) => {
    setSelectedTicketId(ticketId);
    setDialOverride('15100');
    setActiveTab('telephony');
  };

  const activeScenario = DEMO_SCENARIOS.find((s) => s.id === activeScenarioId) || null;
  const pendingVerificationTickets =
    data?.tickets.filter((t) => t.status === 'PENDING_CITIZEN_VERIFICATION') || [];
  const dialTicketContext =
    data?.tickets.find((t) => t.ticket_id === selectedTicketId) ||
    pendingVerificationTickets[0] ||
    null;

  return (
    <div className="relative min-h-screen flex flex-col">
      {/* Living Tamil Nadu Civic Atmospheric Canvas: Aurora Mesh + Topographic Contours + Ambient Spotlight */}
      <div className="gv-atmospheric-canvas" aria-hidden="true">
        <div className="gv-aurora-mesh" />
        <div className="gv-topographic-grid" />
        <svg
          className="gv-topo-contours"
          viewBox="0 0 1440 900"
          preserveAspectRatio="xMidYMid slice"
          fill="none"
        >
          <g stroke="currentColor" strokeWidth="1.15" strokeLinecap="round">
            <path d="M-80 180 C 160 110, 340 245, 580 190 C 820 135, 1020 40, 1280 130 C 1410 175, 1500 140, 1560 120" />
            <path d="M-80 235 C 190 165, 360 305, 610 242 C 855 180, 1045 92, 1305 185 C 1425 228, 1510 195, 1560 178" />
            <path d="M-80 295 C 210 225, 390 365, 640 298 C 890 232, 1075 152, 1330 244 C 1440 285, 1515 256, 1560 240" />
            <path d="M-60 470 C 140 390, 310 495, 520 455 C 760 410, 960 325, 1210 400 C 1365 446, 1465 415, 1550 385" />
            <path d="M-60 532 C 165 452, 330 562, 548 518 C 788 470, 990 390, 1235 462 C 1385 508, 1480 475, 1550 448" />
            <path d="M-60 598 C 190 520, 355 628, 578 582 C 818 532, 1018 456, 1260 526 C 1402 568, 1492 540, 1550 516" />
            <path d="M-70 760 C 170 690, 385 790, 650 745 C 900 702, 1110 620, 1365 695 C 1455 722, 1515 705, 1560 688" />
            <path d="M-70 822 C 195 752, 412 852, 675 805 C 925 760, 1135 685, 1390 756 C 1475 780, 1525 764, 1560 750" />
            {/* Closed village watershed & tank elevation rings */}
            <ellipse cx="265" cy="215" rx="145" ry="62" transform="rotate(-11 265 215)" strokeDasharray="4 6" />
            <ellipse cx="265" cy="215" rx="92" ry="38" transform="rotate(-11 265 215)" />
            <ellipse cx="1140" cy="315" rx="175" ry="74" transform="rotate(8 1140 315)" strokeDasharray="5 7" />
            <ellipse cx="1140" cy="315" rx="112" ry="46" transform="rotate(8 1140 315)" />
            <ellipse cx="760" cy="685" rx="195" ry="78" transform="rotate(-6 760 685)" strokeDasharray="4 6" />
            <ellipse cx="760" cy="685" rx="126" ry="48" transform="rotate(-6 760 685)" />
          </g>
        </svg>
        <div className="gv-ambient-spotlight" />
        <div className="gv-ambient-orb gv-ambient-orb-1" />
        <div className="gv-ambient-orb gv-ambient-orb-2" />
        <div className="gv-ambient-orb gv-ambient-orb-3" />
      </div>

      <div className="relative z-10 min-h-screen flex flex-col gv-theme-scope text-slate-900 dark:text-slate-100">
        <TopBar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          activeRole={activeRole}
          onChangeRole={handleChangeRole}
          demoCredentials={data?.demo_credentials || []}
          onResetDemo={handleResetDemo}
          resetting={resetting}
          onLaunchScenario={handleLaunchScenario}
          activeScenarioId={activeScenarioId}
          pendingVerificationCount={pendingVerificationTickets.length}
          panchayatSummary={
            data
              ? `${data.panchayat.district} District · ${data.panchayat.block} Block · ${data.panchayat.gram_panchayat}`
              : 'Kancheepuram District · Kunnathur Block · Somangalam GP'
          }
        />

        <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6">
          {loading ? (
            <div className="gv-liquid-card rounded-xl p-12 text-center text-sm text-slate-600 dark:text-slate-300">
              Loading Somangalam Gram Panchayat civic database...
            </div>
          ) : error || !data ? (
            <div className="gv-liquid-card border-red-300 dark:border-red-500/40 rounded-xl p-8 text-center space-y-3">
              <p className="text-sm font-medium text-red-700 dark:text-red-400">
                {error || 'Unable to load workspace.'}
              </p>
              <button
                type="button"
                onClick={loadBootstrap}
                className="px-4 py-2 text-xs font-semibold bg-slate-900 dark:bg-emerald-600 text-white rounded-lg hover:opacity-90 transition-opacity"
              >
                Retry Connection
              </button>
            </div>
          ) : (
            <div key={activeTab} className="gv-fade-slide-up">
            {activeTab === 'telephony' && (
              <ModuleACitizenPhone
                citizens={data.citizens}
                demoCredentials={data.demo_credentials}
                callLogs={data.call_logs}
                tickets={data.tickets}
                pendingVerificationTickets={pendingVerificationTickets}
                activeRole={activeRole}
                onSwitchRole={handleChangeRole}
                activeScenario={activeScenario}
                dialNumberOverride={dialOverride}
                dialTicketContext={dialTicketContext}
                onClearDialOverride={() => setDialOverride(null)}
                liveSmsMessages={liveSmsMessages}
                onPushSms={pushSms}
                onClearSms={() => setLiveSmsMessages([])}
                resolvedLocation={resolvedLocation}
                onLocationResolved={setResolvedLocation}
                onTicketCreated={handleTicketCreated}
                onNavigateToTriangulation={(ticketId) => {
                  setSelectedTicketId(ticketId);
                  setActiveTab('triangulation');
                }}
                onCitizenRegistered={loadBootstrap}
                onCitizenVerified={handleCitizenVerified}
                onCallLogged={loadBootstrap}
              />
            )}

            {activeTab === 'triangulation' && (
              <ModuleBTriangulation
                centerLat={data.panchayat.center_lat}
                centerLng={data.panchayat.center_lng}
                assets={data.gis_assets}
                sarZones={data.sar_flood_zones}
                utilityLogs={data.utility_logs}
                tickets={data.tickets}
                selectedTicketId={selectedTicketId}
                onSelectTicket={setSelectedTicketId}
                onPhotoAuditComplete={handlePhotoAuditComplete}
                onNavigateToPortal={() => setActiveTab('portal')}
                onNavigateToPhoneForCorroboration={() => setActiveTab('telephony')}
              />
            )}

            {activeTab === 'portal' && (
              <ModuleCActionPortal
                tickets={data.tickets}
                selectedTicketId={selectedTicketId}
                activeRole={activeRole}
                resolvedLocation={resolvedLocation}
                onSwitchRole={handleChangeRole}
                onSelectTicket={setSelectedTicketId}
                onMarkResolved={handleMarkResolved}
                onWarrantyReopen={handleWarrantyReopen}
                onSimulateSlaBreach={handleSimulateSlaBreach}
                onNavigateToTriangulation={(ticketId) => {
                  setSelectedTicketId(ticketId);
                  setActiveTab('triangulation');
                }}
                onNavigateToPhoneVerification={(ticketId) => {
                  setSelectedTicketId(ticketId);
                  setDialOverride('OUTBOUND_VERIFY');
                  setActiveTab('telephony');
                }}
                onNavigateToEscalation={(ticketId) => {
                  setSelectedTicketId(ticketId);
                  setActiveTab('scorecard');
                }}
              />
            )}

            {activeTab === 'scorecard' && (
              <ModuleDScorecard
                panchayatName={data.panchayat.gram_panchayat}
                panchayatLgdCode={data.panchayat.lgd_code}
                blockName={data.panchayat.block}
                districtName={data.panchayat.district}
                indicators={data.pai_indicators}
                tickets={data.tickets}
                citizens={data.citizens}
                broadcasts={data.broadcasts}
                activeRole={activeRole}
                onSwitchRole={handleChangeRole}
                selectedTicketId={selectedTicketId}
                onSelectTicket={setSelectedTicketId}
                onSimulateSlaBreach={handleSimulateSlaBreach}
                onConsentEscalation={handleConsentEscalation}
                onSendBroadcast={handleSendBroadcast}
                onToggleCitizenDnd={handleToggleCitizenDnd}
                onDialNalsaHelpline={handleDialNalsaHelpline}
              />
            )}
            </div>
          )}
        </main>

        <footer className="gv-topbar-glass border-t border-slate-200/70 dark:border-slate-700/50 border-b-0 mt-8">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-600 dark:text-slate-400">
            <span>
              {t(
                'GramaVani (Oor-Kural) v3.0R · Open-Source Civic Accountability Platform · All-42 GP PAI 2.0 LSDG Theme 6 & Comfortability Analytics',
                'கிராமவாணி (ஊர்-குரல்) v3.0R · திறந்தவெளி குடிமை பொறுப்புணர்வு தளம் · 42 ஊராட்சிகள் PAI 2.0 & வசதி பகுப்பாய்வு'
              )}
            </span>
            <span>
              {t(
                'DPDP Act 2023 & TRAI 2026 Compliant · Zero Raw Aadhaar Storage · Salted scrypt Auth',
                'DPDP சட்டம் 2023 & TRAI 2026 இணக்கம் · ஆதார் சேமிப்பு இல்லை · பாதுகாப்பான scrypt அங்கீகாரம்'
              )}
            </span>
          </div>
        </footer>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <V3ThemeProvider>
      <LanguageProvider>
        <AppShell />
      </LanguageProvider>
    </V3ThemeProvider>
  );
}
