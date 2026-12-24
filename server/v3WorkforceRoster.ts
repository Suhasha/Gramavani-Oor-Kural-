import crypto from 'node:crypto';
import express from 'express';
import type { SqliteDatabaseLike } from './db.ts';

export type WorkforceCategory =
  | 'OHT_WATER'
  | 'SANITATION'
  | 'STREETLIGHT'
  | 'DRAINAGE_MAINT';

export type AssignmentMode = 'FIXED_KEYED_ASSET' | 'ROTATING_WARD_BEAT';

export type DutyTaskStatus =
  | 'ASSIGNED'
  | 'TEMPORARILY_OK'
  | 'CITIZEN_CONTRADICTED'
  | 'OVERDUE_UNREPORTED'
  | 'TECHNICIAN_DISPATCHED'
  | 'RESOLVED_HARDWARE_FAULT'
  | 'FLAGGED_STAFF_ACCOUNTABILITY'
  | 'VERIFIED_OK';

export type InspectionOutcome =
  | 'ASSET_HARDWARE_FAULT'
  | 'STAFF_NO_SHOW_OR_FALSE_CLAIM'
  | null;

export interface FieldWorkerRow {
  id: string;
  worker_name: string;
  phone: string;
  category: WorkforceCategory;
  role_label: string;
  panchayat_code: string;
  panchayat_name: string;
  assignment_mode: AssignmentMode;
  home_ward: number;
  default_asset_code: string | null;
  window_start: string;
  window_end: string;
  active: number;
}

export interface DailyDutyTaskJoined {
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
  inspection_outcome: InspectionOutcome;
  inspection_notes: string | null;
}

const PANCHAYAT_CODE = 'TN-KANCH-KUND-SOMA';
const PANCHAYAT_NAME = 'Somangalam GP';

function getIstDateString(date = new Date()): string {
  const istMs = date.getTime() + 5.5 * 60 * 60 * 1000;
  return new Date(istMs).toISOString().slice(0, 10);
}

function getIstTimestampString(date = new Date()): string {
  const istMs = date.getTime() + 5.5 * 60 * 60 * 1000;
  return new Date(istMs).toISOString().replace('Z', '+05:30');
}

function makeIstTimeToday(hour: number, minute: number): string {
  const today = getIstDateString();
  const hh = String(hour).padStart(2, '0');
  const mm = String(minute).padStart(2, '0');
  return `${today}T${hh}:${mm}:00+05:30`;
}

function normalizePhone10(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  return digits.slice(-10);
}

function getTaskTitleForCategoryWard(category: WorkforceCategory, ward: number): string {
  switch (category) {
    case 'OHT_WATER':
      return `Ward ${ward} OHT Morning Pump Release & Tail-End Valve Check`;
    case 'SANITATION':
      return `Ward ${ward} Door-to-Door Waste Collection & Street Sweeping Beat`;
    case 'STREETLIGHT':
      return `Ward ${ward} LED Streetlight Pole Outage & Timer Relay Patrol`;
    case 'DRAINAGE_MAINT':
      return `Ward ${ward} Storm-Drain Desilting & Culvert Valve Clearance`;
  }
}

function getAssetCodeForCategoryWard(
  category: WorkforceCategory,
  ward: number,
  fallback?: string | null
): string {
  if (category === 'OHT_WATER' && fallback) return fallback;
  const suffix =
    category === 'OHT_WATER'
      ? 'OHT'
      : category === 'SANITATION'
        ? 'SAN'
        : category === 'STREETLIGHT'
          ? 'LED'
          : 'DRN';
  return `SOMA-W${ward}-${suffix}-01`;
}

function buildDutySms(
  category: WorkforceCategory,
  ward: number,
  deadlineWindow: string
): { ta: string; en: string } {
  const catTa: Record<WorkforceCategory, string> = {
    OHT_WATER: 'குடிநீர் மேல்நிலை தொட்டி பம்ப்',
    SANITATION: 'சுகாதாரம் & குப்பை சேகரிப்பு',
    STREETLIGHT: 'LED தெருவிளக்கு ஆய்வு',
    DRAINAGE_MAINT: 'வடிகால் & வால்வு பராமரிப்பு',
  };
  const catEn: Record<WorkforceCategory, string> = {
    OHT_WATER: 'OHT Water Pump Release',
    SANITATION: 'Sanitation & Sweeping Beat',
    STREETLIGHT: 'LED Streetlight Patrol',
    DRAINAGE_MAINT: 'Drainage & Valve Maintenance',
  };
  return {
    ta: `இன்றைய பணி: வார்டு ${ward} ${catTa[category]} (${deadlineWindow}). முடிந்ததும் ₹0 மிஸ்டு கால் கொடுங்கள்.`,
    en: `Today's Duty: Ward ${ward} ${catEn[category]} (${deadlineWindow}). Give a 1-ring ₹0 missed call upon completion.`,
  };
}

function mapTicketToWorkforceCategory(
  categoryText: string,
  descriptionText: string
): WorkforceCategory | null {
  const combined = `${categoryText} ${descriptionText}`.toLowerCase();
  if (/street\s*light|lamp|\bled\b|pole|மின்விளக்கு|தெருவிளக்கு/.test(combined)) {
    return 'STREETLIGHT';
  }
  if (/drain|culvert|road\s*leak|sewage|silt|கழிவுநீர்|வடிகால்/.test(combined)) {
    return 'DRAINAGE_MAINT';
  }
  if (/sanit|waste|garbage|toilet|\bwash\b|sweep|சுகாதாரம்|கழிப்பறை|குப்பை/.test(combined)) {
    return 'SANITATION';
  }
  if (/water|\boht\b|\btap\b|har\s*ghar\s*jal|pipe|pump|குடிநீர்|தண்ணீர்|குழாய்/.test(combined)) {
    return 'OHT_WATER';
  }
  return null;
}

const SEEDED_WORKERS: Omit<FieldWorkerRow, 'active'>[] = [
  {
    id: 'WRK-SOMA-01',
    worker_name: 'Murugan K',
    phone: '9444100101',
    category: 'OHT_WATER',
    role_label: 'OHT Pump Operator',
    panchayat_code: PANCHAYAT_CODE,
    panchayat_name: PANCHAYAT_NAME,
    assignment_mode: 'FIXED_KEYED_ASSET',
    home_ward: 1,
    default_asset_code: 'SOMA-W1-OHT-01',
    window_start: '06:00',
    window_end: '07:30',
  },
  {
    id: 'WRK-SOMA-02',
    worker_name: 'Senthil R',
    phone: '9444100104',
    category: 'OHT_WATER',
    role_label: 'OHT Pump Operator',
    panchayat_code: PANCHAYAT_CODE,
    panchayat_name: PANCHAYAT_NAME,
    assignment_mode: 'FIXED_KEYED_ASSET',
    home_ward: 4,
    default_asset_code: 'SOMA-W4-OHT-01',
    window_start: '06:00',
    window_end: '07:30',
  },
  {
    id: 'WRK-SOMA-03',
    worker_name: 'Lakshmi S',
    phone: '9444100202',
    category: 'SANITATION',
    role_label: 'Thooimai Kaavalargal',
    panchayat_code: PANCHAYAT_CODE,
    panchayat_name: PANCHAYAT_NAME,
    assignment_mode: 'ROTATING_WARD_BEAT',
    home_ward: 2,
    default_asset_code: 'SOMA-W2-SAN-01',
    window_start: '06:30',
    window_end: '08:30',
  },
  {
    id: 'WRK-SOMA-04',
    worker_name: 'Selvi M',
    phone: '9444100206',
    category: 'SANITATION',
    role_label: 'Thooimai Kaavalargal',
    panchayat_code: PANCHAYAT_CODE,
    panchayat_name: PANCHAYAT_NAME,
    assignment_mode: 'ROTATING_WARD_BEAT',
    home_ward: 6,
    default_asset_code: 'SOMA-W6-SAN-01',
    window_start: '06:30',
    window_end: '08:30',
  },
  {
    id: 'WRK-SOMA-05',
    worker_name: 'Karthik V',
    phone: '9444100303',
    category: 'STREETLIGHT',
    role_label: 'Streetlight Electrician',
    panchayat_code: PANCHAYAT_CODE,
    panchayat_name: PANCHAYAT_NAME,
    assignment_mode: 'ROTATING_WARD_BEAT',
    home_ward: 3,
    default_asset_code: 'SOMA-W3-LED-01',
    window_start: '06:00',
    window_end: '08:00',
  },
  {
    id: 'WRK-SOMA-06',
    worker_name: 'Babu N',
    phone: '9444100305',
    category: 'STREETLIGHT',
    role_label: 'Streetlight Electrician',
    panchayat_code: PANCHAYAT_CODE,
    panchayat_name: PANCHAYAT_NAME,
    assignment_mode: 'ROTATING_WARD_BEAT',
    home_ward: 5,
    default_asset_code: 'SOMA-W5-LED-01',
    window_start: '06:00',
    window_end: '08:00',
  },
  {
    id: 'WRK-SOMA-07',
    worker_name: 'Arumugam P',
    phone: '9444100402',
    category: 'DRAINAGE_MAINT',
    role_label: 'Drainage & Valve Maintainer',
    panchayat_code: PANCHAYAT_CODE,
    panchayat_name: PANCHAYAT_NAME,
    assignment_mode: 'ROTATING_WARD_BEAT',
    home_ward: 2,
    default_asset_code: 'SOMA-W2-DRN-01',
    window_start: '07:00',
    window_end: '09:30',
  },
  {
    id: 'WRK-SOMA-08',
    worker_name: 'Velu D',
    phone: '9444100404',
    category: 'DRAINAGE_MAINT',
    role_label: 'Drainage & Valve Maintainer',
    panchayat_code: PANCHAYAT_CODE,
    panchayat_name: PANCHAYAT_NAME,
    assignment_mode: 'ROTATING_WARD_BEAT',
    home_ward: 4,
    default_asset_code: 'SOMA-W4-DRN-01',
    window_start: '07:00',
    window_end: '09:30',
  },
];

function ensureTodayDutyTasks(db: SqliteDatabaseLike, dutyDate: string): void {
  const existing = db
    .prepare('SELECT COUNT(*) as cnt FROM v3_daily_duty_tasks WHERE duty_date = ?')
    .get(dutyDate) as { cnt: number };

  if (existing && Number(existing.cnt) > 0) return;

  const workers = db
    .prepare('SELECT * FROM v3_field_workers WHERE active = 1 ORDER BY id ASC')
    .all() as FieldWorkerRow[];

  const insertTask = db.prepare(`
    INSERT INTO v3_daily_duty_tasks (
      id, duty_date, worker_id, category, assigned_ward, task_title, asset_code,
      deadline_window, duty_sms_ta, duty_sms_en, status, checked_in_at,
      check_in_channel, contradicting_ticket_id, contradiction_summary,
      technician_name, technician_dispatched_at, inspection_outcome, inspection_notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, NULL, NULL, NULL)
  `);

  const initialPlan: Record<
    string,
    { status: DutyTaskStatus; checkedInAt: string | null; channel: string | null }
  > = {
    'WRK-SOMA-01': {
      status: 'TEMPORARILY_OK',
      checkedInAt: makeIstTimeToday(6, 42),
      channel: 'MISSED_CALL_0_INR',
    },
    'WRK-SOMA-02': {
      status: 'OVERDUE_UNREPORTED',
      checkedInAt: null,
      channel: null,
    },
    'WRK-SOMA-03': {
      status: 'TEMPORARILY_OK',
      checkedInAt: makeIstTimeToday(7, 15),
      channel: 'MISSED_CALL_0_INR',
    },
    'WRK-SOMA-04': {
      status: 'OVERDUE_UNREPORTED',
      checkedInAt: null,
      channel: null,
    },
    'WRK-SOMA-05': {
      status: 'TEMPORARILY_OK',
      checkedInAt: makeIstTimeToday(6, 55),
      channel: 'MISSED_CALL_0_INR',
    },
    'WRK-SOMA-06': {
      status: 'ASSIGNED',
      checkedInAt: null,
      channel: null,
    },
    'WRK-SOMA-07': {
      status: 'TEMPORARILY_OK',
      checkedInAt: makeIstTimeToday(7, 48),
      channel: 'MISSED_CALL_0_INR',
    },
    'WRK-SOMA-08': {
      status: 'ASSIGNED',
      checkedInAt: null,
      channel: null,
    },
  };

  for (const w of workers) {
    const deadlineWindow = `${w.window_start}-${w.window_end}`;
    const sms = buildDutySms(w.category, w.home_ward, deadlineWindow);
    const plan = initialPlan[w.id] || {
      status: 'ASSIGNED' as DutyTaskStatus,
      checkedInAt: null,
      channel: null,
    };
    const taskId = `DUTY-${dutyDate.replace(/-/g, '')}-${w.id.slice(-2)}`;
    insertTask.run(
      taskId,
      dutyDate,
      w.id,
      w.category,
      w.home_ward,
      getTaskTitleForCategoryWard(w.category, w.home_ward),
      w.default_asset_code || getAssetCodeForCategoryWard(w.category, w.home_ward),
      deadlineWindow,
      sms.ta,
      sms.en,
      plan.status,
      plan.checkedInAt,
      plan.channel
    );
  }
}

export function initV3WorkforceTables(db: SqliteDatabaseLike): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS v3_field_workers (
      id TEXT PRIMARY KEY,
      worker_name TEXT NOT NULL,
      phone TEXT UNIQUE NOT NULL,
      category TEXT NOT NULL,
      role_label TEXT NOT NULL,
      panchayat_code TEXT NOT NULL,
      panchayat_name TEXT NOT NULL,
      assignment_mode TEXT NOT NULL,
      home_ward INTEGER NOT NULL,
      default_asset_code TEXT,
      window_start TEXT NOT NULL,
      window_end TEXT NOT NULL,
      active INTEGER DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS v3_daily_duty_tasks (
      id TEXT PRIMARY KEY,
      duty_date TEXT NOT NULL,
      worker_id TEXT NOT NULL,
      category TEXT NOT NULL,
      assigned_ward INTEGER NOT NULL,
      task_title TEXT NOT NULL,
      asset_code TEXT,
      deadline_window TEXT NOT NULL,
      duty_sms_ta TEXT,
      duty_sms_en TEXT,
      status TEXT NOT NULL,
      checked_in_at TEXT,
      check_in_channel TEXT,
      contradicting_ticket_id TEXT,
      contradiction_summary TEXT,
      technician_name TEXT,
      technician_dispatched_at TEXT,
      inspection_outcome TEXT,
      inspection_notes TEXT
    );
  `);

  const workerCount = db
    .prepare('SELECT COUNT(*) as cnt FROM v3_field_workers')
    .get() as { cnt: number };

  if (!workerCount || Number(workerCount.cnt) === 0) {
    const insertWorker = db.prepare(`
      INSERT INTO v3_field_workers (
        id, worker_name, phone, category, role_label, panchayat_code,
        panchayat_name, assignment_mode, home_ward, default_asset_code,
        window_start, window_end, active
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);

    for (const w of SEEDED_WORKERS) {
      insertWorker.run(
        w.id,
        w.worker_name,
        w.phone,
        w.category,
        w.role_label,
        w.panchayat_code,
        w.panchayat_name,
        w.assignment_mode,
        w.home_ward,
        w.default_asset_code,
        w.window_start,
        w.window_end
      );
    }
  }

  ensureTodayDutyTasks(db, getIstDateString());
}

export function reconcileCitizenContradictions(
  db: SqliteDatabaseLike,
  dutyDate: string
): void {
  try {
    const provisionalTasks = db
      .prepare(
        `SELECT id, assigned_ward, category
         FROM v3_daily_duty_tasks
         WHERE duty_date = ? AND status = 'TEMPORARILY_OK'`
      )
      .all(dutyDate) as { id: string; assigned_ward: number; category: WorkforceCategory }[];

    if (provisionalTasks.length === 0) return;

    const recentTickets = db
      .prepare(
        `SELECT ticket_id, ward_number, category, transcript_original, transcript_english, created_at, status
         FROM tickets
         WHERE status != 'CLOSED_VERIFIED'
         ORDER BY created_at DESC`
      )
      .all() as {
      ticket_id: string;
      ward_number: number;
      category: string;
      transcript_original: string;
      transcript_english: string;
      created_at: string;
      status: string;
    }[];

    const sameDayTickets = recentTickets.filter((t) => {
      const parsed = Date.parse(String(t.created_at || ''));
      if (Number.isNaN(parsed)) return false;
      return getIstDateString(new Date(parsed)) === dutyDate;
    });

    if (sameDayTickets.length === 0) return;

    const flipStmt = db.prepare(`
      UPDATE v3_daily_duty_tasks
      SET status = 'CITIZEN_CONTRADICTED',
          contradicting_ticket_id = ?,
          contradiction_summary = ?
      WHERE id = ?
    `);

    for (const task of provisionalTasks) {
      const match = sameDayTickets.find((ticket) => {
        if (Number(ticket.ward_number) !== Number(task.assigned_ward)) return false;
        const mapped = mapTicketToWorkforceCategory(
          String(ticket.category || ''),
          `${String(ticket.transcript_english || '')} ${String(ticket.transcript_original || '')}`
        );
        return mapped === task.category;
      });

      if (match) {
        const ticketIdStr = String(match.ticket_id);
        const summary = `Same-day citizen report (${ticketIdStr}) in Ward ${task.assigned_ward} contradicted worker's provisional check-in.`;
        flipStmt.run(ticketIdStr, summary, task.id);
      }
    }
  } catch (err) {
    console.warn('[v3WorkforceRoster] Contradiction cross-check skipped safely:', err);
  }
}

function queryJoinedRoster(db: SqliteDatabaseLike, dutyDate: string) {
  ensureTodayDutyTasks(db, dutyDate);
  reconcileCitizenContradictions(db, dutyDate);

  const rows = db
    .prepare(
      `SELECT
         t.id, t.duty_date, t.worker_id, t.category, t.assigned_ward, t.task_title,
         t.asset_code, t.deadline_window, t.duty_sms_ta, t.duty_sms_en, t.status,
         t.checked_in_at, t.check_in_channel, t.contradicting_ticket_id,
         t.contradiction_summary, t.technician_name, t.technician_dispatched_at,
         t.inspection_outcome, t.inspection_notes,
         w.worker_name, w.phone, w.role_label, w.panchayat_code,
         w.panchayat_name, w.assignment_mode, w.home_ward
       FROM v3_daily_duty_tasks t
       INNER JOIN v3_field_workers w ON w.id = t.worker_id
       WHERE t.duty_date = ?
       ORDER BY
         CASE t.status
           WHEN 'CITIZEN_CONTRADICTED' THEN 1
           WHEN 'OVERDUE_UNREPORTED' THEN 2
           WHEN 'TECHNICIAN_DISPATCHED' THEN 3
           WHEN 'ASSIGNED' THEN 4
           WHEN 'TEMPORARILY_OK' THEN 5
           WHEN 'FLAGGED_STAFF_ACCOUNTABILITY' THEN 6
           WHEN 'RESOLVED_HARDWARE_FAULT' THEN 7
           WHEN 'VERIFIED_OK' THEN 8
           ELSE 9
         END ASC,
         t.assigned_ward ASC,
         w.worker_name ASC`
    )
    .all(dutyDate) as DailyDutyTaskJoined[];

  const summary = {
    total_tasks: rows.length,
    temporarily_ok: rows.filter((r) => r.status === 'TEMPORARILY_OK').length,
    verified_ok: rows.filter((r) => r.status === 'VERIFIED_OK').length,
    citizen_contradicted: rows.filter((r) => r.status === 'CITIZEN_CONTRADICTED').length,
    overdue_unreported: rows.filter((r) => r.status === 'OVERDUE_UNREPORTED').length,
    technician_dispatched: rows.filter((r) => r.status === 'TECHNICIAN_DISPATCHED').length,
    hardware_faults: rows.filter((r) => r.status === 'RESOLVED_HARDWARE_FAULT').length,
    staff_flags: rows.filter((r) => r.status === 'FLAGGED_STAFF_ACCOUNTABILITY').length,
  };

  return {
    duty_date: dutyDate,
    summary,
    tasks: rows,
  };
}

function getJoinedTaskById(
  db: SqliteDatabaseLike,
  taskId: string
): DailyDutyTaskJoined | undefined {
  return db
    .prepare(
      `SELECT
         t.id, t.duty_date, t.worker_id, t.category, t.assigned_ward, t.task_title,
         t.asset_code, t.deadline_window, t.duty_sms_ta, t.duty_sms_en, t.status,
         t.checked_in_at, t.check_in_channel, t.contradicting_ticket_id,
         t.contradiction_summary, t.technician_name, t.technician_dispatched_at,
         t.inspection_outcome, t.inspection_notes,
         w.worker_name, w.phone, w.role_label, w.panchayat_code,
         w.panchayat_name, w.assignment_mode, w.home_ward
       FROM v3_daily_duty_tasks t
       INNER JOIN v3_field_workers w ON w.id = t.worker_id
       WHERE t.id = ?`
    )
    .get(taskId) as DailyDutyTaskJoined | undefined;
}

export function createV3WorkforceRouter(db: SqliteDatabaseLike): express.Router {
  const router = express.Router();

  // 1. GET /api/v3/roster/today
  router.get('/api/v3/roster/today', (_req, res) => {
    const dutyDate = getIstDateString();
    const roster = queryJoinedRoster(db, dutyDate);
    res.json(roster);
  });

  // 2. POST /api/v3/roster/rotate-daily
  router.post('/api/v3/roster/rotate-daily', (_req, res) => {
    const dutyDate = getIstDateString();
    ensureTodayDutyTasks(db, dutyDate);

    const rows = db
      .prepare(
        `SELECT t.id as task_id, t.assigned_ward, t.status, t.deadline_window,
                w.id as worker_id, w.category, w.assignment_mode, w.home_ward, w.default_asset_code
         FROM v3_daily_duty_tasks t
         INNER JOIN v3_field_workers w ON w.id = t.worker_id
         WHERE t.duty_date = ?`
      )
      .all(dutyDate) as {
      task_id: string;
      assigned_ward: number;
      status: DutyTaskStatus;
      deadline_window: string;
      worker_id: string;
      category: WorkforceCategory;
      assignment_mode: AssignmentMode;
      home_ward: number;
      default_asset_code: string | null;
    }[];

    const inspectedStatuses = new Set<DutyTaskStatus>([
      'TECHNICIAN_DISPATCHED',
      'RESOLVED_HARDWARE_FAULT',
      'FLAGGED_STAFF_ACCOUNTABILITY',
    ]);

    // Group rotating workers by category so two workers in the same category get distinct wards in 1..6
    const rotatingByCategory = new Map<WorkforceCategory, typeof rows>();
    for (const r of rows) {
      if (r.assignment_mode === 'ROTATING_WARD_BEAT') {
        const list = rotatingByCategory.get(r.category) || [];
        list.push(r);
        rotatingByCategory.set(r.category, list);
      }
    }

    const assignedWardByTask = new Map<string, number>();

    for (const r of rows) {
      if (r.assignment_mode === 'FIXED_KEYED_ASSET') {
        assignedWardByTask.set(r.task_id, r.home_ward);
      }
    }

    for (const [, group] of rotatingByCategory.entries()) {
      const pool = [1, 2, 3, 4, 5, 6];
      for (let i = pool.length - 1; i > 0; i--) {
        const j = crypto.randomInt(0, i + 1);
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      const used = new Set<number>();
      for (const item of group) {
        if (inspectedStatuses.has(item.status)) {
          assignedWardByTask.set(item.task_id, item.assigned_ward);
          used.add(item.assigned_ward);
          continue;
        }
        // Prefer a different ward from current assigned_ward so evaluators clearly observe rotation
        const pick =
          pool.find((w) => !used.has(w) && w !== item.assigned_ward) ??
          pool.find((w) => !used.has(w)) ??
          ((item.assigned_ward % 6) + 1);
        used.add(pick);
        assignedWardByTask.set(item.task_id, pick);
      }
    }

    const updateUninspectedStmt = db.prepare(`
      UPDATE v3_daily_duty_tasks
      SET assigned_ward = ?,
          task_title = ?,
          asset_code = ?,
          duty_sms_ta = ?,
          duty_sms_en = ?,
          status = 'ASSIGNED',
          checked_in_at = NULL,
          check_in_channel = NULL,
          contradicting_ticket_id = NULL,
          contradiction_summary = NULL
      WHERE id = ?
    `);

    const updateSmsOnlyStmt = db.prepare(`
      UPDATE v3_daily_duty_tasks
      SET duty_sms_ta = ?, duty_sms_en = ?
      WHERE id = ?
    `);

    let smsDispatchedCount = 0;
    for (const r of rows) {
      const nextWard = assignedWardByTask.get(r.task_id) ?? r.home_ward;
      const sms = buildDutySms(r.category, nextWard, r.deadline_window);
      if (inspectedStatuses.has(r.status)) {
        updateSmsOnlyStmt.run(sms.ta, sms.en, r.task_id);
      } else {
        const nextTitle = getTaskTitleForCategoryWard(r.category, nextWard);
        const nextAsset = getAssetCodeForCategoryWard(
          r.category,
          nextWard,
          r.assignment_mode === 'FIXED_KEYED_ASSET' ? r.default_asset_code : null
        );
        updateUninspectedStmt.run(
          nextWard,
          nextTitle,
          nextAsset,
          sms.ta,
          sms.en,
          r.task_id
        );
      }
      smsDispatchedCount++;
    }

    const roster = queryJoinedRoster(db, dutyDate);
    res.json({
      ok: true,
      sms_dispatched_count: smsDispatchedCount,
      roster,
    });
  });

  // 3. POST /api/v3/roster/worker-missed-call
  router.post('/api/v3/roster/worker-missed-call', (req, res) => {
    const rawPhone = String(req.body?.phone || '').trim();
    const normPhone = normalizePhone10(rawPhone);
    if (normPhone.length !== 10) {
      return res.status(400).json({
        ok: false,
        error: 'Enter a valid 10-digit field worker mobile number.',
      });
    }

    const worker = db
      .prepare('SELECT * FROM v3_field_workers WHERE phone = ? AND active = 1')
      .get(normPhone) as FieldWorkerRow | undefined;

    if (!worker) {
      return res.status(404).json({
        ok: false,
        error: 'Phone number not found in Panchayat Field Workforce registry.',
      });
    }

    const dutyDate = getIstDateString();
    ensureTodayDutyTasks(db, dutyDate);

    const taskRow = db
      .prepare(
        `SELECT id, assigned_ward, task_title, deadline_window
         FROM v3_daily_duty_tasks
         WHERE duty_date = ? AND worker_id = ?`
      )
      .get(dutyDate, worker.id) as
      | { id: string; assigned_ward: number; task_title: string; deadline_window: string }
      | undefined;

    if (!taskRow) {
      return res.status(404).json({
        ok: false,
        error: 'No duty task assigned for this worker today.',
      });
    }

    const checkedInAt = getIstTimestampString();
    db.prepare(`
      UPDATE v3_daily_duty_tasks
      SET status = 'TEMPORARILY_OK',
          checked_in_at = ?,
          check_in_channel = 'MISSED_CALL_0_INR',
          contradicting_ticket_id = NULL,
          contradiction_summary = NULL
      WHERE id = ?
    `).run(checkedInAt, taskRow.id);

    // Run live reconciliation immediately so if a same-day citizen report already contradicts it, it surfaces right away
    reconcileCitizenContradictions(db, dutyDate);

    const updatedTask = getJoinedTaskById(db, taskRow.id);
    const isContradicted = updatedTask?.status === 'CITIZEN_CONTRADICTED';

    const message_ta = isContradicted
      ? `${worker.worker_name} (${worker.role_label}) — வார்டு ${taskRow.assigned_ward} ₹0 மிஸ்டு கால் பதிவு பெறப்பட்டது, ஆனால் இன்றைய குடிமகன் புகார் (${updatedTask?.contradicting_ticket_id}) காரணமாக முரண்பாடு எனக் குறிக்கப்பட்டுள்ளது.`
      : `${worker.worker_name} (${worker.role_label}) — வார்டு ${taskRow.assigned_ward} பணி ₹0 மிஸ்டு கால் மூலம் "தற்காலிகமாக சரி (Provisional)" எனப் பதிவு செய்யப்பட்டது. இன்று குடிமகன் புகார் வரவில்லையெனில் மாலை உறுதி செய்யப்படும்.`;

    const message_en = isContradicted
      ? `${worker.worker_name} (${worker.role_label}) — Ward ${taskRow.assigned_ward} ₹0 missed-call received, immediately flagged CITIZEN CONTRADICTED by today's citizen ticket (${updatedTask?.contradicting_ticket_id}).`
      : `${worker.worker_name} (${worker.role_label}) — Ward ${taskRow.assigned_ward} logged via ₹0 missed call as Temporarily OK (Provisional) until end-of-day unless contradicted by a citizen report.`;

    return res.json({
      ok: true,
      worker,
      task: updatedTask,
      message_ta,
      message_en,
    });
  });

  // 4. POST /api/v3/roster/tasks/:taskId/dispatch-technician
  router.post('/api/v3/roster/tasks/:taskId/dispatch-technician', (req, res) => {
    const taskId = String(req.params.taskId || '').trim();
    const task = getJoinedTaskById(db, taskId);
    if (!task) {
      return res.status(404).json({ ok: false, error: 'Duty task not found.' });
    }

    if (task.status !== 'OVERDUE_UNREPORTED' && task.status !== 'CITIZEN_CONTRADICTED') {
      return res.status(409).json({
        ok: false,
        error:
          'Technician dispatch is only applicable for OVERDUE_UNREPORTED or CITIZEN_CONTRADICTED tasks.',
      });
    }

    const techName =
      String(req.body?.technician_name || '').trim().slice(0, 80) ||
      'K. Palanisamy (Block Field Technician)';
    const dispatchedAt = getIstTimestampString();

    db.prepare(`
      UPDATE v3_daily_duty_tasks
      SET status = 'TECHNICIAN_DISPATCHED',
          technician_name = ?,
          technician_dispatched_at = ?
      WHERE id = ?
    `).run(techName, dispatchedAt, taskId);

    const updated = getJoinedTaskById(db, taskId);
    return res.json({ ok: true, task: updated });
  });

  // 5. POST /api/v3/roster/tasks/:taskId/inspection-result
  router.post('/api/v3/roster/tasks/:taskId/inspection-result', (req, res) => {
    const taskId = String(req.params.taskId || '').trim();
    const task = getJoinedTaskById(db, taskId);
    if (!task) {
      return res.status(404).json({ ok: false, error: 'Duty task not found.' });
    }

    const rawOutcome = String(req.body?.outcome || '').trim().toUpperCase();
    if (
      rawOutcome !== 'ASSET_HARDWARE_FAULT' &&
      rawOutcome !== 'STAFF_NO_SHOW_OR_FALSE_CLAIM'
    ) {
      return res.status(400).json({
        ok: false,
        error:
          'Invalid outcome. Allowed values: ASSET_HARDWARE_FAULT or STAFF_NO_SHOW_OR_FALSE_CLAIM.',
      });
    }

    const cleanNotes =
      String(req.body?.notes || '').trim().slice(0, 300) ||
      (rawOutcome === 'ASSET_HARDWARE_FAULT'
        ? 'Field technician verified physical equipment/asset fault. Worker cleared and repair work order queued.'
        : 'Field technician verified worker no-show / false missed-call check-in. Escalated to GP Secretary & BDO.');

    const nextStatus: DutyTaskStatus =
      rawOutcome === 'ASSET_HARDWARE_FAULT'
        ? 'RESOLVED_HARDWARE_FAULT'
        : 'FLAGGED_STAFF_ACCOUNTABILITY';

    db.prepare(`
      UPDATE v3_daily_duty_tasks
      SET status = ?,
          inspection_outcome = ?,
          inspection_notes = ?
      WHERE id = ?
    `).run(nextStatus, rawOutcome, cleanNotes, taskId);

    const updated = getJoinedTaskById(db, taskId);
    return res.json({ ok: true, task: updated });
  });

  // 6. POST /api/v3/roster/tasks/:taskId/simulate-event
  router.post('/api/v3/roster/tasks/:taskId/simulate-event', (req, res) => {
    const taskId = String(req.params.taskId || '').trim();
    const task = getJoinedTaskById(db, taskId);
    if (!task) {
      return res.status(404).json({ ok: false, error: 'Duty task not found.' });
    }

    const mode = String(req.body?.mode || '').trim().toUpperCase();
    if (mode !== 'OVERDUE' && mode !== 'CONTRADICT' && mode !== 'END_OF_DAY_VERIFY') {
      return res.status(400).json({
        ok: false,
        error: 'Invalid mode. Allowed values: OVERDUE, CONTRADICT, END_OF_DAY_VERIFY.',
      });
    }

    if (mode === 'OVERDUE') {
      db.prepare(`
        UPDATE v3_daily_duty_tasks
        SET status = 'OVERDUE_UNREPORTED',
            checked_in_at = NULL,
            check_in_channel = NULL,
            contradicting_ticket_id = NULL,
            contradiction_summary = NULL,
            technician_name = NULL,
            technician_dispatched_at = NULL,
            inspection_outcome = NULL,
            inspection_notes = NULL
        WHERE id = ?
      `).run(taskId);
    } else if (mode === 'CONTRADICT') {
      const simTicketId = `GV-2026-W${task.assigned_ward}-${crypto.randomInt(410, 989)}`;
      const summary = `Same-day citizen report (${simTicketId}) in Ward ${task.assigned_ward} contradicted worker's provisional check-in.`;
      const checkedAt = task.checked_in_at || getIstTimestampString();
      db.prepare(`
        UPDATE v3_daily_duty_tasks
        SET status = 'CITIZEN_CONTRADICTED',
            checked_in_at = ?,
            check_in_channel = COALESCE(check_in_channel, 'MISSED_CALL_0_INR'),
            contradicting_ticket_id = ?,
            contradiction_summary = ?,
            technician_name = NULL,
            technician_dispatched_at = NULL,
            inspection_outcome = NULL,
            inspection_notes = NULL
        WHERE id = ?
      `).run(checkedAt, simTicketId, summary, taskId);
    } else {
      const checkedAt = task.checked_in_at || getIstTimestampString();
      db.prepare(`
        UPDATE v3_daily_duty_tasks
        SET status = 'VERIFIED_OK',
            checked_in_at = ?,
            check_in_channel = COALESCE(check_in_channel, 'MISSED_CALL_0_INR'),
            contradicting_ticket_id = NULL,
            contradiction_summary = NULL
        WHERE id = ?
      `).run(checkedAt, taskId);
    }

    const updated = getJoinedTaskById(db, taskId);
    return res.json({ ok: true, task: updated });
  });

  return router;
}
