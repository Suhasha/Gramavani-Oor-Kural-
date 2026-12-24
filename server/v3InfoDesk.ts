import crypto from 'node:crypto';
import express from 'express';
import type { SqliteDatabaseLike } from './db.ts';

export type InfoDeskTopicType =
  | 'WARD_BUDGET_WORKS'
  | 'GRAM_SABHA_SCHEDULE'
  | 'OFFICIAL_CONTACTS'
  | 'WATER_SCHEDULE';

export type InfoDeskPublishStatus = 'PUBLISHED' | 'UNPUBLISHED_ON_EGRAMSWARAJ';
export type DisclosureDemandStatus = 'QUEUED_FOR_GRAM_SABHA' | 'PUBLISHED_ON_EGRAMSWARAJ';
export type InfoDeskGroundingStatus = 'GROUNDED_VERIFIED' | 'UNPUBLISHED_REFUSAL';

export interface EGramSwarajRecordRow {
  id: string;
  panchayat_code: string;
  panchayat_name: string;
  ward_number: number;
  topic_type: InfoDeskTopicType;
  record_title_en: string;
  record_title_ta: string;
  sanctioned_amount_inr: number | null;
  scheme_source: string | null;
  contractor_name: string | null;
  work_status: string | null;
  details_en: string;
  details_ta: string;
  source_portal: string;
  publish_status: InfoDeskPublishStatus;
  published_at: string | null;
}

export interface DisclosureDemandRow {
  id: string;
  demand_code: string;
  panchayat_code: string;
  panchayat_name: string;
  ward_number: number;
  requested_topic: string;
  caller_phone: string;
  caller_query_text: string;
  co_sign_count: number;
  status: DisclosureDemandStatus;
  linked_record_id: string | null;
  created_at: string;
  resolved_at: string | null;
}

export interface LiveVoucherSummary {
  voucher_no: string;
  asset_code: string;
  work_description_en: string;
  contractor_name: string;
  gross_amount_inr: number;
  retention_pct: number;
  retention_held_inr: number;
  retention_status: string;
  completion_date: string;
}

const DEFAULT_PANCHAYAT_CODE = 'TN-KANCH-KUND-SOMA';
const DEFAULT_PANCHAYAT_NAME = 'Somangalam GP';
const VERIFIED_SNAPSHOT_SOURCE = 'e-GramSwaraj · Snapshot Verified 2026-12-06 09:00 IST';

const ALLOWED_TOPICS = new Set<InfoDeskTopicType>([
  'WARD_BUDGET_WORKS',
  'GRAM_SABHA_SCHEDULE',
  'OFFICIAL_CONTACTS',
  'WATER_SCHEDULE',
]);

function getIstTimestampString(date = new Date()): string {
  const istMs = date.getTime() + 5.5 * 60 * 60 * 1000;
  return new Date(istMs).toISOString().replace('Z', '+05:30');
}

function getIstTimestampOffsetMinutes(offsetMinutes: number): string {
  return getIstTimestampString(new Date(Date.now() + offsetMinutes * 60 * 1000));
}

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

const SEEDED_EGRAMSWARAJ_RECORDS: EGramSwarajRecordRow[] = [
  // Published Ward Budget & Works
  {
    id: 'EGS-SOMA-W1-2026',
    panchayat_code: DEFAULT_PANCHAYAT_CODE,
    panchayat_name: DEFAULT_PANCHAYAT_NAME,
    ward_number: 1,
    topic_type: 'WARD_BUDGET_WORKS',
    record_title_en: 'OHT Chlorination Valve & Pipeline Leak Repair',
    record_title_ta: 'வார்டு 1 மேல்நிலைத் தொட்டி குளோரினேஷன் வால்வு & குழாய் கசிவு சீரமைப்பு',
    sanctioned_amount_inr: 24000,
    scheme_source: '15th FC Tied Grant — Drinking Water (60%)',
    contractor_name: 'Kaveri Grama Infra Builders',
    work_status: 'Completed · CAG Social Audit Shielded ✓',
    details_en:
      'Ward 1 sanctioned work: OHT Chlorination Valve & Pipeline Leak Repair for ₹24,000 under 15th FC Tied Grant — Drinking Water. Contractor: Kaveri Grama Infra Builders. Status: Completed · CAG Social Audit Shielded ✓.',
    details_ta:
      'வார்டு 1 அனுமதிக்கப்பட்ட பணி: மேல்நிலைத் தொட்டி குளோரினேஷன் வால்வு மற்றும் குழாய் கசிவு சீரமைப்பு — ₹24,000 (15வது நிதிக்குழு குடிநீர் மானியம்). ஒப்பந்ததாரர்: Kaveri Grama Infra Builders. நிலை: பணி முடிந்தது · CAG சமூகத் தணிக்கை பாதுகாப்பு ✓.',
    source_portal: VERIFIED_SNAPSHOT_SOURCE,
    publish_status: 'PUBLISHED',
    published_at: '2026-11-18T09:00:00+05:30',
  },
  {
    id: 'EGS-SOMA-W2-2026',
    panchayat_code: DEFAULT_PANCHAYAT_CODE,
    panchayat_name: DEFAULT_PANCHAYAT_NAME,
    ward_number: 2,
    topic_type: 'WARD_BUDGET_WORKS',
    record_title_en: 'Storm-Water Drain Desilting & Slab Replacement',
    record_title_ta: 'வார்டு 2 மழைநீர் வடிகால் தூர்வாருதல் & கான்கிரீட் மூடி சிலாப் பணி',
    sanctioned_amount_inr: 36000,
    scheme_source: '15th FC Tied Grant — Sanitation (60%)',
    contractor_name: 'Thamirabarani Rural Drainage Works',
    work_status: '180-Day Warranty Active (10% Retention Held)',
    details_en:
      'Ward 2 sanctioned work: Storm-Water Drain Desilting & Slab Replacement for ₹36,000 under 15th FC Tied Grant — Sanitation. Contractor: Thamirabarani Rural Drainage Works. Status: 180-Day Warranty Active (10% Retention Held — ₹3,600 locked).',
    details_ta:
      'வார்டு 2 அனுமதிக்கப்பட்ட பணி: மழைநீர் வடிகால் தூர்வாருதல் மற்றும் மூடி சிலாப் அமைப்பு — ₹36,000 (15வது நிதிக்குழு சுகாதார மானியம்). ஒப்பந்ததாரர்: Thamirabarani Rural Drainage Works. நிலை: 180 நாள் உத்தரவாதம் செயல்பாட்டில் உள்ளது (10% காப்புத் தொகை ₹3,600 பூட்டப்பட்டுள்ளது).',
    source_portal: VERIFIED_SNAPSHOT_SOURCE,
    publish_status: 'PUBLISHED',
    published_at: '2026-11-24T09:00:00+05:30',
  },
  {
    id: 'EGS-SOMA-W4-2026',
    panchayat_code: DEFAULT_PANCHAYAT_CODE,
    panchayat_name: DEFAULT_PANCHAYAT_NAME,
    ward_number: 4,
    topic_type: 'WARD_BUDGET_WORKS',
    record_title_en: 'OHT 7.5 HP Motor Rewinding & Starter Panel',
    record_title_ta: 'வார்டு 4 மேல்நிலைத் தொட்டி 7.5 HP மோட்டார் ரீவைண்டிங் & ஸ்டார்ட்டர் பேனல்',
    sanctioned_amount_inr: 42000,
    scheme_source: '15th FC Tied Grant — Drinking Water (60%)',
    contractor_name: 'Sri Murugan Borewells & Pumps',
    work_status: '180-Day Warranty Breach Flagged · Zero New Payment Allowed',
    details_en:
      'Ward 4 sanctioned work: OHT 7.5 HP Motor Rewinding & Starter Panel for ₹42,000 under 15th FC Tied Grant — Drinking Water. Contractor: Sri Murugan Borewells & Pumps. Status: 180-Day Warranty Breach Flagged · Zero New Payment Allowed (duplicate ₹42,000 bill frozen).',
    details_ta:
      'வார்டு 4 அனுமதிக்கப்பட்ட பணி: மேல்நிலைத் தொட்டி 7.5 HP மோட்டார் ரீவைண்டிங் & ஸ்டார்ட்டர் பேனல் — ₹42,000 (15வது நிதிக்குழு குடிநீர் மானியம்). ஒப்பந்ததாரர்: Sri Murugan Borewells & Pumps. நிலை: 180 நாள் உத்தரவாத மீறல் பதிவு · புதிய கட்டணம் அனுமதிக்கப்படாது (₹42,000 இரட்டை பில் முடக்கப்பட்டது).',
    source_portal: VERIFIED_SNAPSHOT_SOURCE,
    publish_status: 'PUBLISHED',
    published_at: '2026-11-10T09:00:00+05:30',
  },
  {
    id: 'EGS-SOMA-W5-2026',
    panchayat_code: DEFAULT_PANCHAYAT_CODE,
    panchayat_name: DEFAULT_PANCHAYAT_NAME,
    ward_number: 5,
    topic_type: 'WARD_BUDGET_WORKS',
    record_title_en: 'Solar LED Streetlight Pole & Timer Relay Replacement',
    record_title_ta: 'வார்டு 5 சூரியசக்தி LED தெருவிளக்கு கம்பம் & டைமர் ரிலே மாற்றம்',
    sanctioned_amount_inr: 18000,
    scheme_source: '15th FC Untied Grant (40%)',
    contractor_name: 'Vetri LED & Civic Electricals',
    work_status: 'Completed · 5% Retention Held',
    details_en:
      'Ward 5 sanctioned work: Solar LED Streetlight Pole & Timer Relay Replacement for ₹18,000 under 15th FC Untied Grant. Contractor: Vetri LED & Civic Electricals. Status: Completed · 5% Retention Held (₹900 locked for 180-day DLP).',
    details_ta:
      'வார்டு 5 அனுமதிக்கப்பட்ட பணி: சூரியசக்தி LED தெருவிளக்கு கம்பம் & டைமர் ரிலே மாற்றம் — ₹18,000 (15வது நிதிக்குழு பொது மானியம்). ஒப்பந்ததாரர்: Vetri LED & Civic Electricals. நிலை: பணி முடிந்தது · 5% காப்புத் தொகை (₹900) பிடிக்கப்பட்டுள்ளது.',
    source_portal: VERIFIED_SNAPSHOT_SOURCE,
    publish_status: 'PUBLISHED',
    published_at: '2026-11-28T09:00:00+05:30',
  },

  // Intentionally Unpublished Records (Zero-Hallucination Proof)
  {
    id: 'EGS-SOMA-W3-UNPUB',
    panchayat_code: DEFAULT_PANCHAYAT_CODE,
    panchayat_name: DEFAULT_PANCHAYAT_NAME,
    ward_number: 3,
    topic_type: 'WARD_BUDGET_WORKS',
    record_title_en: 'FY 2026-27 Ward 3 Sanctioned Works & Budget',
    record_title_ta: 'நிதியாண்டு 2026-27 வார்டு 3 அனுமதிக்கப்பட்ட பணிகள் & பட்ஜெட்',
    sanctioned_amount_inr: null,
    scheme_source: null,
    contractor_name: null,
    work_status: 'Not Yet Uploaded on e-GramSwaraj',
    details_en:
      'Not Yet Uploaded on e-GramSwaraj. Zero-Hallucination Guard active — no sanctioned budget or contractor figures are available.',
    details_ta:
      'இன்னும் e-GramSwaraj தளத்தில் பதிவேற்றப்படவில்லை. தவறான ஊகத் தகவலைத் தடுக்க பட்ஜெட் விவரம் நிறுத்தப்பட்டுள்ளது.',
    source_portal: 'e-GramSwaraj Verification Check · Pending GP Upload',
    publish_status: 'UNPUBLISHED_ON_EGRAMSWARAJ',
    published_at: null,
  },
  {
    id: 'EGS-SOMA-W6-UNPUB',
    panchayat_code: DEFAULT_PANCHAYAT_CODE,
    panchayat_name: DEFAULT_PANCHAYAT_NAME,
    ward_number: 6,
    topic_type: 'WARD_BUDGET_WORKS',
    record_title_en: 'FY 2026-27 Ward 6 Cement Road & Culvert Estimate',
    record_title_ta: 'நிதியாண்டு 2026-27 வார்டு 6 சிமெண்ட் சாலை & கல்வெர்ட் மதிப்பீடு',
    sanctioned_amount_inr: null,
    scheme_source: null,
    contractor_name: null,
    work_status: 'Not Yet Uploaded on e-GramSwaraj',
    details_en:
      'Not Yet Uploaded on e-GramSwaraj. Zero-Hallucination Guard active — Ward 6 cement road & culvert estimate has not been publicly disclosed.',
    details_ta:
      'இன்னும் e-GramSwaraj தளத்தில் பதிவேற்றப்படவில்லை. வார்டு 6 சிமெண்ட் சாலை மற்றும் கல்வெர்ட் மதிப்பீடு வெளியிடப்படவில்லை.',
    source_portal: 'e-GramSwaraj Verification Check · Pending GP Upload',
    publish_status: 'UNPUBLISHED_ON_EGRAMSWARAJ',
    published_at: null,
  },

  // Panchayat-Wide Statutory Records (ward_number = 0, PUBLISHED)
  {
    id: 'EGS-SOMA-GS-2027',
    panchayat_code: DEFAULT_PANCHAYAT_CODE,
    panchayat_name: DEFAULT_PANCHAYAT_NAME,
    ward_number: 0,
    topic_type: 'GRAM_SABHA_SCHEDULE',
    record_title_en: 'Next Statutory Gram Sabha — 26 January 2027 (Republic Day)',
    record_title_ta: 'அடுத்த சட்டப்பூர்வ கிராம சபை — 26 ஜனவரி 2027 (குடியரசு தினம்)',
    sanctioned_amount_inr: null,
    scheme_source: 'Tamil Nadu Panchayats Act, 1994 · 6 Statutory Gram Sabhas / Year',
    contractor_name: 'Somangalam Panchayat Union Primary School Ground',
    work_status: 'Scheduled · 11:00 AM IST',
    details_en:
      'Next Statutory Gram Sabha: 26 January 2027 (Republic Day Gram Sabha), 11:00 AM at Somangalam Panchayat Union Primary School Ground. Tamil Nadu holds 6 mandatory Gram Sabhas every year: Jan 26 (Republic Day), Mar 22 (World Water Day), May 1 (Labour Day), Aug 15 (Independence Day), Oct 2 (Gandhi Jayanti), and Nov 1 (Local Governance Day).',
    details_ta:
      'அடுத்த சட்டப்பூர்வ கிராம சபை: 26 ஜனவரி 2027 (குடியரசு தின கிராம சபை), காலை 11:00 மணி — சோமங்கலம் ஊராட்சி ஒன்றிய தொடக்கப் பள்ளி மைதானம். தமிழ்நாட்டில் ஆண்டுக்கு 6 கட்டாய கிராம சபைகள் நடைபெறும்: ஜன 26, மார்ச் 22 (உலகத் தண்ணீர் தினம்), மே 1, ஆக 15, அக் 2, நவ 1.',
    source_portal: VERIFIED_SNAPSHOT_SOURCE,
    publish_status: 'PUBLISHED',
    published_at: '2026-12-01T09:00:00+05:30',
  },
  {
    id: 'EGS-SOMA-CONTACTS-2026',
    panchayat_code: DEFAULT_PANCHAYAT_CODE,
    panchayat_name: DEFAULT_PANCHAYAT_NAME,
    ward_number: 0,
    topic_type: 'OFFICIAL_CONTACTS',
    record_title_en: 'Somangalam GP Official Directory & Social Audit Contacts',
    record_title_ta: 'சோமங்கலம் ஊராட்சி அதிகாரிகள் & சமூகத் தணிக்கை தொடர்பு விவரம்',
    sanctioned_amount_inr: null,
    scheme_source: 'LGD Directory · Somangalam GP (TN-KANCH-KUND-SOMA)',
    contractor_name: 'GP Secretary: Thiru. Aravindhan S · President: Tmt. Anitha Sundaram',
    work_status: 'Verified Official Directory · Active',
    details_en:
      'Somangalam GP Contacts — Panchayat Secretary: Thiru. Aravindhan S (044-2478-1100); Village Panchayat President: Tmt. Anitha Sundaram (Somangalam GP Bhawan); Kundrathur BDO Office: 044-2478-0214; Mahalir Thittam PLF Social Audit Convener: Tmt. Kavitha M (94442-01101).',
    details_ta:
      'சோமங்கலம் ஊராட்சி தொடர்புகள் — ஊராட்சி செயலாளர்: திரு. அரவிந்தன் எஸ் (044-2478-1100); ஊராட்சி மன்றத் தலைவர்: திருமதி. அனிதா சுந்தரம்; குன்றத்தூர் வட்டார வளர்ச்சி அலுவலகம் (BDO): 044-2478-0214; மகளிர் திட்டம் PLF சமூகத் தணிக்கை ஒருங்கிணைப்பாளர்: திருமதி. கவிதா எம் (94442-01101).',
    source_portal: VERIFIED_SNAPSHOT_SOURCE,
    publish_status: 'PUBLISHED',
    published_at: '2026-12-01T09:00:00+05:30',
  },
  {
    id: 'EGS-SOMA-WATER-2026',
    panchayat_code: DEFAULT_PANCHAYAT_CODE,
    panchayat_name: DEFAULT_PANCHAYAT_NAME,
    ward_number: 0,
    topic_type: 'WATER_SCHEDULE',
    record_title_en: 'Morning OHT Drinking Water Release Schedule (Wards 1–6)',
    record_title_ta: 'காலை மேல்நிலைத் தொட்டி குடிநீர் விநியோக நேரம் (வார்டு 1–6)',
    sanctioned_amount_inr: null,
    scheme_source: 'Jal Jeevan Mission O&M · 5-sec ₹0 Operator Heartbeats',
    contractor_name: 'OHT Pump Operators Roster (Somangalam GP)',
    work_status: 'Daily 06:00 AM – 07:30 AM · Live Heartbeat Tracked',
    details_en:
      'Morning OHT Drinking Water Release Windows for Wards 1–6: 06:00 AM – 07:30 AM daily. Every valve opening and pump start is verified through 5-second ₹0 missed-call operator heartbeats.',
    details_ta:
      'சோமங்கலம் வார்டு 1 முதல் 6 வரை காலை குடிநீர் விநியோக நேரம்: தினமும் காலை 06:00 மணி முதல் 07:30 மணி வரை. ஒவ்வொரு நாளும் பம்ப் ஆபரேட்டர்களின் ₹0 மிஸ்டு-கால் வருகை மூலம் கண்காணிக்கப்படுகிறது.',
    source_portal: VERIFIED_SNAPSHOT_SOURCE,
    publish_status: 'PUBLISHED',
    published_at: '2026-12-01T09:00:00+05:30',
  },
];

export function initV3InfoDeskTables(db: SqliteDatabaseLike): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS v3_egramswaraj_records (
      id TEXT PRIMARY KEY,
      panchayat_code TEXT NOT NULL,
      panchayat_name TEXT NOT NULL,
      ward_number INTEGER NOT NULL,
      topic_type TEXT NOT NULL,
      record_title_en TEXT NOT NULL,
      record_title_ta TEXT NOT NULL,
      sanctioned_amount_inr INTEGER,
      scheme_source TEXT,
      contractor_name TEXT,
      work_status TEXT,
      details_en TEXT NOT NULL,
      details_ta TEXT NOT NULL,
      source_portal TEXT NOT NULL,
      publish_status TEXT NOT NULL,
      published_at TEXT
    );

    CREATE TABLE IF NOT EXISTS v3_disclosure_demands (
      id TEXT PRIMARY KEY,
      demand_code TEXT UNIQUE NOT NULL,
      panchayat_code TEXT NOT NULL,
      panchayat_name TEXT NOT NULL,
      ward_number INTEGER NOT NULL,
      requested_topic TEXT NOT NULL,
      caller_phone TEXT NOT NULL,
      caller_query_text TEXT NOT NULL,
      co_sign_count INTEGER DEFAULT 1,
      status TEXT NOT NULL,
      linked_record_id TEXT,
      created_at TEXT NOT NULL,
      resolved_at TEXT
    );

    CREATE TABLE IF NOT EXISTS v3_infodesk_query_logs (
      id TEXT PRIMARY KEY,
      ward_number INTEGER,
      query_text TEXT NOT NULL,
      grounding_status TEXT NOT NULL,
      source_citation TEXT,
      created_at TEXT NOT NULL
    );
  `);

  const recordCount = db
    .prepare('SELECT COUNT(*) as cnt FROM v3_egramswaraj_records')
    .get() as { cnt: number };

  if (!recordCount || Number(recordCount.cnt) === 0) {
    const insertRec = db.prepare(`
      INSERT INTO v3_egramswaraj_records (
        id, panchayat_code, panchayat_name, ward_number, topic_type,
        record_title_en, record_title_ta, sanctioned_amount_inr,
        scheme_source, contractor_name, work_status,
        details_en, details_ta, source_portal, publish_status, published_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const r of SEEDED_EGRAMSWARAJ_RECORDS) {
      insertRec.run(
        r.id,
        r.panchayat_code,
        r.panchayat_name,
        r.ward_number,
        r.topic_type,
        r.record_title_en,
        r.record_title_ta,
        r.sanctioned_amount_inr,
        r.scheme_source,
        r.contractor_name,
        r.work_status,
        r.details_en,
        r.details_ta,
        r.source_portal,
        r.publish_status,
        r.published_at
      );
    }
  }

  const demandCount = db
    .prepare('SELECT COUNT(*) as cnt FROM v3_disclosure_demands')
    .get() as { cnt: number };

  if (!demandCount || Number(demandCount.cnt) === 0) {
    db.prepare(`
      INSERT INTO v3_disclosure_demands (
        id, demand_code, panchayat_code, panchayat_name, ward_number,
        requested_topic, caller_phone, caller_query_text,
        co_sign_count, status, linked_record_id, created_at, resolved_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)
    `).run(
      'disc-seed-001',
      'GS-DISC-SOMA-2026-001',
      DEFAULT_PANCHAYAT_CODE,
      DEFAULT_PANCHAYAT_NAME,
      6,
      'FY 2026-27 Ward 6 Cement Road & Culvert Estimate',
      '98401-XX612',
      'வார்டு 6 சிமெண்ட் சாலை மற்றும் கல்வெர்ட் பட்ஜெட் எவ்வளவு?',
      3,
      'QUEUED_FOR_GRAM_SABHA',
      'EGS-SOMA-W6-UNPUB',
      getIstTimestampOffsetMinutes(-95)
    );
  }

  const logCount = db
    .prepare('SELECT COUNT(*) as cnt FROM v3_infodesk_query_logs')
    .get() as { cnt: number };

  if (!logCount || Number(logCount.cnt) === 0) {
    const insertLog = db.prepare(`
      INSERT INTO v3_infodesk_query_logs (
        id, ward_number, query_text, grounding_status, source_citation, created_at
      ) VALUES (?, ?, ?, ?, ?, ?)
    `);
    insertLog.run(
      'infolog-seed-001',
      4,
      'Ward 4 OHT motor budget & contractor name',
      'GROUNDED_VERIFIED',
      'Verified from e-GramSwaraj Snapshot · Somangalam GP (TN-KANCH-KUND-SOMA)',
      getIstTimestampOffsetMinutes(-140)
    );
    insertLog.run(
      'infolog-seed-002',
      6,
      'வார்டு 6 சிமெண்ட் சாலை மற்றும் கல்வெர்ட் பட்ஜெட் எவ்வளவு?',
      'UNPUBLISHED_REFUSAL',
      'Zero-Hallucination Guard · e-GramSwaraj Verification Check (No Published Entry Found)',
      getIstTimestampOffsetMinutes(-96)
    );
  }
}

function parseWardFromQuery(queryText: string): number | null {
  const text = String(queryText || '');
  const direct = text.match(/(?:ward|வார்டு|வார்ட்|\bw)\s*[-:#]?\s*(\d{1,2})/i);
  if (direct) {
    const n = Number(direct[1]);
    if (Number.isInteger(n) && n >= 1 && n <= 99) return n;
  }
  const reverse = text.match(/(\d{1,2})\s*(?:வது|ம்|th|st|nd|rd)?\s*(?:ward|வார்டு|வார்ட்)/i);
  if (reverse) {
    const n = Number(reverse[1]);
    if (Number.isInteger(n) && n >= 1 && n <= 99) return n;
  }
  if (/முதல்\s*வார்டு|ஒன்றாவது\s*வார்டு/i.test(text)) return 1;
  if (/இரண்டாவது\s*வார்டு|ரெண்டாவது\s*வார்டு/i.test(text)) return 2;
  if (/மூன்றாவது\s*வார்டு|மூணாவது\s*வார்டு/i.test(text)) return 3;
  if (/நான்காவது\s*வார்டு|நாலாவது\s*வார்டு/i.test(text)) return 4;
  if (/ஐந்தாவது\s*வார்டு|அஞ்சாவது\s*வார்டு/i.test(text)) return 5;
  if (/ஆறாவது\s*வார்டு/i.test(text)) return 6;
  return null;
}

function detectTopicFromQuery(queryText: string, explicitTopic?: string | null): InfoDeskTopicType {
  const normExplicit = String(explicitTopic || '').trim().toUpperCase() as InfoDeskTopicType;
  if (ALLOWED_TOPICS.has(normExplicit)) {
    return normExplicit;
  }
  const lower = String(queryText || '').toLowerCase();

  if (
    /gram\s*sabha|sabha\s*date|next\s*meeting|statutory\s*meeting|கிராம\s*சபை|கூட்டம்|ஜனவரி\s*26/i.test(
      lower
    )
  ) {
    return 'GRAM_SABHA_SCHEDULE';
  }
  if (
    /official\s*contact|secretary|president|bdo\s*office|who\s*is\s*the\s*secretary|phone\s*number|convener|செயலாளர்|தலைவர்|அதிகாரி|தொடர்பு/i.test(
      lower
    ) &&
    !/contractor|ஒப்பந்ததாரர்/i.test(lower)
  ) {
    return 'OFFICIAL_CONTACTS';
  }
  if (
    /water\s*(time|timing|schedule|release|supply\s*time)|when\s*will\s*water|morning\s*water|குடிநீர்\s*நேரம்|தண்ணீர்\s*நேரம்|தண்ணீர்\s*எப்போது|எப்போது\s*தண்ணீர்/i.test(
      lower
    )
  ) {
    return 'WATER_SCHEDULE';
  }
  return 'WARD_BUDGET_WORKS';
}

function fetchLiveTreasuryVouchersForWard(
  db: SqliteDatabaseLike,
  wardNumber: number
): LiveVoucherSummary[] {
  try {
    const rows = db
      .prepare(`
        SELECT voucher_no, asset_code, work_description_en, contractor_name,
               gross_amount_inr, retention_pct, retention_held_inr,
               retention_status, completion_date
        FROM v3_voucher_retentions
        WHERE panchayat_code = ? AND ward_number = ?
        ORDER BY created_at DESC
        LIMIT 5
      `)
      .all(DEFAULT_PANCHAYAT_CODE, wardNumber) as Record<string, unknown>[];

    return rows.map((r) => ({
      voucher_no: String(r.voucher_no || ''),
      asset_code: String(r.asset_code || ''),
      work_description_en: String(r.work_description_en || ''),
      contractor_name: String(r.contractor_name || ''),
      gross_amount_inr: Number(r.gross_amount_inr || 0),
      retention_pct: Number(r.retention_pct || 0),
      retention_held_inr: Number(r.retention_held_inr || 0),
      retention_status: String(r.retention_status || ''),
      completion_date: String(r.completion_date || ''),
    }));
  } catch {
    // Stage 2 table unavailable or locked — safely ignore without failing Info Desk
    return [];
  }
}

function generateNextDemandCode(db: SqliteDatabaseLike): string {
  const rows = db
    .prepare('SELECT demand_code FROM v3_disclosure_demands')
    .all() as { demand_code: string }[];
  let maxSeq = 0;
  for (const r of rows) {
    const m = String(r.demand_code || '').match(/-(\d+)$/);
    if (m) {
      const n = Number(m[1]);
      if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
    }
  }
  return `GS-DISC-SOMA-2026-${String(maxSeq + 1).padStart(3, '0')}`;
}

function buildInfoDeskSummary(db: SqliteDatabaseLike) {
  const records = db
    .prepare(`
      SELECT * FROM v3_egramswaraj_records
      ORDER BY
        CASE WHEN ward_number = 0 THEN 99 ELSE ward_number END ASC,
        topic_type ASC
    `)
    .all() as EGramSwarajRecordRow[];

  const demands = db
    .prepare(`
      SELECT * FROM v3_disclosure_demands
      ORDER BY
        CASE status WHEN 'QUEUED_FOR_GRAM_SABHA' THEN 1 ELSE 2 END ASC,
        co_sign_count DESC,
        created_at DESC
    `)
    .all() as DisclosureDemandRow[];

  const logAgg = db
    .prepare(`
      SELECT
        COUNT(*) as total_queries,
        SUM(CASE WHEN grounding_status = 'GROUNDED_VERIFIED' THEN 1 ELSE 0 END) as grounded_verified_count,
        SUM(CASE WHEN grounding_status = 'UNPUBLISHED_REFUSAL' THEN 1 ELSE 0 END) as refusal_protected_count
      FROM v3_infodesk_query_logs
    `)
    .get() as {
      total_queries: number;
      grounded_verified_count: number | null;
      refusal_protected_count: number | null;
    };

  const publishedWardsCount = records.filter(
    (r) => r.topic_type === 'WARD_BUDGET_WORKS' && r.publish_status === 'PUBLISHED'
  ).length;

  const openDemandsCount = demands.filter((d) => d.status === 'QUEUED_FOR_GRAM_SABHA').length;
  const resolvedDemandsCount = demands.filter(
    (d) => d.status === 'PUBLISHED_ON_EGRAMSWARAJ'
  ).length;

  return {
    stats: {
      total_queries: Number(logAgg?.total_queries || 0),
      grounded_verified_count: Number(logAgg?.grounded_verified_count || 0),
      refusal_protected_count: Number(logAgg?.refusal_protected_count || 0),
      disclosure_demands_open: openDemandsCount,
      disclosure_demands_resolved: resolvedDemandsCount,
      published_wards_count: publishedWardsCount,
    },
    records,
    demands,
  };
}

export function createV3InfoDeskRouter(db: SqliteDatabaseLike): express.Router {
  const router = express.Router();

  // 1. GET /api/v3/infodesk/summary
  router.get('/api/v3/infodesk/summary', (_req, res) => {
    return res.json(buildInfoDeskSummary(db));
  });

  // 2. POST /api/v3/infodesk/query — Strict Zero-Hallucination Grounded Query Engine
  router.post('/api/v3/infodesk/query', (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const queryText = String(body.query_text || '').trim().slice(0, 300);
    const explicitTopic = typeof body.topic_type === 'string' ? body.topic_type : null;
    const topicType = detectTopicFromQuery(queryText, explicitTopic);

    const parsedExplicitWard =
      body.ward_number !== undefined && body.ward_number !== null && body.ward_number !== ''
        ? Number(body.ward_number)
        : null;
    const validExplicitWard =
      parsedExplicitWard !== null &&
      Number.isInteger(parsedExplicitWard) &&
      parsedExplicitWard >= 0 &&
      parsedExplicitWard <= 99
        ? parsedExplicitWard
        : null;

    const detectedWardFromText = parseWardFromQuery(queryText);
    const effectiveWard =
      topicType === 'WARD_BUDGET_WORKS'
        ? detectedWardFromText ?? (validExplicitWard && validExplicitWard > 0 ? validExplicitWard : 4)
        : 0;

    const effectiveQueryText =
      queryText ||
      (topicType === 'WARD_BUDGET_WORKS'
        ? `Ward ${effectiveWard} sanctioned budget & contractor details`
        : topicType === 'GRAM_SABHA_SCHEDULE'
          ? 'Next statutory Gram Sabha date & venue'
          : topicType === 'OFFICIAL_CONTACTS'
            ? 'Somangalam GP Secretary & official contacts'
            : 'Daily OHT drinking water release schedule');

    const record = db
      .prepare(`
        SELECT * FROM v3_egramswaraj_records
        WHERE panchayat_code = ? AND topic_type = ? AND ward_number = ?
        LIMIT 1
      `)
      .get(DEFAULT_PANCHAYAT_CODE, topicType, effectiveWard) as EGramSwarajRecordRow | undefined;

    const nowIso = getIstTimestampString();
    const logId = `infolog-${crypto.randomUUID().slice(0, 12)}`;

    // STRICT GROUNDING RULE: Return verified data ONLY when publish_status === 'PUBLISHED'
    if (record && record.publish_status === 'PUBLISHED') {
      const liveVouchers =
        topicType === 'WARD_BUDGET_WORKS' && effectiveWard > 0
          ? fetchLiveTreasuryVouchersForWard(db, effectiveWard)
          : [];

      let answerEn = record.details_en;
      let answerTa = record.details_ta;

      if (liveVouchers.length > 0) {
        const extraVouchers = liveVouchers.filter(
          (v) =>
            record.sanctioned_amount_inr === null ||
            v.gross_amount_inr !== record.sanctioned_amount_inr ||
            v.contractor_name !== record.contractor_name
        );
        if (extraVouchers.length > 0) {
          const latest = extraVouchers[0];
          answerEn += ` Live Treasury Sync (${latest.voucher_no}): Additional work "${latest.work_description_en}" for ${formatInr(latest.gross_amount_inr)} by ${latest.contractor_name} (${latest.retention_status.replace(/_/g, ' ')}).`;
          answerTa += ` நேரடி கருவூல இணைப்பு (${latest.voucher_no}): கூடுதல் பணி ${formatInr(latest.gross_amount_inr)} — ஒப்பந்ததாரர் ${latest.contractor_name}.`;
        } else {
          const primaryVoucher = liveVouchers[0];
          answerEn += ` Treasury Voucher Verified: ${primaryVoucher.voucher_no} (${primaryVoucher.retention_pct}% DLP retention ${formatInr(primaryVoucher.retention_held_inr)} · ${primaryVoucher.retention_status.replace(/_/g, ' ')}).`;
          answerTa += ` கருவூல வவுச்சர் உறுதி: ${primaryVoucher.voucher_no} (${primaryVoucher.retention_pct}% காப்புத் தொகை ${formatInr(primaryVoucher.retention_held_inr)}).`;
        }
      }

      const sourceCitation = `Verified from e-GramSwaraj Snapshot · ${record.panchayat_name} (${record.panchayat_code})`;

      db.prepare(`
        INSERT INTO v3_infodesk_query_logs (
          id, ward_number, query_text, grounding_status, source_citation, created_at
        ) VALUES (?, ?, ?, 'GROUNDED_VERIFIED', ?, ?)
      `).run(logId, effectiveWard, effectiveQueryText, sourceCitation, nowIso);

      return res.json({
        ok: true,
        grounding_status: 'GROUNDED_VERIFIED' as InfoDeskGroundingStatus,
        topic_type: topicType,
        ward_number: effectiveWard,
        query_text: effectiveQueryText,
        answer_ta: answerTa,
        answer_en: answerEn,
        source_citation: sourceCitation,
        record,
        live_vouchers: liveVouchers,
        can_file_disclosure_demand: false,
        linked_record_id: record.id,
        requested_topic: record.record_title_en,
        stats: buildInfoDeskSummary(db).stats,
      });
    }

    // ZERO-HALLUCINATION REFUSAL: Never guess or fabricate any unpublished budget or contractor figure!
    const refusalWard = effectiveWard > 0 ? effectiveWard : 3;
    const answerTa = `மன்னிக்கவும், வார்டு ${refusalWard} நிதி மற்றும் ஒப்பந்த விவரங்கள் இன்னும் e-GramSwaraj தளத்தில் வெளியிடப்படவில்லை. ஊகமாக தவறான தகவலை நான் கூற மாட்டேன். அடுத்த கிராம சபையில் வெளிப்படைத்தன்மை கோரிக்கை (Public Disclosure Demand) வைக்க 1-ஐ அழுத்தவும் அல்லது 'ஆம்' எனக் கூறவும்.`;
    const answerEn = `Record not published: Somangalam Panchayat has not uploaded Ward ${refusalWard}'s budget & contractor details on e-GramSwaraj yet. To prevent misinformation, I will not guess any figures. Press 1 (or say Yes) to place a formal Public Disclosure Demand on the next Gram Sabha agenda.`;
    const sourceCitation =
      'Zero-Hallucination Guard · e-GramSwaraj Verification Check (No Published Entry Found)';

    db.prepare(`
      INSERT INTO v3_infodesk_query_logs (
        id, ward_number, query_text, grounding_status, source_citation, created_at
      ) VALUES (?, ?, ?, 'UNPUBLISHED_REFUSAL', ?, ?)
    `).run(logId, refusalWard, effectiveQueryText, sourceCitation, nowIso);

    return res.json({
      ok: true,
      grounding_status: 'UNPUBLISHED_REFUSAL' as InfoDeskGroundingStatus,
      topic_type: topicType,
      ward_number: refusalWard,
      query_text: effectiveQueryText,
      answer_ta: answerTa,
      answer_en: answerEn,
      source_citation: sourceCitation,
      record: record || null,
      live_vouchers: [],
      can_file_disclosure_demand: true,
      linked_record_id: record?.id || null,
      requested_topic:
        record?.record_title_en || `FY 2026-27 Ward ${refusalWard} Sanctioned Works & Budget`,
      stats: buildInfoDeskSummary(db).stats,
    });
  });

  // 3. POST /api/v3/infodesk/disclosure-demand — Create or Co-Sign Gram Sabha Public Disclosure Demand
  router.post('/api/v3/infodesk/disclosure-demand', (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const parsedWard = Number(body.ward_number);
    if (!Number.isInteger(parsedWard) || parsedWard < 1 || parsedWard > 99) {
      return res.status(400).json({
        ok: false,
        error: 'Valid ward_number (1–99) is required to file a Gram Sabha disclosure demand.',
      });
    }

    const requestedTopic =
      String(body.requested_topic || '').trim().slice(0, 180) ||
      `FY 2026-27 Ward ${parsedWard} Sanctioned Works & Budget`;
    const callerPhone =
      String(body.caller_phone || '98401-XXXXX').trim().slice(0, 40) || '98401-XXXXX';
    const callerQueryText =
      String(body.caller_query_text || '').trim().slice(0, 260) ||
      `Ward ${parsedWard} budget & contractor disclosure requested via Press-5 Voice Info Desk`;

    let linkedRecordId =
      typeof body.linked_record_id === 'string' && body.linked_record_id.trim()
        ? body.linked_record_id.trim().slice(0, 64)
        : null;

    if (!linkedRecordId) {
      const existingRec = db
        .prepare(`
          SELECT id FROM v3_egramswaraj_records
          WHERE panchayat_code = ? AND ward_number = ? AND topic_type = 'WARD_BUDGET_WORKS'
          LIMIT 1
        `)
        .get(DEFAULT_PANCHAYAT_CODE, parsedWard) as { id: string } | undefined;
      if (existingRec) {
        linkedRecordId = existingRec.id;
      }
    }

    // Check if an open QUEUED_FOR_GRAM_SABHA demand already exists for this ward + topic (or same ward unpublished budget)
    const existingOpen = db
      .prepare(`
        SELECT * FROM v3_disclosure_demands
        WHERE panchayat_code = ?
          AND ward_number = ?
          AND status = 'QUEUED_FOR_GRAM_SABHA'
          AND (LOWER(requested_topic) = LOWER(?) OR (linked_record_id IS NOT NULL AND linked_record_id = ?))
        ORDER BY created_at DESC
        LIMIT 1
      `)
      .get(
        DEFAULT_PANCHAYAT_CODE,
        parsedWard,
        requestedTopic,
        linkedRecordId || ''
      ) as DisclosureDemandRow | undefined;

    if (existingOpen) {
      db.prepare(`
        UPDATE v3_disclosure_demands
        SET co_sign_count = co_sign_count + 1
        WHERE id = ?
      `).run(existingOpen.id);

      const updated = db
        .prepare('SELECT * FROM v3_disclosure_demands WHERE id = ?')
        .get(existingOpen.id) as DisclosureDemandRow;

      return res.json({
        ok: true,
        demand: updated,
        co_signed: true,
        summary: buildInfoDeskSummary(db),
      });
    }

    const id = `disc-${crypto.randomUUID().slice(0, 12)}`;
    const demandCode = generateNextDemandCode(db);
    const createdAt = getIstTimestampString();

    db.prepare(`
      INSERT INTO v3_disclosure_demands (
        id, demand_code, panchayat_code, panchayat_name, ward_number,
        requested_topic, caller_phone, caller_query_text,
        co_sign_count, status, linked_record_id, created_at, resolved_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 'QUEUED_FOR_GRAM_SABHA', ?, ?, NULL)
    `).run(
      id,
      demandCode,
      DEFAULT_PANCHAYAT_CODE,
      DEFAULT_PANCHAYAT_NAME,
      parsedWard,
      requestedTopic,
      callerPhone,
      callerQueryText,
      linkedRecordId,
      createdAt
    );

    const created = db
      .prepare('SELECT * FROM v3_disclosure_demands WHERE id = ?')
      .get(id) as DisclosureDemandRow;

    return res.status(201).json({
      ok: true,
      demand: created,
      co_signed: false,
      summary: buildInfoDeskSummary(db),
    });
  });

  // 4. POST /api/v3/infodesk/disclosure-demands/:id/publish — Resolve Demand by Publishing Real Budget to e-GramSwaraj
  router.post('/api/v3/infodesk/disclosure-demands/:id/publish', (req, res) => {
    const id = String(req.params.id || '').trim();
    const existingDemand = db
      .prepare('SELECT * FROM v3_disclosure_demands WHERE id = ?')
      .get(id) as DisclosureDemandRow | undefined;

    if (!existingDemand) {
      return res.status(404).json({ ok: false, error: 'Disclosure demand not found.' });
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const ward = Number(existingDemand.ward_number);

    const rawAmount = Number(body.sanctioned_amount_inr);
    const sanctionedAmount =
      Number.isFinite(rawAmount) && rawAmount >= 1000 && rawAmount <= 50000000
        ? Math.round(rawAmount)
        : ward === 3
          ? 28500
          : ward === 6
            ? 64000
            : 32000;

    const contractorName =
      String(body.contractor_name || '').trim().slice(0, 120) ||
      (ward === 3
        ? 'Kanchi Solar & Civil Infra Works'
        : ward === 6
          ? 'Palar Rural Road & Culvert Builders'
          : 'Somangalam Approved Civic Works Contractor');

    const workDescription =
      String(body.work_description || '').trim().slice(0, 180) ||
      (ward === 3
        ? 'Ward 3 Streetlight & Culvert Upgrade'
        : ward === 6
          ? 'Ward 6 Cement Concrete Road & Culvert Strengthening'
          : existingDemand.requested_topic);

    const schemeSource =
      String(body.scheme_source || '').trim().slice(0, 120) ||
      (ward === 6
        ? '15th FC Untied Grant (40%) + State Rural Roads'
        : '15th FC Untied Grant (40%)');

    const workStatus =
      String(body.work_status || '').trim().slice(0, 120) ||
      'Published Live on e-GramSwaraj · 180-Day DLP Retention Active ✓';

    const nowIso = getIstTimestampString();
    const sourcePortal = `e-GramSwaraj · Live Disclosure Published (${existingDemand.demand_code})`;
    const titleTa = `வார்டு ${ward} — ${workDescription}`;
    const detailsEn = `Ward ${ward} sanctioned work (Publicly Disclosed via ${existingDemand.demand_code}): ${workDescription} for ${formatInr(sanctionedAmount)} under ${schemeSource}. Contractor: ${contractorName}. Status: ${workStatus}.`;
    const detailsTa = `வார்டு ${ward} அனுமதிக்கப்பட்ட பணி (${existingDemand.demand_code} வெளிப்படைத்தன்மை வெளியீடு): ${workDescription} — ${formatInr(sanctionedAmount)} (${schemeSource}). ஒப்பந்ததாரர்: ${contractorName}. நிலை: ${workStatus}.`;

    let targetRecordId = existingDemand.linked_record_id;
    if (targetRecordId) {
      const recExists = db
        .prepare('SELECT id FROM v3_egramswaraj_records WHERE id = ?')
        .get(targetRecordId) as { id: string } | undefined;
      if (!recExists) targetRecordId = null;
    }

    if (!targetRecordId) {
      const wardRec = db
        .prepare(`
          SELECT id FROM v3_egramswaraj_records
          WHERE panchayat_code = ? AND ward_number = ? AND topic_type = 'WARD_BUDGET_WORKS'
          LIMIT 1
        `)
        .get(existingDemand.panchayat_code, ward) as { id: string } | undefined;
      targetRecordId = wardRec?.id || null;
    }

    if (targetRecordId) {
      db.prepare(`
        UPDATE v3_egramswaraj_records
        SET record_title_en = ?,
            record_title_ta = ?,
            sanctioned_amount_inr = ?,
            scheme_source = ?,
            contractor_name = ?,
            work_status = ?,
            details_en = ?,
            details_ta = ?,
            source_portal = ?,
            publish_status = 'PUBLISHED',
            published_at = ?
        WHERE id = ?
      `).run(
        workDescription,
        titleTa,
        sanctionedAmount,
        schemeSource,
        contractorName,
        workStatus,
        detailsEn,
        detailsTa,
        sourcePortal,
        nowIso,
        targetRecordId
      );
    } else {
      targetRecordId = `EGS-SOMA-W${ward}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
      db.prepare(`
        INSERT INTO v3_egramswaraj_records (
          id, panchayat_code, panchayat_name, ward_number, topic_type,
          record_title_en, record_title_ta, sanctioned_amount_inr,
          scheme_source, contractor_name, work_status,
          details_en, details_ta, source_portal, publish_status, published_at
        ) VALUES (?, ?, ?, ?, 'WARD_BUDGET_WORKS', ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PUBLISHED', ?)
      `).run(
        targetRecordId,
        existingDemand.panchayat_code,
        existingDemand.panchayat_name,
        ward,
        workDescription,
        titleTa,
        sanctionedAmount,
        schemeSource,
        contractorName,
        workStatus,
        detailsEn,
        detailsTa,
        sourcePortal,
        nowIso
      );
    }

    db.prepare(`
      UPDATE v3_disclosure_demands
      SET status = 'PUBLISHED_ON_EGRAMSWARAJ',
          linked_record_id = ?,
          resolved_at = ?
      WHERE id = ?
    `).run(targetRecordId, nowIso, id);

    const updatedDemand = db
      .prepare('SELECT * FROM v3_disclosure_demands WHERE id = ?')
      .get(id) as DisclosureDemandRow;

    const updatedRecord = db
      .prepare('SELECT * FROM v3_egramswaraj_records WHERE id = ?')
      .get(targetRecordId) as EGramSwarajRecordRow;

    return res.json({
      ok: true,
      demand: updatedDemand,
      record: updatedRecord,
      summary: buildInfoDeskSummary(db),
    });
  });

  return router;
}
