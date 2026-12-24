import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  KeyRound,
  MessageSquare,
  PhoneMissed,
  RefreshCw,
  Repeat,
  ShieldAlert,
  UserCheck,
  Wrench,
} from 'lucide-react';

type WorkforceCategory =
  | 'OHT_WATER'
  | 'SANITATION'
  | 'STREETLIGHT'
  | 'DRAINAGE_MAINT';

type AssignmentMode = 'FIXED_KEYED_ASSET' | 'ROTATING_WARD_BEAT';

type DutyTaskStatus =
  | 'ASSIGNED'
  | 'TEMPORARILY_OK'
  | 'CITIZEN_CONTRADICTED'
  | 'OVERDUE_UNREPORTED'
  | 'TECHNICIAN_DISPATCHED'
  | 'RESOLVED_HARDWARE_FAULT'
  | 'FLAGGED_STAFF_ACCOUNTABILITY'
  | 'VERIFIED_OK';

interface RosterSummary {
  total_tasks: number;
  temporarily_ok: number;
  verified_ok: number;
  citizen_contradicted: number;
  overdue_unreported: number;
  technician_dispatched: number;
  hardware_faults: number;
  staff_flags: number;
}

interface RosterTask {
  id: string;
  duty_date: string;
  worker_id: string;
  worker_name: string;
  phone: string;
  role_label: string;
  panchayat_code: string;
  panchayat_name: string;
  assignment_mode: AssignmentMode;
  home_ward: number;
  category: WorkforceCategory;
  assigned_ward: number;
  task_title: string;
  asset_code: string | null;
  deadline_window: string;
  duty_sms_ta: string;
  duty_sms_en: string;
  status: DutyTaskStatus;
  checked_in_at: string | null;
  check_in_channel: string | null;
  contradicting_ticket_id: string | null;
  contradiction_summary: string | null;
  technician_name: string | null;
  technician_dispatched_at: string | null;
  inspection_outcome: 'ASSET_HARDWARE_FAULT' | 'STAFF_NO_SHOW_OR_FALSE_CLAIM' | null;
  inspection_notes: string | null;
}

interface RosterPayload {
  duty_date: string;
  summary: RosterSummary;
  tasks: RosterTask[];
}

const CATEGORY_FILTERS: { id: 'ALL' | WorkforceCategory; label: string }[] = [
  { id: 'ALL', label: 'All' },
  { id: 'OHT_WATER', label: 'OHT Water' },
  { id: 'SANITATION', label: 'Sanitation' },
  { id: 'STREETLIGHT', label: 'Streetlight' },
  { id: 'DRAINAGE_MAINT', label: 'Drainage' },
];

const CATEGORY_LABEL: Record<WorkforceCategory, string> = {
  OHT_WATER: 'OHT Water',
  SANITATION: 'Sanitation',
  STREETLIGHT: 'Streetlight',
  DRAINAGE_MAINT: 'Drainage',
};

function formatIstClock(iso: string | null): string {
  if (!iso) return '—';
  const match = iso.match(/T(\d{2}:\d{2})/);
  return match ? `${match[1]} IST` : iso.slice(11, 16);
}

function getStatusBadge(status: DutyTaskStatus): { label: string; className: string } {
  switch (status) {
    case 'TEMPORARILY_OK':
      return {
        label: 'TEMPORARILY OK (Provisional)',
        className: 'bg-amber-50 text-emerald-900 border-amber-300',
      };
    case 'CITIZEN_CONTRADICTED':
      return {
        label: 'CITIZEN CONTRADICTED 🚨',
        className: 'bg-red-50 text-red-900 border-red-300',
      };
    case 'OVERDUE_UNREPORTED':
      return {
        label: 'OVERDUE ⚠️',
        className: 'bg-amber-50 text-amber-900 border-amber-300',
      };
    case 'TECHNICIAN_DISPATCHED':
      return {
        label: 'TECH DISPATCHED 🔧',
        className: 'bg-blue-50 text-blue-900 border-blue-300',
      };
    case 'RESOLVED_HARDWARE_FAULT':
      return {
        label: 'HARDWARE FAULT',
        className: 'bg-slate-100 text-slate-900 border-slate-300',
      };
    case 'FLAGGED_STAFF_ACCOUNTABILITY':
      return {
        label: 'STAFF FLAG',
        className: 'bg-red-100 text-red-950 border-red-300',
      };
    case 'VERIFIED_OK':
      return {
        label: 'VERIFIED OK ✓',
        className: 'bg-emerald-50 text-emerald-900 border-emerald-300',
      };
    default:
      return {
        label: 'ASSIGNED',
        className: 'bg-slate-50 text-slate-700 border-slate-200',
      };
  }
}

export function WorkforceDutyRosterPanel() {
  const [roster, setRoster] = useState<RosterPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | WorkforceCategory>('ALL');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [toast, setToast] = useState<{ tone: 'info' | 'success' | 'error'; text: string } | null>(
    null
  );

  const loadRoster = useCallback(async (showSyncToast = false) => {
    setLoading(true);
    try {
      const resp = await fetch('/api/v3/roster/today', { method: 'GET' });
      if (!resp.ok) {
        throw new Error('Failed to load today’s workforce roster.');
      }
      const data = (await resp.json()) as RosterPayload;
      setRoster(data);
      if (showSyncToast) {
        setToast({
          tone: 'info',
          text: `Cross-checked same-day citizen tickets · ${data.summary.citizen_contradicted} contradicted · ${data.summary.overdue_unreported} overdue.`,
        });
      }
    } catch (err) {
      setToast({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Unable to fetch workforce roster.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRoster(false);
    const onExternalUpdate = () => {
      void loadRoster(false);
    };
    window.addEventListener('gv:workforce-updated', onExternalUpdate);
    return () => window.removeEventListener('gv:workforce-updated', onExternalUpdate);
  }, [loadRoster]);

  const notifySync = () => {
    window.dispatchEvent(new CustomEvent('gv:workforce-updated'));
  };

  const handleRotateDaily = async () => {
    setBusyKey('rotate');
    setToast(null);
    try {
      const resp = await fetch('/api/v3/roster/rotate-daily', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        sms_dispatched_count?: number;
        roster?: RosterPayload;
        error?: string;
      };
      if (!resp.ok || !data.ok || !data.roster) {
        throw new Error(data.error || 'Failed to rotate daily beats.');
      }
      setRoster(data.roster);
      notifySync();
      setToast({
        tone: 'success',
        text: `Fixed Keyed OHT preserved · Rotating beats shuffled · ${data.sms_dispatched_count ?? 8} Tamil Duty SMS alerts queued`,
      });
    } catch (err) {
      setToast({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Rotation failed.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleWorkerCheckIn = async (task: RosterTask) => {
    setBusyKey(`checkin:${task.id}`);
    setToast(null);
    try {
      const resp = await fetch('/api/v3/roster/worker-missed-call', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: task.phone }),
      });
      const data = (await resp.json()) as { ok?: boolean; message_en?: string; error?: string };
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || 'Failed to log ₹0 missed-call check-in.');
      }
      notifySync();
      await loadRoster(false);
      setToast({
        tone: 'success',
        text: data.message_en || `${task.worker_name} checked in via ₹0 missed call.`,
      });
    } catch (err) {
      setToast({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Check-in failed.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleSimulateEvent = async (
    task: RosterTask,
    mode: 'OVERDUE' | 'CONTRADICT' | 'END_OF_DAY_VERIFY'
  ) => {
    setBusyKey(`sim:${task.id}:${mode}`);
    setToast(null);
    try {
      const resp = await fetch(
        `/api/v3/roster/tasks/${encodeURIComponent(task.id)}/simulate-event`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mode }),
        }
      );
      const data = (await resp.json()) as { ok?: boolean; error?: string };
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || 'Unable to update duty task status.');
      }
      notifySync();
      await loadRoster(false);
      if (mode === 'CONTRADICT') {
        setToast({
          tone: 'error',
          text: `Citizen contradiction simulated for ${task.worker_name} (Ward ${task.assigned_ward}). Dispatch Field Technician to verify.`,
        });
      } else if (mode === 'OVERDUE') {
        setToast({
          tone: 'info',
          text: `${task.worker_name} (Ward ${task.assigned_ward}) marked Overdue / Unreported.`,
        });
      } else {
        setToast({
          tone: 'success',
          text: `${task.worker_name} (Ward ${task.assigned_ward}) upgraded to End-of-Day Verified OK.`,
        });
      }
    } catch (err) {
      setToast({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Action failed.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleDispatchTechnician = async (task: RosterTask) => {
    setBusyKey(`dispatch:${task.id}`);
    setToast(null);
    try {
      const resp = await fetch(
        `/api/v3/roster/tasks/${encodeURIComponent(task.id)}/dispatch-technician`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ technician_name: 'K. Palanisamy (Block Field Technician)' }),
        }
      );
      const data = (await resp.json()) as { ok?: boolean; error?: string };
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || 'Failed to dispatch Field Technician.');
      }
      notifySync();
      await loadRoster(false);
      setToast({
        tone: 'info',
        text: `Field Technician dispatched to Ward ${task.assigned_ward} (${task.worker_name}) for independent physical verification.`,
      });
    } catch (err) {
      setToast({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Dispatch failed.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleInspectionOutcome = async (
    task: RosterTask,
    outcome: 'ASSET_HARDWARE_FAULT' | 'STAFF_NO_SHOW_OR_FALSE_CLAIM'
  ) => {
    setBusyKey(`inspect:${task.id}:${outcome}`);
    setToast(null);
    try {
      const resp = await fetch(
        `/api/v3/roster/tasks/${encodeURIComponent(task.id)}/inspection-result`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ outcome }),
        }
      );
      const data = (await resp.json()) as { ok?: boolean; error?: string };
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || 'Failed to record technician inspection outcome.');
      }
      notifySync();
      await loadRoster(false);
      setToast({
        tone: outcome === 'ASSET_HARDWARE_FAULT' ? 'info' : 'error',
        text:
          outcome === 'ASSET_HARDWARE_FAULT'
            ? `Ward ${task.assigned_ward}: Confirmed Hardware / Asset Fault. Worker ${task.worker_name} cleared; repair work order logged.`
            : `Ward ${task.assigned_ward}: Flagged Staff No-Show / False Check-In for ${task.worker_name}. Logged for GP Secretary & BDO review.`,
      });
    } catch (err) {
      setToast({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Inspection update failed.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const allTasks = roster?.tasks || [];

  const filteredTasks = useMemo(() => {
    if (categoryFilter === 'ALL') return allTasks;
    return allTasks.filter((t) => t.category === categoryFilter);
  }, [allTasks, categoryFilter]);

  const attentionTasks = useMemo(
    () =>
      allTasks.filter(
        (t) =>
          t.status === 'CITIZEN_CONTRADICTED' ||
          t.status === 'OVERDUE_UNREPORTED' ||
          t.status === 'TECHNICIAN_DISPATCHED'
      ),
    [allTasks]
  );

  const summary = roster?.summary || {
    total_tasks: 0,
    temporarily_ok: 0,
    verified_ok: 0,
    citizen_contradicted: 0,
    overdue_unreported: 0,
    technician_dispatched: 0,
    hardware_faults: 0,
    staff_flags: 0,
  };

  return (
    <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      {/* Header Row */}
      <div className="px-5 py-4 flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 bg-slate-50/70">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-bold text-slate-900">
              Smart Daily Workforce Roster, Provisional Check-Ins &amp; Technician Inspection (v3.0A)
            </h2>
            <span className="px-2 py-0.5 text-[11px] font-semibold font-mono-tabular bg-white border border-slate-200 text-slate-700 rounded">
              {roster?.duty_date || 'Today (IST)'}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Somangalam GP (Wards 1–6) · Fixed Keyed OHT Operators + Rotating Ward Beats · 1-Line Tamil Duty SMS · ₹0 Missed-Call Check-In · Auto Citizen-Contradiction Audit
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadRoster(true)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 rounded-md transition-colors whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Sync Citizen Contradictions
          </button>
          <button
            type="button"
            onClick={() => void handleRotateDaily()}
            disabled={busyKey === 'rotate'}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-blue-700 hover:bg-blue-800 disabled:bg-blue-500 text-white rounded-md transition-colors whitespace-nowrap"
          >
            <Repeat className="w-3.5 h-3.5" />
            {busyKey === 'rotate'
              ? 'Rotating Beats & Queuing SMS...'
              : "Assign / Rotate Today's Beats + Send Duty SMS"}
          </button>
        </div>
      </div>

      {/* Inline Toast Feedback */}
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

      {/* Top KPI Strip (4 Flat Divided Cells) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 border-b border-slate-200">
        <div className="p-4">
          <div className="text-xs font-medium text-slate-600">Temporarily OK (Provisional)</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono-tabular text-emerald-700">
              {summary.temporarily_ok}
            </span>
            <span className="text-[11px] font-medium text-slate-500 font-mono-tabular">
              + {summary.verified_ok} Verified EOD
            </span>
          </div>
          <div className="mt-1 text-[11px] text-amber-800">
            Flips to Contradicted if citizen reports failure
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs font-medium text-slate-600">Citizen Contradicted 🚨</div>
          <div className="mt-1 text-2xl font-bold font-mono-tabular text-red-700">
            {summary.citizen_contradicted}
          </div>
          <div className="mt-1 text-[11px] text-slate-600">
            Same-day ticket disputes worker ₹0 check-in
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs font-medium text-slate-600">Overdue / Unreported ⚠️</div>
          <div className="mt-1 text-2xl font-bold font-mono-tabular text-amber-700">
            {summary.overdue_unreported}
          </div>
          <div className="mt-1 text-[11px] text-slate-600">
            No ₹0 missed-call received within beat window
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs font-medium text-slate-600">Technician Checks</div>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-xs">
            <span className="font-semibold text-slate-800">
              <strong className="text-xl font-bold font-mono-tabular text-slate-900">
                {summary.hardware_faults}
              </strong>{' '}
              Hardware Faults
            </span>
            <span className="text-slate-300">|</span>
            <span className="font-semibold text-red-800">
              <strong className="text-xl font-bold font-mono-tabular text-red-700">
                {summary.staff_flags}
              </strong>{' '}
              Staff Flags
            </span>
          </div>
          <div className="mt-1 text-[11px] text-blue-700 font-mono-tabular">
            {summary.technician_dispatched} active field inspection(s) in progress
          </div>
        </div>
      </div>

      {/* Priority Attention Banner (Contradicted, Overdue & Active Technician Inspections) */}
      {attentionTasks.length > 0 && (
        <div className="p-4 bg-slate-50/50 border-b border-slate-200 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-800">
              <ShieldAlert className="w-4 h-4 text-red-700" />
              Priority Field Verification Queue ({attentionTasks.length})
            </div>
            <span className="text-[11px] text-slate-600">
              Separates true asset hardware failures from staff no-shows / false check-ins
            </span>
          </div>

          <div className="space-y-2">
            {attentionTasks.map((task) => {
              const isContradicted = task.status === 'CITIZEN_CONTRADICTED';
              const isDispatched = task.status === 'TECHNICIAN_DISPATCHED';
              const rowStyle = isContradicted
                ? 'bg-red-50 border-red-300 text-red-950'
                : isDispatched
                  ? 'bg-blue-50 border-blue-300 text-blue-950'
                  : 'bg-amber-50 border-amber-300 text-amber-950';

              return (
                <div
                  key={task.id}
                  className={`px-3.5 py-3 rounded-md border flex flex-wrap items-center justify-between gap-3 ${rowStyle}`}
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                      {isContradicted ? (
                        <AlertTriangle className="w-4 h-4 text-red-700 shrink-0" />
                      ) : isDispatched ? (
                        <Wrench className="w-4 h-4 text-blue-700 shrink-0" />
                      ) : (
                        <Clock className="w-4 h-4 text-amber-700 shrink-0" />
                      )}
                      <span>
                        {isContradicted
                          ? 'CITIZEN CONTRADICTED'
                          : isDispatched
                            ? 'TECHNICIAN INSPECTING'
                            : 'OVERDUE / UNREPORTED'}
                      </span>
                      <span>·</span>
                      <span>
                        Ward {task.assigned_ward} · {CATEGORY_LABEL[task.category]}
                      </span>
                      <span>·</span>
                      <span>
                        {task.worker_name} ({task.role_label})
                      </span>
                    </div>

                    <div className="text-[11px] opacity-90">
                      {isContradicted ? (
                        <>
                          Linked Ticket:{' '}
                          <strong className="font-mono-tabular">
                            {task.contradicting_ticket_id || 'LIVE-TICKET'}
                          </strong>{' '}
                          — {task.contradiction_summary || 'Same-day citizen grievance contradicts worker check-in.'}
                        </>
                      ) : isDispatched ? (
                        <>
                          Assigned to <strong>{task.technician_name || 'Block Field Technician'}</strong>{' '}
                          at <span className="font-mono-tabular">{formatIstClock(task.technician_dispatched_at)}</span>{' '}
                          · Record physical site inspection verdict:
                        </>
                      ) : (
                        <>
                          Missed beat window{' '}
                          <strong className="font-mono-tabular">{task.deadline_window}</strong> without ₹0 check-in ({task.task_title}).
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {isDispatched ? (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleInspectionOutcome(task, 'ASSET_HARDWARE_FAULT')}
                          disabled={busyKey !== null}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-md transition-colors whitespace-nowrap"
                        >
                          <Wrench className="w-3.5 h-3.5" />
                          Confirm Asset / Hardware Fault
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void handleInspectionOutcome(task, 'STAFF_NO_SHOW_OR_FALSE_CLAIM')
                          }
                          disabled={busyKey !== null}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-red-700 hover:bg-red-800 text-white rounded-md transition-colors whitespace-nowrap"
                        >
                          <ShieldAlert className="w-3.5 h-3.5" />
                          Flag Worker No-Show / False Check-In
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleDispatchTechnician(task)}
                        disabled={busyKey !== null}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-md transition-colors whitespace-nowrap"
                      >
                        <Wrench className="w-3.5 h-3.5" />
                        Dispatch Field Technician Check
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Category Filter Toolbar */}
      <div className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-md">
          {CATEGORY_FILTERS.map((cat) => {
            const count =
              cat.id === 'ALL'
                ? allTasks.length
                : allTasks.filter((t) => t.category === cat.id).length;
            const active = categoryFilter === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryFilter(cat.id)}
                className={`px-3 py-1 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cat.label}{' '}
                <span className="font-mono-tabular text-[11px] opacity-75">({count})</span>
              </button>
            );
          })}
        </div>

        <div className="text-[11px] text-slate-600">
          Showing <strong className="font-mono-tabular text-slate-900">{filteredTasks.length}</strong>{' '}
          of <strong className="font-mono-tabular text-slate-900">{allTasks.length}</strong> daily duty beats
        </div>
      </div>

      {/* Daily Roster Data Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
              <th className="py-2.5 px-4">Worker &amp; Phone</th>
              <th className="py-2.5 px-4">Category &amp; Mode</th>
              <th className="py-2.5 px-4">Assigned Ward, Task &amp; 1-Line Duty SMS</th>
              <th className="py-2.5 px-4">Window</th>
              <th className="py-2.5 px-4">Status</th>
              <th className="py-2.5 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-xs">
            {loading && allTasks.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-slate-500">
                  Loading today&apos;s Somangalam GP workforce duty roster...
                </td>
              </tr>
            ) : filteredTasks.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-slate-500">
                  No field duty tasks found in this category.
                </td>
              </tr>
            ) : (
              filteredTasks.map((task) => {
                const badge = getStatusBadge(task.status);
                const isFixed = task.assignment_mode === 'FIXED_KEYED_ASSET';

                return (
                  <tr key={task.id} className="hover:bg-slate-50/70 align-top">
                    {/* Worker & Phone */}
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-semibold text-slate-900">{task.worker_name}</div>
                      <div className="text-[11px] text-slate-600">{task.role_label}</div>
                      <div className="mt-0.5 text-[11px] font-mono-tabular text-slate-500">
                        +91 {task.phone}
                      </div>
                    </td>

                    {/* Category & Assignment Mode */}
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-semibold text-slate-800">
                        {CATEGORY_LABEL[task.category]}
                      </div>
                      <div
                        className={`mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold rounded border ${
                          isFixed
                            ? 'bg-slate-100 border-slate-300 text-slate-800'
                            : 'bg-blue-50 border-blue-200 text-blue-800'
                        }`}
                      >
                        {isFixed ? (
                          <>
                            <KeyRound className="w-3 h-3" /> Fixed Keyed
                          </>
                        ) : (
                          <>
                            <Repeat className="w-3 h-3" /> Rotated Beat
                          </>
                        )}
                      </div>
                    </td>

                    {/* Assigned Ward, Task & 1-Line Duty SMS */}
                    <td className="py-3 px-4 min-w-[270px] max-w-[380px]">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-1.5 py-0.5 text-[11px] font-bold font-mono-tabular bg-slate-900 text-white rounded">
                          Ward {task.assigned_ward}
                        </span>
                        <span className="font-semibold text-slate-900">{task.task_title}</span>
                      </div>
                      {task.asset_code && (
                        <div className="mt-0.5 text-[11px] font-mono-tabular text-slate-500">
                          Asset: {task.asset_code}
                        </div>
                      )}
                      <div className="mt-1.5 flex items-start gap-1.5 text-[11px] text-slate-700 bg-slate-50 border border-slate-200 rounded px-2 py-1">
                        <MessageSquare className="w-3 h-3 text-blue-700 shrink-0 mt-0.5" />
                        <span className="leading-snug" title={task.duty_sms_en}>
                          {task.duty_sms_ta}
                        </span>
                      </div>
                    </td>

                    {/* Window & Check-in Time */}
                    <td className="py-3 px-4 whitespace-nowrap font-mono-tabular">
                      <div className="font-semibold text-slate-900">{task.deadline_window}</div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        {task.checked_in_at
                          ? `₹0 Call: ${formatIstClock(task.checked_in_at)}`
                          : 'No check-in yet'}
                      </div>
                    </td>

                    {/* Status & Notes */}
                    <td className="py-3 px-4 min-w-[190px]">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 text-[11px] font-bold rounded border whitespace-nowrap ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                      {task.contradicting_ticket_id && (
                        <div className="mt-1 text-[11px] text-red-800 font-mono-tabular">
                          Ticket: {task.contradicting_ticket_id}
                        </div>
                      )}
                      {task.inspection_notes && (
                        <p className="mt-1 text-[11px] text-slate-600 leading-snug">
                          {task.inspection_notes}
                        </p>
                      )}
                    </td>

                    {/* Compact Action Buttons */}
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex flex-wrap justify-end gap-1.5 max-w-[240px]">
                        <button
                          type="button"
                          onClick={() => void handleWorkerCheckIn(task)}
                          disabled={busyKey !== null}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 rounded transition-colors"
                          title="Simulate worker 1-ring ₹0 missed-call check-in"
                        >
                          <PhoneMissed className="w-3 h-3" />
                          Log ₹0 Check-In
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleSimulateEvent(task, 'CONTRADICT')}
                          disabled={busyKey !== null}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-red-50 hover:bg-red-100 text-red-900 border border-red-200 rounded transition-colors"
                          title="Simulate a same-day citizen grievance contradicting this beat"
                        >
                          <AlertTriangle className="w-3 h-3" />
                          Test Contradiction
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleSimulateEvent(task, 'OVERDUE')}
                          disabled={busyKey !== null}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 rounded transition-colors"
                          title="Mark beat overdue / unreported"
                        >
                          <Clock className="w-3 h-3" />
                          Mark Overdue
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleSimulateEvent(task, 'END_OF_DAY_VERIFY')}
                          disabled={busyKey !== null}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 rounded transition-colors"
                          title="Confirm end-of-day verification with zero citizen contradictions"
                        >
                          <UserCheck className="w-3 h-3" />
                          EOD Verify
                        </button>

                        {(task.status === 'CITIZEN_CONTRADICTED' ||
                          task.status === 'OVERDUE_UNREPORTED') && (
                          <button
                            type="button"
                            onClick={() => void handleDispatchTechnician(task)}
                            disabled={busyKey !== null}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded transition-colors"
                          >
                            <Wrench className="w-3 h-3" />
                            Dispatch Tech
                          </button>
                        )}

                        {task.status === 'TEMPORARILY_OK' && (
                          <span className="sr-only">Provisional check-in logged</span>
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

      {/* Footer Verification Safeguard Note */}
      <div className="px-5 py-2.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
          Zero-app 2G workflow: Workers receive 1-line Tamil Duty SMS and confirm with a ₹0 1-ring missed call; citizen voice tickets automatically audit every provisional claim.
        </span>
        <span className="font-mono-tabular text-slate-500">v3.0A Sidecar · Live SQLite Sync</span>
      </div>
    </section>
  );
}
