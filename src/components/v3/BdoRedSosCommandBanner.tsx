import { useCallback, useEffect, useState } from 'react';
import {
  AlertOctagon,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  MapPin,
  Phone,
  PhoneCall,
  Radio,
  Scale,
  Send,
  ShieldAlert,
  ShieldCheck,
  Siren,
  Smartphone,
  Users,
  VolumeX,
  Zap,
} from 'lucide-react';
import {
  OFFICIAL_SOS_CATALOG,
  formatDurationMmSs,
  formatIstClock,
  getCallerChannelType,
  type CallerChannelType,
  type DispatchableSosType,
} from '../../utils/v3TamilVoiceNlu';

type SosType = DispatchableSosType | 'MEDICAL_FIRE_108_101';

type SosStatus =
  | 'ACTIVE_CRITICAL'
  | 'RESPONDER_DISPATCHED'
  | 'SAFE_RESOLVED';

interface ShgRapidResponder {
  id: string;
  panchayat_code: string;
  panchayat_name: string;
  ward_number: number;
  responder_name: string;
  shg_group_name: string;
  role_title: string;
  phone: string;
  active: number;
}

interface SosAlertRecord {
  id: string;
  sos_code: string;
  sos_type: SosType;
  trigger_mode: string;
  caller_phone: string;
  caller_name: string;
  caller_channel?: CallerChannelType | string | null;
  panchayat_code: string;
  panchayat_name: string;
  ward_number: number;
  cell_tower_id: string;
  geo_coords_label: string;
  bridged_helpline: string;
  shg_responder_name: string;
  shg_responder_group: string;
  shg_responder_phone: string;
  silent_mode: number;
  bypass_latency_ms: number;
  voice_transcript: string | null;
  status: SosStatus;
  nalsa_15100_referred: number;
  dispatched_at: string | null;
  resolved_by: string | null;
  resolution_notes: string | null;
  triggered_at_ist?: string | null;
  confirmed_at_ist?: string | null;
  target_action_sla_mins?: number | null;
  target_action_deadline_ist?: string | null;
  action_duration_secs?: number | null;
  created_at: string;
  resolved_at: string | null;
}

interface SosSummary {
  active_count: number;
  dispatched_count: number;
  resolved_count: number;
  silent_distress_count: number;
  women_safety_count: number;
  disaster_count: number;
  nalsa_referrals: number;
  avg_bypass_ms: number;
  misuse_deflected_count?: number;
}

interface SosAlertsApiResponse {
  summary: SosSummary;
  active_alerts: SosAlertRecord[];
  all_alerts: SosAlertRecord[];
  responders: ShgRapidResponder[];
}

interface BdoRedSosCommandBannerProps {
  mode?: 'bdo' | 'gp_compact';
}

function parseSqlUtcMs(ts: string | null | undefined): number {
  if (!ts) return Date.now();
  const clean = ts.trim();
  const isoLike = clean.includes('T')
    ? clean
    : `${clean.replace(' ', 'T')}${clean.endsWith('Z') ? '' : 'Z'}`;
  const parsed = Date.parse(isoLike);
  return Number.isFinite(parsed) ? parsed : Date.now();
}

function formatSqlTimestampToIst(ts: string | null | undefined): string {
  if (!ts) return 'Pending';
  return formatIstClock(new Date(parseSqlUtcMs(ts)));
}

function getSosTypeBadge(alert: SosAlertRecord): {
  label: string;
  className: string;
  slaMins: number;
} {
  if (alert.sos_type === 'SILENT_DISTRESS_99' || alert.silent_mode === 1) {
    return {
      label: '🔇 SILENT DISTRESS 9-9',
      className: 'bg-slate-950 text-red-200 border-red-400',
      slaMins: alert.target_action_sla_mins || 10,
    };
  }
  if (alert.sos_type === 'MEDICAL_FIRE_108_101') {
    return {
      label: 'MEDICAL / FIRE · 108/101',
      className: 'bg-orange-700 text-white border-orange-300',
      slaMins: alert.target_action_sla_mins || 8,
    };
  }
  const meta =
    OFFICIAL_SOS_CATALOG[alert.sos_type as DispatchableSosType] ||
    OFFICIAL_SOS_CATALOG.WOMEN_SAFETY_181_112;
  return {
    label: meta.shortBadge,
    className: meta.badgeClass,
    slaMins: alert.target_action_sla_mins || meta.slaMins,
  };
}

function resolveChannel(alert: SosAlertRecord): CallerChannelType {
  if (alert.caller_channel === 'PANCHAYAT_LANDLINE_PSTN') {
    return 'PANCHAYAT_LANDLINE_PSTN';
  }
  if (alert.caller_channel === 'MOBILE_2G_BUTTON_PHONE') {
    return 'MOBILE_2G_BUTTON_PHONE';
  }
  return getCallerChannelType(alert.caller_phone || '');
}

function renderChannelPill(alert: SosAlertRecord) {
  const isLandline = resolveChannel(alert) === 'PANCHAYAT_LANDLINE_PSTN';
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold rounded border ${
        isLandline
          ? 'bg-teal-50 text-teal-900 border-teal-300'
          : 'bg-blue-50 text-blue-900 border-blue-300'
      }`}
    >
      {isLandline ? (
        <>
          <Phone className="w-3 h-3 shrink-0" />
          ☎️ Panchayat Landline 044 · Fixed PSTN
        </>
      ) : (
        <>
          <Smartphone className="w-3 h-3 shrink-0" />
          📱 2G Mobile · Cell-Tower LAC
        </>
      )}
    </span>
  );
}

function isWomenOrSilentAlert(alert: SosAlertRecord): boolean {
  return (
    alert.sos_type === 'WOMEN_SAFETY_181_112' ||
    alert.sos_type === 'SILENT_DISTRESS_99' ||
    alert.silent_mode === 1
  );
}

export function BdoRedSosCommandBanner({
  mode = 'bdo',
}: BdoRedSosCommandBannerProps) {
  const [data, setData] = useState<SosAlertsApiResponse | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionErrors, setActionErrors] = useState<Record<string, string>>({});
  const [resolutionDrafts, setResolutionDrafts] = useState<Record<string, string>>({});
  const [nalsaDrafts, setNalsaDrafts] = useState<Record<string, boolean>>({});
  const [auditOpen, setAuditOpen] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const loadAlerts = useCallback(async () => {
    try {
      const resp = await fetch('/api/v3/sos/alerts', { method: 'GET' });
      if (!resp.ok) return;
      const json = (await resp.json()) as SosAlertsApiResponse;
      setData(json);
    } catch {
      // Keep previous state cleanly on transient network hiccup
    }
  }, []);

  useEffect(() => {
    void loadAlerts();
    const onSosUpdated = () => {
      void loadAlerts();
    };
    window.addEventListener('gv:sos-updated', onSosUpdated);

    const pollInterval = window.setInterval(() => {
      if (document.visibilityState !== 'hidden') {
        void loadAlerts();
      }
    }, 10000);

    return () => {
      window.removeEventListener('gv:sos-updated', onSosUpdated);
      window.clearInterval(pollInterval);
    };
  }, [loadAlerts]);

  const activeCount = data?.active_alerts?.length ?? 0;

  // Live 1-second SLA timer when any active SOS exists
  useEffect(() => {
    if (activeCount === 0) return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeCount]);

  const handleDispatch = async (alert: SosAlertRecord) => {
    setBusyId(alert.id);
    setActionErrors((prev) => {
      const next = { ...prev };
      delete next[alert.id];
      return next;
    });
    try {
      const resp = await fetch(`/api/v3/sos/alerts/${encodeURIComponent(alert.id)}/dispatch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dispatched_by:
            mode === 'gp_compact'
              ? 'Somangalam GP Secretary'
              : 'BDO Kundrathur Command Desk',
          responder_note:
            mode === 'gp_compact'
              ? `GP Secretary acknowledged local dispatch (${alert.shg_responder_name} · ${alert.shg_responder_group}).`
              : `BDO dispatched ${alert.shg_responder_name} (${alert.shg_responder_group}) & bridged rescue team.`,
        }),
      });
      const json = (await resp.json()) as {
        ok?: boolean;
        error?: string;
        summary?: SosSummary;
        active_alerts?: SosAlertRecord[];
        all_alerts?: SosAlertRecord[];
        responders?: ShgRapidResponder[];
      };
      if (!resp.ok || !json.ok) {
        setActionErrors((prev) => ({
          ...prev,
          [alert.id]: json.error || 'Failed to mark responder & rescue team dispatched.',
        }));
        return;
      }
      if (json.summary && json.active_alerts && json.all_alerts && json.responders) {
        setData({
          summary: json.summary,
          active_alerts: json.active_alerts,
          all_alerts: json.all_alerts,
          responders: json.responders,
        });
      } else {
        await loadAlerts();
      }
      window.dispatchEvent(new CustomEvent('gv:sos-updated'));
    } catch {
      setActionErrors((prev) => ({
        ...prev,
        [alert.id]: 'Unable to reach SOS dispatch server. Please retry.',
      }));
    } finally {
      setBusyId(null);
    }
  };

  const handleResolve = async (alert: SosAlertRecord) => {
    const notes = (resolutionDrafts[alert.id] || '').trim();
    if (!notes) {
      setActionErrors((prev) => ({
        ...prev,
        [alert.id]:
          'Mandatory action log required: an active SOS cannot be dismissed without official resolution notes.',
      }));
      return;
    }

    setBusyId(alert.id);
    setActionErrors((prev) => {
      const next = { ...prev };
      delete next[alert.id];
      return next;
    });
    try {
      const resp = await fetch(`/api/v3/sos/alerts/${encodeURIComponent(alert.id)}/resolve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resolution_notes: notes,
          nalsa_15100_referred: isWomenOrSilentAlert(alert)
            ? Boolean(nalsaDrafts[alert.id])
            : false,
          resolved_by: 'BDO Kundrathur Command Desk',
        }),
      });
      const json = (await resp.json()) as {
        ok?: boolean;
        error?: string;
        summary?: SosSummary;
        active_alerts?: SosAlertRecord[];
        all_alerts?: SosAlertRecord[];
        responders?: ShgRapidResponder[];
      };
      if (!resp.ok || !json.ok) {
        setActionErrors((prev) => ({
          ...prev,
          [alert.id]: json.error || 'Failed to close SOS alert.',
        }));
        return;
      }

      setResolutionDrafts((prev) => {
        const next = { ...prev };
        delete next[alert.id];
        return next;
      });
      setNalsaDrafts((prev) => {
        const next = { ...prev };
        delete next[alert.id];
        return next;
      });

      if (json.summary && json.active_alerts && json.all_alerts && json.responders) {
        setData({
          summary: json.summary,
          active_alerts: json.active_alerts,
          all_alerts: json.all_alerts,
          responders: json.responders,
        });
      } else {
        await loadAlerts();
      }
      window.dispatchEvent(new CustomEvent('gv:sos-updated'));
    } catch {
      setActionErrors((prev) => ({
        ...prev,
        [alert.id]: 'Unable to reach SOS resolution server. Please retry.',
      }));
    } finally {
      setBusyId(null);
    }
  };

  if (!data) return null;

  const activeAlerts = data.active_alerts || [];
  const resolvedAlerts = (data.all_alerts || []).filter(
    (a) => a.status === 'SAFE_RESOLVED'
  );
  const responders = data.responders || [];
  const avgSec = (Number(data.summary?.avg_bypass_ms || 1380) / 1000).toFixed(2);
  const misuseDeflectedCount = Number(data.summary?.misuse_deflected_count ?? 0);

  // ALL CLEAR ARMED STRIP (when active_alerts.length === 0)
  if (activeAlerts.length === 0) {
    return (
      <section
        aria-label="SOS Lifeline Armed Status"
        className="bg-emerald-950 text-emerald-50 border border-emerald-700 rounded-lg overflow-hidden"
      >
        <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <ShieldCheck className="w-4 h-4 text-emerald-300 shrink-0" />
            <span className="font-semibold">
              SOS Lifeline Armed · 0 Active Emergencies · Avg Bypass {avgSec}s (&lt; 1.5s) · 8 TN
              Helplines Ready (Mobile &amp; 044 Landline)
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-900 border border-emerald-500/60 text-emerald-100 text-[11px] font-mono-tabular font-bold">
              🛡️ SOS Misuse Deflected: {misuseDeflectedCount}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setAuditOpen((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold bg-emerald-900 hover:bg-emerald-800 border border-emerald-600/70 text-emerald-50 rounded transition-colors whitespace-nowrap cursor-pointer"
          >
            {auditOpen ? 'Hide' : 'View SOS Audit Log & SHG Rapid Responders'}
            {auditOpen ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>
        </div>

        {auditOpen && (
          <div className="bg-white text-slate-900 border-t border-emerald-800 p-4 space-y-4">
            {/* Resolved SOS Audit Log */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-bold text-slate-900 inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                  Completed SOS Audit Trail ({resolvedAlerts.length})
                </h4>
                <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono-tabular text-slate-500">
                  <span>Misuse Deflected: {misuseDeflectedCount}</span>
                  <span>NALSA 15100 Referrals: {data.summary.nalsa_referrals}</span>
                </div>
              </div>

              {resolvedAlerts.length === 0 ? (
                <p className="text-xs text-slate-500">No resolved SOS records logged yet.</p>
              ) : (
                <div className="space-y-2">
                  {resolvedAlerts.map((a) => {
                    const typeBadge = getSosTypeBadge(a);
                    const durationSecs =
                      typeof a.action_duration_secs === 'number' && a.action_duration_secs >= 0
                        ? a.action_duration_secs
                        : a.resolved_at
                          ? Math.max(
                              1,
                              Math.floor(
                                (parseSqlUtcMs(a.resolved_at) - parseSqlUtcMs(a.created_at)) / 1000
                              )
                            )
                          : null;
                    return (
                      <div
                        key={a.id}
                        className="p-3 rounded-md bg-slate-50 border border-slate-200 text-xs space-y-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono-tabular font-bold text-slate-900">
                              {a.sos_code}
                            </span>
                            <span
                              className={`px-2 py-0.5 text-[10px] font-bold rounded border ${typeBadge.className}`}
                            >
                              {typeBadge.label}
                            </span>
                            {renderChannelPill(a)}
                            <span className="px-2 py-0.5 text-[10px] font-semibold rounded bg-emerald-100 text-emerald-900 border border-emerald-200">
                              SAFE RESOLVED
                            </span>
                            {durationSecs !== null && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-mono-tabular font-bold rounded bg-slate-900 text-emerald-200">
                                <Clock className="w-3 h-3" />
                                Action Completed In: {formatDurationMmSs(durationSecs)}
                              </span>
                            )}
                            {a.nalsa_15100_referred === 1 && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold rounded bg-blue-100 text-blue-900 border border-blue-300">
                                <Scale className="w-3 h-3" />
                                NALSA 15100 / DLSA Referred
                              </span>
                            )}
                          </div>
                          <span className="font-mono-tabular text-[11px] text-slate-500">
                            Ward {a.ward_number} · Triggered{' '}
                            {a.triggered_at_ist || formatSqlTimestampToIst(a.created_at)} ·{' '}
                            {(a.bypass_latency_ms / 1000).toFixed(2)}s bypass
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-700">
                          <strong>Bridged:</strong> {a.bridged_helpline} ·{' '}
                          <strong>Local Responder:</strong> {a.shg_responder_name} (
                          {a.shg_responder_group})
                        </div>
                        {a.resolution_notes && (
                          <div className="text-[11px] text-emerald-950 bg-emerald-50 border border-emerald-200 rounded px-2.5 py-1.5">
                            <strong>Logged Action ({a.resolved_by || 'Official'}):</strong>{' '}
                            {a.resolution_notes}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 6-Ward Mahalir Thittam SHG Rapid Responders Table */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold text-slate-900 inline-flex items-center gap-1.5">
                <Users className="w-4 h-4 text-blue-700" />
                Somangalam 6-Ward Mahalir Thittam SHG Rapid Responders ({responders.length})
              </h4>
              <div className="overflow-x-auto border border-slate-200 rounded-md">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-2 px-3 font-semibold">Ward</th>
                      <th className="py-2 px-3 font-semibold">Responder Name</th>
                      <th className="py-2 px-3 font-semibold">SHG Federation Group</th>
                      <th className="py-2 px-3 font-semibold">Role</th>
                      <th className="py-2 px-3 font-semibold text-right">Rapid Line</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {responders.map((r) => (
                      <tr key={r.id}>
                        <td className="py-1.5 px-3 font-mono-tabular font-semibold text-slate-900">
                          Ward {r.ward_number}
                        </td>
                        <td className="py-1.5 px-3 font-semibold text-slate-800">
                          {r.responder_name}
                        </td>
                        <td className="py-1.5 px-3 text-slate-700">{r.shg_group_name}</td>
                        <td className="py-1.5 px-3 text-[11px] text-slate-600">{r.role_title}</td>
                        <td className="py-1.5 px-3 text-right font-mono-tabular text-slate-700">
                          {r.phone}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </section>
    );
  }

  // UN-SUPPRESSIBLE RED COMMAND BANNER (when active_alerts.length > 0) — ZERO CLOSE / DISMISS BUTTON
  return (
    <section
      role="alert"
      aria-live="assertive"
      aria-label="Un-suppressible Live Emergency SOS Command Banner"
      className="bg-red-700 text-white border-2 border-red-900 rounded-lg overflow-hidden shadow-md"
    >
      {/* Top Crimson Alert Header (strictly NO close X or dismiss button) */}
      <div className="px-4 py-3 bg-red-900 border-b border-red-800 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <Siren className="w-5 h-5 text-red-200 animate-pulse shrink-0" />
          <span className="text-xs sm:text-sm font-extrabold tracking-wide uppercase">
            UN-SUPPRESSIBLE LIVE SOS ALERT · CANNOT BE DISMISSED WITHOUT LOGGED ACTION
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono-tabular">
          <span className="px-2 py-0.5 rounded bg-red-600 border border-red-300/60 font-bold text-white">
            {activeAlerts.length} Active SOS
          </span>
          <span className="px-2 py-0.5 rounded bg-red-950/80 border border-red-500/50 text-red-100">
            Avg Bypass {avgSec}s
          </span>
          <span className="px-2 py-0.5 rounded bg-red-950/80 border border-amber-400/50 text-amber-200">
            🛡️ Misuse Deflected: {misuseDeflectedCount}
          </span>
        </div>
      </div>

      {/* Active SOS Cards */}
      <div className="p-3.5 space-y-3 bg-red-800/95">
        {activeAlerts.map((alert) => {
          const typeBadge = getSosTypeBadge(alert);
          const isDispatched = alert.status === 'RESPONDER_DISPATCHED';
          const isWomen = isWomenOrSilentAlert(alert);
          const isBusy = busyId === alert.id;
          const err = actionErrors[alert.id];

          const createdMs = parseSqlUtcMs(alert.created_at);
          const elapsedSecs = Math.max(0, Math.floor((nowMs - createdMs) / 1000));
          const slaMins = typeBadge.slaMins;
          const slaBreached = elapsedSecs > slaMins * 60;
          const triggeredIst = alert.triggered_at_ist || formatSqlTimestampToIst(alert.created_at);
          const dispatchedIst = alert.dispatched_at
            ? formatSqlTimestampToIst(alert.dispatched_at)
            : 'Pending';
          const deadlineIst =
            alert.target_action_deadline_ist ||
            formatIstClock(new Date(createdMs + slaMins * 60 * 1000));
          const isLandline = resolveChannel(alert) === 'PANCHAYAT_LANDLINE_PSTN';

          if (mode === 'gp_compact') {
            return (
              <div
                key={alert.id}
                className="bg-white text-slate-900 border-2 border-red-300 rounded-md p-3 space-y-2 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono-tabular font-extrabold text-red-800">
                        {alert.sos_code}
                      </span>
                      <span
                        className={`px-2 py-0.5 text-[10px] font-bold rounded border ${typeBadge.className}`}
                      >
                        {typeBadge.label}
                      </span>
                      {renderChannelPill(alert)}
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-mono-tabular font-bold rounded bg-red-100 text-red-900 border border-red-200">
                        <Zap className="w-3 h-3" />
                        {(alert.bypass_latency_ms / 1000).toFixed(2)}s
                      </span>
                      <span className="font-semibold text-slate-800">
                        Ward {alert.ward_number} · {alert.panchayat_name}
                      </span>
                    </div>

                    <div className="text-[11px] text-slate-700 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                      <span className="inline-flex items-center gap-1">
                        <PhoneCall className="w-3 h-3 text-red-700" />
                        <strong>Bridged:</strong> {alert.bridged_helpline}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3 h-3 text-blue-700" />
                        <strong>Responder:</strong> {alert.shg_responder_name} (
                        {alert.shg_responder_group} · {alert.shg_responder_phone})
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono-tabular text-slate-600">
                        <Radio className="w-3 h-3" />
                        {alert.cell_tower_id}
                      </span>
                    </div>
                  </div>

                  <div className="shrink-0">
                    {isDispatched ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-amber-100 text-amber-950 border border-amber-300 font-bold text-xs">
                        <CheckCircle2 className="w-3.5 h-3.5 text-amber-700" />
                        Dispatch Acknowledged · Awaiting BDO Closure
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleDispatch(alert)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-red-700 hover:bg-red-800 disabled:opacity-50 text-white font-bold text-xs transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        {isBusy ? 'Acknowledging...' : 'Acknowledge Local Dispatch'}
                      </button>
                    )}
                  </div>
                </div>

                {/* Time of Action & Live SLA Strip */}
                <div
                  className={`rounded border px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-tabular ${
                    slaBreached
                      ? 'bg-red-700 border-red-900 text-white animate-pulse'
                      : 'bg-amber-50 border-amber-300 text-amber-950'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                    <span className="inline-flex items-center gap-1 font-bold">
                      <Clock className="w-3 h-3" />
                      Triggered: {triggeredIst}
                    </span>
                    <span>Dispatched: {dispatchedIst}</span>
                    <span>
                      Target Action By: <strong>{deadlineIst}</strong> ({slaMins}m SLA)
                    </span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded font-extrabold ${
                      slaBreached ? 'bg-white text-red-800' : 'bg-red-700 text-white'
                    }`}
                  >
                    {slaBreached
                      ? '⚠️ SLA BREACH — ESCALATE TO COLLECTOR / SP'
                      : `⏱ Elapsed: ${formatDurationMmSs(elapsedSecs)}`}
                  </span>
                </div>

                {alert.voice_transcript && (
                  <div className="text-[11px] text-red-950 bg-red-50 border border-red-200 rounded px-2 py-1">
                    &ldquo;{alert.voice_transcript}&rdquo;
                  </div>
                )}

                {err && <div className="text-[11px] font-semibold text-red-700">{err}</div>}
              </div>
            );
          }

          // FULL BDO COMMAND CARD
          return (
            <div
              key={alert.id}
              className="bg-white text-slate-900 border-2 border-red-300 rounded-md p-4 space-y-3 text-xs shadow-xs"
            >
              {/* Row 1: Badges + Channel Pill + Bypass + Status */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-red-100">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono-tabular text-sm font-extrabold text-red-800">
                    {alert.sos_code}
                  </span>
                  <span
                    className={`px-2 py-0.5 text-[10px] font-bold rounded border ${typeBadge.className}`}
                  >
                    {typeBadge.label}
                  </span>
                  {renderChannelPill(alert)}
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-mono-tabular font-bold rounded bg-red-50 text-red-800 border border-red-200">
                    <Zap className="w-3 h-3" />
                    {(alert.bypass_latency_ms / 1000).toFixed(2)}s (&lt; 2s Bypass)
                  </span>
                  {alert.silent_mode === 1 && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold rounded bg-slate-900 text-red-200">
                      <VolumeX className="w-3 h-3" />
                      Zero Speaker Audio
                    </span>
                  )}
                </div>

                <span
                  className={`px-2.5 py-0.5 text-[11px] font-extrabold rounded border uppercase ${
                    isDispatched
                      ? 'bg-amber-100 text-amber-950 border-amber-300'
                      : 'bg-red-100 text-red-900 border-red-300'
                  }`}
                >
                  {isDispatched ? 'RESPONDER DISPATCHED' : 'ACTIVE CRITICAL'}
                </span>
              </div>

              {/* Mandatory Time of Action & Live Ticking SLA Strip */}
              <div
                className={`rounded-md border px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-tabular ${
                  slaBreached
                    ? 'bg-red-700 border-red-900 text-white animate-pulse'
                    : 'bg-amber-50 border-amber-300 text-amber-950'
                }`}
              >
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span className="inline-flex items-center gap-1 font-extrabold">
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    TIME OF ACTION:
                  </span>
                  <span>
                    <strong>Triggered:</strong> {triggeredIst}
                  </span>
                  <span>
                    <strong>Dispatched:</strong> {dispatchedIst}
                  </span>
                  <span>
                    <strong>Target Action By:</strong> {deadlineIst} ({slaMins}m SLA)
                  </span>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded font-extrabold ${
                    slaBreached ? 'bg-white text-red-800' : 'bg-red-700 text-white'
                  }`}
                >
                  {slaBreached
                    ? '⚠️ SLA BREACH — ESCALATE TO COLLECTOR / SP'
                    : `⏱ Elapsed: ${formatDurationMmSs(elapsedSecs)}`}
                </span>
              </div>

              {/* Row 2: Key Telemetry Grid */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                <div className="p-2.5 rounded bg-slate-50 border border-slate-200">
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    {isLandline
                      ? 'Fixed PSTN Landline & Ward Location'
                      : 'Cell-Tower LAC & Ward Location'}
                  </div>
                  <div className="font-semibold text-slate-900 mt-0.5 inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-red-700 shrink-0" />
                    {alert.geo_coords_label}
                  </div>
                  <div className="text-[11px] font-mono-tabular text-slate-600 mt-0.5">
                    {alert.cell_tower_id} · Caller: {alert.caller_name} ({alert.caller_phone})
                  </div>
                </div>

                <div className="p-2.5 rounded bg-red-50/70 border border-red-200">
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-red-700">
                    Bridged External Helpline
                  </div>
                  <div className="font-bold text-red-950 mt-0.5 inline-flex items-center gap-1">
                    <PhoneCall className="w-3.5 h-3.5 text-red-700 shrink-0" />
                    {alert.bridged_helpline}
                  </div>
                  <div className="text-[11px] text-red-800 mt-0.5">
                    Trigger: <span className="font-mono-tabular">{alert.trigger_mode}</span>
                  </div>
                </div>

                <div className="p-2.5 rounded bg-blue-50/70 border border-blue-200">
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-blue-800">
                    Local Rapid Responder
                  </div>
                  <div className="font-bold text-slate-900 mt-0.5 inline-flex items-center gap-1">
                    <Users className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                    {alert.shg_responder_name} ({alert.shg_responder_group})
                  </div>
                  <div className="text-[11px] font-mono-tabular text-blue-900 mt-0.5">
                    Ward {alert.ward_number} Rapid Line: {alert.shg_responder_phone}
                  </div>
                </div>
              </div>

              {alert.voice_transcript && (
                <div className="px-3 py-2 rounded bg-red-50 border border-red-200 text-red-950">
                  <span className="font-bold">Distress Signal / Transcript:</span>{' '}
                  {alert.voice_transcript}
                </div>
              )}

              {/* Row 3: BDO Dispatch + Mandatory Resolution Box */}
              <div className="pt-2 border-t border-slate-200 space-y-2.5">
                {alert.status === 'ACTIVE_CRITICAL' && (
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">
                    <span className="text-[11px] font-medium text-amber-950 inline-flex items-center gap-1.5">
                      <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0" />
                      Step 1: Confirm rapid dispatch of {alert.shg_responder_name} &amp;{' '}
                      {alert.bridged_helpline} team.
                    </span>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleDispatch(alert)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-amber-700 hover:bg-amber-800 disabled:opacity-50 text-white font-bold text-xs transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      {isBusy ? 'Dispatching...' : 'Dispatch Responder & Rescue Team'}
                    </button>
                  </div>
                )}

                <div className="bg-slate-50 border border-slate-200 rounded-md p-3 space-y-2">
                  <label
                    htmlFor={`sos-resolve-note-${alert.id}`}
                    className="block text-[11px] font-bold text-slate-800"
                  >
                    Mandatory Official Action Log (Required to Close Un-suppressible SOS)
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      id={`sos-resolve-note-${alert.id}`}
                      type="text"
                      value={resolutionDrafts[alert.id] || ''}
                      onChange={(e) => {
                        setResolutionDrafts((prev) => ({
                          ...prev,
                          [alert.id]: e.target.value,
                        }));
                        if (actionErrors[alert.id]) {
                          setActionErrors((prev) => {
                            const next = { ...prev };
                            delete next[alert.id];
                            return next;
                          });
                        }
                      }}
                      placeholder="Log field verification, 108/101/1912/112 arrival time, & citizen safety confirmation..."
                      maxLength={450}
                      className="flex-1 h-9 px-3 text-xs bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:border-emerald-700"
                    />
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleResolve(alert)}
                      className="h-9 px-3.5 rounded-md bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      {isBusy ? 'Closing...' : 'Confirm Safe & Close SOS'}
                    </button>
                  </div>

                  {isWomen && (
                    <label className="inline-flex items-center gap-2 text-[11px] font-medium text-blue-950 bg-blue-50 border border-blue-200 rounded px-2.5 py-1.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={Boolean(nalsaDrafts[alert.id])}
                        onChange={(e) =>
                          setNalsaDrafts((prev) => ({
                            ...prev,
                            [alert.id]: e.target.checked,
                          }))
                        }
                        className="rounded border-blue-400 text-blue-700 focus:ring-blue-600"
                      />
                      <Scale className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                      <span>
                        Citizen Consented to NALSA 15100 / DLSA Free Legal Aid Referral
                      </span>
                    </label>
                  )}

                  {err && (
                    <div className="flex items-start gap-1.5 text-[11px] font-semibold text-red-700 bg-red-50 border border-red-200 rounded px-2.5 py-1.5">
                      <AlertOctagon className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>{err}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
