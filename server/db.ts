import crypto from 'node:crypto';
import path from 'node:path';
import type {
  BroadcastRecord,
  CallLog,
  Citizen,
  DemoCredential,
  GisAsset,
  LocationMode,
  PaiIndicator,
  SchemeMatch,
  Ticket,
  TriangulationReport,
  UtilityLog,
} from '../src/types/gramavani.ts';
import {
  CONTROL_DIRECTORY,
  INITIAL_GIS_ASSETS,
  OFFICIAL_PAI_INDICATORS,
  PANCHAYAT_META,
  PHOTO_SCHOOL_TOILET,
  PHOTO_TAILEND_TAP,
  getSchemesForIndicator,
} from './paiData.ts';

export interface SqliteStatementLike {
  run: (...params: unknown[]) => unknown;
  get: (...params: unknown[]) => unknown;
  all: (...params: unknown[]) => unknown[];
}

export interface SqliteDatabaseLike {
  exec: (sql: string) => void;
  prepare: (sql: string) => SqliteStatementLike;
}

const DB_PATH = path.resolve(process.cwd(), 'gramavani_live.db');

let dbInstance: SqliteDatabaseLike | null = null;
let seededDemoCredentials: DemoCredential[] = [];

const DEV_PHONE_HASH_SALT = 'gramavani-local-dev-phone-salt-v2';
const PHONE_HASH_SALT = process.env.PHONE_HASH_SALT?.trim() || DEV_PHONE_HASH_SALT;

if (!process.env.PHONE_HASH_SALT?.trim()) {
  if (process.env.NODE_ENV === 'production') {
    console.warn(
      '[GramaVani Security Warning] PHONE_HASH_SALT is not set in production. Set a stable 32-byte secret in environment variables.'
    );
  } else {
    console.warn(
      '[GramaVani Dev Notice] Using stable local development PHONE_HASH_SALT fallback so phone lookups persist across restarts.'
    );
  }
}

export function normalizePhone(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  return digits.slice(-10);
}

export function hashPhone(raw: string): string {
  const norm = normalizePhone(raw);
  if (!norm) return '';
  return crypto.createHmac('sha256', PHONE_HASH_SALT).update(norm).digest('hex');
}

export function maskPhoneNumber(raw: string): string {
  const norm = normalizePhone(raw);
  if (norm.length === 10) {
    return `+91 ${norm.slice(0, 5)}-XX${norm.slice(-3)}`;
  }
  return raw || 'e-Sevai Offline PCN';
}

export function hashPinScrypt(pin: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pin, salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

export function generateUniqueRandomPin(usedPins?: Set<string>): string {
  for (let i = 0; i < 64; i++) {
    const candidate = String(crypto.randomInt(1000, 10000));
    if (!usedPins || !usedPins.has(candidate)) {
      usedPins?.add(candidate);
      return candidate;
    }
  }
  return String(crypto.randomInt(1000, 10000));
}

export async function initDatabase(): Promise<SqliteDatabaseLike> {
  if (dbInstance) return dbInstance;

  // Portable Node 20/22/26+ SQLite loader
  const sqliteMod = (await import('node:sqlite')) as Record<string, unknown>;
  const SqliteCtor = (sqliteMod.Database ?? sqliteMod.DatabaseSync) as new (
    filename: string
  ) => SqliteDatabaseLike;

  if (!SqliteCtor) {
    throw new Error('No compatible SQLite constructor found in node:sqlite');
  }

  dbInstance = new SqliteCtor(DB_PATH);
  ensureV2Schema(dbInstance);
  seedDatabase(dbInstance, false);
  return dbInstance;
}

export function getDb(): SqliteDatabaseLike {
  if (!dbInstance) {
    throw new Error('Database has not been initialized. Call initDatabase() first.');
  }
  return dbInstance;
}

export function getDemoCredentials(): DemoCredential[] {
  return seededDemoCredentials;
}

function ensureV2Schema(db: SqliteDatabaseLike) {
  // Check schema version; if upgrading from v1 schema, cleanly recreate tables
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  const verRow = db.prepare(`SELECT value FROM schema_meta WHERE key = 'schema_version'`).get() as
    | { value: string }
    | undefined;

  if (!verRow || verRow.value !== '2.1') {
    db.exec(`
      DROP TABLE IF EXISTS citizens;
      DROP TABLE IF EXISTS gis_assets;
      DROP TABLE IF EXISTS utility_logs;
      DROP TABLE IF EXISTS pai_indicators;
      DROP TABLE IF EXISTS tickets;
      DROP TABLE IF EXISTS broadcasts;
      DROP TABLE IF EXISTS call_logs;
    `);
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS citizens (
      pcn TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      age INTEGER NOT NULL,
      ward_number INTEGER NOT NULL,
      panchayat_name TEXT NOT NULL,
      auth_channel TEXT NOT NULL,
      masked_phone TEXT NOT NULL,
      phone_hash TEXT NOT NULL DEFAULT '',
      voiceprint_hash TEXT NOT NULL,
      pin_hash TEXT NOT NULL,
      pin_masked TEXT NOT NULL DEFAULT '****',
      dpdp_consent_version TEXT NOT NULL,
      dpdp_consented_at TEXT NOT NULL,
      zero_aadhaar_verified INTEGER NOT NULL DEFAULT 1,
      dnd_opt_out INTEGER NOT NULL DEFAULT 0,
      failed_attempts INTEGER NOT NULL DEFAULT 0,
      locked_until TEXT
    );

    CREATE TABLE IF NOT EXISTS gis_assets (
      asset_id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      asset_type TEXT NOT NULL,
      ward_number INTEGER NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      source_layer TEXT NOT NULL,
      pai_indicator_code TEXT NOT NULL,
      status TEXT NOT NULL,
      institutional INTEGER NOT NULL,
      metadata_note TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS utility_logs (
      log_id TEXT PRIMARY KEY,
      department TEXT NOT NULL,
      ward_number INTEGER NOT NULL,
      asset_ref TEXT NOT NULL,
      pai_indicator_code TEXT NOT NULL,
      timestamp TEXT NOT NULL,
      reading_summary TEXT NOT NULL,
      anomaly_detected INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pai_indicators (
      code TEXT PRIMARY KEY,
      official_ref_id INTEGER NOT NULL,
      mandatory_status TEXT NOT NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      on_paper_score REAL NOT NULL,
      live_uptime_score REAL NOT NULL,
      denominator_note TEXT NOT NULL,
      denominator_gap_flagged INTEGER NOT NULL,
      open_verified_issues INTEGER NOT NULL DEFAULT 0,
      sla_deductions REAL NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS tickets (
      ticket_id TEXT PRIMARY KEY,
      pcn TEXT NOT NULL,
      citizen_name TEXT NOT NULL,
      ward_number INTEGER NOT NULL,
      panchayat_name TEXT NOT NULL,
      category TEXT NOT NULL,
      pai_indicator_code TEXT NOT NULL,
      pai_indicator_name TEXT NOT NULL,
      transcript_original TEXT NOT NULL,
      transcript_english TEXT NOT NULL,
      summary_ta TEXT NOT NULL DEFAULT '',
      spoken_reconfirmation_en TEXT NOT NULL DEFAULT '',
      spoken_reconfirmation_ta TEXT NOT NULL DEFAULT '',
      language TEXT NOT NULL,
      channel TEXT NOT NULL,
      denoised_audio INTEGER NOT NULL,
      snr_gain_db REAL,
      asset_id TEXT,
      line_department TEXT NOT NULL,
      panchayat_role TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL,
      sla_days_elapsed INTEGER NOT NULL,
      sla_limit_days INTEGER NOT NULL,
      escalation_tier INTEGER NOT NULL DEFAULT 0,
      rti_consented INTEGER NOT NULL DEFAULT 0,
      rti_draft_ref TEXT,
      nalsa_consented INTEGER NOT NULL DEFAULT 0,
      nalsa_referral_ref TEXT,
      sabhasaar_agenda_id TEXT,
      warranty_active INTEGER NOT NULL DEFAULT 0,
      warranty_days_left INTEGER NOT NULL DEFAULT 0,
      reopen_count INTEGER NOT NULL DEFAULT 0,
      caller_lat REAL,
      caller_lng REAL,
      location_mode TEXT NOT NULL DEFAULT 'SEEDED_DEMO',
      nearest_gp_name TEXT NOT NULL,
      nearest_block_name TEXT NOT NULL,
      gp_lat REAL NOT NULL,
      gp_lng REAL NOT NULL,
      block_lat REAL NOT NULL,
      block_lng REAL NOT NULL,
      triangulation_json TEXT NOT NULL,
      schemes_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS broadcasts (
      broadcast_id TEXT PRIMARY KEY,
      topic TEXT NOT NULL,
      title TEXT NOT NULL,
      message_ta TEXT NOT NULL,
      message_en TEXT NOT NULL,
      target_wards TEXT NOT NULL,
      channel TEXT NOT NULL,
      reached_households INTEGER NOT NULL,
      cli_series TEXT NOT NULL,
      a2p_purpose_tag TEXT NOT NULL,
      consent_audit_ref TEXT NOT NULL,
      dnd_excluded_households INTEGER NOT NULL DEFAULT 0,
      sent_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS call_logs (
      call_id TEXT PRIMARY KEY,
      pcn TEXT,
      caller_masked TEXT NOT NULL,
      channel TEXT NOT NULL,
      dtmf_sequence_masked TEXT NOT NULL,
      denoising_enabled INTEGER NOT NULL,
      network_mode TEXT NOT NULL,
      ai_disclosed INTEGER NOT NULL,
      escalated_to_human INTEGER NOT NULL,
      duration_sec INTEGER NOT NULL,
      summary TEXT NOT NULL,
      timestamp TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS landline_preregistrations (
      otp_code TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      age INTEGER NOT NULL,
      ward_number INTEGER NOT NULL,
      panchayat_name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'PENDING',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ward_alerts (
      id TEXT PRIMARY KEY,
      panchayat_code TEXT NOT NULL,
      ward_number INTEGER NOT NULL,
      category TEXT NOT NULL,
      title_ta TEXT NOT NULL,
      title_en TEXT NOT NULL,
      eta_text TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      deflected_calls_count INTEGER NOT NULL DEFAULT 0,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS community_audits (
      id TEXT PRIMARY KEY,
      ticket_id TEXT NOT NULL,
      ward_number INTEGER NOT NULL,
      auditor_pcn TEXT NOT NULL,
      auditor_name TEXT NOT NULL,
      verdict TEXT NOT NULL,
      channel TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS asset_warranties (
      id TEXT PRIMARY KEY,
      asset_code TEXT,
      panchayat_code TEXT,
      ward_number INTEGER,
      category TEXT,
      contractor_name TEXT,
      work_order_ref TEXT,
      resolved_ticket_id TEXT,
      warranty_start_date TEXT,
      warranty_end_date TEXT,
      breach_count INTEGER DEFAULT 0,
      status TEXT DEFAULT 'ACTIVE_WARRANTY'
    );

    CREATE TABLE IF NOT EXISTS ticket_upvotes (
      id TEXT PRIMARY KEY,
      ticket_id TEXT NOT NULL,
      voter_identifier TEXT NOT NULL,
      panchayat_code TEXT NOT NULL,
      ward_number INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );

    INSERT OR REPLACE INTO schema_meta (key, value) VALUES ('schema_version', '2.1');
  `);

  try { db.exec("ALTER TABLE tickets ADD COLUMN asset_code TEXT;"); } catch {}
  try { db.exec("ALTER TABLE tickets ADD COLUMN warranty_breach INTEGER DEFAULT 0;"); } catch {}
  try { db.exec("ALTER TABLE tickets ADD COLUMN warranty_ref_id TEXT;"); } catch {}
  try { db.exec("ALTER TABLE tickets ADD COLUMN upvote_count INTEGER DEFAULT 0;"); } catch {}
  try { db.exec("ALTER TABLE tickets ADD COLUMN gram_sabha_escalated INTEGER DEFAULT 0;"); } catch {}
  try { db.exec("ALTER TABLE tickets ADD COLUMN gram_sabha_reason TEXT;"); } catch {}
}

export function seedDatabase(db: SqliteDatabaseLike, forceReset = false) {
  const existing = db.prepare('SELECT COUNT(*) as cnt FROM citizens').get() as { cnt: number };
  if (existing.cnt > 0 && !forceReset) {
    // Re-seed if demo credentials haven't been hydrated in this runtime process (to keep unique PINs in sync)
    if (seededDemoCredentials.length === 0) {
      seedDatabase(db, true);
    }
    return;
  }

  db.exec(`
    DELETE FROM citizens;
    DELETE FROM gis_assets;
    DELETE FROM utility_logs;
    DELETE FROM pai_indicators;
    DELETE FROM tickets;
    DELETE FROM broadcasts;
    DELETE FROM call_logs;
    DELETE FROM landline_preregistrations;
    DELETE FROM ward_alerts;
    DELETE FROM community_audits;
    DELETE FROM asset_warranties;
  `);

  const warrantyCount = (db.prepare('SELECT COUNT(*) as cnt FROM asset_warranties').get() as { cnt: number }).cnt;
  if (warrantyCount === 0 || forceReset) {
    const nowMs = Date.now();
    const daysFromNow = (d: number) => new Date(nowMs + d * 86400 * 1000).toISOString();
    const daysAgo = (d: number) => new Date(nowMs - d * 86400 * 1000).toISOString();

    const insertWarranty = db.prepare(`
      INSERT INTO asset_warranties (
        id, asset_code, panchayat_code, ward_number, category, contractor_name, work_order_ref, resolved_ticket_id, warranty_start_date, warranty_end_date, breach_count, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'ACTIVE_WARRANTY')
    `);

    insertWarranty.run(
      'WAR-SOM-04-01',
      'SOMA-W4-OHT-01',
      PANCHAYAT_META.lgd_code,
      4,
      'Drinking Water',
      'M/s Sri Murugan Pipelines',
      'WO-2026-TNW-812',
      'GV-2026-0250',
      daysAgo(30),
      daysFromNow(150)
    );
    insertWarranty.run(
      'WAR-SOM-02-03',
      'SOMA-W2-ROAD-03',
      PANCHAYAT_META.lgd_code,
      2,
      'Roads & Drainage',
      'M/s Kancheepuram Highways Contractors',
      'WO-2026-RWS-409',
      'GV-2026-0241',
      daysAgo(45),
      daysFromNow(135)
    );
    insertWarranty.run(
      'WAR-SOM-06-02',
      'SOMA-W6-LIGHT-02',
      PANCHAYAT_META.lgd_code,
      6,
      'Power / Streetlights',
      'M/s Surya Electricals & LED Works',
      'WO-2026-TNE-215',
      'GV-2026-0230',
      daysAgo(60),
      daysFromNow(120)
    );
  }

  const now = Date.now();
  const hoursAgo = (h: number) => new Date(now - h * 3600 * 1000).toISOString();
  const daysAgo = (d: number) => new Date(now - d * 86400 * 1000).toISOString();

  // 1. Seed 5 Citizens with STRICTLY UNIQUE cryptographically random 4-digit PINs (scrypt hashed)
  const usedPins = new Set<string>();
  const citizensRaw = [
    {
      pcn: 'PCN-TN-KPM-0482',
      full_name: 'Lakshmi Ammal',
      age: 68,
      ward_number: 3,
      panchayat_name: 'Somangalam GP',
      auth_channel: 'ESEVAI_OFFLINE_KYC' as const,
      demo_phone: '04427290048',
      masked_phone: 'e-Sevai PCN / Landline',
      dpdp_consent_version: 'DPDP-2023-v2.1 (Offline Voice Consent)',
      dpdp_consented_at: daysAgo(45),
      dnd_opt_out: false,
      role_note: 'Case 1: Elderly Ward 3 dry tail-end tap caller (e-Sevai PCN)',
    },
    {
      pcn: 'PCN-TN-KPM-0194',
      full_name: 'Muruganandam S.',
      age: 52,
      ward_number: 3,
      panchayat_name: 'Somangalam GP',
      auth_channel: 'FEATURE_PHONE_CLI' as const,
      demo_phone: '9443201812',
      masked_phone: '+91 94432-XX812',
      dpdp_consent_version: 'DPDP-2023-v2.1 (SMS OTP Consent)',
      dpdp_consented_at: daysAgo(60),
      dnd_opt_out: false,
      role_note: 'Ward 3 independent cluster household #1',
    },
    {
      pcn: 'PCN-TN-KPM-0317',
      full_name: 'Selvi R.',
      age: 41,
      ward_number: 3,
      panchayat_name: 'Somangalam GP',
      auth_channel: 'FEATURE_PHONE_CLI' as const,
      demo_phone: '9840102244',
      masked_phone: '+91 98401-XX244',
      dpdp_consent_version: 'DPDP-2023-v2.1 (SMS OTP Consent)',
      dpdp_consented_at: daysAgo(30),
      dnd_opt_out: true, // Demonstrates TRAI 2026 DND opt-out exclusion
      role_note: 'Ward 3 independent cluster household #2 (DND Opt-Out)',
    },
    {
      pcn: 'PCN-TN-KPM-0529',
      full_name: 'Arumugam K.',
      age: 59,
      ward_number: 5,
      panchayat_name: 'Somangalam GP',
      auth_channel: 'LANDLINE_PCN' as const,
      demo_phone: '04427291114',
      masked_phone: '044-2729-XX14',
      dpdp_consent_version: 'DPDP-2023-v2.1 (Landline Voice Consent)',
      dpdp_consented_at: daysAgo(22),
      dnd_opt_out: false,
      role_note: 'Case 2: Ward 5 monsoon road & SAR flood caller',
    },
    {
      pcn: 'PCN-TN-KPM-0611',
      full_name: 'Kavitha M. (SHG & Parent)',
      age: 36,
      ward_number: 2,
      panchayat_name: 'Somangalam GP',
      auth_channel: 'FEATURE_PHONE_CLI' as const,
      demo_phone: '9789005519',
      masked_phone: '+91 97890-XX519',
      dpdp_consent_version: 'DPDP-2023-v2.1 (SMS OTP Consent)',
      dpdp_consented_at: daysAgo(19),
      dnd_opt_out: false,
      role_note: 'Case 3: Ward 2 PUPS school WASH caller & SHG verifier',
    },
  ];

  const insertCitizen = db.prepare(`
    INSERT INTO citizens (
      pcn, full_name, age, ward_number, panchayat_name, auth_channel,
      masked_phone, phone_hash, voiceprint_hash, pin_hash, pin_masked,
      dpdp_consent_version, dpdp_consented_at, zero_aadhaar_verified,
      dnd_opt_out, failed_attempts, locked_until
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '****', ?, ?, 1, ?, 0, NULL)
  `);

  seededDemoCredentials = [];

  for (const c of citizensRaw) {
    const uniquePin = generateUniqueRandomPin(usedPins);
    const pinHash = hashPinScrypt(uniquePin);
    const vpHash = `vp_${crypto.createHash('sha256').update(`${c.pcn}:${c.full_name}`).digest('hex').slice(0, 16)}`;
    const pHash = hashPhone(c.demo_phone);

    insertCitizen.run(
      c.pcn,
      c.full_name,
      c.age,
      c.ward_number,
      c.panchayat_name,
      c.auth_channel,
      c.masked_phone,
      pHash,
      vpHash,
      pinHash,
      c.dpdp_consent_version,
      c.dpdp_consented_at,
      c.dnd_opt_out ? 1 : 0
    );

    seededDemoCredentials.push({
      pcn: c.pcn,
      full_name: c.full_name,
      ward_number: c.ward_number,
      masked_phone: c.masked_phone,
      demo_phone: c.demo_phone,
      unique_pin: uniquePin,
      auth_channel: c.auth_channel,
      role_note: c.role_note,
    });
  }

  // 2. Seed GIS Assets (mapped to Official 18 PAI 2.0 Theme 6 codes)
  const insertAsset = db.prepare(`
    INSERT INTO gis_assets (
      asset_id, name, asset_type, ward_number, lat, lng, source_layer,
      pai_indicator_code, status, institutional, metadata_note
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const a of INITIAL_GIS_ASSETS) {
    insertAsset.run(
      a.asset_id,
      a.name,
      a.asset_type,
      a.ward_number,
      a.lat,
      a.lng,
      a.source_layer,
      a.pai_indicator_code,
      a.status,
      a.institutional ? 1 : 0,
      a.metadata_note
    );
  }

  // 3. Seed Utility Logs (aligned with Official PAI codes)
  const utilitySeed: UtilityLog[] = [
    {
      log_id: 'UTL-TWAD-901',
      department: 'TWAD / GP OHT Pump Log',
      ward_number: 3,
      asset_ref: 'AST-W3-OHT-02',
      pai_indicator_code: 'T6-14',
      timestamp: hoursAgo(3),
      reading_summary:
        '06:00 AM pump operated 90 min, but tail-end sub-valve pressure dropped 62% on Mariamman Koil Street branch.',
      anomaly_detected: true,
    },
    {
      log_id: 'UTL-TANGEDCO-442',
      department: 'TANGEDCO 11kV Feeder Kunnathur-F3',
      ward_number: 3,
      asset_ref: 'AST-W1-SL-14',
      pai_indicator_code: 'T6-11',
      timestamp: hoursAgo(2),
      reading_summary:
        '3-phase feeder nominal (412V); rules out power outage as root cause for Ward 3 dry tap.',
      anomaly_detected: false,
    },
    {
      log_id: 'UTL-SAR-774',
      department: 'Sentinel-1 SAR / TNSDMA Monsoon Feed',
      ward_number: 5,
      asset_ref: 'AST-W5-RD-04',
      pai_indicator_code: 'T6-01',
      timestamp: hoursAgo(5),
      reading_summary:
        'Sentinel-1 VV backscatter -18.4 dB + 94.2 mm 24h rain confirms surface water pooling along Ward 5 link road culvert.',
      anomaly_detected: true,
    },
    {
      log_id: 'UTL-EDU-118',
      department: 'EMIS / School WASH Inspection Log',
      ward_number: 2,
      asset_ref: 'AST-W2-SCH-01',
      pai_indicator_code: 'T6-08',
      timestamp: daysAgo(4),
      reading_summary:
        'Headmaster logged cistern pipe fracture in PUPS girls sanitation block; pending BEO & GP plumbing dispatch.',
      anomaly_detected: true,
    },
  ];

  const insertUtility = db.prepare(`
    INSERT INTO utility_logs (log_id, department, ward_number, asset_ref, pai_indicator_code, timestamp, reading_summary, anomaly_detected)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const u of utilitySeed) {
    insertUtility.run(
      u.log_id,
      u.department,
      u.ward_number,
      u.asset_ref,
      u.pai_indicator_code || 'T6-14',
      u.timestamp,
      u.reading_summary,
      u.anomaly_detected ? 1 : 0
    );
  }

  // 4. Seed Exact 18 Official PAI 2.0 Theme 6 Indicators
  const insertPai = db.prepare(`
    INSERT INTO pai_indicators (
      code, official_ref_id, mandatory_status, name, category,
      on_paper_score, live_uptime_score, denominator_note,
      denominator_gap_flagged, open_verified_issues, sla_deductions
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const p of OFFICIAL_PAI_INDICATORS) {
    insertPai.run(
      p.code,
      p.official_ref_id,
      p.mandatory_status,
      p.name,
      p.category,
      p.on_paper_score,
      p.live_uptime_score,
      p.denominator_note,
      p.denominator_gap_flagged ? 1 : 0,
      p.open_verified_issues,
      p.sla_deductions
    );
  }

  // 5. Seed Realistic Tickets (2 Ward 3 Har Ghar Jal T6-14 + 1 Ward 2 School T6-08 + 1 Ward 1 Streetlight T6-11 + 1 Case 4 Hold Ticket)
  const somGp = CONTROL_DIRECTORY[0];
  const seedTickets: Ticket[] = [
    {
      ticket_id: 'GV-2026-0301',
      pcn: 'PCN-TN-KPM-0194',
      citizen_name: 'Muruganandam S.',
      ward_number: 3,
      panchayat_name: somGp.gp_name,
      category: 'Har Ghar Jal — Dry Tail-End Tap (T6-14)',
      pai_indicator_code: 'T6-14',
      pai_indicator_name: 'Declared Har Ghar Jal certified',
      transcript_original:
        'வணக்கம், வார்டு 3 மாரியம்மன் கோவில் தெரு கடைசி குழாயில் காலை தண்ணி சுத்தமாக வரவில்லை.',
      transcript_english:
        'Vanakkam, in Ward 3 Mariamman Koil Street tail-end tap, no water came at all this morning.',
      summary_ta: 'வார்டு 3 மாரியம்மன் கோவில் தெரு கடைசி குடிநீர் குழாய் வறண்டுள்ளது.',
      spoken_reconfirmation_en: 'Confirmed Ward 3 tail-end drinking water tap outage under Har Ghar Jal.',
      spoken_reconfirmation_ta: 'வார்டு 3 கடைசி குடிநீர் குழாய் புகார் பதிவு செய்யப்பட்டது.',
      language: 'ta-IN',
      channel: 'FEATURE_PHONE_VOICE',
      denoised_audio: true,
      snr_gain_db: 11.4,
      asset_id: 'AST-W3-TAP-01',
      line_department: 'TWAD Board (Tamil Nadu Water Supply & Drainage Board — Kunnathur Block)',
      panchayat_role: 'Somangalam GP President & Village Water & Sanitation Committee (VWSC)',
      status: 'VALIDATED_ROUTED',
      created_at: hoursAgo(4),
      sla_days_elapsed: 1,
      sla_limit_days: 3,
      escalation_tier: 0,
      rti_consented: false,
      rti_draft_ref: null,
      nalsa_consented: false,
      nalsa_referral_ref: null,
      sabhasaar_agenda_id: null,
      warranty_active: false,
      warranty_days_left: 0,
      reopen_count: 0,
      caller_lat: 12.9504,
      caller_lng: 80.0472,
      location_mode: 'SEEDED_DEMO',
      nearest_gp_name: somGp.gp_name,
      nearest_block_name: somGp.block_office_name,
      gp_lat: somGp.gp_lat,
      gp_lng: somGp.gp_lng,
      block_lat: somGp.block_lat,
      block_lng: somGp.block_lng,
      triangulation: {
        overall_verdict: 'VALIDATED_ROUTED',
        hold_reason: null,
        layer1_spatial: {
          passed: true,
          matched_asset_id: 'AST-W3-TAP-01',
          matched_asset_name: 'Tail-End Drinking Water Standpost — Mariamman Koil St',
          gis_source: 'Gram Manchitra (TNGIS / MoPR)',
          sar_flood_overlap: false,
          summary: 'Confirmed physical standpost asset AST-W3-TAP-01 exists in Ward 3 linked to OHT-SOM-02.',
        },
        layer2_consensus: {
          passed: true,
          cluster_count: 2,
          independent_other_households: 1,
          window_hours: 6,
          consensus_label: '2 independent households in Ward 3 + TWAD OHT pressure anomaly corroborated',
          utility_log_matched: true,
          utility_summary: 'TWAD OHT-SOM-02 pump ran, but tail-end branch pressure dropped 62%; TANGEDCO feeder normal.',
        },
        layer3_institutional: {
          required: false,
          status: 'NOT_REQUIRED',
          deadline_hours: 0,
          assigned_verifier: 'N/A (Community Street Asset)',
          brp_spot_audit_flagged: false,
          brp_audit_reason: 'Not an institutional premise',
          photo_url: PHOTO_TAILEND_TAP,
          geo_tag: '12.9504° N, 80.0472° E',
          verified_at: null,
        },
      },
      schemes: getSchemesForIndicator('T6-14'),
    },
    {
      ticket_id: 'GV-2026-0302',
      pcn: 'PCN-TN-KPM-0317',
      citizen_name: 'Selvi R.',
      ward_number: 3,
      panchayat_name: somGp.gp_name,
      category: 'Har Ghar Jal — Dry Tail-End Tap (T6-14)',
      pai_indicator_code: 'T6-14',
      pai_indicator_name: 'Declared Har Ghar Jal certified',
      transcript_original: 'வார்டு 3 கடைசி தெரு குழாயில ரெண்டு நாளா குடிநீர் வரல, குடங்கள் காலியா இருக்கு.',
      transcript_english: 'No drinking water in Ward 3 tail-end street tap for two days; pots are empty.',
      summary_ta: 'வார்டு 3 கடைசி தெருவில் இரண்டு நாட்களாக குடிநீர் விநியோகம் இல்லை.',
      spoken_reconfirmation_en: 'Confirmed Ward 3 drinking water tap stoppage via 2G DTMF fallback.',
      spoken_reconfirmation_ta: 'வார்டு 3 குடிநீர் புகார் DTMF மூலம் உறுதி செய்யப்பட்டது.',
      language: 'ta-IN',
      channel: 'DTMF_2G_FALLBACK',
      denoised_audio: true,
      snr_gain_db: 12.1,
      asset_id: 'AST-W3-TAP-01',
      line_department: 'TWAD Board (Tamil Nadu Water Supply & Drainage Board — Kunnathur Block)',
      panchayat_role: 'Somangalam GP President & Village Water & Sanitation Committee (VWSC)',
      status: 'VALIDATED_ROUTED',
      created_at: hoursAgo(2),
      sla_days_elapsed: 1,
      sla_limit_days: 3,
      escalation_tier: 0,
      rti_consented: false,
      rti_draft_ref: null,
      nalsa_consented: false,
      nalsa_referral_ref: null,
      sabhasaar_agenda_id: null,
      warranty_active: false,
      warranty_days_left: 0,
      reopen_count: 0,
      caller_lat: 12.9506,
      caller_lng: 80.0474,
      location_mode: 'SEEDED_DEMO',
      nearest_gp_name: somGp.gp_name,
      nearest_block_name: somGp.block_office_name,
      gp_lat: somGp.gp_lat,
      gp_lng: somGp.gp_lng,
      block_lat: somGp.block_lat,
      block_lng: somGp.block_lng,
      triangulation: {
        overall_verdict: 'VALIDATED_ROUTED',
        hold_reason: null,
        layer1_spatial: {
          passed: true,
          matched_asset_id: 'AST-W3-TAP-01',
          matched_asset_name: 'Tail-End Drinking Water Standpost — Mariamman Koil St',
          gis_source: 'Gram Manchitra (TNGIS / MoPR)',
          sar_flood_overlap: false,
          summary: 'Confirmed physical standpost asset AST-W3-TAP-01 exists in Ward 3.',
        },
        layer2_consensus: {
          passed: true,
          cluster_count: 2,
          independent_other_households: 1,
          window_hours: 6,
          consensus_label: '2 independent households in Ward 3 within 6 hrs + TWAD pressure anomaly',
          utility_log_matched: true,
          utility_summary: 'Corroborated against TWAD OHT-SOM-02 branch pressure drop.',
        },
        layer3_institutional: {
          required: false,
          status: 'NOT_REQUIRED',
          deadline_hours: 0,
          assigned_verifier: 'N/A',
          brp_spot_audit_flagged: false,
          brp_audit_reason: 'Not an institutional premise',
          photo_url: PHOTO_TAILEND_TAP,
          geo_tag: '12.9504° N, 80.0472° E',
          verified_at: null,
        },
      },
      schemes: getSchemesForIndicator('T6-14'),
    },
    {
      ticket_id: 'GV-2026-0289',
      pcn: 'PCN-TN-KPM-0611',
      citizen_name: 'Kavitha M. (SHG & Parent)',
      ward_number: 2,
      panchayat_name: somGp.gp_name,
      category: 'Primary School WASH — Girls Toilet Flush & Tap Broken (T6-08)',
      pai_indicator_code: 'T6-08',
      pai_indicator_name:
        '% of Primary Schools with own building, electricity, drinking water, separate boys/girls toilets',
      transcript_original:
        'வார்டு 2 ஊராட்சி ஒன்றிய தொடக்கப் பள்ளியில் மாணவிகள் கழிப்பறை குழாய் உடைந்து 5 நாளாக தண்ணி இல்லை.',
      transcript_english:
        'In Ward 2 Panchayat Union Primary School, the girls toilet water pipe is broken with no water for 5 days.',
      summary_ta: 'வார்டு 2 தொடக்கப் பள்ளி மாணவிகள் கழிப்பறை குழாய் 5 நாட்களாக பழுது.',
      spoken_reconfirmation_en: 'Confirmed Ward 2 Primary School girls toilet plumbing failure.',
      spoken_reconfirmation_ta: 'வார்டு 2 பள்ளி கழிப்பறை பழுது புகார் பதிவு செய்யப்பட்டது.',
      language: 'ta-IN',
      channel: 'FEATURE_PHONE_VOICE',
      denoised_audio: true,
      snr_gain_db: 10.8,
      asset_id: 'AST-W2-SCH-01',
      line_department: 'Department of School Education (Block Educational Officer, Kunnathur Block)',
      panchayat_role: 'Somangalam GP President & School Management Committee (SMC)',
      status: 'VALIDATED_ROUTED',
      created_at: daysAgo(5),
      sla_days_elapsed: 5,
      sla_limit_days: 7,
      escalation_tier: 0,
      rti_consented: false,
      rti_draft_ref: null,
      nalsa_consented: false,
      nalsa_referral_ref: null,
      sabhasaar_agenda_id: null,
      warranty_active: false,
      warranty_days_left: 0,
      reopen_count: 0,
      caller_lat: 12.9519,
      caller_lng: 80.0415,
      location_mode: 'SEEDED_DEMO',
      nearest_gp_name: somGp.gp_name,
      nearest_block_name: somGp.block_office_name,
      gp_lat: somGp.gp_lat,
      gp_lng: somGp.gp_lng,
      block_lat: somGp.block_lat,
      block_lng: somGp.block_lng,
      triangulation: {
        overall_verdict: 'VALIDATED_ROUTED',
        hold_reason: null,
        layer1_spatial: {
          passed: true,
          matched_asset_id: 'AST-W2-SCH-01',
          matched_asset_name: 'Panchayat Union Primary School (PUPS) Sanitation Block',
          gis_source: 'TNGIS',
          sar_flood_overlap: false,
          summary: 'Verified institutional school sanitation unit AST-W2-SCH-01 in Ward 2 on TNGIS.',
        },
        layer2_consensus: {
          passed: true,
          cluster_count: 1,
          independent_other_households: 0,
          window_hours: 24,
          consensus_label: 'Institutional Priority — EMIS WASH Inspection Log Corroborated',
          utility_log_matched: true,
          utility_summary: 'EMIS School WASH Inspection Log confirms fractured cistern supply pipe.',
        },
        layer3_institutional: {
          required: true,
          status: 'AWAITING_48H_PHOTO',
          deadline_hours: 48,
          assigned_verifier: 'Mahalir Thittam SHG Secretary (Ward 2)',
          brp_spot_audit_flagged: true,
          brp_audit_reason:
            'Random 20% Block Resource Person (BRP) Spot-Audit triggered to prevent local school/GP gatekeeping.',
          photo_url: PHOTO_SCHOOL_TOILET,
          geo_tag: '12.9519° N, 80.0415° E',
          verified_at: null,
        },
      },
      schemes: getSchemesForIndicator('T6-08'),
    },
    {
      ticket_id: 'GV-2026-0274',
      pcn: 'PCN-TN-KPM-0194',
      citizen_name: 'Muruganandam S.',
      ward_number: 1,
      panchayat_name: somGp.gp_name,
      category: 'Street Lighting — Bus Stand LED Pole #14 Outage (T6-11)',
      pai_indicator_code: 'T6-11',
      pai_indicator_name: '% of habitations / villages having street lights',
      transcript_original: 'பஸ் ஸ்டாண்ட் கம்பம் 14 தெருவிளக்கு எரியவில்லை, இரவு நேரத்தில் இருட்டாக உள்ளது.',
      transcript_english: 'Bus Stand Pole 14 streetlight is not working; the junction is dark at night.',
      summary_ta: 'வார்டு 1 பஸ் ஸ்டாண்ட் கம்பம் 14 தெருவிளக்கு பழுது சரிசெய்யப்பட்டது.',
      spoken_reconfirmation_en: 'Confirmed Ward 1 Bus Stand LED streetlight outage.',
      spoken_reconfirmation_ta: 'வார்டு 1 தெருவிளக்கு புகார் உறுதி செய்யப்பட்டது.',
      language: 'ta-IN',
      channel: 'FEATURE_PHONE_VOICE',
      denoised_audio: true,
      snr_gain_db: 9.7,
      asset_id: 'AST-W1-SL-14',
      line_department: 'TNEB / TANGEDCO (Kunnathur Block Rural Distribution Section)',
      panchayat_role: 'Somangalam GP Overhead & Electrical Maintenance Clerk',
      status: 'CLOSED_VERIFIED',
      created_at: daysAgo(6),
      sla_days_elapsed: 2,
      sla_limit_days: 3,
      escalation_tier: 0,
      rti_consented: false,
      rti_draft_ref: null,
      nalsa_consented: false,
      nalsa_referral_ref: null,
      sabhasaar_agenda_id: null,
      warranty_active: true,
      warranty_days_left: 11,
      reopen_count: 0,
      caller_lat: 12.9478,
      caller_lng: 80.0448,
      location_mode: 'SEEDED_DEMO',
      nearest_gp_name: somGp.gp_name,
      nearest_block_name: somGp.block_office_name,
      gp_lat: somGp.gp_lat,
      gp_lng: somGp.gp_lng,
      block_lat: somGp.block_lat,
      block_lng: somGp.block_lng,
      triangulation: {
        overall_verdict: 'VALIDATED_ROUTED',
        hold_reason: null,
        layer1_spatial: {
          passed: true,
          matched_asset_id: 'AST-W1-SL-14',
          matched_asset_name: 'LED Streetlight Pole #14 — Bus Stand Junction',
          gis_source: 'TNGIS',
          sar_flood_overlap: false,
          summary: 'Verified LED Pole #14 in Ward 1 on TNGIS electrical asset layer.',
        },
        layer2_consensus: {
          passed: true,
          cluster_count: 1,
          independent_other_households: 0,
          window_hours: 6,
          consensus_label: 'Utility Feeder Verified — Single Pole Driver Fault',
          utility_log_matched: true,
          utility_summary: 'TANGEDCO 11kV feeder healthy; fault isolated to pole luminaire driver.',
        },
        layer3_institutional: {
          required: false,
          status: 'NOT_REQUIRED',
          deadline_hours: 0,
          assigned_verifier: 'N/A',
          brp_spot_audit_flagged: false,
          brp_audit_reason: 'Non-institutional street asset',
          photo_url: null,
          geo_tag: '12.9478° N, 80.0448° E',
          verified_at: daysAgo(3),
        },
      },
      schemes: getSchemesForIndicator('T6-11'),
    },
  ];

  const insertTicket = db.prepare(`
    INSERT INTO tickets (
      ticket_id, pcn, citizen_name, ward_number, panchayat_name, category,
      pai_indicator_code, pai_indicator_name, transcript_original, transcript_english,
      summary_ta, spoken_reconfirmation_en, spoken_reconfirmation_ta,
      language, channel, denoised_audio, snr_gain_db, asset_id, line_department,
      panchayat_role, status, created_at, sla_days_elapsed, sla_limit_days,
      escalation_tier, rti_consented, rti_draft_ref, nalsa_consented,
      nalsa_referral_ref, sabhasaar_agenda_id, warranty_active,
      warranty_days_left, reopen_count, caller_lat, caller_lng, location_mode,
      nearest_gp_name, nearest_block_name, gp_lat, gp_lng, block_lat, block_lng,
      triangulation_json, schemes_json
    ) VALUES (
      ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
    )
  `);

  for (const t of seedTickets) {
    insertTicket.run(
      t.ticket_id,
      t.pcn,
      t.citizen_name,
      t.ward_number,
      t.panchayat_name,
      t.category,
      t.pai_indicator_code,
      t.pai_indicator_name,
      t.transcript_original,
      t.transcript_english,
      t.summary_ta || '',
      t.spoken_reconfirmation_en || '',
      t.spoken_reconfirmation_ta || '',
      t.language,
      t.channel,
      t.denoised_audio ? 1 : 0,
      t.snr_gain_db,
      t.asset_id,
      t.line_department,
      t.panchayat_role,
      t.status,
      t.created_at,
      t.sla_days_elapsed,
      t.sla_limit_days,
      t.escalation_tier,
      t.rti_consented ? 1 : 0,
      t.rti_draft_ref,
      t.nalsa_consented ? 1 : 0,
      t.nalsa_referral_ref,
      t.sabhasaar_agenda_id,
      t.warranty_active ? 1 : 0,
      t.warranty_days_left,
      t.reopen_count,
      t.caller_lat,
      t.caller_lng,
      t.location_mode,
      t.nearest_gp_name,
      t.nearest_block_name,
      t.gp_lat,
      t.gp_lng,
      t.block_lat,
      t.block_lng,
      JSON.stringify(t.triangulation),
      JSON.stringify(t.schemes)
    );
  }

  // 6. Seed Broadcasts with TRAI Third Amendment (2026) A2P Metadata
  const seedBroadcasts: BroadcastRecord[] = [
    {
      broadcast_id: 'BC-2026-101',
      topic: 'WATER_TIMING',
      title: 'Morning OHT Drinking Water Release Schedule (Wards 1–4)',
      message_ta:
        'சோமங்கலம் ஊராட்சி அறிவிப்பு: நாளை காலை 6:00 முதல் 7:30 மணி வரை மேல்நிலை நீர்த்தேக்கத் தொட்டி குடிநீர் விநியோகம் நடைபெறும்.',
      message_en:
        'Somangalam GP Alert: Drinking water supply from OHT-SOM-02 will run tomorrow 6:00 AM to 7:30 AM for Wards 1–4.',
      target_wards: 'Wards 1, 2, 3, 4',
      channel: 'Voice IVR + SMS',
      reached_households: 641,
      cli_series: '1600-425-6000',
      a2p_purpose_tag: 'GOVT_CIVIC_UTILITY_SCHEDULE',
      consent_audit_ref: 'TRAI-2026-A2P-KPM-101',
      dnd_excluded_households: 1,
      sent_at: hoursAgo(9),
    },
    {
      broadcast_id: 'BC-2026-102',
      topic: 'WATER_QUALITY',
      title: 'Weekly FTK Residual Chlorine & Bacteriological Test — Safe',
      message_ta:
        'குடிநீர் தரப் பரிசோதனை: OHT-SOM-02 குடிநீர் குளோரின் அளவு 0.4 ppm — குடிக்க பாதுகாப்பானது.',
      message_en:
        'Water Quality Update: OHT-SOM-02 Field Test Kit residual chlorine 0.4 ppm — safe for drinking.',
      target_wards: 'All Wards (1–9)',
      channel: 'Voice IVR + SMS',
      reached_households: 1417,
      cli_series: '1600-425-6000',
      a2p_purpose_tag: 'GOVT_PUBLIC_HEALTH_WATER_QUALITY',
      consent_audit_ref: 'TRAI-2026-A2P-KPM-102',
      dnd_excluded_households: 1,
      sent_at: daysAgo(1),
    },
  ];

  const insertBroadcast = db.prepare(`
    INSERT INTO broadcasts (
      broadcast_id, topic, title, message_ta, message_en,
      target_wards, channel, reached_households, cli_series,
      a2p_purpose_tag, consent_audit_ref, dnd_excluded_households, sent_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const b of seedBroadcasts) {
    insertBroadcast.run(
      b.broadcast_id,
      b.topic,
      b.title,
      b.message_ta,
      b.message_en,
      b.target_wards,
      b.channel,
      b.reached_households,
      b.cli_series,
      b.a2p_purpose_tag,
      b.consent_audit_ref,
      b.dnd_excluded_households,
      b.sent_at
    );
  }

  // 7. Seed Masked Telephony Call Logs
  const seedCalls: CallLog[] = [
    {
      call_id: 'CALL-88201',
      pcn: 'PCN-TN-KPM-0194',
      caller_masked: '+91 94432-XX812',
      channel: 'FEATURE_PHONE_VOICE',
      dtmf_sequence_masked: '1 -> PIN(****) -> 1',
      denoising_enabled: true,
      network_mode: 'NORMAL_GSM',
      ai_disclosed: true,
      escalated_to_human: false,
      duration_sec: 54,
      summary: 'Submitted GV-2026-0301 (Ward 3 Har Ghar Jal Dry Tap). Tamil voice + RNNoise bandpass active.',
      timestamp: hoursAgo(4),
    },
    {
      call_id: 'CALL-88204',
      pcn: 'PCN-TN-KPM-0317',
      caller_masked: '+91 98401-XX244',
      channel: 'DTMF_2G_FALLBACK',
      dtmf_sequence_masked: '1 -> PIN(****) -> 1 -> 3',
      denoising_enabled: true,
      network_mode: 'POOR_RURAL_2G',
      ai_disclosed: true,
      escalated_to_human: false,
      duration_sec: 41,
      summary: 'Submitted GV-2026-0302 via 2G DTMF keypad fallback (Ward 3 Drinking Water).',
      timestamp: hoursAgo(2),
    },
  ];

  const insertCall = db.prepare(`
    INSERT INTO call_logs (
      call_id, pcn, caller_masked, channel, dtmf_sequence_masked,
      denoising_enabled, network_mode, ai_disclosed, escalated_to_human,
      duration_sec, summary, timestamp
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const cl of seedCalls) {
    insertCall.run(
      cl.call_id,
      cl.pcn,
      cl.caller_masked,
      cl.channel,
      cl.dtmf_sequence_masked,
      cl.denoising_enabled ? 1 : 0,
      cl.network_mode,
      cl.ai_disclosed ? 1 : 0,
      cl.escalated_to_human ? 1 : 0,
      cl.duration_sec,
      cl.summary,
      cl.timestamp
    );
  }
}

/**
 * Strips pin_hash, voiceprint_hash, phone_hash, and raw PII from public citizen objects.
 */
export function rowToPublicCitizen(row: Record<string, unknown>): Citizen {
  const lockedUntil = row.locked_until ? String(row.locked_until) : null;
  const isLocked = Boolean(lockedUntil && Date.parse(lockedUntil) > Date.now());
  return {
    pcn: String(row.pcn),
    full_name: String(row.full_name),
    age: Number(row.age),
    ward_number: Number(row.ward_number),
    panchayat_name: String(row.panchayat_name),
    auth_channel: row.auth_channel as Citizen['auth_channel'],
    masked_phone: String(row.masked_phone),
    pin_masked: String(row.pin_masked || '****'),
    dpdp_consent_version: String(row.dpdp_consent_version),
    dpdp_consented_at: String(row.dpdp_consented_at),
    zero_aadhaar_verified: Boolean(row.zero_aadhaar_verified),
    dnd_opt_out: Boolean(row.dnd_opt_out),
    locked: isLocked,
    failed_attempts: Number(row.failed_attempts || 0),
  };
}

export function rowToTicket(row: Record<string, unknown>): Ticket {
  return {
    ticket_id: String(row.ticket_id),
    pcn: String(row.pcn),
    citizen_name: String(row.citizen_name),
    ward_number: Number(row.ward_number),
    panchayat_name: String(row.panchayat_name),
    category: String(row.category),
    pai_indicator_code: String(row.pai_indicator_code),
    pai_indicator_name: String(row.pai_indicator_name),
    transcript_original: String(row.transcript_original),
    transcript_english: String(row.transcript_english),
    summary_ta: String(row.summary_ta || ''),
    spoken_reconfirmation_en: String(row.spoken_reconfirmation_en || ''),
    spoken_reconfirmation_ta: String(row.spoken_reconfirmation_ta || ''),
    language: (row.language as 'ta-IN' | 'en-IN') || 'ta-IN',
    channel: row.channel as Ticket['channel'],
    denoised_audio: Boolean(row.denoised_audio),
    snr_gain_db:
      row.snr_gain_db !== null && row.snr_gain_db !== undefined ? Number(row.snr_gain_db) : null,
    asset_id: row.asset_id ? String(row.asset_id) : null,
    line_department: String(row.line_department),
    panchayat_role: String(row.panchayat_role),
    status: row.status as Ticket['status'],
    created_at: String(row.created_at),
    sla_days_elapsed: Number(row.sla_days_elapsed),
    sla_limit_days: Number(row.sla_limit_days),
    escalation_tier: Number(row.escalation_tier),
    rti_consented: Boolean(row.rti_consented),
    rti_draft_ref: row.rti_draft_ref ? String(row.rti_draft_ref) : null,
    nalsa_consented: Boolean(row.nalsa_consented),
    nalsa_referral_ref: row.nalsa_referral_ref ? String(row.nalsa_referral_ref) : null,
    sabhasaar_agenda_id: row.sabhasaar_agenda_id ? String(row.sabhasaar_agenda_id) : null,
    warranty_active: Boolean(row.warranty_active),
    warranty_days_left: Number(row.warranty_days_left),
    reopen_count: Number(row.reopen_count),
    caller_lat: row.caller_lat !== null && row.caller_lat !== undefined ? Number(row.caller_lat) : null,
    caller_lng: row.caller_lng !== null && row.caller_lng !== undefined ? Number(row.caller_lng) : null,
    location_mode: (row.location_mode as LocationMode) || 'SEEDED_DEMO',
    nearest_gp_name: String(row.nearest_gp_name || PANCHAYAT_META.gram_panchayat),
    nearest_block_name: String(row.nearest_block_name || 'Kunnathur Panchayat Union (BDO Office)'),
    gp_lat: Number(row.gp_lat || PANCHAYAT_META.center_lat),
    gp_lng: Number(row.gp_lng || PANCHAYAT_META.center_lng),
    block_lat: Number(row.block_lat || PANCHAYAT_META.block_lat),
    block_lng: Number(row.block_lng || PANCHAYAT_META.block_lng),
    triangulation: JSON.parse(String(row.triangulation_json)) as TriangulationReport,
    schemes: JSON.parse(String(row.schemes_json)) as SchemeMatch[],
    asset_code: row.asset_code ? String(row.asset_code) : null,
    warranty_breach: Number(row.warranty_breach || 0),
    warranty_ref_id: row.warranty_ref_id ? String(row.warranty_ref_id) : null,
    upvote_count: Number(row.upvote_count || 0),
    gram_sabha_escalated: Number(row.gram_sabha_escalated || 0),
    gram_sabha_reason: row.gram_sabha_reason ? String(row.gram_sabha_reason) : null,
  } as Ticket & Record<string, unknown>;
}

export function getAllAssets(db: SqliteDatabaseLike): GisAsset[] {
  const rows = db.prepare('SELECT * FROM gis_assets ORDER BY ward_number ASC').all() as Record<string, unknown>[];
  return rows.map((r) => ({
    asset_id: String(r.asset_id),
    name: String(r.name),
    asset_type: r.asset_type as GisAsset['asset_type'],
    ward_number: Number(r.ward_number),
    lat: Number(r.lat),
    lng: Number(r.lng),
    source_layer: r.source_layer as GisAsset['source_layer'],
    pai_indicator_code: String(r.pai_indicator_code),
    status: r.status as GisAsset['status'],
    institutional: Boolean(r.institutional),
    metadata_note: String(r.metadata_note),
  }));
}
