import crypto from 'node:crypto';
import express from 'express';
import { requireRole } from './auth.ts';
import { KUNDRATHUR_42_PANCHAYATS } from './bdoBlockData.ts';
import type { SqliteDatabaseLike } from './db.ts';

export type V3WorkCategory =
  | 'DRINKING_WATER_OHT'
  | 'SANITATION_DRAINAGE'
  | 'STREETLIGHT'
  | 'ROADS_CULVERT';

export type V3RetentionStatus =
  | 'LOCKED_180_DLP'
  | 'FROZEN_BREACH'
  | 'FORFEITED_RECTIFICATION'
  | 'ELIGIBLE_FOR_RELEASE'
  | 'RELEASED';

export type V3ContractorStatus =
  | 'GOOD_STANDING'
  | 'WATCHLIST'
  | 'BLACKLIST_RECOMMENDED';

export interface V3ContractorRow {
  id: string;
  contractor_name: string;
  reg_code: string;
  specialty: string;
  completed_works: number;
  warranty_breaches: number;
  total_retention_held_inr: number;
  duplicate_payouts_blocked_inr: number;
  defect_score: number;
  status: V3ContractorStatus;
}

export interface V3VoucherRetentionRow {
  id: string;
  voucher_no: string;
  mbook_ref: string;
  source_ticket_id: string | null;
  panchayat_code: string;
  panchayat_name: string;
  ward_number: number;
  asset_code: string;
  work_category: V3WorkCategory;
  scheme_head: string;
  work_description_en: string;
  work_description_ta: string;
  contractor_id: string;
  contractor_name: string;
  contractor_reg_code?: string;
  gross_amount_inr: number;
  retention_pct: number;
  retention_held_inr: number;
  net_payable_inr: number;
  completion_date: string;
  warranty_expiry_date: string;
  oor_sakshi_verified: number;
  retention_status: V3RetentionStatus;
  blocked_repeat_bill_inr: number;
  breach_ticket_id: string | null;
  breach_reason: string | null;
  created_at: string;
}

export interface VoucherableTicket {
  ticket_id: string;
  ward_number: number;
  category: string;
  asset_code: string;
  work_category: V3WorkCategory;
  description_en: string;
  description_ta: string;
  status: string;
  created_at: string;
}

const SOMANGALAM_CODE = 'TN-KANCH-KUND-SOMA';
const SOMANGALAM_NAME = 'Somangalam';

const VALID_WORK_CATEGORIES: ReadonlySet<V3WorkCategory> = new Set([
  'DRINKING_WATER_OHT',
  'SANITATION_DRAINAGE',
  'STREETLIGHT',
  'ROADS_CULVERT',
]);

interface RegionalContractorTemplate {
  id: string;
  contractor_name: string;
  reg_code: string;
  specialty: string;
}

const SOMANGALAM_CONTRACTORS: readonly RegionalContractorTemplate[] = [
  {
    id: 'CONT-SOMA-101',
    contractor_name: 'Sri Murugan Borewells & Pumps',
    reg_code: 'TN-KANCH-CONT-101',
    specialty: 'OHT & Pumps',
  },
  {
    id: 'CONT-SOMA-102',
    contractor_name: 'Thamirabarani Rural Drainage Works',
    reg_code: 'TN-KANCH-CONT-102',
    specialty: 'Drainage & Sanitation',
  },
  {
    id: 'CONT-SOMA-103',
    contractor_name: 'Vetri LED & Civic Electricals',
    reg_code: 'TN-KANCH-CONT-103',
    specialty: 'LED Streetlights',
  },
  {
    id: 'CONT-SOMA-104',
    contractor_name: 'Kaveri Grama Infra Builders',
    reg_code: 'TN-KANCH-CONT-104',
    specialty: 'OHT & Pumps',
  },
];

const REGIONAL_CONTRACTOR_POOL: readonly RegionalContractorTemplate[] = [
  {
    id: 'CONT-KUND-201',
    contractor_name: 'Pallava Water Works',
    reg_code: 'TN-KANCH-CONT-201',
    specialty: 'OHT & Pumps',
  },
  {
    id: 'CONT-KUND-202',
    contractor_name: 'Chozha Rural Infra',
    reg_code: 'TN-KANCH-CONT-202',
    specialty: 'Roads & Culverts',
  },
  {
    id: 'CONT-KUND-203',
    contractor_name: 'Kanchi Solar & LED Systems',
    reg_code: 'TN-KANCH-CONT-203',
    specialty: 'LED Streetlights',
  },
  {
    id: 'CONT-KUND-204',
    contractor_name: 'Adayar Drainage Contractors',
    reg_code: 'TN-KANCH-CONT-204',
    specialty: 'Drainage & Sanitation',
  },
  {
    id: 'CONT-KUND-205',
    contractor_name: 'Sri Balaji Borewells',
    reg_code: 'TN-KANCH-CONT-205',
    specialty: 'OHT & Pumps',
  },
  {
    id: 'CONT-KUND-206',
    contractor_name: 'Palar Civic Builders',
    reg_code: 'TN-KANCH-CONT-206',
    specialty: 'Roads & Culverts',
  },
  {
    id: 'CONT-KUND-207',
    contractor_name: 'Vandalur Electro-Mech',
    reg_code: 'TN-KANCH-CONT-207',
    specialty: 'LED Streetlights',
  },
  {
    id: 'CONT-KUND-208',
    contractor_name: 'Thiruneermalai Infra Works',
    reg_code: 'TN-KANCH-CONT-208',
    specialty: 'Drainage & Sanitation',
  },
  {
    id: 'CONT-KUND-209',
    contractor_name: 'Chembarambakkam Pipe & Valve Co.',
    reg_code: 'TN-KANCH-CONT-209',
    specialty: 'OHT & Pumps',
  },
  {
    id: 'CONT-KUND-210',
    contractor_name: 'Oragadam Grama Electricals',
    reg_code: 'TN-KANCH-CONT-210',
    specialty: 'LED Streetlights',
  },
  {
    id: 'CONT-KUND-211',
    contractor_name: 'Poonamallee Civil Works',
    reg_code: 'TN-KANCH-CONT-211',
    specialty: 'Roads & Culverts',
  },
  {
    id: 'CONT-KUND-212',
    contractor_name: 'Sriperumbudur Water Systems',
    reg_code: 'TN-KANCH-CONT-212',
    specialty: 'OHT & Pumps',
  },
];

function deterministicHash(str: string): number {
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function formatDateYmd(daysOffset: number): string {
  const istMs = Date.now() + 5.5 * 60 * 60 * 1000 + daysOffset * 86400 * 1000;
  return new Date(istMs).toISOString().slice(0, 10);
}

function addDaysYmd(ymd: string, days: number): string {
  const parsed = Date.parse(`${ymd}T00:00:00.000Z`);
  if (Number.isNaN(parsed)) {
    return formatDateYmd(days);
  }
  return new Date(parsed + days * 86400 * 1000).toISOString().slice(0, 10);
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

const VALID_KUNDRATHUR_CODE_TO_NAME: ReadonlyMap<string, string> = new Map(
  KUNDRATHUR_42_PANCHAYATS.map((gp) => {
    const code =
      gp === 'Somangalam'
        ? SOMANGALAM_CODE
        : `TN-KANCH-KUND-${gp.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 16)}`;
    return [code, gp];
  })
);

function normalizePanchayatCode(rawCode?: string | null, rawName?: string | null): string {
  const codeTrim = String(rawCode || '').trim().toUpperCase();
  if (codeTrim === 'ALL' || codeTrim === 'ALL_42') return 'ALL';
  if (codeTrim === 'TN-KANCH-KUND-SOMANGALAM') return SOMANGALAM_CODE;
  if (VALID_KUNDRATHUR_CODE_TO_NAME.has(codeTrim)) {
    return codeTrim;
  }
  const cleanName = String(rawName || '').trim();
  if (!cleanName || cleanName.toLowerCase().startsWith('somangalam')) {
    return SOMANGALAM_CODE;
  }
  const slug = cleanName.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 16);
  const candidate = `TN-KANCH-KUND-${slug || 'SOMA'}`;
  return VALID_KUNDRATHUR_CODE_TO_NAME.has(candidate) ? candidate : SOMANGALAM_CODE;
}

function schemeHeadForCategory(category: V3WorkCategory): string {
  switch (category) {
    case 'DRINKING_WATER_OHT':
      return '15th FC Tied Grant — Drinking Water (60%)';
    case 'SANITATION_DRAINAGE':
      return '15th FC Tied Grant — Sanitation (60%)';
    case 'STREETLIGHT':
    case 'ROADS_CULVERT':
      return '15th FC Untied Grant (40%)';
  }
}

function mapTicketCategoryToWorkCategory(catText: string, descText: string): V3WorkCategory {
  const combined = `${catText} ${descText}`.toLowerCase();
  if (/light|lamp|\bled\b|pole|tangedco|electric/.test(combined)) return 'STREETLIGHT';
  if (/drain|sanit|toilet|wash|silt|waste|sewage/.test(combined)) return 'SANITATION_DRAINAGE';
  if (/road|culvert|pothole|bitumen|causeway/.test(combined)) return 'ROADS_CULVERT';
  return 'DRINKING_WATER_OHT';
}

function ensureContractorInserted(
  db: SqliteDatabaseLike,
  c: RegionalContractorTemplate
): void {
  db.prepare(`
    INSERT OR IGNORE INTO v3_contractor_ledger (
      id, contractor_name, reg_code, specialty,
      completed_works, warranty_breaches, total_retention_held_inr,
      duplicate_payouts_blocked_inr, defect_score, status
    ) VALUES (?, ?, ?, ?, 0, 0, 0, 0, 0, 'GOOD_STANDING')
  `).run(c.id, c.contractor_name, c.reg_code, c.specialty);
}

export function initV3TreasuryTables(db: SqliteDatabaseLike): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS v3_contractor_ledger (
      id TEXT PRIMARY KEY,
      contractor_name TEXT NOT NULL,
      reg_code TEXT UNIQUE NOT NULL,
      specialty TEXT NOT NULL,
      completed_works INTEGER DEFAULT 0,
      warranty_breaches INTEGER DEFAULT 0,
      total_retention_held_inr INTEGER DEFAULT 0,
      duplicate_payouts_blocked_inr INTEGER DEFAULT 0,
      defect_score INTEGER DEFAULT 0,
      status TEXT DEFAULT 'GOOD_STANDING'
    );

    CREATE TABLE IF NOT EXISTS v3_voucher_retentions (
      id TEXT PRIMARY KEY,
      voucher_no TEXT UNIQUE NOT NULL,
      mbook_ref TEXT NOT NULL,
      source_ticket_id TEXT,
      panchayat_code TEXT NOT NULL,
      panchayat_name TEXT NOT NULL,
      ward_number INTEGER NOT NULL,
      asset_code TEXT NOT NULL,
      work_category TEXT NOT NULL,
      scheme_head TEXT NOT NULL,
      work_description_en TEXT NOT NULL,
      work_description_ta TEXT NOT NULL,
      contractor_id TEXT NOT NULL,
      contractor_name TEXT NOT NULL,
      gross_amount_inr INTEGER NOT NULL,
      retention_pct INTEGER NOT NULL,
      retention_held_inr INTEGER NOT NULL,
      net_payable_inr INTEGER NOT NULL,
      completion_date TEXT NOT NULL,
      warranty_expiry_date TEXT NOT NULL,
      oor_sakshi_verified INTEGER DEFAULT 1,
      retention_status TEXT NOT NULL,
      blocked_repeat_bill_inr INTEGER DEFAULT 0,
      breach_ticket_id TEXT,
      breach_reason TEXT,
      created_at TEXT NOT NULL
    );
  `);

  // Seed Somangalam primary contractors and 4 vouchers idempotently
  for (const c of SOMANGALAM_CONTRACTORS) {
    ensureContractorInserted(db, c);
  }

  const somaCount = db
    .prepare('SELECT COUNT(*) as cnt FROM v3_voucher_retentions WHERE panchayat_code = ?')
    .get(SOMANGALAM_CODE) as { cnt: number };

  if (!somaCount || Number(somaCount.cnt) === 0) {
    const insertVoucher = db.prepare(`
      INSERT INTO v3_voucher_retentions (
        id, voucher_no, mbook_ref, source_ticket_id, panchayat_code, panchayat_name,
        ward_number, asset_code, work_category, scheme_head,
        work_description_en, work_description_ta,
        contractor_id, contractor_name,
        gross_amount_inr, retention_pct, retention_held_inr, net_payable_inr,
        completion_date, warranty_expiry_date, oor_sakshi_verified,
        retention_status, blocked_repeat_bill_inr, breach_ticket_id, breach_reason, created_at
      ) VALUES (
        ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?
      )
    `);

    const nowIso = new Date().toISOString();

    const c1Date = formatDateYmd(-38);
    insertVoucher.run(
      'VCH-SOMA-041',
      '15FC-SOMA-2026-041',
      'MB-14 / Pg 22',
      'GV-2026-0301',
      SOMANGALAM_CODE,
      SOMANGALAM_NAME,
      4,
      'SOMA-W4-OHT-01',
      'DRINKING_WATER_OHT',
      schemeHeadForCategory('DRINKING_WATER_OHT'),
      'Ward 4 OHT 7.5 HP Motor Rewinding & Starter Panel Replacement',
      'வார்டு 4 மேல்நிலை நீர்த்தேக்கத் தொட்டி 7.5 HP மோட்டார் ரீவைண்டிங் மற்றும் ஸ்டார்ட்டர் பேனல் பணி',
      'CONT-SOMA-101',
      'Sri Murugan Borewells & Pumps',
      42000,
      10,
      4200,
      37800,
      c1Date,
      addDaysYmd(c1Date, 180),
      'FROZEN_BREACH',
      42000,
      'GV-2026-0301',
      'Repeat motor trip & dry tail-end taps in Ward 4 within 38 days of 180-day DLP. Duplicate bill frozen.',
      nowIso
    );

    const c2Date = formatDateYmd(-22);
    insertVoucher.run(
      'VCH-SOMA-042',
      '15FC-SOMA-2026-042',
      'MB-14 / Pg 29',
      null,
      SOMANGALAM_CODE,
      SOMANGALAM_NAME,
      2,
      'SOMA-W2-DRN-03',
      'SANITATION_DRAINAGE',
      schemeHeadForCategory('SANITATION_DRAINAGE'),
      'Ward 2 Storm-Water Drain Desilting & RCC Cover Slab Replacement',
      'வார்டு 2 மழைநீர் வடிகால் தூர்வாருதல் மற்றும் கான்கிரீட் மூடி சிலாப் அமைத்தல்',
      'CONT-SOMA-102',
      'Thamirabarani Rural Drainage Works',
      36000,
      10,
      3600,
      32400,
      c2Date,
      addDaysYmd(c2Date, 180),
      'LOCKED_180_DLP',
      0,
      null,
      null,
      nowIso
    );

    const c3Date = formatDateYmd(-15);
    insertVoucher.run(
      'VCH-SOMA-043',
      '15FC-SOMA-2026-043',
      'MB-15 / Pg 08',
      null,
      SOMANGALAM_CODE,
      SOMANGALAM_NAME,
      5,
      'SOMA-W5-LED-08',
      'STREETLIGHT',
      schemeHeadForCategory('STREETLIGHT'),
      'Ward 5 Solar LED Streetlight Pole & Automatic Timer Relay Replacement',
      'வார்டு 5 சூரியசக்தி LED தெருவிளக்கு கம்பம் மற்றும் தானியங்கி டைமர் ரிலே மாற்றும் பணி',
      'CONT-SOMA-103',
      'Vetri LED & Civic Electricals',
      18000,
      5,
      900,
      17100,
      c3Date,
      addDaysYmd(c3Date, 180),
      'LOCKED_180_DLP',
      0,
      null,
      null,
      nowIso
    );

    const c4Date = formatDateYmd(-192);
    insertVoucher.run(
      'VCH-SOMA-044',
      '15FC-SOMA-2026-044',
      'MB-12 / Pg 47',
      null,
      SOMANGALAM_CODE,
      SOMANGALAM_NAME,
      1,
      'SOMA-W1-OHT-01',
      'DRINKING_WATER_OHT',
      schemeHeadForCategory('DRINKING_WATER_OHT'),
      'Ward 1 OHT Chlorination Valve & Main Distribution Pipeline Leak Repair',
      'வார்டு 1 மேல்நிலைத் தொட்டி குளோரினேஷன் வால்வு மற்றும் பிரதான குடிநீர் குழாய் கசிவு சீரமைப்பு',
      'CONT-SOMA-104',
      'Kaveri Grama Infra Builders',
      24000,
      10,
      2400,
      21600,
      c4Date,
      addDaysYmd(c4Date, 180),
      'ELIGIBLE_FOR_RELEASE',
      0,
      null,
      null,
      nowIso
    );
  }

  syncContractorMetrics(db);
}

export function ensurePanchayatTreasury(
  db: SqliteDatabaseLike,
  panchayatCode: string,
  panchayatName: string
): void {
  const normCode = normalizePanchayatCode(panchayatCode, panchayatName);
  if (normCode === 'ALL' || normCode === SOMANGALAM_CODE) return;
  const canonicalGpName = VALID_KUNDRATHUR_CODE_TO_NAME.get(normCode);
  if (!canonicalGpName) return;

  const existing = db
    .prepare('SELECT COUNT(*) as cnt FROM v3_voucher_retentions WHERE panchayat_code = ?')
    .get(normCode) as { cnt: number };

  if (existing && Number(existing.cnt) > 0) return;

  const cleanName = canonicalGpName;
  const prefix = deriveAssetPrefix(cleanName);
  const seed = deterministicHash(`V3-TREASURY-${normCode}-${cleanName}`);

  const poolLen = REGIONAL_CONTRACTOR_POOL.length;
  const idx0 = seed % poolLen;
  const idx1 = (idx0 + 3 + ((seed >> 4) % 3)) % poolLen;
  const idx2 = (idx1 + 3 + ((seed >> 8) % 3)) % poolLen;

  const picked = [
    REGIONAL_CONTRACTOR_POOL[idx0],
    REGIONAL_CONTRACTOR_POOL[idx1],
    REGIONAL_CONTRACTOR_POOL[idx2],
  ];

  for (const c of picked) {
    ensureContractorInserted(db, c);
  }

  const w1 = 1 + (seed % 4);
  const w2 = 1 + ((seed >> 3) % 6);
  const w3 = 1 + ((seed >> 6) % 7);

  const gross1 = 28000 + ((seed % 11) * 3500);
  const ret1 = Math.round(gross1 * 0.1);
  const daysAgo1 = 18 + (seed % 42);
  const compDate1 = formatDateYmd(-daysAgo1);

  const gross2 = 22000 + (((seed >> 5) % 9) * 2500);
  const ret2 = Math.round(gross2 * 0.1);
  const daysAgo2 = 12 + ((seed >> 3) % 34);
  const compDate2 = formatDateYmd(-daysAgo2);

  const gross3 = 16000 + (((seed >> 9) % 7) * 2000);
  const ret3 = Math.round(gross3 * 0.05);
  const daysAgo3 = 186 + ((seed >> 7) % 28);
  const compDate3 = formatDateYmd(-daysAgo3);

  const mbookBase = 20 + (seed % 35);
  const seqBase = 10 + (seed % 70);
  const nowIso = new Date().toISOString();

  const insertVoucher = db.prepare(`
    INSERT OR IGNORE INTO v3_voucher_retentions (
      id, voucher_no, mbook_ref, source_ticket_id, panchayat_code, panchayat_name,
      ward_number, asset_code, work_category, scheme_head,
      work_description_en, work_description_ta,
      contractor_id, contractor_name,
      gross_amount_inr, retention_pct, retention_held_inr, net_payable_inr,
      completion_date, warranty_expiry_date, oor_sakshi_verified,
      retention_status, blocked_repeat_bill_inr, breach_ticket_id, breach_reason, created_at
    ) VALUES (
      ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?
    )
  `);

  insertVoucher.run(
    `VCH-${prefix}-${seqBase}1`,
    `15FC-${prefix}-2026-${String(seqBase + 1).padStart(3, '0')}`,
    `MB-${mbookBase} / Pg ${10 + (seed % 40)}`,
    normCode,
    cleanName,
    w1,
    `${prefix}-W${w1}-OHT-01`,
    'DRINKING_WATER_OHT',
    schemeHeadForCategory('DRINKING_WATER_OHT'),
    `${cleanName} Ward ${w1} OHT Submersible Pump & Control Starter Overhaul`,
    `${cleanName} வார்டு ${w1} மேல்நிலைத் தொட்டி மோட்டார் மற்றும் ஸ்டார்ட்டர் பராமரிப்பு பணி`,
    picked[0].id,
    picked[0].contractor_name,
    gross1,
    10,
    ret1,
    gross1 - ret1,
    compDate1,
    addDaysYmd(compDate1, 180),
    'FROZEN_BREACH',
    gross1,
    `GV-KDR-${prefix.slice(0, 3)}-${120 + (seed % 70)}`,
    `Repeat breakdown reported in ${cleanName} Ward ${w1} within ${daysAgo1} days of 180-day DLP. Duplicate bill frozen.`,
    nowIso
  );

  insertVoucher.run(
    `VCH-${prefix}-${seqBase}2`,
    `15FC-${prefix}-2026-${String(seqBase + 2).padStart(3, '0')}`,
    `MB-${mbookBase} / Pg ${22 + (seed % 30)}`,
    normCode,
    cleanName,
    w2,
    `${prefix}-W${w2}-DRN-02`,
    'SANITATION_DRAINAGE',
    schemeHeadForCategory('SANITATION_DRAINAGE'),
    `${cleanName} Ward ${w2} Greywater Storm Drain Desilting & Culvert Grating`,
    `${cleanName} வார்டு ${w2} மழைநீர் வடிகால் தூர்வாருதல் மற்றும் கல்வெர்ட் கம்பி வலை அமைத்தல்`,
    picked[1].id,
    picked[1].contractor_name,
    gross2,
    10,
    ret2,
    gross2 - ret2,
    compDate2,
    addDaysYmd(compDate2, 180),
    'LOCKED_180_DLP',
    0,
    null,
    null,
    nowIso
  );

  insertVoucher.run(
    `VCH-${prefix}-${seqBase}3`,
    `15FC-${prefix}-2026-${String(seqBase + 3).padStart(3, '0')}`,
    `MB-${mbookBase - 2} / Pg ${31 + (seed % 25)}`,
    normCode,
    cleanName,
    w3,
    `${prefix}-W${w3}-LED-01`,
    'STREETLIGHT',
    schemeHeadForCategory('STREETLIGHT'),
    `${cleanName} Ward ${w3} LED Streetlight Fixtures & Feeder Timer Commissioning`,
    `${cleanName} வார்டு ${w3} LED தெருவிளக்கு மற்றும் பீடர் டைமர் பொருத்தும் பணி`,
    picked[2].id,
    picked[2].contractor_name,
    gross3,
    5,
    ret3,
    gross3 - ret3,
    compDate3,
    addDaysYmd(compDate3, 180),
    'ELIGIBLE_FOR_RELEASE',
    0,
    null,
    null,
    nowIso
  );
}

export function syncContractorMetrics(db: SqliteDatabaseLike): void {
  const contractors = db
    .prepare('SELECT id FROM v3_contractor_ledger')
    .all() as { id: string }[];

  const aggStmt = db.prepare(`
    SELECT
      COUNT(*) as completed_works,
      SUM(CASE WHEN retention_status IN ('FROZEN_BREACH', 'FORFEITED_RECTIFICATION') THEN 1 ELSE 0 END) as warranty_breaches,
      SUM(CASE WHEN retention_status = 'FORFEITED_RECTIFICATION' THEN 1 ELSE 0 END) as forfeited_count,
      COALESCE(SUM(CASE WHEN retention_status IN ('LOCKED_180_DLP', 'FROZEN_BREACH', 'ELIGIBLE_FOR_RELEASE') THEN retention_held_inr ELSE 0 END), 0) as total_retention_held_inr,
      COALESCE(SUM(blocked_repeat_bill_inr), 0) as duplicate_payouts_blocked_inr
    FROM v3_voucher_retentions
    WHERE contractor_id = ?
  `);

  const updateStmt = db.prepare(`
    UPDATE v3_contractor_ledger
    SET completed_works = ?,
        warranty_breaches = ?,
        total_retention_held_inr = ?,
        duplicate_payouts_blocked_inr = ?,
        defect_score = ?,
        status = ?
    WHERE id = ?
  `);

  for (const c of contractors) {
    const row = aggStmt.get(c.id) as {
      completed_works: number;
      warranty_breaches: number;
      forfeited_count: number;
      total_retention_held_inr: number;
      duplicate_payouts_blocked_inr: number;
    };

    const completed = Number(row?.completed_works || 0);
    const breaches = Number(row?.warranty_breaches || 0);
    const forfeited = Number(row?.forfeited_count || 0);
    const held = Number(row?.total_retention_held_inr || 0);
    const blocked = Number(row?.duplicate_payouts_blocked_inr || 0);
    const defectScore = Math.min(100, breaches * 45 + forfeited * 25);
    const status: V3ContractorStatus =
      defectScore >= 70
        ? 'BLACKLIST_RECOMMENDED'
        : defectScore >= 40
          ? 'WATCHLIST'
          : 'GOOD_STANDING';

    updateStmt.run(completed, breaches, held, blocked, defectScore, status, c.id);
  }
}

export function getVoucherableCompletedTickets(db: SqliteDatabaseLike): VoucherableTicket[] {
  try {
    const linkedRows = db
      .prepare(
        'SELECT source_ticket_id FROM v3_voucher_retentions WHERE source_ticket_id IS NOT NULL'
      )
      .all() as { source_ticket_id: string }[];
    const linkedSet = new Set(linkedRows.map((r) => String(r.source_ticket_id)));

    const ticketRows = db
      .prepare(`
        SELECT ticket_id, ward_number, category, asset_id, asset_code,
               transcript_english, summary_ta, status, created_at
        FROM tickets
        WHERE status IN ('CLOSED_VERIFIED', 'PENDING_CITIZEN_VERIFICATION', 'VALIDATED_ROUTED')
        ORDER BY
          CASE status
            WHEN 'CLOSED_VERIFIED' THEN 1
            WHEN 'PENDING_CITIZEN_VERIFICATION' THEN 2
            ELSE 3
          END ASC,
          created_at DESC
        LIMIT 12
      `)
      .all() as Record<string, unknown>[];

    const out: VoucherableTicket[] = [];
    for (const r of ticketRows) {
      const tid = String(r.ticket_id);
      if (linkedSet.has(tid)) continue;
      const ward = Number(r.ward_number || 1);
      const cat = String(r.category || 'Drinking Water');
      const descEn = String(r.transcript_english || cat);
      const descTa = String(r.summary_ta || descEn);
      const workCat = mapTicketCategoryToWorkCategory(cat, descEn);
      const suffix =
        workCat === 'DRINKING_WATER_OHT'
          ? 'OHT'
          : workCat === 'SANITATION_DRAINAGE'
            ? 'DRN'
            : workCat === 'STREETLIGHT'
              ? 'LED'
              : 'RD';
      const assetCode = String(r.asset_code || r.asset_id || `SOMA-W${ward}-${suffix}-01`);

      out.push({
        ticket_id: tid,
        ward_number: ward,
        category: cat,
        asset_code: assetCode,
        work_category: workCat,
        description_en: `Ward ${ward} — ${cat}: ${descEn.slice(0, 120)}`,
        description_ta: descTa.slice(0, 160),
        status: String(r.status),
        created_at: String(r.created_at || ''),
      });
    }
    return out;
  } catch (err) {
    console.warn('[v3TreasuryLock] getVoucherableCompletedTickets skipped safely:', err);
    return [];
  }
}

function summarizeVouchers(vouchers: V3VoucherRetentionRow[]) {
  const activeLocks = vouchers.filter((v) => v.retention_status === 'LOCKED_180_DLP').length;
  const frozenBreaches = vouchers.filter((v) => v.retention_status === 'FROZEN_BREACH').length;
  const forfeitedCount = vouchers.filter(
    (v) => v.retention_status === 'FORFEITED_RECTIFICATION'
  ).length;
  const eligibleRelease = vouchers.filter(
    (v) => v.retention_status === 'ELIGIBLE_FOR_RELEASE'
  ).length;
  const releasedCount = vouchers.filter((v) => v.retention_status === 'RELEASED').length;

  const totalRetentionHeld = vouchers
    .filter((v) =>
      ['LOCKED_180_DLP', 'FROZEN_BREACH', 'ELIGIBLE_FOR_RELEASE'].includes(v.retention_status)
    )
    .reduce((sum, v) => sum + Number(v.retention_held_inr || 0), 0);

  const duplicateBlocked = vouchers.reduce(
    (sum, v) => sum + Number(v.blocked_repeat_bill_inr || 0),
    0
  );

  const grossCertified = vouchers.reduce((sum, v) => sum + Number(v.gross_amount_inr || 0), 0);

  return {
    total_vouchers: vouchers.length,
    active_180_locks: activeLocks,
    frozen_breaches: frozenBreaches,
    forfeited_count: forfeitedCount,
    eligible_for_release: eligibleRelease,
    released_count: releasedCount,
    total_retention_held_inr: totalRetentionHeld,
    duplicate_payouts_blocked_inr: duplicateBlocked,
    gross_certified_inr: grossCertified,
  };
}

function buildOverviewPayload(
  db: SqliteDatabaseLike,
  rawCode?: string | null,
  rawName?: string | null
) {
  const normCode = normalizePanchayatCode(rawCode, rawName);
  const cleanName =
    normCode === 'ALL'
      ? 'All 42 Kundrathur Block GPs'
      : normCode === SOMANGALAM_CODE
        ? SOMANGALAM_NAME
        : String(rawName || normCode.replace('TN-KANCH-KUND-', '')).trim();

  if (normCode !== 'ALL') {
    ensurePanchayatTreasury(db, normCode, cleanName);
  }

  syncContractorMetrics(db);

  const allVouchers = db
    .prepare(`
      SELECT v.*, c.reg_code AS contractor_reg_code
      FROM v3_voucher_retentions v
      LEFT JOIN v3_contractor_ledger c ON c.id = v.contractor_id
      ORDER BY
        CASE v.retention_status
          WHEN 'FROZEN_BREACH' THEN 1
          WHEN 'LOCKED_180_DLP' THEN 2
          WHEN 'ELIGIBLE_FOR_RELEASE' THEN 3
          WHEN 'FORFEITED_RECTIFICATION' THEN 4
          ELSE 5
        END ASC,
        v.completion_date DESC,
        v.created_at DESC
    `)
    .all() as V3VoucherRetentionRow[];

  const scopedVouchers =
    normCode === 'ALL'
      ? allVouchers
      : allVouchers.filter((v) => v.panchayat_code === normCode);

  const allContractors = db
    .prepare(`
      SELECT * FROM v3_contractor_ledger
      ORDER BY defect_score DESC, duplicate_payouts_blocked_inr DESC, contractor_name ASC
    `)
    .all() as V3ContractorRow[];

  let scopedContractors: V3ContractorRow[];
  if (normCode === 'ALL') {
    scopedContractors = allContractors.filter((c) => c.completed_works > 0);
  } else {
    // Compute scoped contractor metrics strictly for the selected GP so numbers match the GP table 1:1
    const byContractor = new Map<string, V3VoucherRetentionRow[]>();
    for (const v of scopedVouchers) {
      const list = byContractor.get(v.contractor_id) || [];
      list.push(v);
      byContractor.set(v.contractor_id, list);
    }

    scopedContractors = allContractors
      .filter((c) => byContractor.has(c.id))
      .map((c) => {
        const rows = byContractor.get(c.id) || [];
        const breaches = rows.filter(
          (r) =>
            r.retention_status === 'FROZEN_BREACH' ||
            r.retention_status === 'FORFEITED_RECTIFICATION'
        ).length;
        const forfeited = rows.filter(
          (r) => r.retention_status === 'FORFEITED_RECTIFICATION'
        ).length;
        const held = rows
          .filter((r) =>
            ['LOCKED_180_DLP', 'FROZEN_BREACH', 'ELIGIBLE_FOR_RELEASE'].includes(
              r.retention_status
            )
          )
          .reduce((s, r) => s + Number(r.retention_held_inr || 0), 0);
        const blocked = rows.reduce((s, r) => s + Number(r.blocked_repeat_bill_inr || 0), 0);
        const score = Math.min(100, breaches * 45 + forfeited * 25);
        const standing: V3ContractorStatus =
          score >= 70
            ? 'BLACKLIST_RECOMMENDED'
            : score >= 40
              ? 'WATCHLIST'
              : 'GOOD_STANDING';

        return {
          ...c,
          completed_works: rows.length,
          warranty_breaches: breaches,
          total_retention_held_inr: held,
          duplicate_payouts_blocked_inr: blocked,
          defect_score: score,
          status: standing,
        };
      })
      .sort(
        (a, b) =>
          b.defect_score - a.defect_score ||
          b.duplicate_payouts_blocked_inr - a.duplicate_payouts_blocked_inr
      );
  }

  const scopedSummary = summarizeVouchers(scopedVouchers);
  const blockWideSummary = summarizeVouchers(allVouchers);

  return {
    scope: {
      panchayat_code: normCode,
      panchayat_name: cleanName,
      is_block_wide: normCode === 'ALL',
    },
    summary: {
      ...scopedSummary,
      watchlist_or_blacklist_count: scopedContractors.filter(
        (c) => c.status === 'WATCHLIST' || c.status === 'BLACKLIST_RECOMMENDED'
      ).length,
    },
    vouchers: scopedVouchers,
    contractors: scopedContractors,
    block_wide_summary: {
      ...blockWideSummary,
      watchlist_or_blacklist_count: allContractors.filter(
        (c) => c.status === 'WATCHLIST' || c.status === 'BLACKLIST_RECOMMENDED'
      ).length,
    },
    unvouchered_tickets:
      normCode === SOMANGALAM_CODE || normCode === 'ALL'
        ? getVoucherableCompletedTickets(db)
        : [],
  };
}

export function createV3TreasuryRouter(db: SqliteDatabaseLike): express.Router {
  const router = express.Router();

  // 1. GET /api/v3/treasury/overview
  router.get('/api/v3/treasury/overview', (req, res) => {
    const rawCode = typeof req.query.panchayat_code === 'string' ? req.query.panchayat_code : '';
    const rawName = typeof req.query.panchayat_name === 'string' ? req.query.panchayat_name : '';
    const payload = buildOverviewPayload(db, rawCode, rawName);
    return res.json(payload);
  });

  // 2. POST /api/v3/treasury/vouchers (RBAC: GP Secretary or BDO)
  router.post(
    '/api/v3/treasury/vouchers',
    requireRole(['GP_SECRETARY', 'BDO_OFFICIAL']),
    (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const panchayatCode = normalizePanchayatCode(
      typeof body.panchayat_code === 'string' ? body.panchayat_code : SOMANGALAM_CODE,
      typeof body.panchayat_name === 'string' ? body.panchayat_name : SOMANGALAM_NAME
    );
    const panchayatName =
      String(body.panchayat_name || SOMANGALAM_NAME).trim().slice(0, 80) || SOMANGALAM_NAME;

    const wardNumber = Number(body.ward_number);
    if (!Number.isInteger(wardNumber) || wardNumber < 1 || wardNumber > 99) {
      return res.status(400).json({ ok: false, error: 'Valid ward_number (1-99) is required.' });
    }

    const workCategory = String(body.work_category || 'DRINKING_WATER_OHT').trim().toUpperCase() as V3WorkCategory;
    if (!VALID_WORK_CATEGORIES.has(workCategory)) {
      return res.status(400).json({ ok: false, error: 'Invalid work_category value.' });
    }

    const grossAmount = Math.round(Number(body.gross_amount_inr));
    if (!Number.isFinite(grossAmount) || grossAmount < 500 || grossAmount > 50000000) {
      return res.status(400).json({
        ok: false,
        error: 'Gross amount must be between ₹500 and ₹5,00,00,000.',
      });
    }

    const retentionPct = Number(body.retention_pct) === 5 ? 5 : 10;
    const retentionHeld = Math.round((grossAmount * retentionPct) / 100);
    const netPayable = grossAmount - retentionHeld;

    const prefix = deriveAssetPrefix(panchayatName);
    const assetSuffix =
      workCategory === 'DRINKING_WATER_OHT'
        ? 'OHT'
        : workCategory === 'SANITATION_DRAINAGE'
          ? 'DRN'
          : workCategory === 'STREETLIGHT'
            ? 'LED'
            : 'RD';
    const assetCode =
      String(body.asset_code || '').trim().toUpperCase().slice(0, 40) ||
      `${prefix}-W${wardNumber}-${assetSuffix}-01`;

    const descEn = String(body.work_description_en || '').trim().slice(0, 240);
    if (descEn.length < 4) {
      return res.status(400).json({
        ok: false,
        error: 'Work description (at least 4 characters) is required.',
      });
    }
    const descTa =
      String(body.work_description_ta || '').trim().slice(0, 260) ||
      `வார்டு ${wardNumber} — ${descEn}`;

    const requestedContractorId = String(body.contractor_id || '').trim();
    let contractorRow = requestedContractorId
      ? (db
          .prepare('SELECT id, contractor_name, reg_code FROM v3_contractor_ledger WHERE id = ?')
          .get(requestedContractorId) as
          | { id: string; contractor_name: string; reg_code: string }
          | undefined)
      : undefined;

    if (!contractorRow) {
      contractorRow = db
        .prepare('SELECT id, contractor_name, reg_code FROM v3_contractor_ledger ORDER BY id ASC LIMIT 1')
        .get() as { id: string; contractor_name: string; reg_code: string };
    }

    const sourceTicketId =
      typeof body.source_ticket_id === 'string' && body.source_ticket_id.trim()
        ? body.source_ticket_id.trim().slice(0, 40)
        : null;

    const existingCnt = (
      db.prepare('SELECT COUNT(*) as cnt FROM v3_voucher_retentions').get() as { cnt: number }
    ).cnt;
    const seqNum = 45 + Number(existingCnt || 0);
    const randSuffix = crypto.randomInt(10, 99);
    const id = `VCH-${prefix}-${seqNum}${randSuffix}`;
    const voucherNo = `15FC-${prefix}-2026-${String(seqNum).padStart(3, '0')}`;
    const mbookRef =
      String(body.mbook_ref || '').trim().slice(0, 40) ||
      `MB-${15 + (seqNum % 12)} / Pg ${String(10 + (seqNum % 80)).padStart(2, '0')}`;

    const completionDate = formatDateYmd(0);
    const warrantyExpiry = addDaysYmd(completionDate, 180);
    const createdAt = new Date().toISOString();

    db.prepare(`
      INSERT INTO v3_voucher_retentions (
        id, voucher_no, mbook_ref, source_ticket_id, panchayat_code, panchayat_name,
        ward_number, asset_code, work_category, scheme_head,
        work_description_en, work_description_ta,
        contractor_id, contractor_name,
        gross_amount_inr, retention_pct, retention_held_inr, net_payable_inr,
        completion_date, warranty_expiry_date, oor_sakshi_verified,
        retention_status, blocked_repeat_bill_inr, breach_ticket_id, breach_reason, created_at
      ) VALUES (
        ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'LOCKED_180_DLP', 0, NULL, NULL, ?
      )
    `).run(
      id,
      voucherNo,
      mbookRef,
      sourceTicketId,
      panchayatCode,
      panchayatName,
      wardNumber,
      assetCode,
      workCategory,
      schemeHeadForCategory(workCategory),
      descEn,
      descTa,
      contractorRow.id,
      contractorRow.contractor_name,
      grossAmount,
      retentionPct,
      retentionHeld,
      netPayable,
      completionDate,
      warrantyExpiry,
      createdAt
    );

    syncContractorMetrics(db);

    const voucher = db
      .prepare(`
        SELECT v.*, c.reg_code AS contractor_reg_code
        FROM v3_voucher_retentions v
        LEFT JOIN v3_contractor_ledger c ON c.id = v.contractor_id
        WHERE v.id = ?
      `)
      .get(id) as V3VoucherRetentionRow;

    return res.status(201).json({ ok: true, voucher });
  }
  );

  // 3. POST /api/v3/treasury/vouchers/:id/flag-breach (RBAC: GP Secretary or BDO)
  router.post(
    '/api/v3/treasury/vouchers/:id/flag-breach',
    requireRole(['GP_SECRETARY', 'BDO_OFFICIAL']),
    (req, res) => {
    const id = String(req.params.id || '').trim();
    const existing = db
      .prepare('SELECT * FROM v3_voucher_retentions WHERE id = ?')
      .get(id) as V3VoucherRetentionRow | undefined;

    if (!existing) {
      return res.status(404).json({ ok: false, error: 'Voucher retention record not found.' });
    }

    if (existing.retention_status !== 'LOCKED_180_DLP') {
      return res.status(409).json({
        ok: false,
        error: `Cannot flag breach when retention status is ${existing.retention_status}.`,
      });
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const rawBlocked = Number(body.blocked_repeat_bill_inr);
    const blockedBill =
      Number.isFinite(rawBlocked) && rawBlocked > 0
        ? Math.round(rawBlocked)
        : Number(existing.gross_amount_inr);

    const breachTicketId =
      String(body.breach_ticket_id || '').trim().slice(0, 40) ||
      `GV-2026-DLP-${crypto.randomInt(400, 999)}`;
    const breachReason =
      String(body.breach_reason || '').trim().slice(0, 260) ||
      `Repeat breakdown on ${existing.asset_code} (Ward ${existing.ward_number}) inside active 180-day DLP. Repeat bill of ₹${blockedBill.toLocaleString('en-IN')} frozen automatically.`;

    db.prepare(`
      UPDATE v3_voucher_retentions
      SET retention_status = 'FROZEN_BREACH',
          blocked_repeat_bill_inr = ?,
          breach_ticket_id = ?,
          breach_reason = ?
      WHERE id = ?
    `).run(blockedBill, breachTicketId, breachReason, id);

    syncContractorMetrics(db);

    const updated = db
      .prepare(`
        SELECT v.*, c.reg_code AS contractor_reg_code
        FROM v3_voucher_retentions v
        LEFT JOIN v3_contractor_ledger c ON c.id = v.contractor_id
        WHERE v.id = ?
      `)
      .get(id) as V3VoucherRetentionRow;

    const overview = buildOverviewPayload(db, existing.panchayat_code, existing.panchayat_name);
    return res.json({ ok: true, voucher: updated, overview });
  }
  );

  // 4. POST /api/v3/treasury/vouchers/:id/bdo-action (RBAC: BDO Official exclusive)
  router.post(
    '/api/v3/treasury/vouchers/:id/bdo-action',
    requireRole(['BDO_OFFICIAL']),
    (req, res) => {
    const id = String(req.params.id || '').trim();
    const existing = db
      .prepare('SELECT * FROM v3_voucher_retentions WHERE id = ?')
      .get(id) as V3VoucherRetentionRow | undefined;

    if (!existing) {
      return res.status(404).json({ ok: false, error: 'Voucher retention record not found.' });
    }

    const action = String(req.body?.action || '').trim().toUpperCase();
    if (action !== 'FORFEIT_AND_NOTIFY' && action !== 'RELEASE_DEPOSIT') {
      return res.status(400).json({
        ok: false,
        error: 'Invalid action. Allowed values: FORFEIT_AND_NOTIFY or RELEASE_DEPOSIT.',
      });
    }

    if (action === 'FORFEIT_AND_NOTIFY') {
      if (existing.retention_status !== 'FROZEN_BREACH') {
        return res.status(409).json({
          ok: false,
          error: 'Forfeiture is only allowed on FROZEN_BREACH vouchers.',
        });
      }
      const nextReason =
        existing.breach_reason ||
        `BDO ordered retention forfeiture & mandatory zero-cost contractor rectification on ${existing.asset_code}.`;
      db.prepare(`
        UPDATE v3_voucher_retentions
        SET retention_status = 'FORFEITED_RECTIFICATION',
            breach_reason = ?
        WHERE id = ?
      `).run(nextReason, id);
    } else {
      if (existing.retention_status !== 'ELIGIBLE_FOR_RELEASE') {
        return res.status(409).json({
          ok: false,
          error: 'Deposit release is only allowed on ELIGIBLE_FOR_RELEASE vouchers.',
        });
      }
      db.prepare(`
        UPDATE v3_voucher_retentions
        SET retention_status = 'RELEASED'
        WHERE id = ?
      `).run(id);
    }

    syncContractorMetrics(db);

    const updated = db
      .prepare(`
        SELECT v.*, c.reg_code AS contractor_reg_code
        FROM v3_voucher_retentions v
        LEFT JOIN v3_contractor_ledger c ON c.id = v.contractor_id
        WHERE v.id = ?
      `)
      .get(id) as V3VoucherRetentionRow;

    const overview = buildOverviewPayload(db, existing.panchayat_code, existing.panchayat_name);
    return res.json({ ok: true, voucher: updated, overview });
  }
  );

  return router;
}
