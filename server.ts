import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import type {
  BroadcastRecord,
  CallLog,
  CommunityAuditRecord,
  CoVerifyConsensusStatus,
  LocationMode,
  PaiIndicator,
  Ticket,
  TicketCoVerifySummary,
  UtilityLog,
  WardAlert,
} from './src/types/gramavani.ts';
import {
  buildRegistrationSms,
  buildTicketConfirmationSms,
  checkPhoneInRegistry,
  clearOtpStore,
  consumePhoneOtp,
  createPhoneOtpSms,
  createUnlockOtpSms,
  generateUniquePcn,
  isPhoneOtpVerified,
  isSharedLandline,
  isValidRole,
  issueNewUniquePin,
  issueRoleSessionToken,
  requireRole,
  verifyCitizenPinWithLockout,
  verifyPhoneOtp,
  verifyUnlockOtpAndResetPin,
} from './server/auth.ts';
import {
  getAllAssets,
  getDb,
  getDemoCredentials,
  hashPhone,
  initDatabase,
  maskPhoneNumber,
  normalizePhone,
  rowToPublicCitizen,
  rowToTicket,
  seedDatabase,
} from './server/db.ts';
import { extractComplaintSlots } from './server/nlp.ts';
import {
  CONTROL_DIRECTORY,
  PANCHAYAT_META,
  PHOTO_SCHOOL_TOILET,
  SAR_FLOOD_ZONES,
  getLineDepartmentForIndicator,
  getSchemesForIndicator,
} from './server/paiData.ts';
import {
  resolveNearestControlCenter,
  runHonestTriangulation,
} from './server/triangulation.ts';
import { synthesizeNeuralSpeech, type TtsLang } from './server/tts.ts';
import {
  handleExotelWebhook,
  handleTwilioWebhook,
} from './server/telephonyWebhook.ts';
import { buildBdoBlockOverview } from './server/bdoBlockData.ts';
import {
  initV3WorkforceTables,
  createV3WorkforceRouter,
} from './server/v3WorkforceRoster.ts';
import {
  initV3TreasuryTables,
  createV3TreasuryRouter,
} from './server/v3TreasuryLock.ts';
import {
  initV3GovernanceTables,
  createV3GovernanceRouter,
} from './server/v3SocialAuditWelfare.ts';
import {
  initV3BdoRoiTables,
  createV3BdoRoiRouter,
} from './server/v3BdoRoiAndSync.ts';
import {
  initV3SosTables,
  createV3SosRouter,
} from './server/v3EmergencySos.ts';
import {
  initV3InfoDeskTables,
  createV3InfoDeskRouter,
} from './server/v3InfoDesk.ts';

const PORT = Number(process.env.PORT || 3000);

function getAllowedOrigins(): Set<string> {
  const allowed = new Set<string>(['http://localhost:3000', 'http://127.0.0.1:3000']);
  const appUrl = process.env.APP_URL?.trim();
  if (appUrl && appUrl !== 'MY_APP_URL') {
    try {
      allowed.add(new URL(appUrl).origin);
    } catch {
      // ignore malformed APP_URL
    }
  }
  return allowed;
}

function isSafePhotoUrl(url: unknown): boolean {
  if (typeof url !== 'string' || !url.trim()) return false;
  const trimmed = url.trim();
  if (trimmed.startsWith('/src/assets/images/')) return true;
  return /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed);
}

function mapTopicToA2pPurpose(topic: string): string {
  switch (topic) {
    case 'WATER_TIMING':
      return 'GOVT_CIVIC_UTILITY_SCHEDULE';
    case 'WATER_QUALITY':
      return 'GOVT_PUBLIC_HEALTH_WATER_QUALITY';
    case 'SCHEME_CHECKLIST':
      return 'GOVT_WELFARE_SCHEME_ADVISORY';
    case 'MONSOON_SHELTER':
      return 'GOVT_DISASTER_EARLY_WARNING';
    default:
      return 'GOVT_PANCHAYAT_PUBLIC_NOTICE';
  }
}

async function startServer() {
  const db = await initDatabase();
  initV3WorkforceTables(db);
  initV3TreasuryTables(db);
  initV3GovernanceTables(db);
  initV3BdoRoiTables(db);
  initV3SosTables(db);
  initV3InfoDeskTables(db);

  const rowToWardAlert = (r: Record<string, unknown>): WardAlert => ({
    id: String(r.id),
    panchayat_code: String(r.panchayat_code || PANCHAYAT_META.lgd_code),
    ward_number: Number(r.ward_number),
    category: String(r.category),
    title_ta: String(r.title_ta),
    title_en: String(r.title_en),
    eta_text: String(r.eta_text),
    is_active: Boolean(r.is_active),
    deflected_calls_count: Number(r.deflected_calls_count || 0),
    created_by: String(r.created_by || 'GP Secretary'),
    created_at: String(r.created_at),
  });

  const computeTicketCoVerifySummary = (ticketId: string): TicketCoVerifySummary => {
    const rows = db
      .prepare(
        `SELECT id, ticket_id, ward_number, auditor_pcn, auditor_name, verdict, channel, created_at
         FROM community_audits
         WHERE ticket_id = ?
         ORDER BY created_at ASC, rowid ASC`
      )
      .all(ticketId) as Record<string, unknown>[];

    const audits: CommunityAuditRecord[] = rows.map((r) => ({
      id: String(r.id),
      ticket_id: String(r.ticket_id),
      ward_number: Number(r.ward_number),
      auditor_pcn: String(r.auditor_pcn),
      auditor_name: String(r.auditor_name),
      verdict:
        r.verdict === 'CONFIRMED' || r.verdict === 'DISPUTED'
          ? (r.verdict as 'CONFIRMED' | 'DISPUTED')
          : 'PENDING',
      channel: String(r.channel || '10s Oor-Sakshi Ward Voice Check'),
      created_at: String(r.created_at),
    }));

    const confirmed_count = audits.filter((a) => a.verdict === 'CONFIRMED').length;
    const disputed_count = audits.filter((a) => a.verdict === 'DISPUTED').length;
    const pending_count = audits.filter((a) => a.verdict === 'PENDING').length;

    let consensus_status: CoVerifyConsensusStatus = 'AWAITING_PEERS';
    let co_verification_status: TicketCoVerifySummary['co_verification_status'] =
      audits.length === 0 ? 'NOT_DISPATCHED' : 'AWAITING_PEERS';

    if (disputed_count >= 2) {
      consensus_status = 'CONTESTED_BY_WARD';
      co_verification_status = 'CONTESTED_CLOSURE';
    } else if (confirmed_count >= 2) {
      consensus_status = 'VERIFIED_BY_COMMUNITY';
      co_verification_status = 'COMMUNITY_VERIFIED';
    }

    return {
      ticket_id: ticketId,
      audits,
      consensus_status,
      co_verification_status,
      confirmed_count,
      disputed_count,
      pending_count,
    };
  };

  const app = express();
  const allowedOrigins = getAllowedOrigins();

  // Strict CORS middleware (never wildcard *)
  app.use((req, res, next) => {
    const origin = req.header('Origin');
    if (origin) {
      if (allowedOrigins.has(origin)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      } else if (req.path.startsWith('/api/')) {
        return res.status(403).json({ error: `CORS origin not permitted: ${origin}` });
      }
    }
    if (req.method === 'OPTIONS') {
      return res.sendStatus(204);
    }
    return next();
  });

  app.use(express.json({ limit: '5mb' }));
  app.use(express.urlencoded({ extended: false }));
  app.use(createV3WorkforceRouter(db));
  app.use(createV3TreasuryRouter(db));
  app.use(createV3GovernanceRouter(db));
  app.use(createV3BdoRoiRouter(db));
  app.use(createV3SosRouter(db));
  app.use(createV3InfoDeskRouter(db));

  // 1. Bootstrap Payload (strips pin_hash, voiceprint_hash, phone_hash from public citizens)
  app.get('/api/bootstrap', (_req, res) => {
    const citizensRows = db
      .prepare('SELECT * FROM citizens ORDER BY pcn ASC')
      .all() as Record<string, unknown>[];
    const citizens = citizensRows.map(rowToPublicCitizen);

    const utilityRows = db
      .prepare('SELECT * FROM utility_logs ORDER BY timestamp DESC')
      .all() as Record<string, unknown>[];
    const utility_logs: UtilityLog[] = utilityRows.map((u) => ({
      log_id: String(u.log_id),
      department: String(u.department),
      ward_number: Number(u.ward_number),
      asset_ref: String(u.asset_ref),
      pai_indicator_code: String(u.pai_indicator_code || 'T6-14'),
      timestamp: String(u.timestamp),
      reading_summary: String(u.reading_summary),
      anomaly_detected: Boolean(u.anomaly_detected),
    }));

    const ticketRows = db
      .prepare('SELECT * FROM tickets ORDER BY created_at DESC')
      .all() as Record<string, unknown>[];
    const tickets = ticketRows.map((r) => {
      const t = rowToTicket(r);
      const coVerify = computeTicketCoVerifySummary(t.ticket_id);
      return {
        ...t,
        co_verification_status: coVerify.co_verification_status,
      };
    });

    const paiRows = db
      .prepare('SELECT * FROM pai_indicators ORDER BY code ASC')
      .all() as Record<string, unknown>[];
    const pai_indicators: PaiIndicator[] = paiRows.map((p) => ({
      code: String(p.code),
      official_ref_id: Number(p.official_ref_id),
      mandatory_status: (p.mandatory_status as 'Mandatory' | 'Optional') || 'Mandatory',
      name: String(p.name),
      category: String(p.category),
      on_paper_score: Number(p.on_paper_score),
      live_uptime_score: Number(p.live_uptime_score),
      denominator_note: String(p.denominator_note),
      denominator_gap_flagged: Boolean(p.denominator_gap_flagged),
      open_verified_issues: Number(p.open_verified_issues),
      sla_deductions: Number(p.sla_deductions),
    }));

    const broadcastRows = db
      .prepare('SELECT * FROM broadcasts ORDER BY sent_at DESC')
      .all() as Record<string, unknown>[];
    const broadcasts: BroadcastRecord[] = broadcastRows.map((b) => ({
      broadcast_id: String(b.broadcast_id),
      topic: b.topic as BroadcastRecord['topic'],
      title: String(b.title),
      message_ta: String(b.message_ta),
      message_en: String(b.message_en),
      target_wards: String(b.target_wards),
      channel: b.channel as BroadcastRecord['channel'],
      reached_households: Number(b.reached_households),
      cli_series: String(b.cli_series || '1600-425-6000'),
      a2p_purpose_tag: String(b.a2p_purpose_tag || 'GOVT_PANCHAYAT_PUBLIC_NOTICE'),
      consent_audit_ref: String(b.consent_audit_ref || 'TRAI-2026-A2P'),
      dnd_excluded_households: Number(b.dnd_excluded_households || 0),
      sent_at: String(b.sent_at),
    }));

    const callRows = db
      .prepare('SELECT * FROM call_logs ORDER BY timestamp DESC LIMIT 20')
      .all() as Record<string, unknown>[];
    const call_logs: CallLog[] = callRows.map((cl) => ({
      call_id: String(cl.call_id),
      pcn: cl.pcn ? String(cl.pcn) : null,
      caller_masked: String(cl.caller_masked),
      channel: String(cl.channel),
      dtmf_sequence_masked: String(cl.dtmf_sequence_masked),
      denoising_enabled: Boolean(cl.denoising_enabled),
      network_mode: cl.network_mode as CallLog['network_mode'],
      ai_disclosed: Boolean(cl.ai_disclosed),
      escalated_to_human: Boolean(cl.escalated_to_human),
      duration_sec: Number(cl.duration_sec),
      summary: String(cl.summary),
      timestamp: String(cl.timestamp),
    }));

    res.json({
      panchayat: PANCHAYAT_META,
      control_directory: CONTROL_DIRECTORY,
      citizens,
      demo_credentials: getDemoCredentials(),
      gis_assets: getAllAssets(db),
      sar_flood_zones: SAR_FLOOD_ZONES,
      utility_logs,
      tickets,
      pai_indicators,
      broadcasts,
      call_logs,
    });
  });

  // 2. Live Geolocation -> Nearest GP & Block Control Resolver
  app.post('/api/location/resolve', (req, res) => {
    const { lat, lng, mode = 'LIVE_GPS' } = req.body || {};
    const parsedLat = lat !== undefined && lat !== null ? Number(lat) : null;
    const parsedLng = lng !== undefined && lng !== null ? Number(lng) : null;
    const resolved = resolveNearestControlCenter(
      parsedLat,
      parsedLng,
      mode as LocationMode
    );
    res.json(resolved);
  });

  // 3. Interactive 300-3400 Hz Telephony Band-Pass Filter Demo Telemetry (Echoes & logs client-measured PCM metrics)
  app.post('/api/audio/denoise', (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const enabled = Boolean(body.enabled ?? true);
    const sampleRate = Number.isFinite(Number(body.sample_rate)) ? Number(body.sample_rate) : 8000;

    const toNullableNum = (val: unknown): number | null => {
      if (val === null || val === undefined || val === '') return null;
      const n = Number(val);
      return Number.isFinite(n) ? Number(n.toFixed(4)) : null;
    };

    const measured = {
      rms_signal: toNullableNum(body.rms_signal),
      rms_noise_before: toNullableNum(body.rms_noise_before),
      rms_noise_after: toNullableNum(body.rms_noise_after),
      snr_before_db: toNullableNum(body.snr_before_db),
      snr_after_db: toNullableNum(body.snr_after_db),
      snr_gain_db: toNullableNum(body.snr_gain_db),
    };

    res.json({
      mode: 'SYNTHETIC_BANDPASS_DEMO',
      label: 'Interactive 300–3400 Hz Telephony Band-Pass Filter Demo (Synthetic Signal)',
      sample_rate_hz: sampleRate,
      bandpass_hz: '300–3400 Hz (ITU-T G.711 GSM/PSTN)',
      denoising_enabled: enabled,
      filter_stack: enabled
        ? ['1st-Order High-Pass (300 Hz) + Low-Pass (3400 Hz)', 'Soft Spectral Noise-Floor Gate']
        : ['Raw Unfiltered Synthetic 8 kHz PCM Signal'],
      ...measured,
    });
  });

  // 3a. ₹0 Native Tamil & Indian English Neural Voice TTS (msedge-tts primary + Gemini backup + LRU cache)
  app.post('/api/audio/tts', async (req, res) => {
    const rawText = String(req.body?.text || '').trim();
    const rawLang = String(req.body?.lang || 'ta-IN').trim();
    const lang: TtsLang = rawLang === 'en-IN' ? 'en-IN' : 'ta-IN';

    if (!rawText) {
      return res.status(400).json({ error: 'Text is required for speech synthesis.' });
    }

    try {
      const synthesized = await synthesizeNeuralSpeech(rawText, lang);
      if (!synthesized) {
        return res.status(503).json({
          error: 'Neural TTS engines temporarily unavailable; use browser speechSynthesis fallback.',
        });
      }

      res.setHeader('Content-Type', synthesized.contentType);
      res.setHeader('Content-Length', String(synthesized.buffer.length));
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.setHeader('X-TTS-Engine', synthesized.engine);
      res.setHeader('X-TTS-Cache', synthesized.cached ? 'HIT' : 'MISS');
      return res.status(200).send(synthesized.buffer);
    } catch (err) {
      console.error('[TTS Route Error]', err);
      return res.status(503).json({
        error: 'Neural TTS synthesis failed; use browser speechSynthesis fallback.',
      });
    }
  });

  // 3b. Server-Signed HMAC-SHA256 Role Session Token Issuer (Unspoofable RBAC)
  app.post('/api/auth/role-session', (req, res) => {
    const rawRole = String(req.body?.role || '').trim().toUpperCase();
    if (!isValidRole(rawRole)) {
      return res.status(400).json({
        error:
          'Invalid role. Allowed values: CITIZEN, ESEVAI_OPERATOR, GP_SECRETARY, BDO_OFFICIAL.',
      });
    }
    const session = issueRoleSessionToken(rawRole);
    res.json(session);
  });

  // 3c. Live PSTN Telephony Webhooks (Twilio Voice TwiML + Exotel Passthru/Voice Applet)
  app.post('/api/telephony/webhook/twilio', (req, res) => {
    handleTwilioWebhook(req, res).catch((err) => {
      console.error('[Twilio Webhook Error]', err);
      res.status(500).type('text/xml').send(
        '<?xml version="1.0" encoding="UTF-8"?><Response><Say>Temporary server error. Please try again.</Say><Hangup/></Response>'
      );
    });
  });

  app.post('/api/telephony/webhook/exotel', (req, res) => {
    handleExotelWebhook(req, res).catch((err) => {
      console.error('[Exotel Webhook Error]', err);
      res.status(500).json({ status: 'error', error: 'Temporary server error processing Exotel webhook.' });
    });
  });

  // 4. Real Gemini Voice-of-Customer NLP Extraction + 18-Indicator Non-Overwriting Fallback
  app.post('/api/nlp/extract', async (req, res) => {
    const { transcript = '', ward_number } = req.body || {};
    const text = String(transcript || '').trim();
    if (!text) {
      return res.status(400).json({ error: 'Transcript is required for slot extraction.' });
    }
    const assets = getAllAssets(db);
    const extracted = await extractComplaintSlots(
      text,
      assets,
      ward_number ? Number(ward_number) : undefined
    );
    res.json(extracted);
  });

  // 5. Telephony & Voice Registration Endpoints
  app.post('/api/auth/check-phone', (req, res) => {
    const { phone } = req.body || {};
    const result = checkPhoneInRegistry(String(phone || ''));
    if (!result.valid) {
      return res.status(400).json({ error: 'Enter a valid 10-digit mobile number.' });
    }
    res.json(result);
  });

  // 5a. Shared-Landline-Isolated Phone Lookup GET endpoint
  app.get('/api/auth/lookup-phone/:phone', (req, res) => {
    const phone = String(req.params.phone || '');
    if (isSharedLandline(phone)) {
      return res.json({
        valid: true,
        registered: false,
        exists: false,
        is_shared_landline: true,
        masked_phone: '044-2478-XX10 (Shared Landline)',
      });
    }
    const result = checkPhoneInRegistry(phone);
    if (!result.valid) {
      return res.status(400).json({ error: 'Enter a valid 10-digit mobile number.' });
    }
    res.json(result);
  });

  // 5b. Live PCN Suffix Lookup (for Landline / e-Sevai callers — returns non-sensitive public fields only)
  app.get('/api/auth/lookup-pcn/:suffix', (req, res) => {
    const rawSuffix = String(req.params.suffix || '').trim();
    const digitsOnly = rawSuffix.replace(/\D/g, '').slice(-4);
    if (digitsOnly.length !== 4) {
      return res.status(400).json({
        found: false,
        error: 'Provide the last 4 digits of your Permanent Citizen Number (PCN).',
      });
    }

    const row = db
      .prepare(
        `SELECT pcn, full_name, ward_number, panchayat_name, auth_channel
         FROM citizens
         WHERE pcn LIKE ?
         ORDER BY rowid DESC
         LIMIT 1`
      )
      .get(`%-${digitsOnly}`) as
      | {
          pcn: string;
          full_name: string;
          ward_number: number;
          panchayat_name: string;
          auth_channel: string;
        }
      | undefined;

    if (!row) {
      return res.status(404).json({
        found: false,
        error: `No citizen found with PCN ending in ${digitsOnly}.`,
      });
    }

    return res.json({
      found: true,
      pcn: row.pcn,
      full_name: row.full_name,
      ward_number: Number(row.ward_number),
      panchayat_name: row.panchayat_name,
      auth_channel: row.auth_channel,
    });
  });

  app.post('/api/auth/send-otp', (req, res) => {
    const { phone, lang } = req.body || {};
    if (isSharedLandline(String(phone || ''))) {
      return res.status(400).json({
        error:
          'Shared Panchayat landline does not use mobile SMS OTP. Proceed directly with voice consent registration.',
        is_shared_landline: true,
      });
    }
    const smsLang: 'ta-IN' | 'en-IN' = lang === 'ta-IN' ? 'ta-IN' : 'en-IN';
    const result = createPhoneOtpSms(String(phone || ''), smsLang);
    if (!result.ok || !result.sms) {
      return res.status(400).json({ error: result.error || 'Failed to dispatch OTP.' });
    }
    res.json({ sent: true, sms: result.sms });
  });

  app.post('/api/auth/verify-otp', (req, res) => {
    const { phone, otp } = req.body || {};
    const result = verifyPhoneOtp(String(phone || ''), String(otp || ''));
    if (!result.verified) {
      return res.status(401).json(result);
    }
    res.json(result);
  });

  // 5c. 3-Attempt PIN Lockout Recovery — Mobile SMS OTP Request & Verify/Reset
  app.post('/api/auth/unlock-request-otp', (req, res) => {
    const { pcn, phone, lang } = req.body || {};
    const smsLang: 'ta-IN' | 'en-IN' = lang === 'ta-IN' ? 'ta-IN' : 'en-IN';
    const result = createUnlockOtpSms(String(pcn || ''), String(phone || ''), smsLang);
    if (!result.ok || !result.sms) {
      return res.status(result.status).json({ sent: false, error: result.error });
    }
    res.json({ sent: true, sms: result.sms });
  });

  app.post('/api/auth/unlock-verify-otp', (req, res) => {
    const { pcn, phone, otp, lang } = req.body || {};
    const smsLang: 'ta-IN' | 'en-IN' = lang === 'ta-IN' ? 'ta-IN' : 'en-IN';
    const result = verifyUnlockOtpAndResetPin(
      String(pcn || ''),
      String(phone || ''),
      String(otp || ''),
      smsLang
    );
    if (!result.ok || !result.citizenRow || !result.issued_pin) {
      return res.status(result.status).json({ unlocked: false, error: result.error });
    }
    const citizen = rowToPublicCitizen(result.citizenRow);
    res.json({
      unlocked: true,
      citizen,
      issued_pin: result.issued_pin,
      sms: result.sms || null,
      notice:
        'Account unlocked and fresh unique 4-digit Voice PIN stored strictly as a salted scrypt hash.',
    });
  });

  app.post('/api/auth/register-voice', (req, res) => {
    const {
      phone,
      full_name,
      age = 45,
      ward_number = 3,
      panchayat_name = PANCHAYAT_META.gram_panchayat,
      dpdp_consented = false,
      is_landline = false,
      lang,
    } = req.body || {};

    if (!dpdp_consented) {
      return res.status(400).json({ error: 'Explicit DPDP Act 2023 voice consent is required before registration.' });
    }
    const cleanName = String(full_name || '').trim();
    if (cleanName.length < 2 || cleanName.length > 80) {
      return res.status(400).json({ error: 'Spoken citizen name (2–80 characters) is required.' });
    }

    const landlineFlow = Boolean(is_landline) || isSharedLandline(String(phone || ''));
    const ward = Math.max(1, Math.min(99, Number(ward_number) || 3));
    const smsLang: 'ta-IN' | 'en-IN' = lang === 'ta-IN' ? 'ta-IN' : 'en-IN';
    const nowIso = new Date().toISOString();

    if (landlineFlow) {
      const pcn = generateUniquePcn(db);
      const { pin, pinHash } = issueNewUniquePin();
      const vpHash = `vp_${crypto.createHash('sha256').update(`${pcn}:${cleanName}:${Date.now()}`).digest('hex').slice(0, 16)}`;

      db.prepare(`
        INSERT INTO citizens (
          pcn, full_name, age, ward_number, panchayat_name, auth_channel,
          masked_phone, phone_hash, voiceprint_hash, pin_hash, pin_masked,
          dpdp_consent_version, dpdp_consented_at, zero_aadhaar_verified,
          dnd_opt_out, failed_attempts, locked_until
        ) VALUES (?, ?, ?, ?, ?, 'LANDLINE_PCN', '044-2478-XX10 (Shared Landline)', '', ?, ?, '****', ?, ?, 1, 0, 0, NULL)
      `).run(
        pcn,
        cleanName,
        Math.max(18, Math.min(110, Number(age) || 45)),
        ward,
        String(panchayat_name || PANCHAYAT_META.gram_panchayat).slice(0, 140),
        vpHash,
        pinHash,
        'DPDP-2023-v2.5 (Shared Landline Voice Consent)',
        nowIso
      );

      const row = db.prepare('SELECT * FROM citizens WHERE pcn = ?').get(pcn) as Record<string, unknown>;
      const citizen = rowToPublicCitizen(row);

      return res.status(201).json({
        citizen,
        issued_pin: pin,
        notification_channel: 'LANDLINE_VOICE_AND_SLIP',
        sms: null,
        notice:
          'Shared Panchayat Landline registration complete (Zero SMS, Zero Raw Aadhaar). Unique PCN and unique random 4-digit Voice PIN stored exclusively as a salted scrypt hash.',
      });
    }

    const normPhone = normalizePhone(String(phone || ''));
    if (normPhone.length < 10) {
      return res.status(400).json({ error: 'Valid 10-digit mobile number is required.' });
    }
    if (!isPhoneOtpVerified(normPhone)) {
      return res.status(401).json({ error: 'Mobile OTP must be verified before issuing a Permanent Citizen Number.' });
    }

    const pHash = hashPhone(normPhone);
    const existing = db.prepare('SELECT pcn FROM citizens WHERE phone_hash = ?').get(pHash) as
      | { pcn: string }
      | undefined;
    if (existing) {
      return res.status(409).json({
        error: `This mobile number is already registered under ${existing.pcn}. Please authenticate with your existing PCN and PIN.`,
        existing_pcn: existing.pcn,
      });
    }

    const pcn = generateUniquePcn(db);
    const { pin, pinHash } = issueNewUniquePin();
    const maskedPhone = maskPhoneNumber(normPhone);
    const vpHash = `vp_${crypto.createHash('sha256').update(`${pcn}:${cleanName}:${Date.now()}`).digest('hex').slice(0, 16)}`;

    db.prepare(`
      INSERT INTO citizens (
        pcn, full_name, age, ward_number, panchayat_name, auth_channel,
        masked_phone, phone_hash, voiceprint_hash, pin_hash, pin_masked,
        dpdp_consent_version, dpdp_consented_at, zero_aadhaar_verified,
        dnd_opt_out, failed_attempts, locked_until
      ) VALUES (?, ?, ?, ?, ?, 'FEATURE_PHONE_CLI', ?, ?, ?, ?, '****', ?, ?, 1, 0, 0, NULL)
    `).run(
      pcn,
      cleanName,
      Math.max(18, Math.min(110, Number(age) || 45)),
      ward,
      String(panchayat_name || PANCHAYAT_META.gram_panchayat).slice(0, 140),
      maskedPhone,
      pHash,
      vpHash,
      pinHash,
      'DPDP-2023-v2.1 (Voice + OTP Consent)',
      nowIso
    );

    consumePhoneOtp(normPhone);

    const row = db.prepare('SELECT * FROM citizens WHERE pcn = ?').get(pcn) as Record<string, unknown>;
    const citizen = rowToPublicCitizen(row);
    const sms = buildRegistrationSms(maskedPhone, cleanName, pcn, pin, ward, smsLang);

    res.status(201).json({
      citizen,
      issued_pin: pin,
      notification_channel: 'MOBILE_SMS',
      sms,
      notice:
        'Zero raw Aadhaar stored. Unique PCN and unique random 4-digit PIN issued and stored exclusively as a salted scrypt hash.',
    });
  });

  // 6. Cryptographic scrypt + timingSafeEqual PIN Verification with 3-Attempt Lockout
  app.post('/api/auth/verify', (req, res) => {
    const { pcn, pin_or_otp, mode = 'PCN_PIN' } = req.body || {};
    const result = verifyCitizenPinWithLockout(db, String(pcn || ''), String(pin_or_otp || ''));

    if (!result.verified || !result.citizenRow) {
      return res.status(result.status).json({
        verified: false,
        locked: result.locked,
        attempts_left: result.attempts_left,
        error: result.error,
      });
    }

    const publicCitizen = rowToPublicCitizen(result.citizenRow);
    res.json({
      verified: true,
      locked: false,
      attempts_left: result.attempts_left,
      pcn: publicCitizen.pcn,
      citizen_name: publicCitizen.full_name,
      ward_number: publicCitizen.ward_number,
      logged_pin_masked: '****',
      auth_mode: mode,
      dpdp_status: 'DPDP Compliant · Zero Raw Aadhaar Stored · scrypt Verified',
    });
  });

  // 6b. Landline Pre-Registration OTP (Zero-SMS Voice Collection -> e-Sevai Auto-Fill)
  app.post('/api/landline/preregister', (req, res) => {
    const {
      full_name,
      age,
      ward_number,
      panchayat_name = PANCHAYAT_META.gram_panchayat,
      dpdp_consented,
    } = req.body || {};

    if (dpdp_consented !== true) {
      return res.status(400).json({
        error: 'Explicit DPDP Act 2023 voice consent (dpdp_consented: true) is required.',
      });
    }

    const cleanName = String(full_name || '').trim();
    if (cleanName.length < 2 || cleanName.length > 80) {
      return res.status(400).json({
        error: 'Full name must be between 2 and 80 characters.',
      });
    }

    const parsedAge = Number(age);
    if (!Number.isInteger(parsedAge) || parsedAge < 18 || parsedAge > 110) {
      return res.status(400).json({
        error: 'Age must be a whole number between 18 and 110.',
      });
    }

    const parsedWard = Number(ward_number);
    if (!Number.isInteger(parsedWard) || parsedWard < 1 || parsedWard > 99) {
      return res.status(400).json({
        error: 'Ward number must be a whole number between 1 and 99.',
      });
    }

    const cleanPanchayat =
      String(panchayat_name || PANCHAYAT_META.gram_panchayat)
        .trim()
        .slice(0, 140) || PANCHAYAT_META.gram_panchayat;

    // Generate a unique 4-digit numeric OTP with zero collision against PENDING records
    let otpCode = '';
    const checkStmt = db.prepare(
      'SELECT status FROM landline_preregistrations WHERE otp_code = ?'
    );
    for (let attempt = 0; attempt < 96; attempt++) {
      const candidate = String(crypto.randomInt(1000, 10000));
      const existing = checkStmt.get(candidate) as { status: string } | undefined;
      if (!existing) {
        otpCode = candidate;
        break;
      }
      if (attempt >= 64 && existing.status !== 'PENDING') {
        otpCode = candidate;
        break;
      }
    }

    if (!otpCode) {
      return res.status(503).json({
        error: 'Unable to allocate a unique 4-digit Pre-Registration OTP right now. Please retry.',
      });
    }

    const createdAt = new Date().toISOString();
    db.prepare(`
      INSERT OR REPLACE INTO landline_preregistrations (
        otp_code, full_name, age, ward_number, panchayat_name, status, created_at
      ) VALUES (?, ?, ?, ?, ?, 'PENDING', ?)
    `).run(otpCode, cleanName, parsedAge, parsedWard, cleanPanchayat, createdAt);

    const preregistration = {
      otp_code: otpCode,
      full_name: cleanName,
      age: parsedAge,
      ward_number: parsedWard,
      panchayat_name: cleanPanchayat,
      status: 'PENDING' as const,
      created_at: createdAt,
    };

    // Zero SMS: never emit any SMS to Live SMS Inbox for shared landline pre-registration
    return res.status(201).json({
      otp_code: otpCode,
      preregistration,
      sms: null,
    });
  });

  app.get(
    '/api/landline/preregister/:otp',
    requireRole(['ESEVAI_OPERATOR', 'GP_SECRETARY', 'BDO_OFFICIAL']),
    (req, res) => {
      const otp = String(req.params.otp || '').trim();
      if (!/^\d{4}$/.test(otp)) {
        return res.status(404).json({
          found: false,
          error: 'Invalid or already used Landline Pre-Registration OTP.',
        });
      }

      const row = db
        .prepare(
          `SELECT otp_code, full_name, age, ward_number, panchayat_name, status, created_at
           FROM landline_preregistrations
           WHERE otp_code = ? AND status = 'PENDING'`
        )
        .get(otp) as Record<string, unknown> | undefined;

      if (!row) {
        return res.status(404).json({
          found: false,
          error: 'Invalid or already used Landline Pre-Registration OTP.',
        });
      }

      return res.json({
        found: true,
        preregistration: {
          otp_code: String(row.otp_code),
          full_name: String(row.full_name),
          age: Number(row.age),
          ward_number: Number(row.ward_number),
          panchayat_name: String(row.panchayat_name),
          status: String(row.status) as 'PENDING' | 'USED',
          created_at: String(row.created_at),
        },
      });
    }
  );

  // 7. e-Sevai / Panchayat Landline Offline KYC Desk (RBAC Protected, Unique Random PIN Issued Once)
  const handleESevaiRegister: express.RequestHandler = (req, res) => {
    const {
      full_name,
      age = 55,
      ward_number = 3,
      auth_channel = 'ESEVAI_OFFLINE_KYC',
      panchayat_name = PANCHAYAT_META.gram_panchayat,
      offline_doc_type,
      offline_doc_verified,
      masked_aadhaar_last4,
      landline_otp,
    } = req.body || {};

    const cleanName = String(full_name || '').trim();
    if (cleanName.length < 2 || cleanName.length > 80) {
      return res.status(400).json({ error: 'Citizen full name (2–80 characters) is required for e-Sevai PCN generation.' });
    }

    const docTypeRaw = String(offline_doc_type || offline_doc_verified || 'SMART_FAMILY_CARD').trim().toUpperCase();
    let kycConsentLabel = 'DPDP-2023-v2.1 (Offline e-Sevai Consent)';

    if (docTypeRaw === 'MASKED_AADHAAR_OFFLINE_KYC') {
      const rawLast4 = typeof masked_aadhaar_last4 === 'string' ? masked_aadhaar_last4.trim() : '';
      if (!/^\d{4}$/.test(rawLast4)) {
        return res.status(400).json({
          error:
            'DPDP Act 2023 Policy Violation: Masked Aadhaar Offline e-KYC strictly accepts ONLY the last 4 digits (XXXX-XXXX-NNNN). Never submit a 12-digit Aadhaar number.',
        });
      }
      kycConsentLabel = `Masked Aadhaar Offline e-KYC (XXXX-XXXX-${rawLast4})`;
    } else if (docTypeRaw === 'VOTER_ID') {
      kycConsentLabel = 'Electoral Voter ID (EPIC) Offline e-Sevai Consent';
    } else if (docTypeRaw === 'SMART_FAMILY_CARD') {
      kycConsentLabel = 'TN Smart Family Card (Ration) Offline e-Sevai Consent';
    }

    const pcn = generateUniquePcn(db);
    // Always generate a unique cryptographically random 4-digit PIN (never honor hardcoded default PINs)
    const { pin, pinHash } = issueNewUniquePin();
    const vpHash = `vp_${crypto.createHash('sha256').update(`${pcn}:${cleanName}:${Date.now()}`).digest('hex').slice(0, 16)}`;
    const nowIso = new Date().toISOString();
    const ward = Math.max(1, Math.min(99, Number(ward_number) || 3));
    const channel = auth_channel === 'LANDLINE_PCN' ? 'LANDLINE_PCN' : 'ESEVAI_OFFLINE_KYC';
    const maskedPhone = channel === 'LANDLINE_PCN' ? '044-2729-XX88' : 'e-Sevai Offline PCN';
    const cleanPanchayat = String(panchayat_name || PANCHAYAT_META.gram_panchayat).trim().slice(0, 140) || PANCHAYAT_META.gram_panchayat;

    db.prepare(`
      INSERT INTO citizens (
        pcn, full_name, age, ward_number, panchayat_name, auth_channel,
        masked_phone, phone_hash, voiceprint_hash, pin_hash, pin_masked,
        dpdp_consent_version, dpdp_consented_at, zero_aadhaar_verified,
        dnd_opt_out, failed_attempts, locked_until
      ) VALUES (?, ?, ?, ?, ?, ?, ?, '', ?, ?, '****', ?, ?, 1, 0, 0, NULL)
    `).run(
      pcn,
      cleanName,
      Math.max(18, Math.min(110, Number(age) || 55)),
      ward,
      cleanPanchayat,
      channel,
      maskedPhone,
      vpHash,
      pinHash,
      kycConsentLabel,
      nowIso
    );

    const cleanLandlineOtp = typeof landline_otp === 'string' ? landline_otp.trim() : '';
    if (/^\d{4}$/.test(cleanLandlineOtp)) {
      db.prepare(
        "UPDATE landline_preregistrations SET status = 'USED' WHERE otp_code = ? AND status = 'PENDING'"
      ).run(cleanLandlineOtp);
    }

    const row = db.prepare('SELECT * FROM citizens WHERE pcn = ?').get(pcn) as Record<string, unknown>;
    const citizen = rowToPublicCitizen(row);

    res.status(201).json({
      citizen,
      issued_pin: pin,
      issued_pin_once: pin,
      kyc_verification_proof: kycConsentLabel,
      notice:
        'Zero raw Aadhaar digits stored. Unique PCN and unique random 4-digit Voice PIN generated and stored via salted scrypt hash. Print or download the PCN Identity Card PDF now.',
    });
  };

  app.post(
    '/api/kyc/register',
    requireRole(['ESEVAI_OPERATOR', 'GP_SECRETARY', 'BDO_OFFICIAL']),
    handleESevaiRegister
  );

  app.post(
    '/api/auth/esevai-register',
    requireRole(['ESEVAI_OPERATOR', 'GP_SECRETARY', 'BDO_OFFICIAL']),
    handleESevaiRegister
  );

  // 7b. e-Sevai / GP Secretary / BDO Desk — Unlock Locked Account & Reissue Salted scrypt PIN
  app.post(
    '/api/kyc/unlock-reissue-pin',
    requireRole(['ESEVAI_OPERATOR', 'GP_SECRETARY', 'BDO_OFFICIAL']),
    (req, res) => {
      const cleanPcn = String(req.body?.pcn || '').trim();
      if (!cleanPcn) {
        return res.status(400).json({ error: 'Citizen PCN is required to unlock or reissue a Voice PIN.' });
      }

      const existing = db.prepare('SELECT * FROM citizens WHERE pcn = ?').get(cleanPcn) as
        | Record<string, unknown>
        | undefined;
      if (!existing) {
        return res.status(404).json({ error: `Citizen PCN ${cleanPcn} not found in registry.` });
      }

      const { pin, pinHash } = issueNewUniquePin();
      db.prepare(
        "UPDATE citizens SET failed_attempts = 0, locked_until = NULL, pin_hash = ?, pin_masked = '****' WHERE pcn = ?"
      ).run(pinHash, cleanPcn);

      const updatedRow = db.prepare('SELECT * FROM citizens WHERE pcn = ?').get(cleanPcn) as Record<
        string,
        unknown
      >;
      const citizen = rowToPublicCitizen(updatedRow);

      res.json({
        unlocked: true,
        citizen,
        issued_pin: pin,
        notice:
          'Account unlocked and fresh unique 4-digit Voice PIN issued. Stored strictly as a salted scrypt hash (****) in SQLite.',
      });
    }
  );

  // 8a. Latest Grievance Status Lookup for Authenticated Voice Caller (Post-PIN Menu)
  app.get('/api/citizens/:pcn/latest-ticket', (req, res) => {
    const pcn = String(req.params.pcn || '').trim();
    if (!pcn) {
      return res.status(400).json({ found: false, error: 'Citizen PCN is required.' });
    }

    const row = db
      .prepare(
        `SELECT ticket_id, category, ward_number, status, sla_days_elapsed, sla_limit_days,
                escalation_tier, warranty_active, created_at, pai_indicator_code
         FROM tickets
         WHERE pcn = ?
         ORDER BY created_at DESC, rowid DESC
         LIMIT 1`
      )
      .get(pcn) as Record<string, unknown> | undefined;

    if (!row) {
      return res.json({ found: false });
    }

    return res.json({
      found: true,
      ticket_id: String(row.ticket_id),
      category: String(row.category),
      ward_number: Number(row.ward_number),
      status: String(row.status),
      sla_days_elapsed: Number(row.sla_days_elapsed || 0),
      sla_limit_days: Number(row.sla_limit_days || 5),
      escalation_tier: Number(row.escalation_tier || 0),
      warranty_active: Boolean(row.warranty_active),
      created_at: String(row.created_at),
      pai_indicator_code: String(row.pai_indicator_code || ''),
    });
  });

  // 8. Per-Citizen DND / TRAI 2026 Broadcast Opt-Out Toggle
  app.post('/api/citizens/:pcn/dnd', (req, res) => {
    const pcn = String(req.params.pcn || '').trim();
    const row = db.prepare('SELECT * FROM citizens WHERE pcn = ?').get(pcn) as
      | Record<string, unknown>
      | undefined;
    if (!row) return res.status(404).json({ error: 'Citizen PCN not found.' });

    const desired =
      typeof req.body?.dnd_opt_out === 'boolean'
        ? req.body.dnd_opt_out
        : !Boolean(row.dnd_opt_out);

    db.prepare('UPDATE citizens SET dnd_opt_out = ? WHERE pcn = ?').run(desired ? 1 : 0, pcn);
    const updated = db.prepare('SELECT * FROM citizens WHERE pcn = ?').get(pcn) as Record<string, unknown>;
    res.json({
      citizen: rowToPublicCitizen(updated),
      dnd_opt_out: desired,
      trai_notice: desired
        ? 'Citizen opted out of non-emergency A2P broadcasts under TRAI 2026 Third Amendment.'
        : 'Citizen opted in to Gram Panchayat civic utility voice/SMS broadcasts.',
    });
  });

  // 9. Submit Grievance -> Live Geolocation Routing + Gemini/Offline NLP + Honest Pass/Hold Triangulation + Ticket SMS
  app.post('/api/tickets', async (req, res) => {
    const {
      pcn = 'PCN-TN-KPM-0482',
      transcript_original,
      transcript_english,
      language = 'ta-IN',
      lang,
      caller_phone = '',
      channel = 'ESEVAI_KIOSK',
      ward_number,
      denoised_audio = true,
      snr_gain_db = null,
      dtmf_sequence_masked = 'PIN(****) -> Voice',
      network_mode = 'NORMAL_GSM',
      caller_lat,
      caller_lng,
      location_mode = 'SEEDED_DEMO',
    } = req.body || {};

    const callerCliDigits = String(caller_phone || '').replace(/\D/g, '');
    const isPanchayatLandline =
      callerCliDigits === '0442478110' || callerCliDigits.startsWith('044');
    const resolvedChannel: Ticket['channel'] = isPanchayatLandline ? 'LANDLINE_VOICE' : channel;
    const effectiveLang: 'ta-IN' | 'en-IN' =
      (lang || language) === 'ta-IN' ? 'ta-IN' : 'en-IN';

    const cleanTranscript = String(transcript_original || '').trim();
    if (cleanTranscript.length < 3) {
      return res.status(400).json({ error: 'Voice transcript or DTMF selection is required.' });
    }

    const citizenRow = db.prepare('SELECT * FROM citizens WHERE pcn = ?').get(String(pcn)) as
      | Record<string, unknown>
      | undefined;
    const citizenName = citizenRow ? String(citizenRow.full_name) : 'Registered GP Citizen';
    const maskedPhone = citizenRow ? String(citizenRow.masked_phone) : 'e-Sevai PCN';

    const assets = getAllAssets(db);
    const extracted = await extractComplaintSlots(
      cleanTranscript,
      assets,
      ward_number ? Number(ward_number) : citizenRow ? Number(citizenRow.ward_number) : undefined
    );

    const resolvedLoc = resolveNearestControlCenter(
      caller_lat !== undefined && caller_lat !== null ? Number(caller_lat) : null,
      caller_lng !== undefined && caller_lng !== null ? Number(caller_lng) : null,
      location_mode as LocationMode
    );

    const matchedAsset = extracted.matched_asset_id
      ? assets.find((a) => a.asset_id === extracted.matched_asset_id) || null
      : null;

    const triangulation = runHonestTriangulation({
      db,
      reportingPcn: String(pcn),
      wardNumber: extracted.ward_number,
      paiCode: extracted.pai_indicator_code,
      matchedAsset,
      callerLat: resolvedLoc.caller_lat,
      callerLng: resolvedLoc.caller_lng,
      locationMode: resolvedLoc.location_mode,
    });

    const schemes = getSchemesForIndicator(extracted.pai_indicator_code);
    const routing = getLineDepartmentForIndicator(
      extracted.pai_indicator_code,
      resolvedLoc.nearest_gp.gp_name,
      resolvedLoc.nearest_gp.block_name
    );

    const ticketCount = (db.prepare('SELECT COUNT(*) as cnt FROM tickets').get() as { cnt: number }).cnt;
    const ticketId = `GV-2026-${String(305 + ticketCount).padStart(4, '0')}`;
    const nowIso = new Date().toISOString();
    // Accept actual client-measured PCM snr_gain_db (or null if filter demo was not run) — never hardcode 12.4
    const parsedSnrGain =
      snr_gain_db !== null && snr_gain_db !== undefined && Number.isFinite(Number(snr_gain_db))
        ? Number(Number(snr_gain_db).toFixed(2))
        : null;
    const snrGain: number | null = parsedSnrGain;

    // Preserve the user's exact spoken English/translated summary — never overwrite with unrelated stock text
    const preservedEnglish =
      typeof transcript_english === 'string' && transcript_english.trim().length > 0
        ? transcript_english.trim()
        : extracted.summary_en;

    const todayIso = new Date().toISOString();
    const activeWarranty = db.prepare(`
      SELECT * FROM asset_warranties
      WHERE ward_number = ? AND category = ? AND status = 'ACTIVE_WARRANTY' AND warranty_end_date >= ?
      ORDER BY warranty_end_date DESC LIMIT 1
    `).get(extracted.ward_number, extracted.category, todayIso) as Record<string, unknown> | undefined;

    let warrantyBreachFlag = 0;
    let warrantyRefIdVal: string | null = null;
    let matchedAssetCode: string | null = matchedAsset?.asset_id || null;

    if (activeWarranty) {
      warrantyBreachFlag = 1;
      warrantyRefIdVal = String(activeWarranty.id);
      matchedAssetCode = String(activeWarranty.asset_code || matchedAsset?.asset_id || '');
      db.prepare(`
        UPDATE asset_warranties
        SET breach_count = breach_count + 1, status = 'BREACHED'
        WHERE id = ?
      `).run(activeWarranty.id);
    }

    const newTicket: Ticket = {
      ticket_id: ticketId,
      pcn: String(pcn),
      citizen_name: citizenName,
      ward_number: extracted.ward_number,
      panchayat_name: resolvedLoc.nearest_gp.gp_name,
      category: extracted.category,
      pai_indicator_code: extracted.pai_indicator_code,
      pai_indicator_name: extracted.pai_indicator_name,
      transcript_original: cleanTranscript,
      transcript_english: preservedEnglish,
      summary_ta: extracted.summary_ta,
      spoken_reconfirmation_en: extracted.spoken_reconfirmation_en,
      spoken_reconfirmation_ta: extracted.spoken_reconfirmation_ta,
      language: effectiveLang,
      channel: resolvedChannel,
      denoised_audio: Boolean(denoised_audio),
      snr_gain_db: snrGain,
      asset_id: matchedAsset?.asset_id ?? null,
      line_department: routing.dept,
      panchayat_role: routing.gpRole,
      status: triangulation.overall_verdict,
      created_at: nowIso,
      sla_days_elapsed: 0,
      sla_limit_days: extracted.pai_indicator_code === 'T6-14' ? 3 : 5,
      escalation_tier: 0,
      rti_consented: false,
      rti_draft_ref: null,
      nalsa_consented: false,
      nalsa_referral_ref: null,
      sabhasaar_agenda_id: null,
      warranty_active: false,
      warranty_days_left: 0,
      reopen_count: 0,
      caller_lat: resolvedLoc.caller_lat,
      caller_lng: resolvedLoc.caller_lng,
      location_mode: resolvedLoc.location_mode,
      nearest_gp_name: resolvedLoc.nearest_gp.gp_name,
      nearest_block_name: resolvedLoc.nearest_gp.block_office_name,
      gp_lat: resolvedLoc.nearest_gp.gp_lat,
      gp_lng: resolvedLoc.nearest_gp.gp_lng,
      block_lat: resolvedLoc.nearest_gp.block_lat,
      block_lng: resolvedLoc.nearest_gp.block_lng,
      triangulation,
      schemes,
      asset_code: matchedAssetCode,
      warranty_breach: warrantyBreachFlag,
      warranty_ref_id: warrantyRefIdVal,
    };

    db.prepare(`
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
        triangulation_json, schemes_json, asset_code, warranty_breach, warranty_ref_id
      ) VALUES (
        ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
      )
    `).run(
      newTicket.ticket_id,
      newTicket.pcn,
      newTicket.citizen_name,
      newTicket.ward_number,
      newTicket.panchayat_name,
      newTicket.category,
      newTicket.pai_indicator_code,
      newTicket.pai_indicator_name,
      newTicket.transcript_original,
      newTicket.transcript_english,
      newTicket.summary_ta || '',
      newTicket.spoken_reconfirmation_en || '',
      newTicket.spoken_reconfirmation_ta || '',
      newTicket.language,
      newTicket.channel,
      newTicket.denoised_audio ? 1 : 0,
      newTicket.snr_gain_db,
      newTicket.asset_id,
      newTicket.line_department,
      newTicket.panchayat_role,
      newTicket.status,
      newTicket.created_at,
      newTicket.sla_days_elapsed,
      newTicket.sla_limit_days,
      0,
      0,
      null,
      0,
      null,
      null,
      0,
      0,
      0,
      newTicket.caller_lat,
      newTicket.caller_lng,
      newTicket.location_mode,
      newTicket.nearest_gp_name,
      newTicket.nearest_block_name,
      newTicket.gp_lat,
      newTicket.gp_lng,
      newTicket.block_lat,
      newTicket.block_lng,
      JSON.stringify(newTicket.triangulation),
      JSON.stringify(newTicket.schemes),
      newTicket.asset_code,
      newTicket.warranty_breach,
      newTicket.warranty_ref_id
    );

    // If corroborated (VALIDATED_ROUTED), update PAI live uptime and also release any held sibling tickets from another PCN in the same ward+indicator within 6h!
    if (newTicket.status === 'VALIDATED_ROUTED') {
      db.prepare(`
        UPDATE pai_indicators
        SET open_verified_issues = open_verified_issues + 1,
            live_uptime_score = MAX(20.0, ROUND(live_uptime_score - 2.5, 1))
        WHERE code = ?
      `).run(newTicket.pai_indicator_code);

      const sixHoursAgo = new Date(Date.now() - 6 * 3600 * 1000).toISOString();
      const heldSiblings = db
        .prepare(
          `SELECT * FROM tickets
           WHERE status = 'HOLD_NEEDS_CORROBORATION'
             AND ward_number = ?
             AND pai_indicator_code = ?
             AND pcn != ?
             AND created_at >= ?`
        )
        .all(newTicket.ward_number, newTicket.pai_indicator_code, newTicket.pcn, sixHoursAgo) as Record<
        string,
        unknown
      >[];

      for (const sibRow of heldSiblings) {
        const sib = rowToTicket(sibRow);
        const releasedTri = {
          ...sib.triangulation,
          overall_verdict: 'VALIDATED_ROUTED' as const,
          hold_reason: null,
          layer2_consensus: {
            ...sib.triangulation.layer2_consensus,
            passed: true,
            cluster_count: sib.triangulation.layer2_consensus.cluster_count + 1,
            independent_other_households:
              sib.triangulation.layer2_consensus.independent_other_households + 1,
            consensus_label: `Corroborated by independent household ${newTicket.pcn} (${newTicket.ticket_id}) within 6 hrs — Released from Hold`,
          },
        };
        db.prepare(`UPDATE tickets SET status = 'VALIDATED_ROUTED', triangulation_json = ? WHERE ticket_id = ?`).run(
          JSON.stringify(releasedTri),
          sib.ticket_id
        );
      }
    }

    // Log telephony call with masked DTMF PINs
    const callId = `CALL-${crypto.randomInt(88300, 99999)}`;
    const sanitizedDtmf = String(dtmf_sequence_masked || 'PIN(****) -> Voice').replace(/\b\d{4}\b/g, '****');
    const landlineLogSuffix = isPanchayatLandline
      ? ' | Landline Channel: Automated Tamil Voice Callback + e-Sevai / Gramin Dak Sevak Slip Queued'
      : '';
    if (isPanchayatLandline) {
      console.log(
        `[GramaVani] ${newTicket.ticket_id} — Landline Channel: Automated Tamil Voice Callback + e-Sevai / Gramin Dak Sevak Slip Queued`
      );
    }

    db.prepare(`
      INSERT INTO call_logs (
        call_id, pcn, caller_masked, channel, dtmf_sequence_masked,
        denoising_enabled, network_mode, ai_disclosed, escalated_to_human,
        duration_sec, summary, timestamp
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, 0, ?, ?, ?)
    `).run(
      callId,
      newTicket.pcn,
      isPanchayatLandline ? '044-2478-110 (Panchayat Landline)' : maskedPhone,
      resolvedChannel,
      sanitizedDtmf,
      denoised_audio ? 1 : 0,
      network_mode,
      48,
      `Created ${newTicket.ticket_id} (${newTicket.status}) — ${triangulation.layer2_consensus.consensus_label}${landlineLogSuffix}`,
      nowIso
    );

    const sms = isPanchayatLandline
      ? null
      : buildTicketConfirmationSms(
          maskedPhone,
          newTicket.ticket_id,
          newTicket.pcn,
          newTicket.pai_indicator_code,
          newTicket.status,
          newTicket.nearest_gp_name,
          {
            lang: effectiveLang,
            wardNumber: newTicket.ward_number,
            slaHours: newTicket.sla_limit_days * 24,
          }
        );

    const notificationChannel = isPanchayatLandline
      ? 'LANDLINE_VOICE_AND_SLIP'
      : 'MOBILE_SMS';

    res.status(201).json({
      ticket: newTicket,
      call_id: callId,
      sms,
      notification_channel: notificationChannel,
      landline_log: isPanchayatLandline
        ? 'Landline Channel: Automated Tamil Voice Callback + e-Sevai / Gramin Dak Sevak Slip Queued'
        : null,
      resolved_location: resolvedLoc,
    });
  });

  // 10. Layer 3 Institutional / Anti-Spam Hold Photo Audit & BRP Spot-Check Verification
  app.post('/api/tickets/:id/photo-audit', (req, res) => {
    const id = String(req.params.id || '');
    const { photo_data_url, brp_verified = true, verifier_note } = req.body || {};
    const row = db.prepare('SELECT * FROM tickets WHERE ticket_id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    if (!row) return res.status(404).json({ error: 'Ticket not found' });

    if (photo_data_url !== undefined && photo_data_url !== null && !isSafePhotoUrl(photo_data_url)) {
      return res.status(400).json({ error: 'Invalid photo format. Upload a PNG, JPEG, or WebP image.' });
    }

    const ticket = rowToTicket(row);
    const wasHeld = ticket.status === 'HOLD_NEEDS_CORROBORATION';
    const nextStatus = wasHeld ? 'VALIDATED_ROUTED' : ticket.status;

    const updatedTri = {
      ...ticket.triangulation,
      overall_verdict: 'VALIDATED_ROUTED' as const,
      hold_reason: null,
      layer3_institutional: {
        ...ticket.triangulation.layer3_institutional,
        status: 'PHOTO_VERIFIED' as const,
        photo_url:
          (typeof photo_data_url === 'string' && photo_data_url.trim()) ||
          ticket.triangulation.layer3_institutional.photo_url ||
          PHOTO_SCHOOL_TOILET,
        verified_at: new Date().toISOString(),
        brp_audit_reason: verifier_note
          ? String(verifier_note).slice(0, 240)
          : brp_verified
            ? 'Geo-tagged SHG photo verified + Random Block Resource Person (BRP) Spot-Audit confirmed.'
            : ticket.triangulation.layer3_institutional.brp_audit_reason,
      },
    };

    db.prepare('UPDATE tickets SET status = ?, triangulation_json = ? WHERE ticket_id = ?').run(
      nextStatus,
      JSON.stringify(updatedTri),
      id
    );

    if (wasHeld) {
      db.prepare(`
        UPDATE pai_indicators
        SET open_verified_issues = open_verified_issues + 1,
            live_uptime_score = MAX(20.0, ROUND(live_uptime_score - 2.5, 1))
        WHERE code = ?
      `).run(ticket.pai_indicator_code);
    }

    const refreshed = rowToTicket(
      db.prepare('SELECT * FROM tickets WHERE ticket_id = ?').get(id) as Record<string, unknown>
    );
    res.json({
      ticket: refreshed,
      released_from_hold: wasHeld,
    });
  });

  // 11. Official Marks Resolved (RBAC Protected + State-Machine Guard against HOLD tickets)
  app.post(
    '/api/tickets/:id/mark-resolved',
    requireRole(['GP_SECRETARY', 'BDO_OFFICIAL']),
    (req, res) => {
      const id = String(req.params.id || '');
      const row = db.prepare('SELECT * FROM tickets WHERE ticket_id = ?').get(id) as
        | Record<string, unknown>
        | undefined;
      if (!row) return res.status(404).json({ error: 'Ticket not found' });

      const ticket = rowToTicket(row);
      if (ticket.status === 'HOLD_NEEDS_CORROBORATION') {
        return res.status(409).json({
          error:
            'Ticket is in HOLD_NEEDS_CORROBORATION. Complete a 2nd independent PCN report or 48h geo-tagged SHG/BRP photo audit before marking resolved.',
        });
      }
      if (ticket.status === 'PENDING_CITIZEN_VERIFICATION') {
        return res.status(409).json({
          error: 'Outbound AI verification call is already pending citizen confirmation.',
        });
      }
      if (ticket.status === 'CLOSED_VERIFIED') {
        return res.status(409).json({
          error: 'Ticket is already citizen-verified closed.',
        });
      }

      db.prepare(`UPDATE tickets SET status = 'PENDING_CITIZEN_VERIFICATION' WHERE ticket_id = ?`).run(id);
      const updated = rowToTicket(
        db.prepare('SELECT * FROM tickets WHERE ticket_id = ?').get(id) as Record<string, unknown>
      );
      res.json({
        ticket: updated,
        outbound_call_queued: true,
        message:
          'Moved to PENDING_CITIZEN_VERIFICATION. Outbound AI Verification Call triggered on Citizen Phone Simulator.',
      });
    }
  );

  // 12. Citizen Confirms/Disputes Fix (Strict State-Machine Idempotency: ONLY from PENDING_CITIZEN_VERIFICATION)
  app.post('/api/tickets/:id/citizen-verify', (req, res) => {
    const id = String(req.params.id || '');
    const { confirmed = true } = req.body || {};
    const row = db.prepare('SELECT * FROM tickets WHERE ticket_id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    if (!row) return res.status(404).json({ error: 'Ticket not found' });
    const ticket = rowToTicket(row);

    if (ticket.status !== 'PENDING_CITIZEN_VERIFICATION') {
      return res.status(409).json({
        error: `Cannot verify ticket in status '${ticket.status}'. Citizen verification only applies to PENDING_CITIZEN_VERIFICATION tickets.`,
        ticket,
      });
    }

    if (confirmed) {
      db.prepare(`
        UPDATE tickets
        SET status = 'CLOSED_VERIFIED', warranty_active = 1, warranty_days_left = 14
        WHERE ticket_id = ?
      `).run(id);

      db.prepare(`
        UPDATE pai_indicators
        SET open_verified_issues = MAX(0, open_verified_issues - 1),
            live_uptime_score = MIN(on_paper_score, ROUND(live_uptime_score + 3.0, 1))
        WHERE code = ?
      `).run(ticket.pai_indicator_code);

      const startDate = new Date().toISOString();
      const endDate = new Date(Date.now() + 180 * 86400 * 1000).toISOString();
      const warrantyId = `WAR-${ticket.ticket_id}`;
      const assetCode = ticket.asset_id || ticket.asset_code || `AST-W${ticket.ward_number}-${ticket.pai_indicator_code}`;
      const contractorName = ticket.line_department.includes('TWAD') ? 'M/s Sri Murugan Pipelines' : ticket.line_department.includes('TNEB') ? 'M/s Surya Electricals & LED Works' : 'M/s Kancheepuram Highways Contractors';
      const workOrderRef = `WO-2026-${ticket.ticket_id.slice(-4)}`;
      db.prepare(`
        INSERT OR REPLACE INTO asset_warranties (
          id, asset_code, panchayat_code, ward_number, category, contractor_name, work_order_ref, resolved_ticket_id, warranty_start_date, warranty_end_date, breach_count, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'ACTIVE_WARRANTY')
      `).run(warrantyId, assetCode, ticket.panchayat_name, ticket.ward_number, ticket.category, contractorName, workOrderRef, ticket.ticket_id, startDate, endDate);
    } else {
      db.prepare(`
        UPDATE tickets
        SET status = 'REOPENED_DISPUTED', reopen_count = reopen_count + 1, escalation_tier = MAX(escalation_tier, 1)
        WHERE ticket_id = ?
      `).run(id);
    }

    const updated = rowToTicket(
      db.prepare('SELECT * FROM tickets WHERE ticket_id = ?').get(id) as Record<string, unknown>
    );
    res.json({ ticket: updated });
  });

  // 13. 14-Day Post-Closure Reopening Warranty (Strict State-Machine Guard)
  app.post('/api/tickets/:id/warranty-reopen', (req, res) => {
    const id = String(req.params.id || '');
    const row = db.prepare('SELECT * FROM tickets WHERE ticket_id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    if (!row) return res.status(404).json({ error: 'Ticket not found' });
    const ticket = rowToTicket(row);

    if (ticket.status !== 'CLOSED_VERIFIED' || !ticket.warranty_active) {
      return res.status(409).json({
        error: '14-Day Warranty reopen is only available on CLOSED_VERIFIED tickets with an active warranty.',
      });
    }

    db.prepare(`
      UPDATE tickets
      SET status = 'REOPENED_DISPUTED', warranty_active = 0, reopen_count = reopen_count + 1, escalation_tier = MAX(escalation_tier, 1)
      WHERE ticket_id = ?
    `).run(id);

    db.prepare(`
      UPDATE pai_indicators
      SET open_verified_issues = open_verified_issues + 1,
          live_uptime_score = MAX(20.0, ROUND(live_uptime_score - 3.5, 1))
      WHERE code = ?
    `).run(ticket.pai_indicator_code);

    const updated = rowToTicket(
      db.prepare('SELECT * FROM tickets WHERE ticket_id = ?').get(id) as Record<string, unknown>
    );
    res.json({ ticket: updated });
  });

  // 13b. Telephony Press-4 Upvote & Co-Signature for Ward Complaints
  app.post('/api/tickets/:id/upvote', (req, res) => {
    const id = String(req.params.id || '').trim();
    const { voter_identifier = 'ANONYMOUS_VOTER', panchayat_code = PANCHAYAT_META.lgd_code } = req.body || {};
    const ticketRow = db.prepare('SELECT * FROM tickets WHERE ticket_id = ?').get(id) as Record<string, unknown> | undefined;
    if (!ticketRow) {
      return res.status(404).json({ error: 'Ticket not found' });
    }
    const ticket = rowToTicket(ticketRow) as Ticket & Record<string, any>;

    const voterId = String(voter_identifier || 'ANONYMOUS_VOTER').trim();
    const existingUpvote = db.prepare('SELECT id FROM ticket_upvotes WHERE ticket_id = ? AND voter_identifier = ?').get(id, voterId);
    if (existingUpvote) {
      return res.status(409).json({ error: 'You have already upvoted/co-signed this ward complaint.', ticket });
    }

    const upvoteId = `UPV-${id.slice(-4)}-${crypto.randomInt(100, 999)}`;
    const nowIso = new Date().toISOString();
    db.prepare(`
      INSERT INTO ticket_upvotes (id, ticket_id, voter_identifier, panchayat_code, ward_number, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(upvoteId, id, voterId, String(panchayat_code), ticket.ward_number, nowIso);

    const newUpvoteCount = (ticket.upvote_count || 0) + 1;
    let escalated = ticket.gram_sabha_escalated || 0;
    let reason = ticket.gram_sabha_reason || null;

    if (newUpvoteCount >= 5 && !escalated) {
      escalated = 1;
      reason = 'Crossed 5+ community co-signature upvotes threshold for Statutory Gram Sabha Agenda';
    }

    db.prepare(`
      UPDATE tickets
      SET upvote_count = ?, gram_sabha_escalated = ?, gram_sabha_reason = ?,
          sabhasaar_agenda_id = CASE WHEN ? = 1 AND sabhasaar_agenda_id IS NULL THEN ? ELSE sabhasaar_agenda_id END
      WHERE ticket_id = ?
    `).run(newUpvoteCount, escalated, reason, escalated, `SABHASAAR-TN-KPM-${id.slice(-4)}`, id);

    const updated = rowToTicket(
      db.prepare('SELECT * FROM tickets WHERE ticket_id = ?').get(id) as Record<string, unknown>
    );
    res.json({ ticket: updated, upvote_recorded: true, upvote_count: newUpvoteCount });
  });

  // 13c. Statutory Gram Sabha Agenda Escalation List (Tamil Nadu Statutory Social Audit)
  app.get('/api/gram-sabha/agenda', (req, res) => {
    const panchayatName = String(req.query.panchayat || PANCHAYAT_META.gram_panchayat);
    const ticketRows = db.prepare('SELECT * FROM tickets ORDER BY upvote_count DESC, created_at DESC').all() as Record<string, unknown>[];
    const tickets = ticketRows.map(r => rowToTicket(r) as Ticket & Record<string, any>);

    const escalatedTickets = tickets.filter(t => t.gram_sabha_escalated || (t.upvote_count && t.upvote_count >= 3) || t.status === 'SLA_BREACHED');

    res.json({
      panchayat_name: panchayatName,
      statutory_gram_sabha_date: '2026-05-01 (May Day — Statutory Gram Sabha Social Audit)',
      total_escalated_items: escalatedTickets.length,
      agenda_items: escalatedTickets.map((t, idx) => ({
        agenda_serial: idx + 1,
        ticket_id: t.ticket_id,
        ward_number: t.ward_number,
        category: t.category,
        citizen_name: t.citizen_name,
        upvote_count: t.upvote_count || 0,
        gram_sabha_escalated: Boolean(t.gram_sabha_escalated),
        gram_sabha_reason: t.gram_sabha_reason || (t.status === 'SLA_BREACHED' ? 'SLA Breach Escalation' : 'Community Upvote Priority'),
        line_department: t.line_department,
        status: t.status,
      })),
    });
  });

  // 14. Simulate SLA Breach (+7 Days) — RBAC Protected & Idempotent (cannot double-subtract -6.0 PAI points!)
  app.post(
    '/api/tickets/:id/simulate-sla-breach',
    requireRole(['BDO_OFFICIAL', 'GP_SECRETARY']),
    (req, res) => {
      const id = String(req.params.id || '');
      const row = db.prepare('SELECT * FROM tickets WHERE ticket_id = ?').get(id) as
        | Record<string, unknown>
        | undefined;
      if (!row) return res.status(404).json({ error: 'Ticket not found' });
      const ticket = rowToTicket(row);

      if (ticket.status === 'SLA_BREACHED') {
        return res.status(409).json({
          error: `Ticket ${id} is already in SLA_BREACHED status (Tier ${ticket.escalation_tier}). PAI penalty already applied once.`,
          ticket,
        });
      }
      if (ticket.status === 'CLOSED_VERIFIED') {
        return res.status(409).json({
          error: 'Cannot simulate SLA breach on an already CLOSED_VERIFIED ticket.',
        });
      }

      const newElapsed = Math.max(ticket.sla_limit_days + 2, ticket.sla_days_elapsed + 7);
      const sabhasaarId = ticket.sabhasaar_agenda_id || `SABHASAAR-TN-KPM-${id.slice(-4)}`;

      db.prepare(`
        UPDATE tickets
        SET sla_days_elapsed = ?,
            status = 'SLA_BREACHED',
            escalation_tier = MAX(escalation_tier, 2),
            sabhasaar_agenda_id = ?
        WHERE ticket_id = ?
      `).run(newElapsed, sabhasaarId, id);

      // Deduct PAI 2.0 Theme 6 Live Uptime Score once (Tier 2 consequence)
      db.prepare(`
        UPDATE pai_indicators
        SET live_uptime_score = MAX(15.0, ROUND(live_uptime_score - 6.0, 1)),
            sla_deductions = ROUND(sla_deductions + 6.0, 1)
        WHERE code = ?
      `).run(ticket.pai_indicator_code);

      const updated = rowToTicket(
        db.prepare('SELECT * FROM tickets WHERE ticket_id = ?').get(id) as Record<string, unknown>
      );
      res.json({
        ticket: updated,
        tier1_bdo_alert: `Dispatched SMS/Dashboard SLA Escalation to Block Development Officer (${ticket.nearest_block_name}) for ${id}.`,
        tier2_sabhasaar: `Auto-appended ${sabhasaarId} to ${ticket.nearest_gp_name} Gram Sabha Social Audit Agenda & deducted -6.0 pts from PAI ${ticket.pai_indicator_code}.`,
      });
    }
  );

  // 15. Citizen-Consented Opt-In for Tier 3 (RTI) & Tier 4 (Permanent Lok Adalat & NALSA 15100)
  app.post('/api/tickets/:id/consent-escalation', (req, res) => {
    const id = String(req.params.id || '');
    const { tier } = req.body || {};
    const row = db.prepare('SELECT * FROM tickets WHERE ticket_id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    if (!row) return res.status(404).json({ error: 'Ticket not found' });

    if (Number(tier) === 3) {
      const rtiRef = `RTI-TN-KPM-${id.slice(-4)}-${new Date().getFullYear()}`;
      db.prepare(`
        UPDATE tickets
        SET rti_consented = 1, rti_draft_ref = ?, escalation_tier = MAX(escalation_tier, 3)
        WHERE ticket_id = ?
      `).run(rtiRef, id);
    } else if (Number(tier) === 4) {
      const nalsaRef = `NALSA-PLA-15100-${id.slice(-4)}`;
      db.prepare(`
        UPDATE tickets
        SET nalsa_consented = 1, nalsa_referral_ref = ?, escalation_tier = 4
        WHERE ticket_id = ?
      `).run(nalsaRef, id);
    } else {
      return res.status(400).json({ error: 'Consent escalation tier must be 3 (RTI) or 4 (NALSA/Lok Adalat).' });
    }

    const updated = rowToTicket(
      db.prepare('SELECT * FROM tickets WHERE ticket_id = ?').get(id) as Record<string, unknown>
    );
    res.json({ ticket: updated });
  });

  // 16. Proactive Citizen Broadcast Console (RBAC Protected + TRAI 2026 Third Amendment Metadata)
  app.post(
    '/api/broadcasts',
    requireRole(['BDO_OFFICIAL', 'GP_SECRETARY']),
    (req, res) => {
      const {
        topic = 'WATER_TIMING',
        title,
        message_ta,
        message_en,
        target_wards = 'All Wards (1–9)',
        channel = 'Voice IVR + SMS',
      } = req.body || {};

      if (!title || !String(title).trim()) {
        return res.status(400).json({ error: 'Broadcast title is required.' });
      }

      const dndRow = db
        .prepare('SELECT COUNT(*) as cnt FROM citizens WHERE dnd_opt_out = 1')
        .get() as { cnt: number };
      const dndExcluded = Number(dndRow?.cnt || 0);
      const baseReach = String(target_wards).includes('All') ? 1420 : 485;
      const reached = Math.max(0, baseReach - dndExcluded);

      const broadcastId = `BC-2026-${crypto.randomInt(200, 999)}`;
      const sentAt = new Date().toISOString();
      const cliSeries = '1600-425-6000';
      const a2pPurpose = mapTopicToA2pPurpose(String(topic));
      const consentAuditRef = `TRAI-2026-A2P-KPM-${broadcastId.slice(-3)}`;

      db.prepare(`
        INSERT INTO broadcasts (
          broadcast_id, topic, title, message_ta, message_en,
          target_wards, channel, reached_households, cli_series,
          a2p_purpose_tag, consent_audit_ref, dnd_excluded_households, sent_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        broadcastId,
        String(topic),
        String(title).trim(),
        String(message_ta || ''),
        String(message_en || ''),
        String(target_wards),
        String(channel),
        reached,
        cliSeries,
        a2pPurpose,
        consentAuditRef,
        dndExcluded,
        sentAt
      );

      res.status(201).json({
        broadcast: {
          broadcast_id: broadcastId,
          topic,
          title: String(title).trim(),
          message_ta: String(message_ta || ''),
          message_en: String(message_en || ''),
          target_wards: String(target_wards),
          channel,
          reached_households: reached,
          cli_series: cliSeries,
          a2p_purpose_tag: a2pPurpose,
          consent_audit_ref: consentAuditRef,
          dnd_excluded_households: dndExcluded,
          sent_at: sentAt,
        },
      });
    }
  );

  // 17. Masked Telephony Call Audit Log
  app.post('/api/calls/log', (req, res) => {
    const {
      pcn = null,
      caller_masked = 'e-Sevai PCN',
      channel = 'FEATURE_PHONE_VOICE',
      dtmf_sequence_masked = '0 (Human Escalation)',
      denoising_enabled = true,
      network_mode = 'NORMAL_GSM',
      escalated_to_human = false,
      duration_sec = 28,
      summary = 'Citizen telephony session',
    } = req.body || {};

    const callId = `CALL-${crypto.randomInt(89000, 99999)}`;
    const timestamp = new Date().toISOString();
    const sanitizedDtmf = String(dtmf_sequence_masked).replace(/\b\d{4}\b/g, '****');

    db.prepare(`
      INSERT INTO call_logs (
        call_id, pcn, caller_masked, channel, dtmf_sequence_masked,
        denoising_enabled, network_mode, ai_disclosed, escalated_to_human,
        duration_sec, summary, timestamp
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)
    `).run(
      callId,
      pcn,
      String(caller_masked),
      String(channel),
      sanitizedDtmf,
      denoising_enabled ? 1 : 0,
      String(network_mode),
      escalated_to_human ? 1 : 0,
      Number(duration_sec) || 25,
      String(summary).slice(0, 300),
      timestamp
    );

    res.status(201).json({ call_id: callId, timestamp });
  });

  // 17b. BDO GPS-First All-42-Panchayat Kundrathur Block Oversight (Read-Only, BDO_OFFICIAL RBAC)
  app.get('/api/bdo/block-overview', requireRole(['BDO_OFFICIAL']), (_req, res) => {
    const liveTicketRows = db
      .prepare('SELECT * FROM tickets ORDER BY created_at DESC, rowid DESC')
      .all() as Record<string, unknown>[];
    const liveTickets = liveTicketRows.map(rowToTicket);
    const overview = buildBdoBlockOverview(liveTickets);
    res.json(overview);
  });

  // 17c-2. Asset Digital Warranty & Breach Tracker (180-Day DLP)
  app.get('/api/warranties', (_req, res) => {
    const rows = db.prepare('SELECT * FROM asset_warranties ORDER BY warranty_end_date DESC').all() as Record<string, unknown>[];
    const now = Date.now();
    let active_count = 0;
    let breached_count = 0;

    const warranties = rows.map((r) => {
      const endDate = String(r.warranty_end_date || '');
      const msLeft = endDate ? Date.parse(endDate) - now : 0;
      const days_remaining = Math.max(0, Math.ceil(msLeft / (1000 * 60 * 60 * 24)));
      const status = String(r.status || 'ACTIVE_WARRANTY');
      if (status === 'ACTIVE_WARRANTY' && days_remaining > 0) {
        active_count++;
      } else if (status === 'BREACHED' || Number(r.breach_count || 0) > 0) {
        breached_count++;
      }
      return {
        id: String(r.id),
        asset_code: String(r.asset_code || ''),
        panchayat_code: String(r.panchayat_code || ''),
        ward_number: Number(r.ward_number || 1),
        category: String(r.category || ''),
        contractor_name: String(r.contractor_name || ''),
        work_order_ref: String(r.work_order_ref || ''),
        resolved_ticket_id: r.resolved_ticket_id ? String(r.resolved_ticket_id) : null,
        warranty_start_date: String(r.warranty_start_date || ''),
        warranty_end_date: String(r.warranty_end_date || ''),
        breach_count: Number(r.breach_count || 0),
        status,
        days_remaining,
      };
    });

    const estimated_duplicate_spend_blocked_inr = breached_count * 45000 + active_count * 12000;

    res.json({
      warranties,
      summary: {
        active_count,
        breached_count,
        estimated_duplicate_spend_blocked_inr,
      },
    });
  });

  // 17d-2. Auto-GPDP Budget & Scheme Proposal Generator
  app.get('/api/bdo/gpdp-draft', (req, res) => {
    const panchayatName = String(req.query.panchayat || PANCHAYAT_META.gram_panchayat);
    const ticketRows = db.prepare('SELECT * FROM tickets ORDER BY created_at DESC').all() as Record<string, unknown>[];
    const tickets = ticketRows.map(rowToTicket);

    const map = new Map<string, { ward_number: number; category: string; count: number; sampleTitle: string; sampleTitleTa: string }>();

    for (const t of tickets) {
      const cat = t.category || 'Drinking Water';
      const key = `${t.ward_number}:${cat}`;
      let item = map.get(key);
      if (!item) {
        let ta = 'குடிநீர் பழுது நீக்கம்';
        const lowerCat = cat.toLowerCase();
        if (lowerCat.includes('road') || lowerCat.includes('drain')) ta = 'சாலை மற்றும் வடிகால் மேம்பாடு';
        else if (lowerCat.includes('light')) ta = 'LED தெருவிளக்கு அமைப்பு';
        else if (lowerCat.includes('school') || lowerCat.includes('sanitation')) ta = 'பள்ளி கழிப்பறை சீரமைப்பு';

        item = {
          ward_number: t.ward_number,
          category: cat,
          count: 0,
          sampleTitle: `Ward ${t.ward_number} — ${cat} Infrastructure Restoration`,
          sampleTitleTa: `வார்டு ${t.ward_number} — ${ta}`,
        };
        map.set(key, item);
      }
      item.count++;
    }

    const clusters = Array.from(map.values()).sort((a, b) => b.count - a.count);

    let totalBudget = 0;
    const proposals = clusters.map((c, idx) => {
      let scheme = '15th Finance Commission Tied Grant';
      let cost = c.count * 35000 + 150000;
      const lowerCat = c.category.toLowerCase();
      if (lowerCat.includes('water') || lowerCat.includes('oht')) {
        scheme = 'Jal Jeevan Mission (JJM) / 15th FC Tied Grant';
        cost = c.count * 40000 + 180000;
      } else if (lowerCat.includes('sanitation') || lowerCat.includes('drain')) {
        scheme = 'Swachh Bharat Mission – Grameen (SBM-G)';
        cost = c.count * 30000 + 120000;
      } else if (lowerCat.includes('road')) {
        scheme = 'MGSMT / MGNREGA Convergence';
        cost = c.count * 55000 + 250000;
      } else if (lowerCat.includes('light') || lowerCat.includes('street')) {
        scheme = '15th Finance Commission Untied Grant';
        cost = c.count * 25000 + 90000;
      }
      totalBudget += cost;

      return {
        rank: idx + 1,
        ward_number: c.ward_number,
        work_title_en: c.sampleTitle,
        work_title_ta: c.sampleTitleTa,
        complaint_volume: c.count,
        recommended_scheme: scheme,
        estimated_cost_inr: cost,
        priority_tier: idx < 3 ? 'P1 — Urgent High Priority' : 'P2 — Annual GPDP Work',
      };
    });

    res.json({
      panchayat_name: panchayatName,
      financial_year: '2026-27',
      total_estimated_budget_inr: totalBudget,
      total_citizen_complaints_analyzed: tickets.length,
      proposals,
    });
  });

  // 17c. Oor-Arivippu: Proactive Ward Maintenance Voice Broadcasts & Duplicate Deflection
  app.get('/api/ward-alerts', (req, res) => {
    const rawWard = req.query.ward_number;
    const activeOnly = String(req.query.active_only || '').toLowerCase() === 'true';

    let rows: Record<string, unknown>[];
    if (rawWard !== undefined && rawWard !== '') {
      const wardNum = Number(rawWard);
      if (!Number.isInteger(wardNum) || wardNum < 1 || wardNum > 99) {
        return res.status(400).json({ error: 'Invalid ward_number query parameter.' });
      }
      if (activeOnly) {
        rows = db
          .prepare(
            'SELECT * FROM ward_alerts WHERE ward_number = ? AND is_active = 1 ORDER BY created_at DESC, rowid DESC'
          )
          .all(wardNum) as Record<string, unknown>[];
      } else {
        rows = db
          .prepare('SELECT * FROM ward_alerts WHERE ward_number = ? ORDER BY is_active DESC, created_at DESC, rowid DESC')
          .all(wardNum) as Record<string, unknown>[];
      }
    } else if (activeOnly) {
      rows = db
        .prepare('SELECT * FROM ward_alerts WHERE is_active = 1 ORDER BY created_at DESC, rowid DESC')
        .all() as Record<string, unknown>[];
    } else {
      rows = db
        .prepare('SELECT * FROM ward_alerts ORDER BY is_active DESC, created_at DESC, rowid DESC')
        .all() as Record<string, unknown>[];
    }

    const alerts = rows.map(rowToWardAlert);
    const totalRow = db
      .prepare('SELECT COALESCE(SUM(deflected_calls_count), 0) as total FROM ward_alerts')
      .get() as { total: number };

    res.json({
      alerts,
      total_deflected_calls: Number(totalRow?.total || 0),
    });
  });

  app.post('/api/ward-alerts', requireRole(['GP_SECRETARY', 'BDO_OFFICIAL']), (req, res) => {
    const {
      ward_number,
      category = 'Drinking Water',
      title_ta = '',
      title_en = '',
      eta_text = '6:00 PM Today',
      created_by = 'GP Secretary',
    } = req.body || {};

    const wardNum = Number(ward_number);
    if (!Number.isInteger(wardNum) || wardNum < 1 || wardNum > 99) {
      return res.status(400).json({ error: 'Valid ward_number (1–12) is required.' });
    }
    const cleanEn = String(title_en || '').trim().slice(0, 180);
    const cleanTa = String(title_ta || cleanEn).trim().slice(0, 220);
    const cleanCat = String(category || 'Drinking Water').trim().slice(0, 80);
    const cleanEta = String(eta_text || '6:00 PM Today').trim().slice(0, 80);
    const cleanBy = String(created_by || 'GP Secretary').trim().slice(0, 80);

    if (!cleanEn) {
      return res.status(400).json({ error: 'Alert title (English) is required.' });
    }

    const id = `WA-${Date.now().toString(36).toUpperCase()}-${crypto.randomInt(100, 999)}`;
    const createdAt = new Date().toISOString();

    db.prepare(`
      INSERT INTO ward_alerts (
        id, panchayat_code, ward_number, category, title_ta, title_en,
        eta_text, is_active, deflected_calls_count, created_by, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, 0, ?, ?)
    `).run(id, PANCHAYAT_META.lgd_code, wardNum, cleanCat, cleanTa, cleanEn, cleanEta, cleanBy, createdAt);

    const row = db.prepare('SELECT * FROM ward_alerts WHERE id = ?').get(id) as Record<string, unknown>;
    res.status(201).json({ alert: rowToWardAlert(row) });
  });

  app.patch('/api/ward-alerts/:id/resolve', requireRole(['GP_SECRETARY', 'BDO_OFFICIAL']), (req, res) => {
    const id = String(req.params.id || '').trim();
    const existing = db.prepare('SELECT * FROM ward_alerts WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      return res.status(404).json({ error: 'Ward alert not found.' });
    }
    db.prepare('UPDATE ward_alerts SET is_active = 0 WHERE id = ?').run(id);
    const updated = db.prepare('SELECT * FROM ward_alerts WHERE id = ?').get(id) as Record<string, unknown>;
    res.json({ alert: rowToWardAlert(updated) });
  });

  app.post('/api/ward-alerts/:id/deflect', (req, res) => {
    const id = String(req.params.id || '').trim();
    const existing = db.prepare('SELECT * FROM ward_alerts WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      return res.status(404).json({ error: 'Ward alert not found.' });
    }
    db.prepare('UPDATE ward_alerts SET deflected_calls_count = deflected_calls_count + 1 WHERE id = ?').run(id);
    const updated = db.prepare('SELECT * FROM ward_alerts WHERE id = ?').get(id) as Record<string, unknown>;
    res.json({ alert: rowToWardAlert(updated) });
  });

  // 17d. Oor-Sakshi: Community Co-Verification Social Audit (Anti-Phantom Closure)
  app.get('/api/tickets/:id/co-verify', (req, res) => {
    const id = String(req.params.id || '').trim();
    const ticketRow = db.prepare('SELECT ticket_id FROM tickets WHERE ticket_id = ?').get(id) as
      | { ticket_id: string }
      | undefined;
    if (!ticketRow) {
      return res.status(404).json({ error: 'Ticket not found.' });
    }
    res.json(computeTicketCoVerifySummary(id));
  });

  app.post(
    '/api/tickets/:id/co-verify/dispatch',
    requireRole(['GP_SECRETARY', 'BDO_OFFICIAL']),
    (req, res) => {
      const id = String(req.params.id || '').trim();
      const ticketRow = db
        .prepare('SELECT ticket_id, pcn, ward_number FROM tickets WHERE ticket_id = ?')
        .get(id) as { ticket_id: string; pcn: string; ward_number: number } | undefined;
      if (!ticketRow) {
        return res.status(404).json({ error: 'Ticket not found.' });
      }

      const existingCount = (
        db.prepare('SELECT COUNT(*) as cnt FROM community_audits WHERE ticket_id = ?').get(id) as {
          cnt: number;
        }
      ).cnt;

      if (existingCount > 0) {
        return res.json(computeTicketCoVerifySummary(id));
      }

      const wardNum = Number(ticketRow.ward_number);
      const sameWardCitizens = db
        .prepare(
          `SELECT pcn, full_name FROM citizens
           WHERE ward_number = ? AND pcn != ?
           ORDER BY pcn ASC
           LIMIT 3`
        )
        .all(wardNum, ticketRow.pcn) as { pcn: string; full_name: string }[];

      const fallbackPeers: { pcn: string; full_name: string }[] = [
        { pcn: `PCN-TN-KPM-W${wardNum}01`, full_name: `Senthil Kumar (Ward ${wardNum} Peer)` },
        { pcn: `PCN-TN-KPM-W${wardNum}02`, full_name: `Meenakshi V. (Ward ${wardNum} SHG)` },
        { pcn: `PCN-TN-KPM-W${wardNum}03`, full_name: `Balasubramanian R. (Ward ${wardNum} Peer)` },
      ];

      const selectedPeers: { pcn: string; full_name: string }[] = [...sameWardCitizens];
      for (const fp of fallbackPeers) {
        if (selectedPeers.length >= 3) break;
        if (!selectedPeers.some((p) => p.pcn === fp.pcn) && fp.pcn !== ticketRow.pcn) {
          selectedPeers.push(fp);
        }
      }

      const nowIso = new Date().toISOString();
      const insertAudit = db.prepare(`
        INSERT INTO community_audits (
          id, ticket_id, ward_number, auditor_pcn, auditor_name, verdict, channel, created_at
        ) VALUES (?, ?, ?, ?, ?, 'PENDING', '10s Oor-Sakshi Ward Voice Check', ?)
      `);

      selectedPeers.slice(0, 3).forEach((peer, idx) => {
        const auditId = `AUD-${id.slice(-4)}-${idx + 1}-${crypto.randomInt(100, 999)}`;
        insertAudit.run(auditId, id, wardNum, peer.pcn, peer.full_name, nowIso);
      });

      res.status(201).json(computeTicketCoVerifySummary(id));
    }
  );

  app.post('/api/tickets/:id/co-verify/respond', (req, res) => {
    const id = String(req.params.id || '').trim();
    const { audit_id, verdict } = req.body || {};

    const cleanAuditId = String(audit_id || '').trim();
    const cleanVerdict = String(verdict || '').trim().toUpperCase();

    if (!cleanAuditId || (cleanVerdict !== 'CONFIRMED' && cleanVerdict !== 'DISPUTED')) {
      return res.status(400).json({
        error: 'Valid audit_id and verdict (CONFIRMED or DISPUTED) are required.',
      });
    }

    const ticketRow = db.prepare('SELECT * FROM tickets WHERE ticket_id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    if (!ticketRow) {
      return res.status(404).json({ error: 'Ticket not found.' });
    }

    const auditRow = db
      .prepare('SELECT * FROM community_audits WHERE id = ? AND ticket_id = ?')
      .get(cleanAuditId, id) as Record<string, unknown> | undefined;
    if (!auditRow) {
      return res.status(404).json({ error: 'Community audit entry not found for this ticket.' });
    }

    db.prepare('UPDATE community_audits SET verdict = ? WHERE id = ? AND ticket_id = ?').run(
      cleanVerdict,
      cleanAuditId,
      id
    );

    const summary = computeTicketCoVerifySummary(id);

    // If 2 or more peers dispute closure, flag for BDO/escalation review without deleting any existing ticket fields
    if (summary.disputed_count >= 2) {
      db.prepare('UPDATE tickets SET escalation_tier = MAX(escalation_tier, 1) WHERE ticket_id = ?').run(id);
    }

    const updatedTicketRow = db.prepare('SELECT * FROM tickets WHERE ticket_id = ?').get(id) as Record<
      string,
      unknown
    >;
    const updatedTicket: Ticket = {
      ...rowToTicket(updatedTicketRow),
      co_verification_status: summary.co_verification_status,
    };

    res.json({
      ...summary,
      ticket: updatedTicket,
    });
  });

  // 18. Reset Demo Database cleanly (re-seeds unique random PINs, clears lockouts & OTP store)
  app.post('/api/demo/reset', (_req, res) => {
    clearOtpStore();
    seedDatabase(db, true);
    res.json({
      status: 'reset_complete',
      demo_credentials: getDemoCredentials(),
    });
  });

  // Mount Vite dev middleware or serve static dist
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build artifacts missing. Run npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GramaVani (Oor-Kural) v2.0 server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start GramaVani server:', err);
  process.exit(1);
});
