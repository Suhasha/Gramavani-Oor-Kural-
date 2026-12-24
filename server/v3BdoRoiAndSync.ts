import crypto from 'node:crypto';
import express from 'express';
import { requireRole } from './auth.ts';
import { buildBdoBlockOverview, KUNDRATHUR_42_PANCHAYATS } from './bdoBlockData.ts';
import { rowToTicket, type SqliteDatabaseLike } from './db.ts';
import { ensurePanchayatTreasury } from './v3TreasuryLock.ts';

export type SeasonWindow =
  | 'PRE_MONSOON_DRAINAGE'
  | 'PRE_SUMMER_WATER_OHT'
  | 'CYCLONE_STREETLIGHT_SAFETY';

export type PreventivePriority = 'CRITICAL' | 'HIGH' | 'MEDIUM';

export type PreventivePlanStatus =
  | 'RECOMMENDED'
  | 'APPROVED_WORK_ORDER'
  | 'DISPATCHED_TO_GP';

export type PortalTarget = 'E_GRAM_SWARAJ' | 'JJMIS' | 'CM_HELPLINE_1100';
export type ExportFormat = 'JSON' | 'CSV';

export interface SeasonalPlanRow {
  id: string;
  order_code: string;
  panchayat_code: string;
  panchayat_name: string;
  season_window: SeasonWindow;
  ward_number: number;
  asset_code: string;
  work_title_en: string;
  work_title_ta: string;
  risk_trigger_reason: string;
  priority: PreventivePriority;
  estimated_cost_inr: number;
  funding_head: string;
  target_completion_date: string;
  status: PreventivePlanStatus;
  approved_at: string | null;
  created_at: string;
}

export interface PortalSyncLogRow {
  id: string;
  sync_batch_id: string;
  portal_target: PortalTarget;
  panchayat_scope: string;
  panchayat_label: string;
  format: ExportFormat;
  record_count: number;
  schema_version: string;
  exported_at: string;
}

const SOMANGALAM_CODE = 'TN-KANCH-KUND-SOMA';
const SOMANGALAM_NAME = 'Somangalam';
const ALL_BLOCK_SCOPE = 'ALL_42_KUNDRATHUR_GPS';
const ALL_BLOCK_LABEL = 'All 42 Kundrathur Block GPs';

const ANNUAL_TNSDC_OPERATING_COST_INR = 582000;
const BASELINE_42GP_ANNUAL_SAVINGS_INR = 1190000;
const BPO_COST_PER_TICKET_INR = 45;

const VALID_SEASONS: ReadonlySet<SeasonWindow> = new Set([
  'PRE_MONSOON_DRAINAGE',
  'PRE_SUMMER_WATER_OHT',
  'CYCLONE_STREETLIGHT_SAFETY',
]);

const VALID_PORTALS: ReadonlySet<PortalTarget> = new Set([
  'E_GRAM_SWARAJ',
  'JJMIS',
  'CM_HELPLINE_1100',
]);

const PORTAL_SCHEMA_VERSIONS: Record<PortalTarget, string> = {
  E_GRAM_SWARAJ: 'eGS-PFMS-v2.4',
  JJMIS: 'JJM-IMIS-OHT-v3.1',
  CM_HELPLINE_1100: 'TN-CM1100-API-v2.0',
};

const PORTAL_SHORT_CODES: Record<PortalTarget, string> = {
  E_GRAM_SWARAJ: 'EGS',
  JJMIS: 'JJM',
  CM_HELPLINE_1100: 'CM1100',
};

const VALID_KUNDRATHUR_CODE_TO_NAME: ReadonlyMap<string, string> = new Map(
  KUNDRATHUR_42_PANCHAYATS.map((gp) => {
    const code =
      gp === 'Somangalam'
        ? SOMANGALAM_CODE
        : `TN-KANCH-KUND-${gp.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 16)}`;
    return [code, gp];
  })
);

function deterministicHash(str: string): number {
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function getIstTimestampString(date = new Date()): string {
  const istMs = date.getTime() + 5.5 * 60 * 60 * 1000;
  return new Date(istMs).toISOString().replace('Z', '+05:30');
}

function getIstDateYmd(daysOffset = 0): string {
  const istMs = Date.now() + 5.5 * 60 * 60 * 1000 + daysOffset * 86400 * 1000;
  return new Date(istMs).toISOString().slice(0, 10);
}

function deriveAssetPrefix(panchayatName: string): string {
  const clean = panchayatName.replace(/[^A-Za-z]/g, '').toUpperCase();
  if (!clean) return 'KUND';
  if (clean.startsWith('SOMANGALAM')) return 'SOMA';
  if (clean.startsWith('KUNNATHUR') || clean.startsWith('KUNDRATHUR')) return 'KUND';
  if (clean.startsWith('THIRUMUDIVAKKAM')) return 'THRM';
  if (clean.startsWith('THIRUSOOLAM')) return 'THRS';
  if (clean.startsWith('KOLAPAKKAM')) return 'KOLP';
  if (clean.startsWith('KOLATHUR')) return 'KOLT';
  if (clean.startsWith('SIRUKALATHUR')) return 'SRKL';
  if (clean.startsWith('SIRUVANJUR')) return 'SRVN';
  return clean.slice(0, 4).padEnd(4, 'X');
}

function resolveScope(
  rawCode?: string | null,
  rawName?: string | null
): { code: string; name: string; isAll: boolean } {
  const codeTrim = String(rawCode || '').trim().toUpperCase();
  const nameTrim = String(rawName || '').trim();

  if (
    codeTrim === 'ALL' ||
    codeTrim === 'ALL_42' ||
    codeTrim === ALL_BLOCK_SCOPE ||
    nameTrim.toUpperCase() === 'ALL_42'
  ) {
    return { code: 'ALL', name: ALL_BLOCK_LABEL, isAll: true };
  }

  if (codeTrim === 'TN-KANCH-KUND-SOMANGALAM' || codeTrim === SOMANGALAM_CODE) {
    return { code: SOMANGALAM_CODE, name: SOMANGALAM_NAME, isAll: false };
  }

  const mappedByCode = VALID_KUNDRATHUR_CODE_TO_NAME.get(codeTrim);
  if (mappedByCode) {
    return { code: codeTrim, name: mappedByCode, isAll: false };
  }

  if (nameTrim) {
    const cleanedName = nameTrim
      .replace(/\s+gram\s+panchayat$/i, '')
      .replace(/\s+panchayat$/i, '')
      .replace(/\s+gp$/i, '')
      .trim();
    const matchedGp = KUNDRATHUR_42_PANCHAYATS.find(
      (gp) => gp.toLowerCase() === cleanedName.toLowerCase()
    );
    if (matchedGp) {
      const derivedCode =
        matchedGp === 'Somangalam'
          ? SOMANGALAM_CODE
          : `TN-KANCH-KUND-${matchedGp.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 16)}`;
      return { code: derivedCode, name: matchedGp, isAll: false };
    }
  }

  return { code: SOMANGALAM_CODE, name: SOMANGALAM_NAME, isAll: false };
}

export function ensureSeasonalPlansForPanchayat(
  db: SqliteDatabaseLike,
  panchayatCode: string,
  panchayatName: string
): void {
  const scope = resolveScope(panchayatCode, panchayatName);
  if (scope.isAll) return;

  const existing = db
    .prepare('SELECT COUNT(*) as cnt FROM v3_seasonal_plans WHERE panchayat_code = ?')
    .get(scope.code) as { cnt?: number } | undefined;

  if (existing && Number(existing.cnt || 0) >= 3) return;

  const prefix = deriveAssetPrefix(scope.name);
  const seed = deterministicHash(`V3-SEASONAL-${scope.code}-${scope.name}`);

  const drainWard = scope.code === SOMANGALAM_CODE ? 4 : 1 + (seed % 7);
  const waterWard = scope.code === SOMANGALAM_CODE ? 3 : 1 + ((seed >> 3) % 7);
  const lightWard = scope.code === SOMANGALAM_CODE ? 5 : 1 + ((seed >> 6) % 7);

  const drainCost = 32000 + (seed % 9) * 3500;
  const waterCost = 28000 + ((seed >> 4) % 8) * 3000;
  const lightCost = 18500 + ((seed >> 8) % 7) * 2000;

  const nowIso = getIstTimestampString();
  const insertPlan = db.prepare(`
    INSERT OR IGNORE INTO v3_seasonal_plans (
      id, order_code, panchayat_code, panchayat_name, season_window,
      ward_number, asset_code, work_title_en, work_title_ta,
      risk_trigger_reason, priority, estimated_cost_inr, funding_head,
      target_completion_date, status, approved_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const drainComplaints = 3 + (seed % 4);
  const waterComplaints = 2 + ((seed >> 2) % 4);
  const lightOutages = 4 + ((seed >> 5) % 5);

  insertPlan.run(
    `PLAN-${prefix}-MON-01`,
    `PREV-${prefix}-2026-01`,
    scope.code,
    scope.name,
    'PRE_MONSOON_DRAINAGE',
    drainWard,
    `${prefix}-W${drainWard}-DRN-02`,
    `${scope.name} Ward ${drainWard} Storm-Water Culvert & Side-Drain Desilting`,
    `${scope.name} வார்டு ${drainWard} மழைநீர் கல்வெர்ட் மற்றும் பக்கவாட்டு வடிகால் தூர்வாருதல்`,
    `Triggered by ${drainComplaints} recurring greywater/monsoon waterlogging grievances & SAR surface pooling alert along Ward ${drainWard} approach stretch.`,
    'CRITICAL',
    drainCost,
    '15th FC Tied Grant — Sanitation',
    getIstDateYmd(10 + (seed % 5)),
    scope.code === SOMANGALAM_CODE ? 'APPROVED_WORK_ORDER' : 'RECOMMENDED',
    scope.code === SOMANGALAM_CODE ? nowIso : null,
    nowIso
  );

  insertPlan.run(
    `PLAN-${prefix}-SUM-02`,
    `PREV-${prefix}-2026-02`,
    scope.code,
    scope.name,
    'PRE_SUMMER_WATER_OHT',
    waterWard,
    `${prefix}-W${waterWard}-OHT-01`,
    `${scope.name} Ward ${waterWard} OHT Scrubbing, Borewell Flushing & Tail-End Valve Overhaul`,
    `${scope.name} வார்டு ${waterWard} மேல்நிலைத் தொட்டி சுத்தம் செய்தல், ஆழ்துளை கிணறு சுத்திகரிப்பு & கடைசி வால்வு சீரமைப்பு`,
    `Triggered by ${waterComplaints} tail-end dry-tap reports & OHT branch pressure drop (>45%) recorded prior to peak summer drawdown.`,
    'HIGH',
    waterCost,
    '15th FC Tied Grant — Drinking Water',
    getIstDateYmd(16 + ((seed >> 2) % 7)),
    'RECOMMENDED',
    null,
    nowIso
  );

  insertPlan.run(
    `PLAN-${prefix}-CYC-03`,
    `PREV-${prefix}-2026-03`,
    scope.code,
    scope.name,
    'CYCLONE_STREETLIGHT_SAFETY',
    lightWard,
    `${prefix}-W${lightWard}-LED-04`,
    `${scope.name} Ward ${lightWard} Solar LED Pole Earthing, Relay Waterproofing & Line Clearance`,
    `${scope.name} வார்டு ${lightWard} சூரியசக்தி LED மின்கம்பம் எர்திங், டைமர் ரிலே பாதுகாப்பு & மின் கம்பி சீரமைப்பு`,
    `Triggered by ${lightOutages} evening streetlight pole trips along Ward ${lightWard} school & bus-stop corridor during high-wind gusts.`,
    'MEDIUM',
    lightCost,
    '15th FC Untied Grant',
    getIstDateYmd(22 + ((seed >> 4) % 7)),
    'RECOMMENDED',
    null,
    nowIso
  );
}

export function initV3BdoRoiTables(db: SqliteDatabaseLike): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS v3_seasonal_plans (
      id TEXT PRIMARY KEY,
      order_code TEXT UNIQUE NOT NULL,
      panchayat_code TEXT NOT NULL,
      panchayat_name TEXT NOT NULL,
      season_window TEXT NOT NULL,
      ward_number INTEGER NOT NULL,
      asset_code TEXT NOT NULL,
      work_title_en TEXT NOT NULL,
      work_title_ta TEXT NOT NULL,
      risk_trigger_reason TEXT NOT NULL,
      priority TEXT NOT NULL,
      estimated_cost_inr INTEGER NOT NULL,
      funding_head TEXT NOT NULL,
      target_completion_date TEXT NOT NULL,
      status TEXT NOT NULL,
      approved_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS v3_portal_sync_logs (
      id TEXT PRIMARY KEY,
      sync_batch_id TEXT UNIQUE NOT NULL,
      portal_target TEXT NOT NULL,
      panchayat_scope TEXT NOT NULL,
      panchayat_label TEXT NOT NULL,
      format TEXT NOT NULL,
      record_count INTEGER NOT NULL,
      schema_version TEXT NOT NULL,
      exported_at TEXT NOT NULL
    );
  `);

  // Seed Somangalam + 2 showcase Kundrathur GPs idempotently so both GP & Block views are immediately populated
  ensureSeasonalPlansForPanchayat(db, SOMANGALAM_CODE, SOMANGALAM_NAME);
  ensureSeasonalPlansForPanchayat(db, 'TN-KANCH-KUND-PADAPPAI', 'Padappai');
  ensureSeasonalPlansForPanchayat(db, 'TN-KANCH-KUND-MANIMANGALAM', 'Manimangalam');

  const logCount = db
    .prepare('SELECT COUNT(*) as cnt FROM v3_portal_sync_logs')
    .get() as { cnt?: number } | undefined;

  if (!logCount || Number(logCount.cnt || 0) === 0) {
    const insertLog = db.prepare(`
      INSERT OR IGNORE INTO v3_portal_sync_logs (
        id, sync_batch_id, portal_target, panchayat_scope, panchayat_label,
        format, record_count, schema_version, exported_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const dateCompact = getIstDateYmd(0).replace(/-/g, '');
    insertLog.run(
      'SYNC-LOG-INIT-01',
      `SYNC-EGS-${dateCompact}-01`,
      'E_GRAM_SWARAJ',
      SOMANGALAM_CODE,
      'Somangalam GP',
      'CSV',
      4,
      PORTAL_SCHEMA_VERSIONS.E_GRAM_SWARAJ,
      getIstTimestampString(new Date(Date.now() - 3 * 3600 * 1000))
    );
    insertLog.run(
      'SYNC-LOG-INIT-02',
      `SYNC-JJM-${dateCompact}-02`,
      'JJMIS',
      ALL_BLOCK_SCOPE,
      ALL_BLOCK_LABEL,
      'JSON',
      6,
      PORTAL_SCHEMA_VERSIONS.JJMIS,
      getIstTimestampString(new Date(Date.now() - 75 * 60 * 1000))
    );
  }
}

function safeQueryNumber(db: SqliteDatabaseLike, sql: string, params: unknown[] = []): number {
  try {
    const row = db.prepare(sql).get(...params) as Record<string, unknown> | undefined;
    if (!row) return 0;
    const firstVal = Object.values(row)[0];
    const parsed = Number(firstVal);
    return Number.isFinite(parsed) ? parsed : 0;
  } catch {
    return 0;
  }
}

function computeRoiTelemetry(db: SqliteDatabaseLike, rawCode?: string | null, rawName?: string | null) {
  const isDefaultAll = !rawCode || rawCode.trim() === '' || rawCode.trim().toUpperCase() === 'ALL' || rawCode.trim().toUpperCase() === 'ALL_42';
  const scope = isDefaultAll
    ? { code: 'ALL', name: ALL_BLOCK_LABEL, isAll: true }
    : resolveScope(rawCode, rawName);

  if (!scope.isAll && scope.code !== SOMANGALAM_CODE) {
    try {
      ensurePanchayatTreasury(db, scope.code, scope.name);
    } catch {
      // ignore safe fallback
    }
  }

  // 1. Deflected calls & BPO cost avoided (each table independently wrapped)
  const broadcastDeflected = scope.isAll
    ? safeQueryNumber(db, 'SELECT COALESCE(SUM(calls_deflected), 0) FROM v3_leadership_broadcasts')
    : safeQueryNumber(
        db,
        'SELECT COALESCE(SUM(calls_deflected), 0) FROM v3_leadership_broadcasts WHERE panchayat_code = ?',
        [scope.code]
      );

  const wardAlertDeflected = scope.isAll
    ? safeQueryNumber(db, 'SELECT COALESCE(SUM(deflected_calls_count), 0) FROM ward_alerts')
    : safeQueryNumber(
        db,
        'SELECT COALESCE(SUM(deflected_calls_count), 0) FROM ward_alerts WHERE panchayat_code = ?',
        [scope.code]
      );

  const ticketUpvotesCount = scope.isAll
    ? safeQueryNumber(db, 'SELECT COUNT(*) FROM ticket_upvotes')
    : safeQueryNumber(
        db,
        'SELECT COUNT(*) FROM ticket_upvotes WHERE panchayat_code = ?',
        [scope.code]
      );

  const allBroadcastDeflected = safeQueryNumber(
    db,
    'SELECT COALESCE(SUM(calls_deflected), 0) FROM v3_leadership_broadcasts'
  );
  const allWardAlertDeflected = safeQueryNumber(
    db,
    'SELECT COALESCE(SUM(deflected_calls_count), 0) FROM ward_alerts'
  );
  const allTicketUpvotes = safeQueryNumber(db, 'SELECT COUNT(*) FROM ticket_upvotes');

  const liveDeflectedCalls = broadcastDeflected + wardAlertDeflected + ticketUpvotesCount;
  const blockLiveDeflectedCalls = allBroadcastDeflected + allWardAlertDeflected + allTicketUpvotes;
  const liveBpoSavingsInr = liveDeflectedCalls * BPO_COST_PER_TICKET_INR;
  const blockLiveBpoSavingsInr = blockLiveDeflectedCalls * BPO_COST_PER_TICKET_INR;

  // Projected 42-GP annualized run-rate clearly separated from live DB measured today
  const projected42GpAnnualDeflectedCalls = 11400 + blockLiveDeflectedCalls * 42;
  const projected42GpBpoSavingsInr = projected42GpAnnualDeflectedCalls * BPO_COST_PER_TICKET_INR;

  // 2. Duplicate contractor payouts blocked & retention held (Stage 2)
  const duplicateBlockedInr = scope.isAll
    ? safeQueryNumber(db, 'SELECT COALESCE(SUM(blocked_repeat_bill_inr), 0) FROM v3_voucher_retentions')
    : safeQueryNumber(
        db,
        'SELECT COALESCE(SUM(blocked_repeat_bill_inr), 0) FROM v3_voucher_retentions WHERE panchayat_code = ?',
        [scope.code]
      );

  const blockDuplicateBlockedInr = safeQueryNumber(
    db,
    'SELECT COALESCE(SUM(blocked_repeat_bill_inr), 0) FROM v3_voucher_retentions'
  );

  const retentionHeldInr = scope.isAll
    ? safeQueryNumber(
        db,
        `SELECT COALESCE(SUM(CASE WHEN retention_status IN ('LOCKED_180_DLP', 'FROZEN_BREACH', 'ELIGIBLE_FOR_RELEASE') THEN retention_held_inr ELSE 0 END), 0) FROM v3_voucher_retentions`
      )
    : safeQueryNumber(
        db,
        `SELECT COALESCE(SUM(CASE WHEN retention_status IN ('LOCKED_180_DLP', 'FROZEN_BREACH', 'ELIGIBLE_FOR_RELEASE') THEN retention_held_inr ELSE 0 END), 0) FROM v3_voucher_retentions WHERE panchayat_code = ?`,
        [scope.code]
      );

  const totalVouchersCount = scope.isAll
    ? safeQueryNumber(db, 'SELECT COUNT(*) FROM v3_voucher_retentions')
    : safeQueryNumber(
        db,
        'SELECT COUNT(*) FROM v3_voucher_retentions WHERE panchayat_code = ?',
        [scope.code]
      );

  const breachVouchersCount = scope.isAll
    ? safeQueryNumber(
        db,
        `SELECT COUNT(*) FROM v3_voucher_retentions WHERE retention_status IN ('FROZEN_BREACH', 'FORFEITED_RECTIFICATION')`
      )
    : safeQueryNumber(
        db,
        `SELECT COUNT(*) FROM v3_voucher_retentions WHERE panchayat_code = ? AND retention_status IN ('FROZEN_BREACH', 'FORFEITED_RECTIFICATION')`,
        [scope.code]
      );

  // 3. GP Secretary clerical hours saved from automated records
  const dutyCheckinsCount = safeQueryNumber(
    db,
    `SELECT COUNT(*) FROM v3_daily_duty_tasks WHERE checked_in_at IS NOT NULL OR status IN ('VERIFIED_OK', 'TEMPORARILY_OK')`
  );
  const allVouchersCount = safeQueryNumber(db, 'SELECT COUNT(*) FROM v3_voucher_retentions');
  const shgAuditsCount = safeQueryNumber(db, 'SELECT COUNT(*) FROM v3_shg_social_audits');
  const welfareSlipsCount = safeQueryNumber(db, 'SELECT COUNT(*) FROM v3_welfare_slips');
  const portalSyncBatchesCount = safeQueryNumber(db, 'SELECT COUNT(*) FROM v3_portal_sync_logs');
  const approvedPlansCount = safeQueryNumber(
    db,
    `SELECT COUNT(*) FROM v3_seasonal_plans WHERE status IN ('APPROVED_WORK_ORDER', 'DISPATCHED_TO_GP')`
  );

  const liveClericalHoursSaved = Number(
    (
      dutyCheckinsCount * 0.15 +
      allVouchersCount * 1.5 +
      shgAuditsCount * 0.75 +
      (welfareSlipsCount + portalSyncBatchesCount + approvedPlansCount) * 0.5
    ).toFixed(1)
  );
  const annualized42GpClericalHours = 6048;

  // 4. Zero-Smartphone Inclusion Rate (%) consistent with Stage 3
  let featurePhoneTickets = 0;
  let dtmfTickets = 0;
  let landlineKioskTickets = 0;
  let webTickets = 0;
  try {
    const ticketRows = db
      .prepare('SELECT channel FROM tickets')
      .all() as { channel?: string }[];
    for (const r of ticketRows) {
      const ch = String(r.channel || '').toUpperCase();
      if (ch.includes('DTMF')) dtmfTickets += 1;
      else if (ch.includes('LANDLINE') || ch.includes('ESEVAI')) landlineKioskTickets += 1;
      else if (ch.includes('FEATURE_PHONE') || ch.includes('VOICE')) featurePhoneTickets += 1;
      else webTickets += 1;
    }
  } catch {
    // safe fallback
  }

  const missedCall2gEvents = 36 + Math.round(blockLiveDeflectedCalls * 0.55) + dutyCheckinsCount * 3;
  const buttonPhoneIvrEvents =
    28 + featurePhoneTickets * 4 + dtmfTickets * 5 + Math.round(blockLiveDeflectedCalls * 0.45);
  const sharedLandlineEvents = 18 + landlineKioskTickets * 4 + welfareSlipsCount * 2;
  const smartphoneWebEvents = 14 + webTickets * 2 + allVouchersCount;
  const totalInteractions = Math.max(
    1,
    missedCall2gEvents + buttonPhoneIvrEvents + sharedLandlineEvents + smartphoneWebEvents
  );
  const zeroSmartphoneInclusionPct = Number(
    (
      ((missedCall2gEvents + buttonPhoneIvrEvents + sharedLandlineEvents) / totalInteractions) *
      100
    ).toFixed(1)
  );

  // 5. Self-Financing Payback Math (Kundrathur 42-GP Benchmark)
  // Strictly live DB sum so every Stage 2 breach or Stage 3 call deflection visibly increments both figures
  const liveDbSavingsInr = blockLiveBpoSavingsInr + blockDuplicateBlockedInr;
  const scopedLiveDbSavingsInr = liveBpoSavingsInr + duplicateBlockedInr;
  const annualizedBlockSavingsInr = BASELINE_42GP_ANNUAL_SAVINGS_INR + liveDbSavingsInr;
  const roiMultiple = Number(
    (annualizedBlockSavingsInr / ANNUAL_TNSDC_OPERATING_COST_INR).toFixed(2)
  );
  const paybackMonths = Number(
    ((ANNUAL_TNSDC_OPERATING_COST_INR / Math.max(1, annualizedBlockSavingsInr)) * 12).toFixed(1)
  );

  return {
    scope: {
      panchayat_code: scope.code,
      panchayat_name: scope.name,
      is_block_wide: scope.isAll,
    },
    measured_today: {
      deflected_calls: liveDeflectedCalls,
      block_deflected_calls: blockLiveDeflectedCalls,
      bpo_rate_per_call_inr: BPO_COST_PER_TICKET_INR,
      bpo_savings_inr: liveBpoSavingsInr,
      block_bpo_savings_inr: blockLiveBpoSavingsInr,
      duplicate_contractor_blocked_inr: duplicateBlockedInr,
      block_duplicate_contractor_blocked_inr: blockDuplicateBlockedInr,
      retention_held_inr: retentionHeldInr,
      vouchers_count: totalVouchersCount,
      breach_count: breachVouchersCount,
      clerical_hours_saved: liveClericalHoursSaved,
      clerical_breakdown: {
        duty_checkins: dutyCheckinsCount,
        vouchers_processed: allVouchersCount,
        shg_audits: shgAuditsCount,
        welfare_and_sync_batches: welfareSlipsCount + portalSyncBatchesCount + approvedPlansCount,
      },
      live_db_savings_inr: liveDbSavingsInr,
      scoped_live_db_savings_inr: scopedLiveDbSavingsInr,
      zero_smartphone_inclusion_pct: zeroSmartphoneInclusionPct,
    },
    annualized_42gp_benchmark: {
      label: 'Projected 42-GP Annualized Run-Rate',
      annual_tnsdc_operating_cost_inr: ANNUAL_TNSDC_OPERATING_COST_INR,
      baseline_block_savings_inr: BASELINE_42GP_ANNUAL_SAVINGS_INR,
      annualized_block_savings_inr: annualizedBlockSavingsInr,
      projected_annual_deflected_calls: projected42GpAnnualDeflectedCalls,
      projected_annual_bpo_savings_inr: projected42GpBpoSavingsInr,
      annualized_clerical_hours_saved: annualized42GpClericalHours,
      clerical_hours_per_gp_month: 12,
      roi_multiple: roiMultiple,
      payback_months: paybackMonths,
    },
    updated_at_ist: getIstTimestampString(),
  };
}

function summarizePlans(plans: SeasonalPlanRow[]) {
  return {
    total: plans.length,
    recommended: plans.filter((p) => p.status === 'RECOMMENDED').length,
    approved: plans.filter((p) => p.status === 'APPROVED_WORK_ORDER').length,
    dispatched: plans.filter((p) => p.status === 'DISPATCHED_TO_GP').length,
    total_estimated_inr: plans.reduce((sum, p) => sum + Number(p.estimated_cost_inr || 0), 0),
  };
}

function querySeasonalPlans(
  db: SqliteDatabaseLike,
  scope: { code: string; name: string; isAll: boolean },
  seasonFilter: string
): SeasonalPlanRow[] {
  const validSeason = VALID_SEASONS.has(seasonFilter as SeasonWindow) ? seasonFilter : 'ALL';

  if (scope.isAll) {
    if (validSeason === 'ALL') {
      return db
        .prepare(`
          SELECT * FROM v3_seasonal_plans
          ORDER BY
            CASE priority WHEN 'CRITICAL' THEN 1 WHEN 'HIGH' THEN 2 ELSE 3 END ASC,
            target_completion_date ASC,
            panchayat_name ASC
          LIMIT 36
        `)
        .all() as SeasonalPlanRow[];
    }
    return db
      .prepare(`
        SELECT * FROM v3_seasonal_plans
        WHERE season_window = ?
        ORDER BY
          CASE priority WHEN 'CRITICAL' THEN 1 WHEN 'HIGH' THEN 2 ELSE 3 END ASC,
          target_completion_date ASC,
          panchayat_name ASC
        LIMIT 36
      `)
      .all(validSeason) as SeasonalPlanRow[];
  }

  ensureSeasonalPlansForPanchayat(db, scope.code, scope.name);

  if (validSeason === 'ALL') {
    return db
      .prepare(`
        SELECT * FROM v3_seasonal_plans
        WHERE panchayat_code = ?
        ORDER BY
          CASE priority WHEN 'CRITICAL' THEN 1 WHEN 'HIGH' THEN 2 ELSE 3 END ASC,
          target_completion_date ASC,
          order_code ASC
      `)
      .all(scope.code) as SeasonalPlanRow[];
  }

  return db
    .prepare(`
      SELECT * FROM v3_seasonal_plans
      WHERE panchayat_code = ? AND season_window = ?
      ORDER BY
        CASE priority WHEN 'CRITICAL' THEN 1 WHEN 'HIGH' THEN 2 ELSE 3 END ASC,
        target_completion_date ASC,
        order_code ASC
    `)
    .all(scope.code, validSeason) as SeasonalPlanRow[];
}

function buildPortalRecords(
  db: SqliteDatabaseLike,
  portal: PortalTarget,
  scope: { code: string; name: string; isAll: boolean }
): Record<string, unknown>[] {
  if (!scope.isAll && scope.code !== SOMANGALAM_CODE) {
    try {
      ensurePanchayatTreasury(db, scope.code, scope.name);
    } catch {
      // safe fallback
    }
  }

  if (portal === 'E_GRAM_SWARAJ') {
    let vouchers: Record<string, unknown>[] = [];
    try {
      vouchers = scope.isAll
        ? (db
            .prepare('SELECT * FROM v3_voucher_retentions ORDER BY completion_date DESC, created_at DESC LIMIT 60')
            .all() as Record<string, unknown>[])
        : (db
            .prepare(
              'SELECT * FROM v3_voucher_retentions WHERE panchayat_code = ? ORDER BY completion_date DESC, created_at DESC'
            )
            .all(scope.code) as Record<string, unknown>[]);
    } catch {
      vouchers = [];
    }

    const auditByTicket = new Map<string, string>();
    const auditByWard = new Map<string, string>();
    try {
      const audits = db
        .prepare('SELECT ticket_ref, panchayat_code, ward_number, audit_status FROM v3_shg_social_audits')
        .all() as { ticket_ref: string; panchayat_code: string; ward_number: number; audit_status: string }[];
      for (const a of audits) {
        auditByTicket.set(String(a.ticket_ref), String(a.audit_status));
        auditByWard.set(`${a.panchayat_code}:W${a.ward_number}`, String(a.audit_status));
      }
    } catch {
      // safe fallback
    }

    return vouchers.map((v) => {
      const sourceTid = v.source_ticket_id ? String(v.source_ticket_id) : '';
      const wardKey = `${String(v.panchayat_code)}:W${Number(v.ward_number || 1)}`;
      const matchedAudit = (sourceTid && auditByTicket.get(sourceTid)) || auditByWard.get(wardKey);
      const auditLabel =
        matchedAudit === 'CAG_SHIELD_VERIFIED'
          ? 'VERIFIED_CAG_SHIELD'
          : matchedAudit === 'CONTESTED_CLOSURE'
            ? 'CONTESTED_HOLD'
            : Number(v.oor_sakshi_verified || 0) === 1
              ? 'OOR_SAKSHI_VERIFIED'
              : 'PENDING_PLF_AUDIT';

      return {
        lgd_panchayat_code: String(v.panchayat_code || SOMANGALAM_CODE),
        panchayat_name: String(v.panchayat_name || scope.name),
        voucher_no: String(v.voucher_no || ''),
        mbook_ref: String(v.mbook_ref || ''),
        scheme_head: String(v.scheme_head || '15th FC Tied Grant'),
        asset_code: String(v.asset_code || ''),
        gross_inr: Number(v.gross_amount_inr || 0),
        retention_hold_inr: Number(v.retention_held_inr || 0),
        net_pfms_payable_inr: Number(v.net_payable_inr || 0),
        dlp_status: String(v.retention_status || 'LOCKED_180_DLP'),
        cag_social_audit_verified: auditLabel,
      };
    });
  }

  if (portal === 'JJMIS') {
    const records: Record<string, unknown>[] = [];
    const seenAssets = new Set<string>();

    // 1. Live Stage 1 OHT water operator morning heartbeats
    try {
      const ohtTasks = scope.isAll
        ? (db
            .prepare(`
              SELECT t.assigned_ward, t.asset_code, t.status, t.contradicting_ticket_id,
                     w.panchayat_code, w.panchayat_name
              FROM v3_daily_duty_tasks t
              INNER JOIN v3_field_workers w ON w.id = t.worker_id
              WHERE t.category = 'OHT_WATER'
              ORDER BY t.duty_date DESC, t.assigned_ward ASC
              LIMIT 24
            `)
            .all() as Record<string, unknown>[])
        : (db
            .prepare(`
              SELECT t.assigned_ward, t.asset_code, t.status, t.contradicting_ticket_id,
                     w.panchayat_code, w.panchayat_name
              FROM v3_daily_duty_tasks t
              INNER JOIN v3_field_workers w ON w.id = t.worker_id
              WHERE t.category = 'OHT_WATER' AND w.panchayat_code = ?
              ORDER BY t.duty_date DESC, t.assigned_ward ASC
            `)
            .all(scope.code) as Record<string, unknown>[]);

      const warrantyByAsset = new Map<string, string>();
      try {
        const vRows = db
          .prepare(
            `SELECT asset_code, warranty_expiry_date FROM v3_voucher_retentions WHERE work_category = 'DRINKING_WATER_OHT'`
          )
          .all() as { asset_code: string; warranty_expiry_date: string }[];
        for (const vr of vRows) {
          warrantyByAsset.set(String(vr.asset_code), String(vr.warranty_expiry_date));
        }
      } catch {
        // safe fallback
      }

      for (const task of ohtTasks) {
        const assetId = String(task.asset_code || `SOMA-W${task.assigned_ward}-OHT-01`);
        seenAssets.add(assetId);
        const st = String(task.status || 'ASSIGNED');
        const contradicted = st === 'CITIZEN_CONTRADICTED' || st === 'FLAGGED_STAFF_ACCOUNTABILITY';
        const uptimeOk = st === 'VERIFIED_OK' || st === 'TEMPORARILY_OK' || st === 'RESOLVED_HARDWARE_FAULT';
        records.push({
          lgd_code: String(task.panchayat_code || SOMANGALAM_CODE),
          panchayat_name: String(task.panchayat_name || SOMANGALAM_NAME),
          ward_no: Number(task.assigned_ward || 1),
          oht_asset_id: assetId,
          morning_water_status: st,
          contradiction_flag: contradicted ? `YES (${String(task.contradicting_ticket_id || 'CITIZEN_REPORT')})` : 'NO',
          warranty_expiry_date: warrantyByAsset.get(assetId) || getIstDateYmd(142),
          fhtc_uptime_compliance: uptimeOk ? 'COMPLIANT_55LPCD' : 'ACTION_REQUIRED',
        });
      }
    } catch {
      // safe fallback
    }

    // 2. Stage 2 Drinking Water OHT Vouchers (covers all 42 Kundrathur GPs cleanly)
    try {
      const waterVouchers = scope.isAll
        ? (db
            .prepare(`
              SELECT panchayat_code, panchayat_name, ward_number, asset_code,
                     retention_status, warranty_expiry_date, breach_ticket_id
              FROM v3_voucher_retentions
              WHERE work_category = 'DRINKING_WATER_OHT'
              ORDER BY completion_date DESC
              LIMIT 42
            `)
            .all() as Record<string, unknown>[])
        : (db
            .prepare(`
              SELECT panchayat_code, panchayat_name, ward_number, asset_code,
                     retention_status, warranty_expiry_date, breach_ticket_id
              FROM v3_voucher_retentions
              WHERE work_category = 'DRINKING_WATER_OHT' AND panchayat_code = ?
              ORDER BY completion_date DESC
            `)
            .all(scope.code) as Record<string, unknown>[]);

      for (const v of waterVouchers) {
        const assetId = String(v.asset_code || '');
        if (seenAssets.has(assetId)) continue;
        seenAssets.add(assetId);
        const isBreach =
          v.retention_status === 'FROZEN_BREACH' ||
          v.retention_status === 'FORFEITED_RECTIFICATION';
        records.push({
          lgd_code: String(v.panchayat_code || scope.code),
          panchayat_name: String(v.panchayat_name || scope.name),
          ward_no: Number(v.ward_number || 1),
          oht_asset_id: assetId,
          morning_water_status: isBreach ? 'DLP_BREACH_UNDER_RECTIFICATION' : 'RELEASED_ON_SCHEDULE',
          contradiction_flag: isBreach ? `YES (${String(v.breach_ticket_id || 'DLP_BREACH')})` : 'NO',
          warranty_expiry_date: String(v.warranty_expiry_date || getIstDateYmd(150)),
          fhtc_uptime_compliance: isBreach ? 'RECTIFICATION_LOCKED' : 'COMPLIANT_55LPCD',
        });
      }
    } catch {
      // safe fallback
    }

    return records;
  }

  // CM_HELPLINE_1100
  const broadcastByWard = new Map<number, number>();
  let totalBroadcastDeflected = 0;
  try {
    const bRows = db
      .prepare('SELECT ward_number, calls_deflected FROM v3_leadership_broadcasts')
      .all() as { ward_number: number; calls_deflected: number }[];
    for (const b of bRows) {
      const w = Number(b.ward_number || 0);
      const c = Number(b.calls_deflected || 0);
      broadcastByWard.set(w, (broadcastByWard.get(w) || 0) + c);
      totalBroadcastDeflected += c;
    }
  } catch {
    // safe fallback
  }

  const auditByTicket = new Map<string, string>();
  try {
    const aRows = db
      .prepare('SELECT ticket_ref, audit_status FROM v3_shg_social_audits')
      .all() as { ticket_ref: string; audit_status: string }[];
    for (const a of aRows) {
      auditByTicket.set(String(a.ticket_ref), String(a.audit_status));
    }
  } catch {
    // safe fallback
  }

  let liveTickets: ReturnType<typeof rowToTicket>[] = [];
  try {
    const rows = db
      .prepare('SELECT * FROM tickets ORDER BY created_at DESC LIMIT 60')
      .all() as Record<string, unknown>[];
    liveTickets = rows.map(rowToTicket);
  } catch {
    liveTickets = [];
  }

  if (scope.code === SOMANGALAM_CODE) {
    return liveTickets.map((t) => {
      const chUpper = String(t.channel || '').toUpperCase();
      const is2gVoice =
        chUpper.includes('VOICE') ||
        chUpper.includes('DTMF') ||
        chUpper.includes('LANDLINE') ||
        chUpper.includes('FEATURE_PHONE');
      const shgAudit = auditByTicket.get(t.ticket_id);
      const oorSakshi =
        shgAudit === 'CAG_SHIELD_VERIFIED'
          ? 'VERIFIED_SHG_CAG_SHIELD'
          : shgAudit === 'CONTESTED_CLOSURE'
            ? 'CONTESTED_BY_WARD'
            : t.status === 'CLOSED_VERIFIED'
              ? 'CITIZEN_CONFIRMED'
              : 'PENDING_VERIFICATION';

      return {
        ticket_id: t.ticket_id,
        district: 'Kancheepuram',
        block: 'Kundrathur',
        panchayat_name: SOMANGALAM_NAME,
        ward: t.ward_number,
        category: t.category,
        status: t.status,
        oor_sakshi_verified: oorSakshi,
        channel_2g_voice: is2gVoice ? 'YES_2G_VOICE_LANDLINE' : 'ESEVAI_ASSISTED',
        calls_deflected_via_broadcast: broadcastByWard.get(t.ward_number) || 0,
      };
    });
  }

  // For All 42 Block or any other Kundrathur GP, project cleanly from read-only block overview
  const overview = buildBdoBlockOverview(liveTickets);
  const filteredBlock = scope.isAll
    ? overview.block_tickets.slice(0, 45)
    : overview.block_tickets.filter((t) => t.panchayat_name === scope.name);

  return filteredBlock.map((t) => {
    const shgAudit = auditByTicket.get(t.ticket_id);
    const oorSakshi =
      shgAudit === 'CAG_SHIELD_VERIFIED'
        ? 'VERIFIED_SHG_CAG_SHIELD'
        : shgAudit === 'CONTESTED_CLOSURE'
          ? 'CONTESTED_BY_WARD'
          : t.status === 'CLOSED_VERIFIED'
            ? 'CITIZEN_CONFIRMED'
            : 'PENDING_VERIFICATION';
    const deflected =
      t.panchayat_name === SOMANGALAM_NAME
        ? broadcastByWard.get(t.ward_number) || 0
        : t.status === 'CLOSED_VERIFIED'
          ? Math.max(0, Math.round(totalBroadcastDeflected / 12))
          : 0;

    return {
      ticket_id: t.ticket_id,
      district: 'Kancheepuram',
      block: 'Kundrathur',
      panchayat_name: t.panchayat_name,
      ward: t.ward_number,
      category: t.category,
      status: t.status,
      oor_sakshi_verified: oorSakshi,
      channel_2g_voice: 'YES_2G_VOICE_LANDLINE',
      calls_deflected_via_broadcast: deflected,
    };
  });
}

function getRecentSyncLogs(db: SqliteDatabaseLike): PortalSyncLogRow[] {
  try {
    return db
      .prepare('SELECT * FROM v3_portal_sync_logs ORDER BY exported_at DESC LIMIT 12')
      .all() as PortalSyncLogRow[];
  } catch {
    return [];
  }
}

export function createV3BdoRoiRouter(db: SqliteDatabaseLike): express.Router {
  const router = express.Router();

  // 1. Live B2G Fiscal ROI Telemetry Aggregation
  router.get('/api/v3/bdo/roi-telemetry', (req, res) => {
    const rawCode = typeof req.query.panchayat_code === 'string' ? req.query.panchayat_code : '';
    const rawName = typeof req.query.panchayat_name === 'string' ? req.query.panchayat_name : '';
    const payload = computeRoiTelemetry(db, rawCode, rawName);
    return res.json(payload);
  });

  // 2. 30-Day Seasonal Preventive Planner (GET)
  router.get('/api/v3/bdo/seasonal-planner', (req, res) => {
    const rawCode = typeof req.query.panchayat_code === 'string' ? req.query.panchayat_code : '';
    const rawName = typeof req.query.panchayat_name === 'string' ? req.query.panchayat_name : '';
    const season = typeof req.query.season === 'string' ? req.query.season.trim().toUpperCase() : 'ALL';

    const scope = resolveScope(rawCode, rawName);
    const plans = querySeasonalPlans(db, scope, season);
    return res.json({
      scope: {
        panchayat_code: scope.code,
        panchayat_name: scope.name,
        is_block_wide: scope.isAll,
      },
      summary: summarizePlans(plans),
      plans,
    });
  });

  // 3. 30-Day Seasonal Preventive Planner — Refresh / Generate Preventive Orders (POST)
  router.post(
    '/api/v3/bdo/seasonal-planner/generate',
    requireRole(['BDO_OFFICIAL', 'GP_SECRETARY']),
    (req, res) => {
      const body = (req.body || {}) as Record<string, unknown>;
      const rawCode = typeof body.panchayat_code === 'string' ? body.panchayat_code : '';
      const rawName = typeof body.panchayat_name === 'string' ? body.panchayat_name : '';
      const rawSeason = typeof body.season === 'string' ? body.season.trim().toUpperCase() : 'ALL';

      const scope = resolveScope(rawCode, rawName);
      let createdCount = 0;

      if (scope.isAll) {
        // Ensure top 6 Kundrathur block GPs have active 30-day preventive orders
        const topGps = KUNDRATHUR_42_PANCHAYATS.slice(0, 6);
        for (const gp of topGps) {
          const gpScope = resolveScope('', gp);
          const before = safeQueryNumber(
            db,
            'SELECT COUNT(*) FROM v3_seasonal_plans WHERE panchayat_code = ?',
            [gpScope.code]
          );
          ensureSeasonalPlansForPanchayat(db, gpScope.code, gpScope.name);
          const after = safeQueryNumber(
            db,
            'SELECT COUNT(*) FROM v3_seasonal_plans WHERE panchayat_code = ?',
            [gpScope.code]
          );
          createdCount += Math.max(0, after - before);
        }
      } else {
        const before = safeQueryNumber(
          db,
          'SELECT COUNT(*) FROM v3_seasonal_plans WHERE panchayat_code = ?',
          [scope.code]
        );
        ensureSeasonalPlansForPanchayat(db, scope.code, scope.name);
        const after = safeQueryNumber(
          db,
          'SELECT COUNT(*) FROM v3_seasonal_plans WHERE panchayat_code = ?',
          [scope.code]
        );
        createdCount += Math.max(0, after - before);

        // If a specific season was requested, idempotently generate 1 supplemental targeted order
        if (VALID_SEASONS.has(rawSeason as SeasonWindow)) {
          const season = rawSeason as SeasonWindow;
          const prefix = deriveAssetPrefix(scope.name);
          const supId = `PLAN-${prefix}-SUP-${season.slice(0, 6)}`;
          const exists = db
            .prepare('SELECT id FROM v3_seasonal_plans WHERE id = ?')
            .get(supId) as { id: string } | undefined;

          if (!exists) {
            const seed = deterministicHash(`SUP-${scope.code}-${season}`);
            const ward = 1 + ((seed + 2) % 8);
            const nowIso = getIstTimestampString();
            const orderSeq = season === 'PRE_MONSOON_DRAINAGE' ? '04' : season === 'PRE_SUMMER_WATER_OHT' ? '05' : '06';
            const cfg =
              season === 'PRE_MONSOON_DRAINAGE'
                ? {
                    asset: `${prefix}-W${ward}-DRN-05`,
                    en: `${scope.name} Ward ${ward} Primary School & Anganwadi Storm-Drain Outlet Clearing`,
                    ta: `${scope.name} வார்டு ${ward} தொடக்கப் பள்ளி & அங்கன்வாடி மழைநீர் வடிகால் சுத்திகரிப்பு`,
                    reason: `Preventive monsoon safeguard after historical waterlogging around institutional premises in Ward ${ward}.`,
                    priority: 'CRITICAL' as PreventivePriority,
                    cost: 24500,
                    head: '15th FC Tied Grant — Sanitation',
                    days: 12,
                  }
                : season === 'PRE_SUMMER_WATER_OHT'
                  ? {
                      asset: `${prefix}-W${ward}-OHT-02`,
                      en: `${scope.name} Ward ${ward} Handpump Riser Pipe & Mini-Power Pump Chlorination Check`,
                      ta: `${scope.name} வார்டு ${ward} கைப்பம்பு குழாய் & சிறிய மின்மோட்டார் குளோரினேஷன் ஆய்வு`,
                      reason: `Pre-summer tail-end backup water source readiness check triggered by seasonal groundwater drawdown trend.`,
                      priority: 'HIGH' as PreventivePriority,
                      cost: 19500,
                      head: '15th FC Tied Grant — Drinking Water',
                      days: 18,
                    }
                  : {
                      asset: `${prefix}-W${ward}-LED-09`,
                      en: `${scope.name} Ward ${ward} Bus-Stop & Ration Shop High-Mast Junction Guy-Wire Tightening`,
                      ta: `${scope.name} வார்டு ${ward} பேருந்து நிறுத்தம் & ரேஷன் கடை உயர்கோபுர மின்விளக்கு பாதுகாப்பு ஆய்வு`,
                      reason: `Cyclone-season electrical safety inspection prioritizing women commuters and evening ration-shop lanes.`,
                      priority: 'MEDIUM' as PreventivePriority,
                      cost: 15500,
                      head: '15th FC Untied Grant',
                      days: 24,
                    };

            db.prepare(`
              INSERT OR IGNORE INTO v3_seasonal_plans (
                id, order_code, panchayat_code, panchayat_name, season_window,
                ward_number, asset_code, work_title_en, work_title_ta,
                risk_trigger_reason, priority, estimated_cost_inr, funding_head,
                target_completion_date, status, approved_at, created_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'RECOMMENDED', NULL, ?)
            `).run(
              supId,
              `PREV-${prefix}-2026-${orderSeq}`,
              scope.code,
              scope.name,
              season,
              ward,
              cfg.asset,
              cfg.en,
              cfg.ta,
              cfg.reason,
              cfg.priority,
              cfg.cost,
              cfg.head,
              getIstDateYmd(cfg.days),
              nowIso
            );
            createdCount += 1;
          }
        }
      }

      const plans = querySeasonalPlans(db, scope, rawSeason);
      return res.json({
        ok: true,
        created_count: createdCount,
        summary: summarizePlans(plans),
        plans,
      });
    }
  );

  // 4. 30-Day Seasonal Preventive Planner — Update Status (Approve / Dispatch)
  router.post(
    '/api/v3/bdo/seasonal-planner/:id/status',
    requireRole(['BDO_OFFICIAL', 'GP_SECRETARY']),
    (req, res) => {
      const id = String(req.params.id || '').trim();
      const existing = db
        .prepare('SELECT * FROM v3_seasonal_plans WHERE id = ?')
        .get(id) as SeasonalPlanRow | undefined;

      if (!existing) {
        return res.status(404).json({ ok: false, error: 'Seasonal preventive work order not found.' });
      }

      const nextStatusRaw = String(req.body?.status || '').trim().toUpperCase();
      if (nextStatusRaw !== 'APPROVED_WORK_ORDER' && nextStatusRaw !== 'DISPATCHED_TO_GP') {
        return res.status(400).json({
          ok: false,
          error: 'status must be APPROVED_WORK_ORDER or DISPATCHED_TO_GP.',
        });
      }

      const approvedAt = existing.approved_at || getIstTimestampString();
      db.prepare(`
        UPDATE v3_seasonal_plans
        SET status = ?, approved_at = ?
        WHERE id = ?
      `).run(nextStatusRaw, approvedAt, id);

      const updated = db
        .prepare('SELECT * FROM v3_seasonal_plans WHERE id = ?')
        .get(id) as SeasonalPlanRow;

      return res.json({ ok: true, plan: updated });
    }
  );

  // 5. 1-Click Multi-Portal Sync Pack — Preview
  router.get('/api/v3/bdo/portal-sync/preview', (req, res) => {
    const rawPortal = String(req.query.portal || 'E_GRAM_SWARAJ').trim().toUpperCase() as PortalTarget;
    const portal: PortalTarget = VALID_PORTALS.has(rawPortal) ? rawPortal : 'E_GRAM_SWARAJ';
    const rawCode = typeof req.query.panchayat_code === 'string' ? req.query.panchayat_code : '';
    const rawName = typeof req.query.panchayat_name === 'string' ? req.query.panchayat_name : '';

    const scope = resolveScope(rawCode, rawName);
    const fullRecords = buildPortalRecords(db, portal, scope);

    const egsCount =
      portal === 'E_GRAM_SWARAJ'
        ? fullRecords.length
        : buildPortalRecords(db, 'E_GRAM_SWARAJ', scope).length;
    const jjmisCount =
      portal === 'JJMIS'
        ? fullRecords.length
        : buildPortalRecords(db, 'JJMIS', scope).length;
    const cmCount =
      portal === 'CM_HELPLINE_1100'
        ? fullRecords.length
        : buildPortalRecords(db, 'CM_HELPLINE_1100', scope).length;

    return res.json({
      portal,
      schema_version: PORTAL_SCHEMA_VERSIONS[portal],
      panchayat_scope: scope.isAll ? ALL_BLOCK_SCOPE : scope.code,
      panchayat_label: scope.isAll ? ALL_BLOCK_LABEL : `${scope.name} GP`,
      record_count: fullRecords.length,
      portal_counts: {
        E_GRAM_SWARAJ: egsCount,
        JJMIS: jjmisCount,
        CM_HELPLINE_1100: cmCount,
      },
      sample_records: fullRecords.slice(0, 2),
      full_records: fullRecords,
      recent_sync_logs: getRecentSyncLogs(db),
    });
  });

  // 6. 1-Click Multi-Portal Sync Pack — Export & Audit Log
  router.post(
    '/api/v3/bdo/portal-sync/export',
    requireRole(['BDO_OFFICIAL', 'GP_SECRETARY']),
    (req, res) => {
      const body = (req.body || {}) as Record<string, unknown>;
      const rawPortal = String(body.portal_target || '').trim().toUpperCase() as PortalTarget;
      if (!VALID_PORTALS.has(rawPortal)) {
        return res.status(400).json({
          ok: false,
          error: 'portal_target must be E_GRAM_SWARAJ, JJMIS, or CM_HELPLINE_1100.',
        });
      }

      const rawFormat = String(body.format || 'JSON').trim().toUpperCase();
      const format: ExportFormat = rawFormat === 'CSV' ? 'CSV' : 'JSON';

      const rawCode = typeof body.panchayat_code === 'string' ? body.panchayat_code : '';
      const rawName = typeof body.panchayat_name === 'string' ? body.panchayat_name : '';
      const scope = resolveScope(rawCode, rawName);

      const records = buildPortalRecords(db, rawPortal, scope);
      const schemaVersion = PORTAL_SCHEMA_VERSIONS[rawPortal];
      const exportedAt = getIstTimestampString();
      const dateCompact = getIstDateYmd(0).replace(/-/g, '');
      const existingCount = safeQueryNumber(db, 'SELECT COUNT(*) FROM v3_portal_sync_logs');
      const seqStr = String(existingCount + 1).padStart(2, '0');
      const randTag = crypto.randomInt(10, 99);
      const syncBatchId = `SYNC-${PORTAL_SHORT_CODES[rawPortal]}-${dateCompact}-${seqStr}`;
      const logId = `SLOG-${Date.now()}-${randTag}`;
      const scopeCode = scope.isAll ? ALL_BLOCK_SCOPE : scope.code;
      const scopeLabel = scope.isAll ? ALL_BLOCK_LABEL : `${scope.name} GP`;

      db.prepare(`
        INSERT INTO v3_portal_sync_logs (
          id, sync_batch_id, portal_target, panchayat_scope, panchayat_label,
          format, record_count, schema_version, exported_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        logId,
        syncBatchId,
        rawPortal,
        scopeCode,
        scopeLabel,
        format,
        records.length,
        schemaVersion,
        exportedAt
      );

      const syncLog = db
        .prepare('SELECT * FROM v3_portal_sync_logs WHERE id = ?')
        .get(logId) as PortalSyncLogRow;

      const gpSlug = scope.isAll
        ? 'Kundrathur_All42GPs'
        : scope.name.replace(/[^A-Za-z0-9]/g, '_');
      const ext = format === 'CSV' ? 'csv' : 'json';
      const filename = `GramaVani_${PORTAL_SHORT_CODES[rawPortal]}_${gpSlug}_${dateCompact}.${ext}`;

      return res.status(201).json({
        ok: true,
        sync_log: syncLog,
        filename,
        metadata: {
          sync_batch_id: syncBatchId,
          portal_target: rawPortal,
          schema_version: schemaVersion,
          block: 'Kundrathur',
          district: 'Kancheepuram',
          state: 'Tamil Nadu',
          panchayat_scope: scopeCode,
          panchayat_label: scopeLabel,
          exported_at_ist: exportedAt,
          record_count: records.length,
        },
        records,
        recent_sync_logs: getRecentSyncLogs(db),
      });
    }
  );

  return router;
}
