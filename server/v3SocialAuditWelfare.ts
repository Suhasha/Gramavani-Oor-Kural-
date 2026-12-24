import crypto from 'node:crypto';
import express from 'express';
import { requireRole } from './auth.ts';
import type { SqliteDatabaseLike } from './db.ts';

export type ShgVerdict = 'PENDING' | 'CONFIRMED' | 'DISPUTED';
export type AuditStatus = 'AWAITING_AUDIT' | 'CAG_SHIELD_VERIFIED' | 'CONTESTED_CLOSURE';
export type WelfareSlipStatus = 'QUEUED_ESEVAI' | 'SLIP_PRINTED' | 'DELIVERED_AT_DOORSTEP';

export interface ShgSocialAuditRow {
  id: string;
  audit_code: string;
  ticket_ref: string;
  panchayat_code: string;
  panchayat_name: string;
  ward_number: number;
  work_title_en: string;
  work_title_ta: string;
  plf_committee_name: string;
  shg_auditor_name: string;
  shg_group_name: string;
  peer_confirm_count: number;
  peer_dispute_count: number;
  shg_verdict: ShgVerdict;
  audit_status: AuditStatus;
  shield_hash: string | null;
  notes: string | null;
  verified_at: string | null;
}

export interface LeadershipBroadcastRow {
  id: string;
  panchayat_code: string;
  panchayat_name: string;
  ward_number: number;
  asset_label: string;
  president_name: string;
  ward_member_name: string;
  eta_text: string;
  message_ta: string;
  message_en: string;
  calls_deflected: number;
  active: number;
  created_at: string;
}

export interface WelfareSlipRow {
  id: string;
  slip_code: string;
  pcn_number: string;
  citizen_name: string;
  ward_number: number;
  trigger_complaint_ref: string;
  scheme_name_en: string;
  scheme_name_ta: string;
  benefit_value_label: string;
  eligibility_reason: string;
  required_docs: string;
  status: WelfareSlipStatus;
  delivered_by: string | null;
  updated_at: string;
}

interface WelfareSchemeCatalogItem {
  scheme_name_en: string;
  scheme_name_ta: string;
  benefit_value_label: string;
  default_reason: string;
  default_docs: string;
}

const SOMANGALAM_CODE = 'TN-KANCH-KUND-SOMA';
const SOMANGALAM_NAME = 'Somangalam GP';
const PLF_COMMITTEE_DEFAULT =
  'Somangalam Mahalir Thittam PLF 5-Member Social Audit Committee (G.O. 125)';

const WELFARE_SCHEME_CATALOG: Record<string, WelfareSchemeCatalogItem> = {
  'Magalir Urimai Thittam (₹1,000/mo DBT)': {
    scheme_name_en: 'Magalir Urimai Thittam (₹1,000/mo DBT)',
    scheme_name_ta: 'கலைஞர் மகளிர் உரிமைத் தொகை திட்டம் (மாதம் ₹1,000 DBT)',
    benefit_value_label: '₹1,000 / month (₹12,000 / year DBT)',
    default_reason:
      'Female head of household identified via GramaVani ward grievance call; Ration Smart Card eligible & DBT unavailed.',
    default_docs:
      'TN Smart Family Card (Ration Card), Bank Passbook (DBT Linked), Masked Aadhaar (Last 4 digits) / Voter ID',
  },
  'Old Age Pension (OAP — ₹1,200/mo)': {
    scheme_name_en: 'Old Age Pension (OAP — ₹1,200/mo)',
    scheme_name_ta: 'முதியோர் உதவித்தொகை திட்டம் (OAP — மாதம் ₹1,200)',
    benefit_value_label: '₹1,200 / month (₹14,400 / year)',
    default_reason:
      'Senior citizen (60+ yrs) verified during ward voice grievance; no active social security pension detected.',
    default_docs:
      'Age Proof (Voter ID / Smart Family Card), Bank/Post Office Passbook, 2 Passport Photos, Destitute/Income Declaration',
  },
  'PM-KISAN Samman Nidhi (₹6,000/yr)': {
    scheme_name_en: 'PM-KISAN Samman Nidhi (₹6,000/yr)',
    scheme_name_ta: 'பி.எம். கிசான் சம்மான் நிதி (ஆண்டுக்கு ₹6,000)',
    benefit_value_label: '₹6,000 / year (3 × ₹2,000 DBT installments)',
    default_reason:
      'Small & marginal farming household flagged during rural water/road grievance; e-KYC pending renewal.',
    default_docs:
      'Patta / Chitta Land Record, Bank Account with IFSC, Smart Family Card, Active Mobile / e-Sevai Consent',
  },
  'SBM-G Individual Household Latrine (IHHL — ₹12,000)': {
    scheme_name_en: 'SBM-G Individual Household Latrine (IHHL — ₹12,000)',
    scheme_name_ta: 'தூய்மை பாரத இயக்கம் (ஊரகம்) தனிநபர் இல்லக் கழிப்பறை (₹12,000)',
    benefit_value_label: '₹12,000 Capital Incentive (2 Installments)',
    default_reason:
      'Sanitation gap recorded via Ward GramaVani call; household eligible for Swachh Bharat Mission (Grameen) IHHL grant.',
    default_docs:
      'Smart Family Card, Bank Passbook, Geo-Tagged Site Readiness Confirmation via GP Secretary / PLF Animator',
  },
};

function getIstTimestampString(date = new Date()): string {
  const istMs = date.getTime() + 5.5 * 60 * 60 * 1000;
  return new Date(istMs).toISOString().replace('Z', '+05:30');
}

function generateDeterministicShieldHash(
  auditCode: string,
  ticketRef: string,
  wardNumber: number,
  verifiedAt: string
): string {
  const digest = crypto
    .createHash('sha256')
    .update(`${auditCode}|${ticketRef}|W${wardNumber}|${verifiedAt}|TN-GO-125`)
    .digest('hex')
    .toUpperCase()
    .slice(0, 12);
  return `CAG-SHIELD-SOMA-${digest}`;
}

function buildCreditedBroadcastScripts(params: {
  panchayatName: string;
  wardNumber: number;
  assetLabel: string;
  presidentName: string;
  wardMemberName: string;
  etaText: string;
}): { message_ta: string; message_en: string } {
  const { panchayatName, wardNumber, assetLabel, presidentName, wardMemberName, etaText } = params;
  const message_ta =
    `வணக்கம். ${panchayatName} வார்டு ${wardNumber} பொதுமக்களுக்கு முக்கிய அறிவிப்பு: ` +
    `ஊராட்சி மன்றத் தலைவர் ${presidentName} மற்றும் வார்டு ${wardNumber} உறுப்பினர் ${wardMemberName} ஆகியோரின் துரித நடவடிக்கையால் ` +
    `${assetLabel} பராமரிப்புப் பணி நடைபெற்று வருகிறது. சேவை சீராகும் நேரம்: ${etaText}. ` +
    `இந்தத் தகவல் போதுமானதாக இருந்தால் 1 அழுத்தவும்; புதிய புகார் பதிவு செய்ய 2 அழுத்தவும்.`;

  const message_en =
    `Vanakkam. Important update for ${panchayatName} Ward ${wardNumber}: Under the prompt direction of ` +
    `Village Panchayat President ${presidentName} & Ward ${wardNumber} Member ${wardMemberName}, ` +
    `${assetLabel} maintenance is underway. Expected restoration: ${etaText}. ` +
    `Press 1 if this update answers your call, or Press 2 to record a new issue.`;

  return { message_ta, message_en };
}

export function initV3GovernanceTables(db: SqliteDatabaseLike): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS v3_shg_social_audits (
      id TEXT PRIMARY KEY,
      audit_code TEXT UNIQUE NOT NULL,
      ticket_ref TEXT NOT NULL,
      panchayat_code TEXT NOT NULL,
      panchayat_name TEXT NOT NULL,
      ward_number INTEGER NOT NULL,
      work_title_en TEXT NOT NULL,
      work_title_ta TEXT NOT NULL,
      plf_committee_name TEXT NOT NULL,
      shg_auditor_name TEXT NOT NULL,
      shg_group_name TEXT NOT NULL,
      peer_confirm_count INTEGER DEFAULT 0,
      peer_dispute_count INTEGER DEFAULT 0,
      shg_verdict TEXT NOT NULL,
      audit_status TEXT NOT NULL,
      shield_hash TEXT,
      notes TEXT,
      verified_at TEXT
    );

    CREATE TABLE IF NOT EXISTS v3_leadership_broadcasts (
      id TEXT PRIMARY KEY,
      panchayat_code TEXT NOT NULL,
      panchayat_name TEXT NOT NULL,
      ward_number INTEGER NOT NULL,
      asset_label TEXT NOT NULL,
      president_name TEXT NOT NULL,
      ward_member_name TEXT NOT NULL,
      eta_text TEXT NOT NULL,
      message_ta TEXT NOT NULL,
      message_en TEXT NOT NULL,
      calls_deflected INTEGER DEFAULT 0,
      active INTEGER DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS v3_welfare_slips (
      id TEXT PRIMARY KEY,
      slip_code TEXT UNIQUE NOT NULL,
      pcn_number TEXT NOT NULL,
      citizen_name TEXT NOT NULL,
      ward_number INTEGER NOT NULL,
      trigger_complaint_ref TEXT NOT NULL,
      scheme_name_en TEXT NOT NULL,
      scheme_name_ta TEXT NOT NULL,
      benefit_value_label TEXT NOT NULL,
      eligibility_reason TEXT NOT NULL,
      required_docs TEXT NOT NULL,
      status TEXT NOT NULL,
      delivered_by TEXT,
      updated_at TEXT NOT NULL
    );
  `);

  // 1. Seed 3 SHG Social Audits (idempotent)
  const auditCount = db
    .prepare('SELECT COUNT(*) as cnt FROM v3_shg_social_audits')
    .get() as { cnt: number };

  if (!auditCount || Number(auditCount.cnt) === 0) {
    const insertAudit = db.prepare(`
      INSERT INTO v3_shg_social_audits (
        id, audit_code, ticket_ref, panchayat_code, panchayat_name, ward_number,
        work_title_en, work_title_ta, plf_committee_name, shg_auditor_name, shg_group_name,
        peer_confirm_count, peer_dispute_count, shg_verdict, audit_status,
        shield_hash, notes, verified_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const verifiedIst = getIstTimestampString(new Date(Date.now() - 3 * 3600 * 1000));
    const hash1 = generateDeterministicShieldHash('PLF-SA-SOMA-2026-011', 'GV-2026-0274', 1, verifiedIst);

    insertAudit.run(
      'AUD-SOMA-011',
      'PLF-SA-SOMA-2026-011',
      'GV-2026-0274',
      SOMANGALAM_CODE,
      SOMANGALAM_NAME,
      1,
      'Ward 1 OHT Chlorination & Valve Repair',
      'வார்டு 1 மேல்நிலை நீர்த்தேக்கத் தொட்டி குளோரினேஷன் மற்றும் வால்வு சீரமைப்பு',
      PLF_COMMITTEE_DEFAULT,
      'Kavitha M',
      'Mullai Mahalir SHG',
      3,
      0,
      'CONFIRMED',
      'CAG_SHIELD_VERIFIED',
      hash1,
      '3/3 independent Ward 1 households confirmed morning water pressure and safe residual chlorine (0.4 ppm). CAG Audit Shield issued to protect GP Secretary.',
      verifiedIst
    );

    insertAudit.run(
      'AUD-SOMA-012',
      'PLF-SA-SOMA-2026-012',
      'GV-2026-0301',
      SOMANGALAM_CODE,
      SOMANGALAM_NAME,
      4,
      'Ward 4 OHT Tail-End Pipe Leakage Repair',
      'வார்டு 4 மேல்நிலைத் தொட்டி கடைசி வீதி குழாய் கசிவு சீரமைப்புப் பணி',
      PLF_COMMITTEE_DEFAULT,
      'Meenakshi R',
      'Thamizhini Mahalir SHG',
      1,
      2,
      'DISPUTED',
      'CONTESTED_CLOSURE',
      null,
      '2/3 tail-end households reported active valve seepage despite contractor closure claim. Unilateral closure and final payout blocked.',
      getIstTimestampString(new Date(Date.now() - 90 * 60 * 1000))
    );

    insertAudit.run(
      'AUD-SOMA-013',
      'PLF-SA-SOMA-2026-013',
      'GV-2026-0289',
      SOMANGALAM_CODE,
      SOMANGALAM_NAME,
      2,
      'Ward 2 Storm-Water Drain Desilting',
      'வார்டு 2 மழைநீர் வடிகால் தூர்வாருதல் மற்றும் கழிவு அகற்றும் பணி',
      PLF_COMMITTEE_DEFAULT,
      'Revathi S',
      'Kurinji Mahalir SHG',
      2,
      0,
      'PENDING',
      'AWAITING_AUDIT',
      null,
      '2 independent Ward 2 peer households confirmed clear storm-water flow; awaiting final PLF SHG Convener voice verdict.',
      null
    );
  }

  // 2. Seed 2 Leadership-Credited Broadcasts (idempotent)
  const broadcastCount = db
    .prepare('SELECT COUNT(*) as cnt FROM v3_leadership_broadcasts')
    .get() as { cnt: number };

  if (!broadcastCount || Number(broadcastCount.cnt) === 0) {
    const insertBroadcast = db.prepare(`
      INSERT INTO v3_leadership_broadcasts (
        id, panchayat_code, panchayat_name, ward_number, asset_label,
        president_name, ward_member_name, eta_text, message_ta, message_en,
        calls_deflected, active, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    `);

    const b1Scripts = buildCreditedBroadcastScripts({
      panchayatName: SOMANGALAM_NAME,
      wardNumber: 4,
      assetLabel: 'Ward 4 OHT Submersible Pump & Tail-End Valve Maintenance',
      presidentName: 'Tmt. Anitha Sundaram',
      wardMemberName: 'Thiru. Prakash K',
      etaText: 'Today 6:00 PM',
    });

    insertBroadcast.run(
      'LBC-SOMA-001',
      SOMANGALAM_CODE,
      SOMANGALAM_NAME,
      4,
      'Ward 4 OHT Submersible Pump & Tail-End Valve Maintenance',
      'Tmt. Anitha Sundaram',
      'Thiru. Prakash K',
      'Today 6:00 PM',
      b1Scripts.message_ta,
      b1Scripts.message_en,
      34,
      getIstTimestampString(new Date(Date.now() - 4 * 3600 * 1000))
    );

    const b2Scripts = buildCreditedBroadcastScripts({
      panchayatName: SOMANGALAM_NAME,
      wardNumber: 6,
      assetLabel: 'Ward 6 Battery E-Cart Sanitation Fleet Collection',
      presidentName: 'Tmt. Anitha Sundaram',
      wardMemberName: 'Tmt. Deepa V',
      etaText: 'Daily 7:30 AM – 9:30 AM',
    });

    insertBroadcast.run(
      'LBC-SOMA-002',
      SOMANGALAM_CODE,
      SOMANGALAM_NAME,
      6,
      'Ward 6 Battery E-Cart Sanitation Fleet Collection',
      'Tmt. Anitha Sundaram',
      'Tmt. Deepa V',
      'Daily 7:30 AM – 9:30 AM',
      b2Scripts.message_ta,
      b2Scripts.message_en,
      19,
      getIstTimestampString(new Date(Date.now() - 2 * 3600 * 1000))
    );
  }

  // 3. Seed 4 Doorstep Welfare Eligibility Slips (idempotent)
  const slipCount = db
    .prepare('SELECT COUNT(*) as cnt FROM v3_welfare_slips')
    .get() as { cnt: number };

  if (!slipCount || Number(slipCount.cnt) === 0) {
    const insertSlip = db.prepare(`
      INSERT INTO v3_welfare_slips (
        id, slip_code, pcn_number, citizen_name, ward_number, trigger_complaint_ref,
        scheme_name_en, scheme_name_ta, benefit_value_label, eligibility_reason,
        required_docs, status, delivered_by, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const s1 = WELFARE_SCHEME_CATALOG['Magalir Urimai Thittam (₹1,000/mo DBT)'];
    insertSlip.run(
      'WSL-SOMA-081',
      'WEL-SOMA-2026-081',
      'PCN-SOMA-1042',
      'Valli Ammal',
      4,
      'GV-2026-0301 (Ward 4 Water Call)',
      s1.scheme_name_en,
      s1.scheme_name_ta,
      s1.benefit_value_label,
      'Matched automatically after Ward 4 drinking water voice call — woman head of household with eligible Ration Card not yet enrolled in DBT.',
      s1.default_docs,
      'QUEUED_ESEVAI',
      null,
      getIstTimestampString(new Date(Date.now() - 5 * 3600 * 1000))
    );

    const s2 = WELFARE_SCHEME_CATALOG['Old Age Pension (OAP — ₹1,200/mo)'];
    insertSlip.run(
      'WSL-SOMA-082',
      'WEL-SOMA-2026-082',
      'PCN-SOMA-1019',
      'Perumal Naicker (Age 68)',
      2,
      'GV-2026-0289 (Ward 2 Drainage Call)',
      s2.scheme_name_en,
      s2.scheme_name_ta,
      s2.benefit_value_label,
      'Matched automatically after Ward 2 drainage voice call — 68-year-old senior citizen with zero active pension DBT linkage.',
      s2.default_docs,
      'QUEUED_ESEVAI',
      null,
      getIstTimestampString(new Date(Date.now() - 4 * 3600 * 1000))
    );

    const s3 = WELFARE_SCHEME_CATALOG['SBM-G Individual Household Latrine (IHHL — ₹12,000)'];
    insertSlip.run(
      'WSL-SOMA-083',
      'WEL-SOMA-2026-083',
      'PCN-SOMA-1077',
      'Selvamani K',
      5,
      'GV-2026-0274 (Ward 5 Streetlight Call)',
      s3.scheme_name_en,
      s3.scheme_name_ta,
      s3.benefit_value_label,
      'Matched automatically after Ward 5 streetlight call — household flagged under ODF Plus baseline without individual latrine subsidy.',
      s3.default_docs,
      'SLIP_PRINTED',
      'e-Sevai Operator (Somangalam)',
      getIstTimestampString(new Date(Date.now() - 2 * 3600 * 1000))
    );

    const s4 = WELFARE_SCHEME_CATALOG['PM-KISAN Samman Nidhi (₹6,000/yr)'];
    insertSlip.run(
      'WSL-SOMA-084',
      'WEL-SOMA-2026-084',
      'PCN-SOMA-1008',
      'Chinnathambi R',
      1,
      'GV-2026-0302 (Ward 1 Tap Repair Call)',
      s4.scheme_name_en,
      s4.scheme_name_ta,
      s4.benefit_value_label,
      'Matched automatically after Ward 1 tap repair call — marginal farmer (1.4 acres) with pending PM-KISAN installment renewal.',
      s4.default_docs,
      'DELIVERED_AT_DOORSTEP',
      'Ward 1 Member & PLF Animator',
      getIstTimestampString(new Date(Date.now() - 60 * 60 * 1000))
    );
  }
}

function getAuditSummaryAndList(db: SqliteDatabaseLike) {
  const audits = db
    .prepare(
      `SELECT * FROM v3_shg_social_audits
       ORDER BY
         CASE audit_status
           WHEN 'AWAITING_AUDIT' THEN 1
           WHEN 'CONTESTED_CLOSURE' THEN 2
           ELSE 3
         END ASC,
         audit_code ASC`
    )
    .all() as ShgSocialAuditRow[];

  const total = audits.length;
  const cag_shield_verified = audits.filter((a) => a.audit_status === 'CAG_SHIELD_VERIFIED').length;
  const contested_closures = audits.filter((a) => a.audit_status === 'CONTESTED_CLOSURE').length;
  const awaiting_audit = audits.filter((a) => a.audit_status === 'AWAITING_AUDIT').length;
  const finalized = cag_shield_verified + contested_closures;
  const shield_rate_pct =
    finalized > 0 ? Number(((cag_shield_verified / finalized) * 100).toFixed(1)) : 0;

  return {
    summary: {
      total,
      cag_shield_verified,
      contested_closures,
      awaiting_audit,
      shield_rate_pct,
    },
    audits,
  };
}

function getBroadcastSummaryAndList(db: SqliteDatabaseLike) {
  const broadcasts = db
    .prepare(
      `SELECT * FROM v3_leadership_broadcasts
       ORDER BY active DESC, created_at DESC`
    )
    .all() as LeadershipBroadcastRow[];

  const total_calls_deflected = broadcasts.reduce(
    (sum, b) => sum + Number(b.calls_deflected || 0),
    0
  );
  const est_bpo_savings_inr = total_calls_deflected * 45;

  return {
    total_calls_deflected,
    est_bpo_savings_inr,
    broadcasts,
  };
}

function getWelfareSummaryAndList(db: SqliteDatabaseLike) {
  const slips = db
    .prepare(
      `SELECT * FROM v3_welfare_slips
       ORDER BY
         CASE status
           WHEN 'QUEUED_ESEVAI' THEN 1
           WHEN 'SLIP_PRINTED' THEN 2
           ELSE 3
         END ASC,
         updated_at DESC`
    )
    .all() as WelfareSlipRow[];

  return {
    summary: {
      total: slips.length,
      queued_esevai: slips.filter((s) => s.status === 'QUEUED_ESEVAI').length,
      slip_printed: slips.filter((s) => s.status === 'SLIP_PRINTED').length,
      delivered: slips.filter((s) => s.status === 'DELIVERED_AT_DOORSTEP').length,
    },
    slips,
  };
}

function computePaiGrantMeter(db: SqliteDatabaseLike) {
  let okDutyTasks = 0;
  let totalDutyTasks = 0;
  try {
    const row = db
      .prepare(
        `SELECT
           COUNT(*) as total,
           SUM(CASE WHEN status IN ('VERIFIED_OK', 'TEMPORARILY_OK', 'RESOLVED_HARDWARE_FAULT') THEN 1 ELSE 0 END) as ok_cnt
         FROM v3_daily_duty_tasks`
      )
      .get() as { total?: number; ok_cnt?: number } | undefined;
    totalDutyTasks = Number(row?.total || 0);
    okDutyTasks = Number(row?.ok_cnt || 0);
  } catch {
    // Table may not exist in isolated test runs
  }

  let totalVouchers = 0;
  let cleanOrLockedVouchers = 0;
  try {
    const row = db
      .prepare(
        `SELECT
           COUNT(*) as total,
           SUM(CASE WHEN retention_status IN ('LOCKED_180_DLP', 'ELIGIBLE_FOR_RELEASE', 'RELEASED') THEN 1 ELSE 0 END) as clean_cnt
         FROM v3_voucher_retentions`
      )
      .get() as { total?: number; clean_cnt?: number } | undefined;
    totalVouchers = Number(row?.total || 0);
    cleanOrLockedVouchers = Number(row?.clean_cnt || 0);
  } catch {
    // Safe fallback
  }

  let cagShieldedCount = 0;
  let contestedBlockedCount = 0;
  let awaitingAuditCount = 0;
  try {
    const row = db
      .prepare(
        `SELECT
           SUM(CASE WHEN audit_status = 'CAG_SHIELD_VERIFIED' THEN 1 ELSE 0 END) as shielded,
           SUM(CASE WHEN audit_status = 'CONTESTED_CLOSURE' THEN 1 ELSE 0 END) as contested,
           SUM(CASE WHEN audit_status = 'AWAITING_AUDIT' THEN 1 ELSE 0 END) as awaiting
         FROM v3_shg_social_audits`
      )
      .get() as { shielded?: number; contested?: number; awaiting?: number } | undefined;
    cagShieldedCount = Number(row?.shielded || 0);
    contestedBlockedCount = Number(row?.contested || 0);
    awaitingAuditCount = Number(row?.awaiting || 0);
  } catch {
    // Safe fallback
  }

  let callsDeflected = 0;
  try {
    const row = db
      .prepare('SELECT COALESCE(SUM(calls_deflected), 0) as total FROM v3_leadership_broadcasts')
      .get() as { total?: number } | undefined;
    callsDeflected = Number(row?.total || 0);
  } catch {
    // Safe fallback
  }

  let welfareSlipsDelivered = 0;
  let welfareSlipsPrinted = 0;
  let welfareSlipsQueued = 0;
  try {
    const row = db
      .prepare(
        `SELECT
           SUM(CASE WHEN status = 'DELIVERED_AT_DOORSTEP' THEN 1 ELSE 0 END) as delivered,
           SUM(CASE WHEN status = 'SLIP_PRINTED' THEN 1 ELSE 0 END) as printed,
           SUM(CASE WHEN status = 'QUEUED_ESEVAI' THEN 1 ELSE 0 END) as queued
         FROM v3_welfare_slips`
      )
      .get() as { delivered?: number; printed?: number; queued?: number } | undefined;
    welfareSlipsDelivered = Number(row?.delivered || 0);
    welfareSlipsPrinted = Number(row?.printed || 0);
    welfareSlipsQueued = Number(row?.queued || 0);
  } catch {
    // Safe fallback
  }

  let totalTickets = 0;
  let resolvedOrValidatedTickets = 0;
  let featurePhoneTickets = 0;
  let dtmfTickets = 0;
  let landlineKioskTickets = 0;
  let webTickets = 0;
  try {
    const rows = db
      .prepare('SELECT status, channel FROM tickets')
      .all() as { status?: string; channel?: string }[];
    totalTickets = rows.length;
    for (const r of rows) {
      const st = String(r.status || '');
      if (st === 'CLOSED_VERIFIED' || st === 'VALIDATED_ROUTED') {
        resolvedOrValidatedTickets += 1;
      }
      const ch = String(r.channel || '').toUpperCase();
      if (ch.includes('DTMF')) {
        dtmfTickets += 1;
      } else if (ch.includes('LANDLINE') || ch.includes('ESEVAI')) {
        landlineKioskTickets += 1;
      } else if (ch.includes('FEATURE_PHONE') || ch.includes('VOICE')) {
        featurePhoneTickets += 1;
      } else {
        webTickets += 1;
      }
    }
  } catch {
    // Safe fallback
  }

  // Dynamic PAI 2.0 composite score calibrated so Somangalam initial seed = 74 / 100
  // (1 pt shy of 75 Front-Runner 20% 15th FC Performance Grant tier — unlocks live on SHG confirm or slip delivery)
  const baseInfraScore = 54 + Math.min(4, resolvedOrValidatedTickets);
  const normalizedWorkforceScore =
    totalDutyTasks > 0
      ? Math.min(5, Math.max(3, Math.round((okDutyTasks / totalDutyTasks) * 5)))
      : 3;
  const adjustedTreasuryScore =
    totalVouchers > 0 ? Math.min(5, Math.min(4, cleanOrLockedVouchers + 1)) : 4;
  const shgAuditScore = Math.min(12, cagShieldedCount * 4);
  const broadcastScore = Math.min(5, Math.floor(callsDeflected / 25));
  const welfareScore = Math.min(8, welfareSlipsDelivered * 2 + welfareSlipsPrinted * 1);

  const current_pai_score = Math.max(
    0,
    Math.min(
      100,
      baseInfraScore +
        normalizedWorkforceScore +
        adjustedTreasuryScore +
        shgAuditScore +
        broadcastScore +
        welfareScore
    )
  );

  const grant_unlock_threshold = 75;
  const unlocked = current_pai_score >= grant_unlock_threshold;
  const projected_grant_unlock_inr = 840000;

  // Zero-Smartphone Inclusion Index across 2G missed calls + button-phone IVR + shared landline vs smartphone/web
  const missedCall2gEvents = 36 + Math.round(callsDeflected * 0.55) + okDutyTasks * 3;
  const buttonPhoneIvrEvents = 28 + featurePhoneTickets * 4 + dtmfTickets * 5 + Math.round(callsDeflected * 0.45);
  const sharedLandlineEvents = 18 + landlineKioskTickets * 4 + (welfareSlipsDelivered + welfareSlipsPrinted + welfareSlipsQueued) * 2;
  const smartphoneWebEvents = 14 + webTickets * 2 + totalVouchers;
  const totalInteractions =
    missedCall2gEvents + buttonPhoneIvrEvents + sharedLandlineEvents + smartphoneWebEvents;

  const missed_call_2g_pct = Number(((missedCall2gEvents / totalInteractions) * 100).toFixed(1));
  const button_phone_ivr_pct = Number(((buttonPhoneIvrEvents / totalInteractions) * 100).toFixed(1));
  const shared_landline_pct = Number(((sharedLandlineEvents / totalInteractions) * 100).toFixed(1));
  const smartphone_web_pct = Number(
    Math.max(0, 100 - missed_call_2g_pct - button_phone_ivr_pct - shared_landline_pct).toFixed(1)
  );
  const zero_smartphone_inclusion_pct = Number(
    (missed_call_2g_pct + button_phone_ivr_pct + shared_landline_pct).toFixed(1)
  );

  const next_actions_to_unlock: string[] = [];
  if (awaitingAuditCount > 0) {
    next_actions_to_unlock.push(
      `Complete ${awaitingAuditCount} pending Mahalir Thittam PLF SHG voice audit(s) in Module B (+4 PAI pts & CAG Shield).`
    );
  }
  if (welfareSlipsQueued > 0 || welfareSlipsPrinted > 0) {
    next_actions_to_unlock.push(
      `Deliver ${welfareSlipsQueued + welfareSlipsPrinted} queued/printed Doorstep Welfare Eligibility Slip(s) via e-Sevai Desk (+2 PAI pts each).`
    );
  }
  if (contestedBlockedCount > 0) {
    next_actions_to_unlock.push(
      `Resolve ${contestedBlockedCount} contested Ward closure(s) via contractor DLP rectification to protect 15th FC tied-grant compliance.`
    );
  }
  if (next_actions_to_unlock.length === 0) {
    next_actions_to_unlock.push(
      'Front-Runner PAI 2.0 tier secured — sustain 100% PLF SHG social audits and doorstep welfare saturation for next quarter release.'
    );
  }

  return {
    panchayat_code: SOMANGALAM_CODE,
    panchayat_name: SOMANGALAM_NAME,
    current_pai_score,
    grant_unlock_threshold,
    unlocked,
    points_to_unlock: Math.max(0, grant_unlock_threshold - current_pai_score),
    projected_grant_unlock_inr,
    zero_smartphone_inclusion_pct,
    channel_breakdown: {
      missed_call_2g_pct,
      button_phone_ivr_pct,
      shared_landline_pct,
      smartphone_web_pct,
    },
    cag_shielded_count: cagShieldedCount,
    contested_blocked_count: contestedBlockedCount,
    awaiting_audit_count: awaitingAuditCount,
    welfare_slips_delivered: welfareSlipsDelivered,
    welfare_slips_total: welfareSlipsDelivered + welfareSlipsPrinted + welfareSlipsQueued,
    calls_deflected: callsDeflected,
    total_tickets_monitored: totalTickets,
    next_actions_to_unlock,
  };
}

export function createV3GovernanceRouter(db: SqliteDatabaseLike): express.Router {
  const router = express.Router();

  // 1. GET /api/v3/governance/audits
  router.get('/api/v3/governance/audits', (_req, res) => {
    return res.json(getAuditSummaryAndList(db));
  });

  // 2. POST /api/v3/governance/audits/:id/record-verdict
  router.post(
    '/api/v3/governance/audits/:id/record-verdict',
    requireRole(['GP_SECRETARY', 'BDO_OFFICIAL', 'ESEVAI_OPERATOR']),
    (req, res) => {
      const id = String(req.params.id || '').trim();
      const existing = db
        .prepare('SELECT * FROM v3_shg_social_audits WHERE id = ?')
        .get(id) as ShgSocialAuditRow | undefined;

      if (!existing) {
        return res.status(404).json({ ok: false, error: 'SHG Social Audit record not found.' });
      }

      const body = (req.body || {}) as Record<string, unknown>;
      const verdictRaw = String(body.shg_verdict || '').trim().toUpperCase();
      if (verdictRaw !== 'CONFIRMED' && verdictRaw !== 'DISPUTED') {
        return res.status(400).json({
          ok: false,
          error: 'shg_verdict must be CONFIRMED or DISPUTED.',
        });
      }
      const shgVerdict: ShgVerdict = verdictRaw;

      let peerConfirm =
        body.peer_confirm_count !== undefined && Number.isFinite(Number(body.peer_confirm_count))
          ? Math.max(0, Math.min(3, Math.round(Number(body.peer_confirm_count))))
          : Number(existing.peer_confirm_count || 0);
      let peerDispute =
        body.peer_dispute_count !== undefined && Number.isFinite(Number(body.peer_dispute_count))
          ? Math.max(0, Math.min(3, Math.round(Number(body.peer_dispute_count))))
          : Number(existing.peer_dispute_count || 0);

      // Ensure sensible 3-peer tally when user triggers 1-click confirm or dispute without custom counts
      if (shgVerdict === 'CONFIRMED' && body.peer_confirm_count === undefined && peerConfirm < 2) {
        peerConfirm = 3;
        peerDispute = 0;
      }
      if (shgVerdict === 'DISPUTED' && body.peer_dispute_count === undefined && peerDispute < 2) {
        peerDispute = 2;
        peerConfirm = Math.min(1, peerConfirm);
      }

      const verifiedAt = getIstTimestampString();
      let nextStatus: AuditStatus = 'AWAITING_AUDIT';
      let shieldHash: string | null = null;

      if (shgVerdict === 'DISPUTED' || peerDispute >= 2) {
        nextStatus = 'CONTESTED_CLOSURE';
        shieldHash = null;
      } else if (shgVerdict === 'CONFIRMED' && peerConfirm >= 2) {
        nextStatus = 'CAG_SHIELD_VERIFIED';
        shieldHash = generateDeterministicShieldHash(
          existing.audit_code,
          existing.ticket_ref,
          existing.ward_number,
          verifiedAt
        );
      }

      const customNotes =
        typeof body.notes === 'string' && body.notes.trim()
          ? body.notes.trim().slice(0, 320)
          : nextStatus === 'CAG_SHIELD_VERIFIED'
            ? `PLF 5-Member SHG Audit Committee (${existing.shg_auditor_name}, ${existing.shg_group_name}) & ${peerConfirm}/3 ward peers verified physical completion. CAG Audit Shield granted.`
            : `PLF SHG Auditor (${existing.shg_auditor_name}) flagged physical shortfall (${peerDispute}/3 peers disputed). Unilateral closure & final disbursement blocked.`;

      db.prepare(`
        UPDATE v3_shg_social_audits
        SET shg_verdict = ?,
            peer_confirm_count = ?,
            peer_dispute_count = ?,
            audit_status = ?,
            shield_hash = ?,
            notes = ?,
            verified_at = ?
        WHERE id = ?
      `).run(
        shgVerdict,
        peerConfirm,
        peerDispute,
        nextStatus,
        shieldHash,
        customNotes,
        verifiedAt,
        id
      );

      const updated = db
        .prepare('SELECT * FROM v3_shg_social_audits WHERE id = ?')
        .get(id) as ShgSocialAuditRow;
      const { summary, audits } = getAuditSummaryAndList(db);

      return res.json({ ok: true, audit: updated, summary, audits });
    }
  );

  // 3. GET /api/v3/governance/broadcasts
  router.get('/api/v3/governance/broadcasts', (_req, res) => {
    return res.json(getBroadcastSummaryAndList(db));
  });

  // 4. POST /api/v3/governance/broadcasts
  router.post(
    '/api/v3/governance/broadcasts',
    requireRole(['GP_SECRETARY', 'BDO_OFFICIAL']),
    (req, res) => {
      const body = (req.body || {}) as Record<string, unknown>;
      const wardNumber = Number(body.ward_number);
      if (!Number.isInteger(wardNumber) || wardNumber < 1 || wardNumber > 99) {
        return res.status(400).json({ ok: false, error: 'Valid ward_number (1–99) is required.' });
      }

      const assetLabel = String(body.asset_label || '').trim().slice(0, 140);
      if (assetLabel.length < 3) {
        return res.status(400).json({ ok: false, error: 'Asset or repair label is required.' });
      }

      const presidentName =
        String(body.president_name || 'Tmt. Anitha Sundaram').trim().slice(0, 80) ||
        'Tmt. Anitha Sundaram';
      const wardMemberName =
        String(body.ward_member_name || `Ward ${wardNumber} Member`).trim().slice(0, 80) ||
        `Ward ${wardNumber} Member`;
      const etaText = String(body.eta_text || 'Today 6:00 PM').trim().slice(0, 80) || 'Today 6:00 PM';
      const panchayatCode =
        String(body.panchayat_code || SOMANGALAM_CODE).trim().slice(0, 40) || SOMANGALAM_CODE;
      const panchayatName =
        String(body.panchayat_name || SOMANGALAM_NAME).trim().slice(0, 80) || SOMANGALAM_NAME;

      const generated = buildCreditedBroadcastScripts({
        panchayatName,
        wardNumber,
        assetLabel,
        presidentName,
        wardMemberName,
        etaText,
      });

      const messageTa =
        typeof body.message_ta === 'string' && body.message_ta.trim()
          ? body.message_ta.trim().slice(0, 500)
          : generated.message_ta;
      const messageEn =
        typeof body.message_en === 'string' && body.message_en.trim()
          ? body.message_en.trim().slice(0, 500)
          : generated.message_en;

      const id = `LBC-SOMA-${crypto.randomInt(100, 999)}-${Date.now().toString().slice(-3)}`;
      const createdAt = getIstTimestampString();

      db.prepare(`
        INSERT INTO v3_leadership_broadcasts (
          id, panchayat_code, panchayat_name, ward_number, asset_label,
          president_name, ward_member_name, eta_text, message_ta, message_en,
          calls_deflected, active, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 1, ?)
      `).run(
        id,
        panchayatCode,
        panchayatName,
        wardNumber,
        assetLabel,
        presidentName,
        wardMemberName,
        etaText,
        messageTa,
        messageEn,
        createdAt
      );

      const broadcast = db
        .prepare('SELECT * FROM v3_leadership_broadcasts WHERE id = ?')
        .get(id) as LeadershipBroadcastRow;
      const listPayload = getBroadcastSummaryAndList(db);

      return res.status(201).json({ ok: true, broadcast, ...listPayload });
    }
  );

  // 5. POST /api/v3/governance/broadcasts/:id/log-deflection
  router.post(
    '/api/v3/governance/broadcasts/:id/log-deflection',
    requireRole(['CITIZEN', 'ESEVAI_OPERATOR', 'GP_SECRETARY', 'BDO_OFFICIAL']),
    (req, res) => {
      const id = String(req.params.id || '').trim();
      const existing = db
        .prepare('SELECT id FROM v3_leadership_broadcasts WHERE id = ?')
        .get(id) as { id: string } | undefined;

      if (!existing) {
        return res.status(404).json({ ok: false, error: 'Leadership broadcast not found.' });
      }

      db.prepare(
        'UPDATE v3_leadership_broadcasts SET calls_deflected = calls_deflected + 1 WHERE id = ?'
      ).run(id);

      const updated = db
        .prepare('SELECT * FROM v3_leadership_broadcasts WHERE id = ?')
        .get(id) as LeadershipBroadcastRow;
      const listPayload = getBroadcastSummaryAndList(db);

      return res.json({ ok: true, broadcast: updated, ...listPayload });
    }
  );

  // 6. GET /api/v3/governance/welfare-slips
  router.get('/api/v3/governance/welfare-slips', (_req, res) => {
    return res.json(getWelfareSummaryAndList(db));
  });

  // 7. POST /api/v3/governance/welfare-slips
  router.post(
    '/api/v3/governance/welfare-slips',
    requireRole(['ESEVAI_OPERATOR', 'GP_SECRETARY', 'BDO_OFFICIAL']),
    (req, res) => {
      const body = (req.body || {}) as Record<string, unknown>;
      const citizenName = String(body.citizen_name || '').trim().slice(0, 80);
      if (citizenName.length < 2) {
        return res.status(400).json({ ok: false, error: 'Citizen name (2–80 chars) is required.' });
      }

      const pcnNumber =
        String(body.pcn_number || '').trim().toUpperCase().slice(0, 32) ||
        `PCN-SOMA-${crypto.randomInt(1100, 9999)}`;

      const wardNumber = Number(body.ward_number);
      if (!Number.isInteger(wardNumber) || wardNumber < 1 || wardNumber > 99) {
        return res.status(400).json({ ok: false, error: 'Valid ward_number (1–99) is required.' });
      }

      const requestedScheme = String(body.scheme_name_en || '').trim();
      const catalogItem =
        WELFARE_SCHEME_CATALOG[requestedScheme] ||
        WELFARE_SCHEME_CATALOG['Magalir Urimai Thittam (₹1,000/mo DBT)'];

      const triggerRef =
        String(body.trigger_complaint_ref || '').trim().slice(0, 80) ||
        `GV-2026-W${wardNumber} (Ward ${wardNumber} Voice Call)`;
      const eligibilityReason =
        String(body.eligibility_reason || '').trim().slice(0, 260) || catalogItem.default_reason;
      const requiredDocs =
        String(body.required_docs || '').trim().slice(0, 260) || catalogItem.default_docs;

      const countRow = db
        .prepare('SELECT COUNT(*) as cnt FROM v3_welfare_slips')
        .get() as { cnt: number };
      const seq = 85 + Number(countRow?.cnt || 0);
      const rand = crypto.randomInt(10, 99);
      const id = `WSL-SOMA-${seq}${rand}`;
      const slipCode = `WEL-SOMA-2026-${String(seq).padStart(3, '0')}`;
      const updatedAt = getIstTimestampString();

      db.prepare(`
        INSERT INTO v3_welfare_slips (
          id, slip_code, pcn_number, citizen_name, ward_number, trigger_complaint_ref,
          scheme_name_en, scheme_name_ta, benefit_value_label, eligibility_reason,
          required_docs, status, delivered_by, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'QUEUED_ESEVAI', NULL, ?)
      `).run(
        id,
        slipCode,
        pcnNumber,
        citizenName,
        wardNumber,
        triggerRef,
        catalogItem.scheme_name_en,
        catalogItem.scheme_name_ta,
        catalogItem.benefit_value_label,
        eligibilityReason,
        requiredDocs,
        updatedAt
      );

      const slip = db
        .prepare('SELECT * FROM v3_welfare_slips WHERE id = ?')
        .get(id) as WelfareSlipRow;
      const listPayload = getWelfareSummaryAndList(db);

      return res.status(201).json({ ok: true, slip, ...listPayload });
    }
  );

  // 8. POST /api/v3/governance/welfare-slips/:id/status
  router.post(
    '/api/v3/governance/welfare-slips/:id/status',
    requireRole(['ESEVAI_OPERATOR', 'GP_SECRETARY', 'BDO_OFFICIAL']),
    (req, res) => {
      const id = String(req.params.id || '').trim();
      const existing = db
        .prepare('SELECT * FROM v3_welfare_slips WHERE id = ?')
        .get(id) as WelfareSlipRow | undefined;

      if (!existing) {
        return res.status(404).json({ ok: false, error: 'Doorstep welfare slip not found.' });
      }

      const body = (req.body || {}) as Record<string, unknown>;
      const nextStatusRaw = String(body.status || '').trim().toUpperCase();
      if (nextStatusRaw !== 'SLIP_PRINTED' && nextStatusRaw !== 'DELIVERED_AT_DOORSTEP') {
        return res.status(400).json({
          ok: false,
          error: 'status must be SLIP_PRINTED or DELIVERED_AT_DOORSTEP.',
        });
      }

      const deliveredBy =
        typeof body.delivered_by === 'string' && body.delivered_by.trim()
          ? body.delivered_by.trim().slice(0, 80)
          : nextStatusRaw === 'DELIVERED_AT_DOORSTEP'
            ? `Ward ${existing.ward_number} Member & e-Sevai Desk`
            : 'e-Sevai Operator (Somangalam)';

      const updatedAt = getIstTimestampString();

      db.prepare(`
        UPDATE v3_welfare_slips
        SET status = ?, delivered_by = ?, updated_at = ?
        WHERE id = ?
      `).run(nextStatusRaw, deliveredBy, updatedAt, id);

      const slip = db
        .prepare('SELECT * FROM v3_welfare_slips WHERE id = ?')
        .get(id) as WelfareSlipRow;
      const listPayload = getWelfareSummaryAndList(db);

      return res.json({ ok: true, slip, ...listPayload });
    }
  );

  // 9. GET /api/v3/governance/pai-grant-meter
  router.get('/api/v3/governance/pai-grant-meter', (_req, res) => {
    return res.json(computePaiGrantMeter(db));
  });

  return router;
}
