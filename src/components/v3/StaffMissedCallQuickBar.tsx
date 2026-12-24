import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  MessageSquare,
  PhoneCall,
  PhoneMissed,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';

type WorkforceCategory =
  | 'OHT_WATER'
  | 'SANITATION'
  | 'STREETLIGHT'
  | 'DRAINAGE_MAINT';

type DutyTaskStatus =
  | 'ASSIGNED'
  | 'TEMPORARILY_OK'
  | 'CITIZEN_CONTRADICTED'
  | 'OVERDUE_UNREPORTED'
  | 'TECHNICIAN_DISPATCHED'
  | 'RESOLVED_HARDWARE_FAULT'
  | 'FLAGGED_STAFF_ACCOUNTABILITY'
  | 'VERIFIED_OK';

interface RosterTaskItem {
  id: string;
  duty_date: string;
  worker_id: string;
  worker_name: string;
  phone: string;
  role_label: string;
  assignment_mode: 'FIXED_KEYED_ASSET' | 'ROTATING_WARD_BEAT';
  category: WorkforceCategory;
  assigned_ward: number;
  task_title: string;
  asset_code: string | null;
  deadline_window: string;
  duty_sms_ta: string;
  duty_sms_en: string;
  status: DutyTaskStatus;
  checked_in_at: string | null;
  contradicting_ticket_id: string | null;
}

interface RosterResponse {
  duty_date: string;
  tasks: RosterTaskItem[];
}

interface MissedCallResponse {
  ok: boolean;
  error?: string;
  worker?: {
    worker_name: string;
    role_label: string;
    phone: string;
    category: WorkforceCategory;
  };
  task?: RosterTaskItem;
  message_ta?: string;
  message_en?: string;
}

const CATEGORY_LABEL: Record<WorkforceCategory, string> = {
  OHT_WATER: 'OHT Water',
  SANITATION: 'Sanitation',
  STREETLIGHT: 'Streetlight',
  DRAINAGE_MAINT: 'Drainage',
};

function shortStatusLabel(status: DutyTaskStatus): string {
  switch (status) {
    case 'TEMPORARILY_OK':
      return 'Temporarily OK';
    case 'CITIZEN_CONTRADICTED':
      return 'Citizen Contradicted';
    case 'OVERDUE_UNREPORTED':
      return 'Overdue';
    case 'TECHNICIAN_DISPATCHED':
      return 'Tech Dispatched';
    case 'RESOLVED_HARDWARE_FAULT':
      return 'Hardware Fault';
    case 'FLAGGED_STAFF_ACCOUNTABILITY':
      return 'Staff Flag';
    case 'VERIFIED_OK':
      return 'Verified OK';
    default:
      return 'Assigned';
  }
}

export function StaffMissedCallQuickBar() {
  const [expanded, setExpanded] = useState(true);
  const [tasks, setTasks] = useState<RosterTaskItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [phoneInput, setPhoneInput] = useState('9444100104');
  const [ringing, setRinging] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<MissedCallResponse | null>(null);

  const loadRoster = useCallback(async () => {
    setLoading(true);
    try {
      const resp = await fetch('/api/v3/roster/today', { method: 'GET' });
      if (!resp.ok) return;
      const data = (await resp.json()) as RosterResponse;
      const list = Array.isArray(data.tasks) ? data.tasks : [];
      setTasks(list);
      setPhoneInput((prev) => {
        if (prev.trim()) return prev;
        const firstOverdue = list.find((t) => t.status === 'OVERDUE_UNREPORTED');
        return firstOverdue?.phone || list[0]?.phone || '';
      });
    } catch {
      // keep existing UI state quietly on transient network hiccup
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRoster();
    const handler = () => {
      void loadRoster();
    };
    window.addEventListener('gv:workforce-updated', handler);
    return () => window.removeEventListener('gv:workforce-updated', handler);
  }, [loadRoster]);

  const normalizedPhone = useMemo(() => {
    const digits = phoneInput.replace(/\D/g, '');
    if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
    return digits.slice(-10);
  }, [phoneInput]);

  const matchedTask = useMemo(
    () => tasks.find((t) => t.phone === normalizedPhone) || null,
    [tasks, normalizedPhone]
  );

  const handleSelectWorker = (phone: string) => {
    setPhoneInput(phone);
    setErrorMsg(null);
    setResult(null);
  };

  const handleMissedCall = async () => {
    setErrorMsg(null);
    setResult(null);
    if (normalizedPhone.length !== 10) {
      setErrorMsg('Enter a valid 10-digit field worker mobile number.');
      return;
    }

    setRinging(true);
    try {
      await new Promise((resolve) => setTimeout(resolve, 800));
      const resp = await fetch('/api/v3/roster/worker-missed-call', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: normalizedPhone }),
      });
      const data = (await resp.json()) as MissedCallResponse;
      if (!resp.ok || !data.ok) {
        setErrorMsg(data.error || 'Number not found in Panchayat Field Workforce registry.');
        return;
      }
      setResult(data);
      window.dispatchEvent(new CustomEvent('gv:workforce-updated'));
      await loadRoster();
    } catch {
      setErrorMsg('Unable to reach Panchayat missed-call server. Please retry.');
    } finally {
      setRinging(false);
    }
  };

  return (
    <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      {/* Compact Header Bar */}
      <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70 border-b border-slate-200">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-md bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
            <PhoneMissed className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="min-w-0">
            <h3 className="text-xs sm:text-sm font-semibold text-slate-900 truncate">
              Field Worker 1-Ring ₹0 Missed-Call Check-In (All Categories)
            </h3>
            <p className="text-[11px] text-slate-600 truncate">
              OHT Water · Sanitation · Streetlight · Drainage · 2G Basic Phone · Zero-Cost Caller-ID Lookup
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="hidden sm:inline-flex items-center px-2 py-0.5 text-[11px] font-medium font-mono-tabular text-slate-700 bg-white border border-slate-200 rounded">
            {tasks.length} Staff Active
          </span>
          <button
            type="button"
            onClick={() => void loadRoster()}
            disabled={loading}
            className="p-1.5 text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded transition-colors"
            title="Refresh workforce roster"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded transition-colors whitespace-nowrap"
          >
            {expanded ? 'Hide' : 'Open Check-In'}
            {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="p-4 space-y-3.5">
          {/* Controls Row: Dropdown + Direct 10-Digit Phone Input + Action Button */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-5">
              <label
                htmlFor="v3-worker-select"
                className="block text-[11px] font-semibold uppercase tracking-wide text-slate-600 mb-1"
              >
                Registered Field Worker (Somangalam GP)
              </label>
              <select
                id="v3-worker-select"
                value={matchedTask ? matchedTask.phone : ''}
                onChange={(e) => {
                  if (e.target.value) handleSelectWorker(e.target.value);
                }}
                className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-700"
              >
                <option value="">-- Custom / Manual 10-Digit Number --</option>
                {tasks.map((t) => (
                  <option key={t.id} value={t.phone}>
                    {t.worker_name} · {CATEGORY_LABEL[t.category]} · Ward {t.assigned_ward} (
                    {shortStatusLabel(t.status)})
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-4">
              <label
                htmlFor="v3-worker-phone"
                className="block text-[11px] font-semibold uppercase tracking-wide text-slate-600 mb-1"
              >
                Worker 2G Mobile Number (DB Lookup)
              </label>
              <input
                id="v3-worker-phone"
                type="tel"
                value={phoneInput}
                onChange={(e) => {
                  setPhoneInput(e.target.value);
                  setErrorMsg(null);
                  setResult(null);
                }}
                placeholder="e.g. 9444100104"
                maxLength={14}
                className="w-full h-9 px-3 text-xs font-mono-tabular bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-700"
              />
            </div>

            <div className="md:col-span-3">
              <button
                type="button"
                onClick={() => void handleMissedCall()}
                disabled={ringing}
                className="w-full h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 disabled:bg-emerald-600 text-white rounded-md transition-colors whitespace-nowrap"
              >
                <PhoneCall className="w-3.5 h-3.5 shrink-0" />
                {ringing ? '1 Ring → Auto-Disconnect (₹0)...' : 'Give 1-Ring ₹0 Missed Call'}
              </button>
            </div>
          </div>

          {/* Compact 1-Line Duty SMS Preview on Worker's 2G Phone */}
          {matchedTask ? (
            <div className="px-3 py-2.5 rounded-md bg-slate-50 border border-slate-200 flex flex-col gap-1">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
                  <MessageSquare className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                  Today&apos;s Duty SMS on Worker&apos;s 2G Phone
                </span>
                <span className="font-mono-tabular text-slate-600">
                  {CATEGORY_LABEL[matchedTask.category]} · Ward {matchedTask.assigned_ward} · Window{' '}
                  {matchedTask.deadline_window} ·{' '}
                  {matchedTask.assignment_mode === 'FIXED_KEYED_ASSET' ? 'Fixed Keyed' : 'Rotated Beat'}
                </span>
              </div>
              <p className="text-xs text-slate-900 font-medium leading-snug">
                {matchedTask.duty_sms_ta}
              </p>
              <p className="text-[11px] text-slate-600 leading-snug">
                {matchedTask.duty_sms_en}
              </p>
            </div>
          ) : (
            <div className="px-3 py-2 rounded-md bg-slate-50 border border-slate-200 text-xs text-slate-600">
              Enter any registered field worker&apos;s 10-digit number (or test an unregistered number to verify DB rejection).
            </div>
          )}

          {/* Error Banner */}
          {errorMsg && (
            <div className="px-3.5 py-2.5 rounded-md bg-red-50 border border-red-200 text-xs text-red-900 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Live Check-In Confirmation Banner */}
          {result?.ok && result.task && (
            <div
              className={`px-3.5 py-3 rounded-md border text-xs space-y-1.5 ${
                result.task.status === 'CITIZEN_CONTRADICTED'
                  ? 'bg-red-50 border-red-300 text-red-950'
                  : 'bg-emerald-50 border-emerald-300 text-emerald-950'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-semibold">
                  {result.task.status === 'CITIZEN_CONTRADICTED' ? (
                    <ShieldAlert className="w-4 h-4 text-red-700 shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  )}
                  <span>
                    {result.task.worker_name} ({result.task.role_label}) · Ward{' '}
                    {result.task.assigned_ward} · {CATEGORY_LABEL[result.task.category]}
                  </span>
                </div>

                <span
                  className={`inline-flex items-center px-2 py-0.5 text-[11px] font-bold rounded border ${
                    result.task.status === 'CITIZEN_CONTRADICTED'
                      ? 'bg-red-100 border-red-300 text-red-900'
                      : 'bg-amber-100 border-amber-300 text-amber-950'
                  }`}
                >
                  {result.task.status === 'CITIZEN_CONTRADICTED'
                    ? `CITIZEN CONTRADICTED (${result.task.contradicting_ticket_id || 'Ticket Linked'})`
                    : 'TEMPORARILY OK (PROVISIONAL)'}
                </span>
              </div>

              <div className="text-[11px] text-slate-800">
                <strong>Task Matched in SQLite:</strong> {result.task.task_title}{' '}
                <span className="font-mono-tabular text-slate-600">
                  ({result.task.asset_code || result.task.id})
                </span>
              </div>

              {result.message_ta && (
                <p className="text-xs font-medium leading-snug">{result.message_ta}</p>
              )}
              {result.message_en && (
                <p className="text-[11px] opacity-90 leading-snug">{result.message_en}</p>
              )}

              {result.task.status === 'TEMPORARILY_OK' && (
                <p className="text-[11px] font-medium text-amber-900 pt-0.5">
                  Provisional Safeguard: Any same-day citizen grievance logged for Ward{' '}
                  {result.task.assigned_ward} ({CATEGORY_LABEL[result.task.category]}) will automatically flip this check-in to Citizen Contradicted and trigger Field Technician inspection.
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
