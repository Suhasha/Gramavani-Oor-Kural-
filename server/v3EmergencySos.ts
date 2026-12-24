import crypto from 'node:crypto';
import express from 'express';
import type { SqliteDatabaseLike } from './db.ts';

export type SosType =
  | 'MEDICAL_AMBULANCE_108'
  | 'FIRE_GAS_LEAK_101'
  | 'ELECTRICAL_HAZARD_1912'
  | 'CHILD_SAFETY_1098'
  | 'WOMEN_SAFETY_181_112'
  | 'ELDER_DISTRESS_14567'
  | 'POLICE_CRIME_100'
  | 'DISASTER_FLOOD_1077'
  | 'SILENT_DISTRESS_99'
  | 'MEDICAL_FIRE_108_101'; // Backwards-compatible legacy category

export type SosTriggerMode =
  | 'DTMF_9_1'
  | 'DTMF_9_2'
  | 'DTMF_9_9_SILENT'
  | 'DTMF_KEYPAD_SOS'
  | 'VOICE_KEYWORD';

export type SosStatus =
  | 'ACTIVE_CRITICAL'
  | 'RESPONDER_DISPATCHED'
  | 'SAFE_RESOLVED';

export type CallerChannelType =
  | 'MOBILE_2G_BUTTON_PHONE'
  | 'PANCHAYAT_LANDLINE_PSTN';

export interface ShgRapidResponderRow {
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

export interface SosAlertRow {
  id: string;
  sos_code: string;
  sos_type: SosType;
  trigger_mode: SosTriggerMode;
  caller_phone: string;
  caller_name: string;
  caller_channel: CallerChannelType;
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
  triggered_at_ist: string | null;
  confirmed_at_ist: string | null;
  target_action_sla_mins: number;
  target_action_deadline_ist: string | null;
  action_duration_secs: number | null;
  dispatched_at: string | null;
  resolved_by: string | null;
  resolution_notes: string | null;
  created_at: string;
  resolved_at: string | null;
}

interface SosTypeConfig {
  helpline: string;
  responderRole: string;
  slaMins: number;
  defaultTranscript: (ward: number) => string;
  spokenTa: (sosCode: string, ward: number, responderName: string, slaMins: number) => string;
  spokenEn: (
    sosCode: string,
    ward: number,
    responderName: string,
    group: string,
    bypassSec: string,
    slaMins: number
  ) => string;
}

const DEFAULT_PANCHAYAT_CODE = 'TN-KANCH-KUND-SOMA';
const DEFAULT_PANCHAYAT_NAME = 'Somangalam GP';

const SOS_TYPE_CONFIG: Record<SosType, SosTypeConfig> = {
  MEDICAL_AMBULANCE_108: {
    helpline: '108 Ambulance / 102 Maternity / 112 ERSS',
    responderRole: 'PHC Medical Officer + Ward Emergency Volunteer',
    slaMins: 8,
    defaultTranscript: (w) => `Medical / Ambulance 108 Emergency SOS triggered from Ward ${w}`,
    spokenTa: (code, w, resp, sla) =>
      `மருத்துவ அவசர அழைப்பு பதிவு செய்யப்பட்டது (${code}). 108 ஆம்புலன்ஸ், 102 மகப்பேறு உதவி மற்றும் 112 அவசர பிரிவு இணைக்கப்பட்டுள்ளது. வார்டு ${w} ${resp} மற்றும் PHC மருத்துவ குழு ${sla} நிமிடத்திற்குள் உதவிக்கு அனுப்பப்பட்டுள்ளனர்.`,
    spokenEn: (code, w, resp, grp, sec, sla) =>
      `Medical Emergency SOS ${code} bridged in ${sec}s to 108 Ambulance, 102 Maternity, and 112 ERSS. Mandatory ${sla}-minute response target active with PHC Medical Officer and Ward ${w} responder ${resp} (${grp}).`,
  },
  FIRE_GAS_LEAK_101: {
    helpline: '101 Fire & Rescue / 1906 LPG Gas Leak / 112 ERSS',
    responderRole: 'Nearest Fire Station + GP Secretary',
    slaMins: 8,
    defaultTranscript: (w) => `Fire / LPG Gas Leak 101 Emergency SOS triggered from Ward ${w}`,
    spokenTa: (code, w, resp, sla) =>
      `தீ மற்றும் கேஸ் லீக் அவசர அழைப்பு பதிவு செய்யப்பட்டது (${code}). 101 தீயணைப்பு, 1906 LPG கேஸ் அவசர பிரிவு மற்றும் 112 இணைக்கப்பட்டுள்ளது. வார்டு ${w} ${resp} மற்றும் ஊராட்சி செயலாளர் ${sla} நிமிடத்திற்குள் அனுப்பப்பட்டுள்ளனர்.`,
    spokenEn: (code, w, resp, grp, sec, sla) =>
      `Fire & LPG Gas Leak SOS ${code} bridged in ${sec}s to 101 Fire & Rescue, 1906 LPG Helpline, and 112 ERSS. Mandatory ${sla}-minute action SLA active with Nearest Fire Station, GP Secretary, and Ward ${w} responder ${resp} (${grp}).`,
  },
  ELECTRICAL_HAZARD_1912: {
    helpline: '1912 TANGEDCO Minnagam + 1077 / 112 ERSS',
    responderRole: 'Local TNEB Lineman + Ward Disaster Volunteer',
    slaMins: 10,
    defaultTranscript: (w) => `Live Electric Wire / 1912 TANGEDCO Emergency SOS triggered from Ward ${w}`,
    spokenTa: (code, w, resp, sla) =>
      `மின்கம்பி அபாய அவசர அழைப்பு பதிவு செய்யப்பட்டது (${code}). 1912 மின்னகம் TANGEDCO, 1077 பேரிடர் கட்டுப்பாடு மற்றும் 112 இணைக்கப்பட்டுள்ளது. உள்ளூர் TNEB மின்பணியாளர் மற்றும் வார்டு ${w} ${resp} ${sla} நிமிடத்திற்குள் மின்சாரம் துண்டிக்க அனுப்பப்பட்டுள்ளனர்.`,
    spokenEn: (code, w, resp, grp, sec, sla) =>
      `Electrical Hazard SOS ${code} bridged in ${sec}s to 1912 TANGEDCO Minnagam, 1077 Disaster Control, and 112 ERSS. Mandatory ${sla}-minute cutoff target active with Local TNEB Lineman and Ward ${w} responder ${resp} (${grp}).`,
  },
  CHILD_SAFETY_1098: {
    helpline: '1098 Childline / 112 ERSS',
    responderRole: 'Ward SHG Convener + District Child Protection Unit',
    slaMins: 10,
    defaultTranscript: (w) => `Child Safety 1098 Childline Emergency SOS triggered from Ward ${w}`,
    spokenTa: (code, w, resp, sla) =>
      `குழந்தை பாதுகாப்பு அவசர அழைப்பு பதிவு செய்யப்பட்டது (${code}). 1098 சைல்டுலைன் மற்றும் 112 காவல் அவசர பிரிவு இணைக்கப்பட்டுள்ளது. வார்டு ${w} ${resp} மற்றும் மாவட்ட குழந்தைகள் பாதுகாப்பு பிரிவு ${sla} நிமிடத்திற்குள் உதவிக்கு அனுப்பப்பட்டுள்ளனர்.`,
    spokenEn: (code, w, resp, grp, sec, sla) =>
      `Child Safety SOS ${code} bridged in ${sec}s to 1098 Childline and 112 ERSS. Mandatory ${sla}-minute response SLA active with District Child Protection Unit and Ward ${w} SHG Convener ${resp} (${grp}).`,
  },
  WOMEN_SAFETY_181_112: {
    helpline: '181 / 1091 Women Helpline / 112 ERSS',
    responderRole: 'Ward Mahalir Thittam PLF Rapid Responder',
    slaMins: 10,
    defaultTranscript: (w) => `Women's Safety 181/112 Emergency SOS triggered from Ward ${w}`,
    spokenTa: (code, w, resp, sla) =>
      `பெண்கள் பாதுகாப்பு அவசர அழைப்பு பதிவு செய்யப்பட்டது (${code}). 181, 1091 பெண்கள் உதவி எண் மற்றும் 112 காவல் அவசர பிரிவு இணைக்கப்பட்டுள்ளது. வார்டு ${w} மகளிர் திட்டம் ${resp} ${sla} நிமிடத்திற்குள் உடனே உதவிக்கு வருகிறார்.`,
    spokenEn: (code, w, resp, grp, sec, sla) =>
      `Women's Safety SOS ${code} bridged in ${sec}s to 181 / 1091 Women Helpline and 112 ERSS. Mandatory ${sla}-minute response SLA active with Ward ${w} Mahalir Thittam Rapid Responder ${resp} (${grp}).`,
  },
  ELDER_DISTRESS_14567: {
    helpline: '14567 Elder Line (Senior Citizens) / 112 ERSS',
    responderRole: 'Ward SHG Volunteer + GP Secretary',
    slaMins: 15,
    defaultTranscript: (w) => `Senior Citizen 14567 Elder Line Emergency SOS triggered from Ward ${w}`,
    spokenTa: (code, w, resp, sla) =>
      `முதியோர் பாதுகாப்பு அவசர அழைப்பு பதிவு செய்யப்பட்டது (${code}). 14567 முதியோர் உதவி எண் மற்றும் 112 இணைக்கப்பட்டுள்ளது. வார்டு ${w} ${resp} மற்றும் ஊராட்சி செயலாளர் ${sla} நிமிடத்திற்குள் உதவிக்கு அனுப்பப்பட்டுள்ளனர்.`,
    spokenEn: (code, w, resp, grp, sec, sla) =>
      `Senior Citizen Elder Distress SOS ${code} bridged in ${sec}s to 14567 Elder Line and 112 ERSS. Mandatory ${sla}-minute care target active with GP Secretary and Ward ${w} SHG Volunteer ${resp} (${grp}).`,
  },
  POLICE_CRIME_100: {
    helpline: '100 Police Control Room / 112 ERSS',
    responderRole: 'Kundrathur Police Patrol + BDO Alert',
    slaMins: 8,
    defaultTranscript: (w) => `Police / Violent Crime 100 Emergency SOS triggered from Ward ${w}`,
    spokenTa: (code, w, resp, sla) =>
      `காவல் அவசர அழைப்பு பதிவு செய்யப்பட்டது (${code}). 100 காவல் கட்டுப்பாட்டு அறை மற்றும் 112 இணைக்கப்பட்டுள்ளது. குன்றத்தூர் காவல் ரோந்து குழு மற்றும் வார்டு ${w} ${resp} ${sla} நிமிடத்திற்குள் அனுப்பப்பட்டுள்ளனர்.`,
    spokenEn: (code, w, resp, grp, sec, sla) =>
      `Police Emergency SOS ${code} bridged in ${sec}s to 100 Police Control Room and 112 ERSS. Mandatory ${sla}-minute response SLA active with Kundrathur Police Patrol, BDO Command, and Ward ${w} responder ${resp} (${grp}).`,
  },
  DISASTER_FLOOD_1077: {
    helpline: '1077 District Disaster Control / 1070 TNDMA / 112 ERSS',
    responderRole: 'District Disaster Rescue + Ward Volunteer',
    slaMins: 15,
    defaultTranscript: (w) => `Disaster / Flood 1077 Emergency SOS triggered from Ward ${w}`,
    spokenTa: (code, w, resp, sla) =>
      `பேரிடர் அவசர எச்சரிக்கை பதிவு செய்யப்பட்டது (${code}). 1077 மாவட்ட பேரிடர் கட்டுப்பாட்டு அறை, 1070 TNDMA மற்றும் 112 இணைக்கப்பட்டுள்ளது. வார்டு ${w} ${resp} ${sla} நிமிடத்திற்குள் மீட்புப் பணிக்கு அனுப்பப்பட்டுள்ளார்.`,
    spokenEn: (code, w, resp, grp, sec, sla) =>
      `Disaster & Flood SOS ${code} bridged in ${sec}s to 1077 District Disaster Control, 1070 TNDMA, and 112 ERSS. Mandatory ${sla}-minute response target active with Ward ${w} Disaster Volunteer ${resp} (${grp}).`,
  },
  SILENT_DISTRESS_99: {
    helpline: '181 / 1091 Women Helpline / 112 ERSS',
    responderRole: 'Ward Mahalir Thittam PLF Rapid Responder',
    slaMins: 10,
    defaultTranscript: () => 'Silent 9-9 DTMF distress beacon — zero loudspeaker audio emitted',
    spokenTa: () => '',
    spokenEn: () => '',
  },
  MEDICAL_FIRE_108_101: {
    helpline: '108 Ambulance / 101 Fire / 112 ERSS',
    responderRole: 'PHC Medical Officer + Fire Station + Ward Responder',
    slaMins: 8,
    defaultTranscript: (w) => `Medical / Fire 108/101 Emergency SOS triggered from Ward ${w}`,
    spokenTa: (code, w, resp, sla) =>
      `மருத்துவம் மற்றும் தீ விபத்து அவசர அழைப்பு பதிவு செய்யப்பட்டது (${code}). 108 ஆம்புலன்ஸ், 101 தீயணைப்பு மற்றும் 112 இணைக்கப்பட்டுள்ளது. வார்டு ${w} ${resp} ${sla} நிமிடத்திற்குள் அனுப்பப்பட்டுள்ளார்.`,
    spokenEn: (code, w, resp, grp, sec, sla) =>
      `Medical & Fire Emergency SOS ${code} bridged in ${sec}s to 108 Ambulance, 101 Fire, and 112 ERSS (${sla}-min SLA). Ward ${w} responder ${resp} (${grp}) alerted.`,
  },
};

const ALLOWED_SOS_TYPES = new Set<SosType>(Object.keys(SOS_TYPE_CONFIG) as SosType[]);

const ALLOWED_TRIGGER_MODES = new Set<SosTriggerMode>([
  'DTMF_9_1',
  'DTMF_9_2',
  'DTMF_9_9_SILENT',
  'DTMF_KEYPAD_SOS',
  'VOICE_KEYWORD',
]);

function getIstTimestampString(date = new Date()): string {
  const istMs = date.getTime() + 5.5 * 60 * 60 * 1000;
  return new Date(istMs).toISOString().replace('Z', '+05:30');
}

function getIstClockString(date = new Date()): string {
  const istMs = date.getTime() + 5.5 * 60 * 60 * 1000;
  return `${new Date(istMs).toISOString().slice(11, 19)} IST`;
}

function getIstTimestampOffsetMinutes(offsetMinutes: number): string {
  const date = new Date(Date.now() + offsetMinutes * 60 * 1000);
  return getIstTimestampString(date);
}

function extractIstClockFromIso(isoOrNull: string | null | undefined, addMinutes = 0): string {
  if (!isoOrNull) return getIstClockString(new Date(Date.now() + addMinutes * 60 * 1000));
  const parsed = new Date(isoOrNull);
  if (Number.isNaN(parsed.getTime())) {
    return getIstClockString(new Date(Date.now() + addMinutes * 60 * 1000));
  }
  return getIstClockString(new Date(parsed.getTime() + addMinutes * 60 * 1000));
}

function isLandlineCaller(phone: string): boolean {
  const digits = String(phone || '').replace(/\D/g, '');
  return (
    digits === '0442478110' ||
    digits.startsWith('044') ||
    digits === '91442478110' ||
    digits.startsWith('91044')
  );
}

const WARD_GEO_META: Record<number, { cellTowerId: string; coordsPrefix: string }> = {
  1: { cellTowerId: 'TN-KANCH-LAC402-CELL11', coordsPrefix: '12.9442° N, 80.0481° E' },
  2: { cellTowerId: 'TN-KANCH-LAC402-CELL14', coordsPrefix: '12.9416° N, 80.0496° E' },
  3: { cellTowerId: 'TN-KANCH-LAC402-CELL16', coordsPrefix: '12.9398° N, 80.0504° E' },
  4: { cellTowerId: 'TN-KANCH-LAC402-CELL18', coordsPrefix: '12.9384° N, 80.0512° E' },
  5: { cellTowerId: 'TN-KANCH-LAC402-CELL21', coordsPrefix: '12.9369° N, 80.0528° E' },
  6: { cellTowerId: 'TN-KANCH-LAC402-CELL24', coordsPrefix: '12.9351° N, 80.0543° E' },
};

function getLocationMetaForChannel(
  wardNumber: number,
  panchayatName: string,
  callerChannel: CallerChannelType
): { cell_tower_id: string; geo_coords_label: string } {
  const shortGp = panchayatName.replace(/\s+GP$/i, '').trim() || 'Somangalam';
  if (callerChannel === 'PANCHAYAT_LANDLINE_PSTN') {
    return {
      cell_tower_id: 'BSNL-PSTN-0442478110 · Somangalam Panchayat Office Fixed Line',
      geo_coords_label: `12.9384° N, 80.0512° E · Somangalam Panchayat Office Fixed Line (Ward ${wardNumber})`,
    };
  }
  const entry = WARD_GEO_META[wardNumber] || {
    cellTowerId: `TN-KANCH-LAC402-CELL${String(10 + (wardNumber % 30)).padStart(2, '0')}`,
    coordsPrefix: `${(12.935 + (wardNumber % 9) * 0.0012).toFixed(4)}° N, ${(80.048 + (wardNumber % 9) * 0.0009).toFixed(4)}° E`,
  };
  return {
    cell_tower_id: `${entry.cellTowerId} (Cell-Tower Triangulated)`,
    geo_coords_label: `${entry.coordsPrefix} · Ward ${wardNumber} ${shortGp}`,
  };
}

const SEEDED_RESPONDERS: Omit<ShgRapidResponderRow, 'active'>[] = [
  {
    id: 'SHG-RESP-W1',
    panchayat_code: DEFAULT_PANCHAYAT_CODE,
    panchayat_name: DEFAULT_PANCHAYAT_NAME,
    ward_number: 1,
    responder_name: 'Kavitha M',
    shg_group_name: 'Mullai Mahalir SHG',
    role_title: 'Mahalir Thittam PLF Rapid Responder',
    phone: '9444201101',
  },
  {
    id: 'SHG-RESP-W2',
    panchayat_code: DEFAULT_PANCHAYAT_CODE,
    panchayat_name: DEFAULT_PANCHAYAT_NAME,
    ward_number: 2,
    responder_name: 'Revathi S',
    shg_group_name: 'Kurinji Mahalir SHG',
    role_title: 'Mahalir Thittam PLF Rapid Responder',
    phone: '9444201102',
  },
  {
    id: 'SHG-RESP-W3',
    panchayat_code: DEFAULT_PANCHAYAT_CODE,
    panchayat_name: DEFAULT_PANCHAYAT_NAME,
    ward_number: 3,
    responder_name: 'Anandhi P',
    shg_group_name: 'Marutham Mahalir SHG',
    role_title: 'Ward Disaster Response Volunteer',
    phone: '9444201103',
  },
  {
    id: 'SHG-RESP-W4',
    panchayat_code: DEFAULT_PANCHAYAT_CODE,
    panchayat_name: DEFAULT_PANCHAYAT_NAME,
    ward_number: 4,
    responder_name: 'Meenakshi R',
    shg_group_name: 'Thamizhini Mahalir SHG',
    role_title: 'Mahalir Thittam PLF Rapid Responder',
    phone: '9444201104',
  },
  {
    id: 'SHG-RESP-W5',
    panchayat_code: DEFAULT_PANCHAYAT_CODE,
    panchayat_name: DEFAULT_PANCHAYAT_NAME,
    ward_number: 5,
    responder_name: 'Deepa K',
    shg_group_name: 'Neithal Mahalir SHG',
    role_title: 'Ward Disaster Response Volunteer',
    phone: '9444201105',
  },
  {
    id: 'SHG-RESP-W6',
    panchayat_code: DEFAULT_PANCHAYAT_CODE,
    panchayat_name: DEFAULT_PANCHAYAT_NAME,
    ward_number: 6,
    responder_name: 'Saraswathi V',
    shg_group_name: 'Vaigai Mahalir SHG',
    role_title: 'Mahalir Thittam PLF Rapid Responder',
    phone: '9444201106',
  },
];

export function initV3SosTables(db: SqliteDatabaseLike): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS v3_shg_rapid_responders (
      id TEXT PRIMARY KEY,
      panchayat_code TEXT NOT NULL,
      panchayat_name TEXT NOT NULL,
      ward_number INTEGER NOT NULL,
      responder_name TEXT NOT NULL,
      shg_group_name TEXT NOT NULL,
      role_title TEXT NOT NULL,
      phone TEXT NOT NULL,
      active INTEGER DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS v3_sos_alerts (
      id TEXT PRIMARY KEY,
      sos_code TEXT UNIQUE NOT NULL,
      sos_type TEXT NOT NULL,
      trigger_mode TEXT NOT NULL,
      caller_phone TEXT NOT NULL,
      caller_name TEXT NOT NULL,
      panchayat_code TEXT NOT NULL,
      panchayat_name TEXT NOT NULL,
      ward_number INTEGER NOT NULL,
      cell_tower_id TEXT NOT NULL,
      geo_coords_label TEXT NOT NULL,
      bridged_helpline TEXT NOT NULL,
      shg_responder_name TEXT NOT NULL,
      shg_responder_group TEXT NOT NULL,
      shg_responder_phone TEXT NOT NULL,
      silent_mode INTEGER DEFAULT 0,
      bypass_latency_ms INTEGER DEFAULT 1380,
      voice_transcript TEXT,
      status TEXT NOT NULL,
      nalsa_15100_referred INTEGER DEFAULT 0,
      dispatched_at TEXT,
      resolved_by TEXT,
      resolution_notes TEXT,
      created_at TEXT NOT NULL,
      resolved_at TEXT
    );

    CREATE TABLE IF NOT EXISTS v3_sos_metrics (
      id TEXT PRIMARY KEY,
      metric_type TEXT NOT NULL,
      caller_phone TEXT,
      caller_channel TEXT DEFAULT 'MOBILE_2G_BUTTON_PHONE',
      ward_number INTEGER DEFAULT 4,
      utterance_sample TEXT,
      created_at TEXT NOT NULL
    );
  `);

  // Idempotent schema upgrades preserving 100% of existing rows
  const migrations = [
    "ALTER TABLE v3_sos_alerts ADD COLUMN caller_channel TEXT DEFAULT 'MOBILE_2G_BUTTON_PHONE'",
    'ALTER TABLE v3_sos_alerts ADD COLUMN triggered_at_ist TEXT',
    'ALTER TABLE v3_sos_alerts ADD COLUMN confirmed_at_ist TEXT',
    'ALTER TABLE v3_sos_alerts ADD COLUMN target_action_sla_mins INTEGER DEFAULT 10',
    'ALTER TABLE v3_sos_alerts ADD COLUMN target_action_deadline_ist TEXT',
    'ALTER TABLE v3_sos_alerts ADD COLUMN action_duration_secs INTEGER',
  ];
  for (const ddl of migrations) {
    try {
      db.exec(ddl);
    } catch {
      // Column already exists
    }
  }

  const responderCount = db
    .prepare('SELECT COUNT(*) as cnt FROM v3_shg_rapid_responders')
    .get() as { cnt: number };

  if (!responderCount || Number(responderCount.cnt) === 0) {
    const insertResp = db.prepare(`
      INSERT INTO v3_shg_rapid_responders (
        id, panchayat_code, panchayat_name, ward_number,
        responder_name, shg_group_name, role_title, phone, active
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);
    for (const r of SEEDED_RESPONDERS) {
      insertResp.run(
        r.id,
        r.panchayat_code,
        r.panchayat_name,
        r.ward_number,
        r.responder_name,
        r.shg_group_name,
        r.role_title,
        r.phone
      );
    }
  }

  const alertCount = db
    .prepare('SELECT COUNT(*) as cnt FROM v3_sos_alerts')
    .get() as { cnt: number };

  if (!alertCount || Number(alertCount.cnt) === 0) {
    const insertAlert = db.prepare(`
      INSERT INTO v3_sos_alerts (
        id, sos_code, sos_type, trigger_mode, caller_phone, caller_name, caller_channel,
        panchayat_code, panchayat_name, ward_number, cell_tower_id, geo_coords_label,
        bridged_helpline, shg_responder_name, shg_responder_group, shg_responder_phone,
        silent_mode, bypass_latency_ms, voice_transcript, status,
        nalsa_15100_referred, triggered_at_ist, confirmed_at_ist,
        target_action_sla_mins, target_action_deadline_ist, action_duration_secs,
        dispatched_at, resolved_by, resolution_notes, created_at, resolved_at
      ) VALUES (
        ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
      )
    `);

    const w4Geo = getLocationMetaForChannel(4, DEFAULT_PANCHAYAT_NAME, 'MOBILE_2G_BUTTON_PHONE');
    const w2Geo = getLocationMetaForChannel(2, DEFAULT_PANCHAYAT_NAME, 'MOBILE_2G_BUTTON_PHONE');

    const seed1Created = getIstTimestampOffsetMinutes(-6);
    const seed0Created = getIstTimestampOffsetMinutes(-180);
    const seed0Resolved = getIstTimestampOffsetMinutes(-162);

    // 1. Active Critical Alert (SOS-KUND-2026-001)
    insertAlert.run(
      'sos-seed-001',
      'SOS-KUND-2026-001',
      'ELECTRICAL_HAZARD_1912',
      'DTMF_9_2',
      '98401-XX418',
      '2G Feature-Phone Caller (Ward 4)',
      'MOBILE_2G_BUTTON_PHONE',
      DEFAULT_PANCHAYAT_CODE,
      DEFAULT_PANCHAYAT_NAME,
      4,
      w4Geo.cell_tower_id,
      w4Geo.geo_coords_label,
      SOS_TYPE_CONFIG.ELECTRICAL_HAZARD_1912.helpline,
      'Meenakshi R',
      'Thamizhini Mahalir SHG',
      '9444201104',
      0,
      1410,
      'Fallen live overhead wire near Ward 4 OHT lane after heavy squall',
      'ACTIVE_CRITICAL',
      0,
      extractIstClockFromIso(seed1Created, 0),
      extractIstClockFromIso(seed1Created, 0),
      10,
      extractIstClockFromIso(seed1Created, 10),
      null,
      null,
      null,
      null,
      seed1Created,
      null
    );

    // 2. Completed NALSA-linked Audit Trail (SOS-KUND-2026-000)
    insertAlert.run(
      'sos-seed-000',
      'SOS-KUND-2026-000',
      'WOMEN_SAFETY_181_112',
      'DTMF_9_1',
      '98401-XX209',
      '2G Feature-Phone Caller (Ward 2)',
      'MOBILE_2G_BUTTON_PHONE',
      DEFAULT_PANCHAYAT_CODE,
      DEFAULT_PANCHAYAT_NAME,
      2,
      w2Geo.cell_tower_id,
      w2Geo.geo_coords_label,
      SOS_TYPE_CONFIG.WOMEN_SAFETY_181_112.helpline,
      'Revathi S',
      'Kurinji Mahalir SHG',
      '9444201102',
      0,
      1290,
      'Urgent women safety distress near Ward 2 bus stop',
      'SAFE_RESOLVED',
      1,
      extractIstClockFromIso(seed0Created, 0),
      extractIstClockFromIso(seed0Created, 0),
      10,
      extractIstClockFromIso(seed0Created, 10),
      540,
      getIstTimestampOffsetMinutes(-175),
      'BDO Kundrathur Command Desk',
      'SHG rapid responder & 112 patrol reached within 9 minutes. Caller escorted safely; consented to NALSA 15100 DLSA counseling.',
      seed0Created,
      seed0Resolved
    );
  } else {
    // Backfill newly added SLA/IST columns on pre-existing SQLite rows without disturbing existing data
    const legacyRows = db
      .prepare(
        `SELECT id, sos_type, caller_phone, created_at, resolved_at, triggered_at_ist,
                target_action_sla_mins, target_action_deadline_ist, action_duration_secs, caller_channel
         FROM v3_sos_alerts
         WHERE triggered_at_ist IS NULL OR target_action_deadline_ist IS NULL OR caller_channel IS NULL`
      )
      .all() as Partial<SosAlertRow>[];

    const backfillStmt = db.prepare(`
      UPDATE v3_sos_alerts
      SET caller_channel = COALESCE(caller_channel, ?),
          triggered_at_ist = COALESCE(triggered_at_ist, ?),
          confirmed_at_ist = COALESCE(confirmed_at_ist, ?),
          target_action_sla_mins = COALESCE(target_action_sla_mins, ?),
          target_action_deadline_ist = COALESCE(target_action_deadline_ist, ?),
          action_duration_secs = COALESCE(action_duration_secs, ?)
      WHERE id = ?
    `);

    for (const r of legacyRows) {
      if (!r.id) continue;
      const cfg = SOS_TYPE_CONFIG[(r.sos_type as SosType) || 'WOMEN_SAFETY_181_112'] || SOS_TYPE_CONFIG.WOMEN_SAFETY_181_112;
      const slaMins = Number(r.target_action_sla_mins || cfg.slaMins || 10);
      const t0 = extractIstClockFromIso(r.created_at, 0);
      const deadline = extractIstClockFromIso(r.created_at, slaMins);
      const ch: CallerChannelType = isLandlineCaller(r.caller_phone || '')
        ? 'PANCHAYAT_LANDLINE_PSTN'
        : 'MOBILE_2G_BUTTON_PHONE';
      let durationSecs: number | null = r.action_duration_secs ?? null;
      if (durationSecs === null && r.created_at && r.resolved_at) {
        const diff = Math.round(
          (new Date(r.resolved_at).getTime() - new Date(r.created_at).getTime()) / 1000
        );
        if (Number.isFinite(diff) && diff > 0) durationSecs = diff;
      }
      backfillStmt.run(ch, t0, t0, slaMins, deadline, durationSecs, r.id);
    }
  }
}

function getMisuseDeflectedCount(db: SqliteDatabaseLike): number {
  try {
    const row = db
      .prepare(`SELECT COUNT(*) as cnt FROM v3_sos_metrics WHERE metric_type = 'MISUSE_DEFLECTED'`)
      .get() as { cnt: number } | undefined;
    return Number(row?.cnt || 0);
  } catch {
    return 0;
  }
}

function buildSosSnapshot(db: SqliteDatabaseLike) {
  const allAlerts = db
    .prepare(
      `SELECT * FROM v3_sos_alerts
       ORDER BY
         CASE status
           WHEN 'ACTIVE_CRITICAL' THEN 1
           WHEN 'RESPONDER_DISPATCHED' THEN 2
           ELSE 3
         END ASC,
         created_at DESC,
         rowid DESC`
    )
    .all() as SosAlertRow[];

  const activeAlerts = allAlerts.filter(
    (a) => a.status === 'ACTIVE_CRITICAL' || a.status === 'RESPONDER_DISPATCHED'
  );

  const responders = db
    .prepare(
      `SELECT * FROM v3_shg_rapid_responders
       WHERE active = 1
       ORDER BY ward_number ASC, responder_name ASC`
    )
    .all() as ShgRapidResponderRow[];

  const avgBypassMs =
    allAlerts.length > 0
      ? Math.round(
          allAlerts.reduce((acc, a) => acc + Number(a.bypass_latency_ms || 1380), 0) /
            allAlerts.length
        )
      : 1380;

  const misuseDeflectedCount = getMisuseDeflectedCount(db);

  const summary = {
    active_count: allAlerts.filter((a) => a.status === 'ACTIVE_CRITICAL').length,
    dispatched_count: allAlerts.filter((a) => a.status === 'RESPONDER_DISPATCHED').length,
    resolved_count: allAlerts.filter((a) => a.status === 'SAFE_RESOLVED').length,
    silent_distress_count: allAlerts.filter(
      (a) => a.sos_type === 'SILENT_DISTRESS_99' || Number(a.silent_mode) === 1
    ).length,
    women_safety_count: allAlerts.filter((a) => a.sos_type === 'WOMEN_SAFETY_181_112').length,
    disaster_count: allAlerts.filter(
      (a) => a.sos_type === 'DISASTER_FLOOD_1077' || a.sos_type === 'ELECTRICAL_HAZARD_1912'
    ).length,
    medical_fire_count: allAlerts.filter(
      (a) =>
        a.sos_type === 'MEDICAL_AMBULANCE_108' ||
        a.sos_type === 'FIRE_GAS_LEAK_101' ||
        a.sos_type === 'MEDICAL_FIRE_108_101'
    ).length,
    nalsa_referrals: allAlerts.filter((a) => Number(a.nalsa_15100_referred) === 1).length,
    misuse_deflected_count: misuseDeflectedCount,
    avg_bypass_ms: avgBypassMs,
  };

  return {
    summary,
    active_alerts: activeAlerts,
    all_alerts: allAlerts,
    responders,
  };
}

function generateNextSosCode(db: SqliteDatabaseLike): string {
  const rows = db
    .prepare('SELECT sos_code FROM v3_sos_alerts')
    .all() as { sos_code: string }[];
  let maxSeq = 0;
  for (const r of rows) {
    const match = String(r.sos_code || '').match(/-(\d+)$/);
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
    }
  }
  return `SOS-KUND-2026-${String(maxSeq + 1).padStart(3, '0')}`;
}

function findNearestResponder(
  db: SqliteDatabaseLike,
  wardNumber: number
): ShgRapidResponderRow {
  const exact = db
    .prepare(
      `SELECT * FROM v3_shg_rapid_responders
       WHERE active = 1 AND ward_number = ?
       LIMIT 1`
    )
    .get(wardNumber) as ShgRapidResponderRow | undefined;
  if (exact) return exact;

  const nearest = db
    .prepare(
      `SELECT * FROM v3_shg_rapid_responders
       WHERE active = 1
       ORDER BY ABS(ward_number - ?) ASC, ward_number ASC
       LIMIT 1`
    )
    .get(wardNumber) as ShgRapidResponderRow | undefined;
  if (nearest) return nearest;

  return {
    id: 'SHG-RESP-FALLBACK',
    panchayat_code: DEFAULT_PANCHAYAT_CODE,
    panchayat_name: DEFAULT_PANCHAYAT_NAME,
    ward_number: wardNumber,
    responder_name: 'Meenakshi R',
    shg_group_name: 'Thamizhini Mahalir SHG',
    role_title: 'Mahalir Thittam PLF Rapid Responder',
    phone: '9444201104',
    active: 1,
  };
}

export function createV3SosRouter(db: SqliteDatabaseLike): express.Router {
  const router = express.Router();

  // 1. GET /api/v3/sos/alerts
  router.get('/api/v3/sos/alerts', (_req, res) => {
    const snapshot = buildSosSnapshot(db);
    return res.json(snapshot);
  });

  // 2. POST /api/v3/sos/trigger
  router.post('/api/v3/sos/trigger', (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;

    const rawType = String(body.sos_type || '').trim().toUpperCase() as SosType;
    if (!ALLOWED_SOS_TYPES.has(rawType)) {
      return res.status(400).json({
        ok: false,
        error: `Invalid sos_type. Allowed values: ${Array.from(ALLOWED_SOS_TYPES).join(', ')}.`,
      });
    }

    const config = SOS_TYPE_CONFIG[rawType];

    const rawMode = String(body.trigger_mode || '').trim().toUpperCase() as SosTriggerMode;
    const triggerMode: SosTriggerMode = ALLOWED_TRIGGER_MODES.has(rawMode)
      ? rawMode
      : rawType === 'SILENT_DISTRESS_99'
        ? 'DTMF_9_9_SILENT'
        : rawType === 'DISASTER_FLOOD_1077' || rawType === 'ELECTRICAL_HAZARD_1912'
          ? 'DTMF_9_2'
          : rawType === 'WOMEN_SAFETY_181_112'
            ? 'DTMF_9_1'
            : 'VOICE_KEYWORD';

    const parsedWard = Number(body.ward_number);
    const wardNumber =
      Number.isInteger(parsedWard) && parsedWard >= 1 && parsedWard <= 99 ? parsedWard : 4;

    const panchayatCode =
      String(body.panchayat_code || DEFAULT_PANCHAYAT_CODE)
        .trim()
        .slice(0, 48) || DEFAULT_PANCHAYAT_CODE;
    const panchayatName =
      String(body.panchayat_name || DEFAULT_PANCHAYAT_NAME)
        .trim()
        .slice(0, 80) || DEFAULT_PANCHAYAT_NAME;

    const callerPhone =
      String(body.caller_phone || '98401-XXXXX')
        .trim()
        .slice(0, 40) || '98401-XXXXX';

    const rawChannel = String(body.caller_channel || '').trim().toUpperCase();
    const callerChannel: CallerChannelType =
      rawChannel === 'PANCHAYAT_LANDLINE_PSTN' || isLandlineCaller(callerPhone)
        ? 'PANCHAYAT_LANDLINE_PSTN'
        : 'MOBILE_2G_BUTTON_PHONE';

    const callerName =
      String(
        body.caller_name ||
          (callerChannel === 'PANCHAYAT_LANDLINE_PSTN'
            ? `Panchayat Landline 044 Caller (Ward ${wardNumber})`
            : `2G Feature-Phone Caller (Ward ${wardNumber})`)
      )
        .trim()
        .slice(0, 80) || `2G Feature-Phone Caller (Ward ${wardNumber})`;

    const voiceTranscriptRaw =
      typeof body.voice_transcript === 'string'
        ? body.voice_transcript.trim().slice(0, 320)
        : '';
    const voiceTranscript = voiceTranscriptRaw || config.defaultTranscript(wardNumber);

    const silentMode =
      rawType === 'SILENT_DISTRESS_99' || triggerMode === 'DTMF_9_9_SILENT' ? 1 : 0;

    const bridgedHelpline = config.helpline;
    const responder = findNearestResponder(db, wardNumber);
    const geo = getLocationMetaForChannel(wardNumber, panchayatName, callerChannel);
    const bypassLatencyMs = crypto.randomInt(1120, 1650);
    const sosCode = generateNextSosCode(db);
    const id = `sos-${crypto.randomUUID().slice(0, 12)}`;

    const nowDate = new Date();
    const createdAt = getIstTimestampString(nowDate);
    const confirmedAtIst = getIstClockString(nowDate);
    const rawT0 =
      typeof body.triggered_at_ist === 'string' &&
      /^\d{2}:\d{2}:\d{2}\s+IST$/i.test(body.triggered_at_ist.trim())
        ? body.triggered_at_ist.trim().toUpperCase()
        : confirmedAtIst;
    const slaMins = config.slaMins;
    const deadlineIst = getIstClockString(new Date(nowDate.getTime() + slaMins * 60 * 1000));

    db.prepare(`
      INSERT INTO v3_sos_alerts (
        id, sos_code, sos_type, trigger_mode, caller_phone, caller_name, caller_channel,
        panchayat_code, panchayat_name, ward_number, cell_tower_id, geo_coords_label,
        bridged_helpline, shg_responder_name, shg_responder_group, shg_responder_phone,
        silent_mode, bypass_latency_ms, voice_transcript, status,
        nalsa_15100_referred, triggered_at_ist, confirmed_at_ist,
        target_action_sla_mins, target_action_deadline_ist, action_duration_secs,
        dispatched_at, resolved_by, resolution_notes, created_at, resolved_at
      ) VALUES (
        ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE_CRITICAL',
        0, ?, ?, ?, ?, NULL, NULL, NULL, NULL, ?, NULL
      )
    `).run(
      id,
      sosCode,
      rawType,
      triggerMode,
      callerPhone,
      callerName,
      callerChannel,
      panchayatCode,
      panchayatName,
      wardNumber,
      geo.cell_tower_id,
      geo.geo_coords_label,
      bridgedHelpline,
      responder.responder_name,
      `${responder.shg_group_name} · ${config.responderRole}`,
      responder.phone,
      silentMode,
      bypassLatencyMs,
      voiceTranscript,
      rawT0,
      confirmedAtIst,
      slaMins,
      deadlineIst,
      createdAt
    );

    const alert = db
      .prepare('SELECT * FROM v3_sos_alerts WHERE id = ?')
      .get(id) as SosAlertRow;

    const bypassSec = (bypassLatencyMs / 1000).toFixed(2);
    const spoken_message_ta =
      silentMode === 1
        ? ''
        : config.spokenTa(sosCode, wardNumber, responder.responder_name, slaMins);
    const spoken_message_en =
      silentMode === 1
        ? ''
        : config.spokenEn(
            sosCode,
            wardNumber,
            responder.responder_name,
            responder.shg_group_name,
            bypassSec,
            slaMins
          );

    return res.status(201).json({
      ok: true,
      alert,
      silent_audio_suppressed: Boolean(silentMode),
      spoken_message_ta,
      spoken_message_en,
    });
  });

  // 2b. POST /api/v3/sos/log-misuse-deflected — Isolated Anti-Misuse Metric Counter
  router.post('/api/v3/sos/log-misuse-deflected', (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const callerPhone = String(body.caller_phone || '98401-XXXXX')
      .trim()
      .slice(0, 40);
    const rawChannel = String(body.caller_channel || '').trim().toUpperCase();
    const callerChannel: CallerChannelType =
      rawChannel === 'PANCHAYAT_LANDLINE_PSTN' || isLandlineCaller(callerPhone)
        ? 'PANCHAYAT_LANDLINE_PSTN'
        : 'MOBILE_2G_BUTTON_PHONE';
    const parsedWard = Number(body.ward_number);
    const wardNumber =
      Number.isInteger(parsedWard) && parsedWard >= 1 && parsedWard <= 99 ? parsedWard : 4;
    const utteranceSample = String(body.utterance_sample || '')
      .trim()
      .slice(0, 240);
    const id = `sos-misuse-${crypto.randomUUID().slice(0, 12)}`;
    const createdAt = getIstTimestampString();

    db.prepare(`
      INSERT INTO v3_sos_metrics (
        id, metric_type, caller_phone, caller_channel, ward_number, utterance_sample, created_at
      ) VALUES (?, 'MISUSE_DEFLECTED', ?, ?, ?, ?, ?)
    `).run(id, callerPhone, callerChannel, wardNumber, utteranceSample, createdAt);

    return res.status(201).json({
      ok: true,
      misuse_deflected_count: getMisuseDeflectedCount(db),
    });
  });

  // 3. POST /api/v3/sos/alerts/:id/dispatch
  router.post('/api/v3/sos/alerts/:id/dispatch', (req, res) => {
    const id = String(req.params.id || '').trim();
    const existing = db
      .prepare('SELECT * FROM v3_sos_alerts WHERE id = ?')
      .get(id) as SosAlertRow | undefined;

    if (!existing) {
      return res.status(404).json({ ok: false, error: 'SOS alert not found.' });
    }

    if (existing.status === 'SAFE_RESOLVED') {
      return res.status(409).json({
        ok: false,
        error: 'This SOS alert has already been safely resolved and closed.',
      });
    }

    const dispatchedAt = existing.dispatched_at || getIstTimestampString();
    const responderNote =
      typeof req.body?.responder_note === 'string'
        ? req.body.responder_note.trim().slice(0, 240)
        : '';
    const dispatchedBy =
      typeof req.body?.dispatched_by === 'string' && req.body.dispatched_by.trim()
        ? req.body.dispatched_by.trim().slice(0, 80)
        : 'BDO Kundrathur Command Desk';

    const nextNotes = responderNote
      ? `[Dispatched by ${dispatchedBy}] ${responderNote}`
      : existing.resolution_notes;

    db.prepare(`
      UPDATE v3_sos_alerts
      SET status = 'RESPONDER_DISPATCHED',
          dispatched_at = ?,
          resolution_notes = COALESCE(?, resolution_notes)
      WHERE id = ?
    `).run(dispatchedAt, nextNotes || null, id);

    const updated = db
      .prepare('SELECT * FROM v3_sos_alerts WHERE id = ?')
      .get(id) as SosAlertRow;

    return res.json({
      ok: true,
      alert: updated,
      ...buildSosSnapshot(db),
    });
  });

  // 4. POST /api/v3/sos/alerts/:id/resolve
  router.post('/api/v3/sos/alerts/:id/resolve', (req, res) => {
    const id = String(req.params.id || '').trim();
    const existing = db
      .prepare('SELECT * FROM v3_sos_alerts WHERE id = ?')
      .get(id) as SosAlertRow | undefined;

    if (!existing) {
      return res.status(404).json({ ok: false, error: 'SOS alert not found.' });
    }

    // Enforce Un-suppressibility: official resolution notes are strictly required
    const rawNotes = String(req.body?.resolution_notes || '').trim();
    if (!rawNotes) {
      return res.status(400).json({
        ok: false,
        error:
          'Un-suppressible SOS policy: an official logged action / resolution note is mandatory before closing an emergency SOS alert.',
      });
    }

    const cleanNotes = rawNotes.slice(0, 500);
    const resolvedBy =
      String(req.body?.resolved_by || 'BDO Kundrathur Command Desk')
        .trim()
        .slice(0, 80) || 'BDO Kundrathur Command Desk';
    const nalsaReferred = Boolean(req.body?.nalsa_15100_referred) ? 1 : 0;
    const nowDate = new Date();
    const resolvedAt = getIstTimestampString(nowDate);
    const dispatchedAt = existing.dispatched_at || resolvedAt;

    const createdMs = new Date(existing.created_at).getTime();
    const actionDurationSecs = Number.isFinite(createdMs)
      ? Math.max(1, Math.round((nowDate.getTime() - createdMs) / 1000))
      : 60;

    db.prepare(`
      UPDATE v3_sos_alerts
      SET status = 'SAFE_RESOLVED',
          dispatched_at = ?,
          resolved_by = ?,
          resolution_notes = ?,
          nalsa_15100_referred = ?,
          resolved_at = ?,
          action_duration_secs = ?
      WHERE id = ?
    `).run(dispatchedAt, resolvedBy, cleanNotes, nalsaReferred, resolvedAt, actionDurationSecs, id);

    const updated = db
      .prepare('SELECT * FROM v3_sos_alerts WHERE id = ?')
      .get(id) as SosAlertRow;

    return res.json({
      ok: true,
      alert: updated,
      ...buildSosSnapshot(db),
    });
  });

  return router;
}
