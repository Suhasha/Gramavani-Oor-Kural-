import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type { GramaVaniRole, SmsMessage } from '../src/types/gramavani.ts';
import {
  generateUniqueRandomPin,
  getDb,
  hashPhone,
  hashPinScrypt,
  maskPhoneNumber,
  normalizePhone,
  type SqliteDatabaseLike,
} from './db.ts';

const VALID_ROLES = new Set<GramaVaniRole>([
  'CITIZEN',
  'ESEVAI_OPERATOR',
  'GP_SECRETARY',
  'BDO_OFFICIAL',
]);

const MAX_PIN_ATTEMPTS = 3;
const LOCKOUT_MS = 15 * 60 * 1000;
const OTP_TTL_MS = 5 * 60 * 1000;
const SESSION_TTL_MS = 2 * 60 * 60 * 1000; // 2-hour RBAC session TTL

const DEV_SESSION_HMAC_SECRET = 'gramavani-local-dev-session-hmac-secret-v21';
const SESSION_HMAC_SECRET = process.env.SESSION_HMAC_SECRET?.trim() || DEV_SESSION_HMAC_SECRET;

if (!process.env.SESSION_HMAC_SECRET?.trim()) {
  if (process.env.NODE_ENV === 'production') {
    console.warn(
      '[GramaVani Security Warning] SESSION_HMAC_SECRET is not set in production. Set a strong 32-byte secret in environment variables.'
    );
  } else {
    console.warn(
      '[GramaVani Dev Notice] Using local development SESSION_HMAC_SECRET fallback for RBAC bearer tokens.'
    );
  }
}

export interface SignedRoleSessionPayload {
  role: GramaVaniRole;
  iat: number;
  exp: number;
}

export function isValidRole(value: unknown): value is GramaVaniRole {
  return typeof value === 'string' && VALID_ROLES.has(value.trim().toUpperCase() as GramaVaniRole);
}

export function issueRoleSessionToken(role: GramaVaniRole): {
  token: string;
  role: GramaVaniRole;
  iat: number;
  exp: number;
  expires_in_sec: number;
} {
  const iat = Date.now();
  const exp = iat + SESSION_TTL_MS;
  const payload: SignedRoleSessionPayload = { role, iat, exp };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sigB64 = crypto
    .createHmac('sha256', SESSION_HMAC_SECRET)
    .update(payloadB64)
    .digest('base64url');

  return {
    token: `${payloadB64}.${sigB64}`,
    role,
    iat,
    exp,
    expires_in_sec: Math.floor(SESSION_TTL_MS / 1000),
  };
}

export function verifyRoleSessionToken(
  token: string
): { valid: true; payload: SignedRoleSessionPayload } | { valid: false; reason: string } {
  const parts = String(token || '').trim().split('.');
  if (parts.length !== 2) {
    return { valid: false, reason: 'Malformed bearer token format.' };
  }
  const [payloadB64, providedSigB64] = parts;
  if (!payloadB64 || !providedSigB64) {
    return { valid: false, reason: 'Missing token payload or signature.' };
  }

  const expectedSig = crypto
    .createHmac('sha256', SESSION_HMAC_SECRET)
    .update(payloadB64)
    .digest();

  let providedSig: Buffer;
  try {
    providedSig = Buffer.from(providedSigB64, 'base64url');
  } catch {
    return { valid: false, reason: 'Invalid signature encoding.' };
  }

  if (providedSig.length !== expectedSig.length || !crypto.timingSafeEqual(providedSig, expectedSig)) {
    return { valid: false, reason: 'Invalid HMAC token signature.' };
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8')
    ) as Partial<SignedRoleSessionPayload>;

    if (!parsed.role || !VALID_ROLES.has(parsed.role)) {
      return { valid: false, reason: 'Unknown role claim in session token.' };
    }
    if (typeof parsed.exp !== 'number' || Date.now() > parsed.exp) {
      return { valid: false, reason: 'Role session token has expired. Re-issue via /api/auth/role-session.' };
    }
    return {
      valid: true,
      payload: {
        role: parsed.role,
        iat: typeof parsed.iat === 'number' ? parsed.iat : 0,
        exp: parsed.exp,
      },
    };
  } catch {
    return { valid: false, reason: 'Corrupted token payload JSON.' };
  }
}

interface OtpRecord {
  otpHash: string;
  expiresAt: number;
  verified: boolean;
  attempts: number;
}

const otpStore = new Map<string, OtpRecord>();
const unlockOtpStore = new Map<string, OtpRecord>();

export function clearOtpStore() {
  otpStore.clear();
  unlockOtpStore.clear();
}

export function isSharedLandline(phone: string): boolean {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return false;
  return (
    digits === '0442478110' ||
    digits.startsWith('044') ||
    digits === '91442478110' ||
    digits.startsWith('91044')
  );
}

export function requireRole(allowed: GramaVaniRole[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    const authHeader = String(req.header('Authorization') || '').trim();
    const match = /^Bearer\s+(.+)$/i.exec(authHeader);

    if (!match || !match[1]) {
      return res.status(401).json({
        error:
          'Unauthorized: Valid server-signed Authorization: Bearer <token> is required. Raw X-GramaVani-Role headers are not trusted.',
        required_roles: allowed,
      });
    }

    const verification = verifyRoleSessionToken(match[1]);
    if (!verification.valid) {
      return res.status(401).json({
        error: `Unauthorized: ${verification.reason}`,
        required_roles: allowed,
      });
    }

    const role = verification.payload.role;
    if (!allowed.includes(role)) {
      return res.status(403).json({
        error: `Forbidden: Signed role '${role}' is not authorized for this action. Allowed roles: ${allowed.join(', ')}.`,
        required_roles: allowed,
        current_role: role,
      });
    }

    return next();
  };
}

export function verifyPinScrypt(pin: string, storedSaltAndHash: string): boolean {
  const parts = String(storedSaltAndHash || '').split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derivedBuf = crypto.scryptSync(pin, salt, 32);
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    if (derivedBuf.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(derivedBuf, expectedBuf);
  } catch {
    return false;
  }
}

export function generateUniquePcn(db: SqliteDatabaseLike): string {
  for (let i = 0; i < 100; i++) {
    const num = crypto.randomInt(1000, 10000);
    const candidate = `PCN-TN-KPM-${num}`;
    const exists = db.prepare('SELECT 1 FROM citizens WHERE pcn = ?').get(candidate);
    if (!exists) return candidate;
  }
  return `PCN-TN-KPM-${Date.now().toString().slice(-5)}`;
}

export function issueNewUniquePin(): { pin: string; pinHash: string } {
  const pin = generateUniqueRandomPin();
  return { pin, pinHash: hashPinScrypt(pin) };
}

export function verifyCitizenPinWithLockout(
  db: SqliteDatabaseLike,
  pcn: string,
  pinInput: string
): {
  status: number;
  verified: boolean;
  locked: boolean;
  attempts_left: number;
  error?: string;
  citizenRow?: Record<string, unknown>;
} {
  const citizenRow = db.prepare('SELECT * FROM citizens WHERE pcn = ?').get(String(pcn).trim()) as
    | Record<string, unknown>
    | undefined;

  if (!citizenRow) {
    return {
      status: 404,
      verified: false,
      locked: false,
      attempts_left: 0,
      error: 'PCN not found in Gram Panchayat registry.',
    };
  }

  const lockedUntil = citizenRow.locked_until ? String(citizenRow.locked_until) : null;
  if (lockedUntil && Date.parse(lockedUntil) > Date.now()) {
    return {
      status: 423,
      verified: false,
      locked: true,
      attempts_left: 0,
      error: 'PCN temporarily locked after 3 failed PIN attempts. Visit e-Sevai desk or reset demo.',
    };
  }

  const cleanPin = String(pinInput || '').replace(/\D/g, '');
  if (cleanPin.length !== 4) {
    return {
      status: 400,
      verified: false,
      locked: false,
      attempts_left: Math.max(0, MAX_PIN_ATTEMPTS - Number(citizenRow.failed_attempts || 0)),
      error: 'Enter your exact 4-digit Voice PIN.',
    };
  }

  const ok = verifyPinScrypt(cleanPin, String(citizenRow.pin_hash || ''));
  if (!ok) {
    const nextFailed = Number(citizenRow.failed_attempts || 0) + 1;
    const isNowLocked = nextFailed >= MAX_PIN_ATTEMPTS;
    const nextLockedUntil = isNowLocked ? new Date(Date.now() + LOCKOUT_MS).toISOString() : null;

    db.prepare('UPDATE citizens SET failed_attempts = ?, locked_until = ? WHERE pcn = ?').run(
      nextFailed,
      nextLockedUntil,
      String(citizenRow.pcn)
    );

    return {
      status: isNowLocked ? 423 : 401,
      verified: false,
      locked: isNowLocked,
      attempts_left: Math.max(0, MAX_PIN_ATTEMPTS - nextFailed),
      error: isNowLocked
        ? 'Account locked after 3 failed PIN attempts. Please contact e-Sevai or reset demo.'
        : `Incorrect 4-digit PIN. ${MAX_PIN_ATTEMPTS - nextFailed} attempt(s) remaining.`,
    };
  }

  // Successful verification resets failure counter
  db.prepare('UPDATE citizens SET failed_attempts = 0, locked_until = NULL WHERE pcn = ?').run(
    String(citizenRow.pcn)
  );

  return {
    status: 200,
    verified: true,
    locked: false,
    attempts_left: MAX_PIN_ATTEMPTS,
    citizenRow,
  };
}

export function checkPhoneInRegistry(phone: string) {
  if (isSharedLandline(phone)) {
    return {
      valid: true,
      exists: false,
      registered: false,
      is_shared_landline: true,
      masked_phone: '044-2478-XX10 (Shared Landline)',
    };
  }

  const db = getDb();
  const norm = normalizePhone(phone);
  if (norm.length < 10) {
    return {
      valid: false,
      exists: false,
      registered: false,
      is_shared_landline: false,
      masked_phone: phone,
    };
  }
  const pHash = hashPhone(norm);
  const row = db
    .prepare('SELECT pcn, full_name, ward_number, masked_phone, auth_channel FROM citizens WHERE phone_hash = ?')
    .get(pHash) as Record<string, unknown> | undefined;

  if (!row) {
    return {
      valid: true,
      exists: false,
      registered: false,
      is_shared_landline: false,
      masked_phone: maskPhoneNumber(norm),
    };
  }

  const pcn = String(row.pcn);
  const latestTicketRow = db
    .prepare(
      `SELECT ticket_id, category, ward_number, status, sla_days_elapsed, sla_limit_days
       FROM tickets
       WHERE pcn = ?
       ORDER BY created_at DESC, rowid DESC
       LIMIT 1`
    )
    .get(pcn) as Record<string, unknown> | undefined;

  const pendingVerificationRow = db
    .prepare(
      `SELECT ticket_id, category, ward_number, status, sla_days_elapsed, sla_limit_days
       FROM tickets
       WHERE pcn = ? AND status = 'PENDING_CITIZEN_VERIFICATION'
       ORDER BY created_at DESC, rowid DESC
       LIMIT 1`
    )
    .get(pcn) as Record<string, unknown> | undefined;

  const latest_ticket = latestTicketRow
    ? {
        ticket_id: String(latestTicketRow.ticket_id),
        category: String(latestTicketRow.category),
        ward_number: Number(latestTicketRow.ward_number),
        status: String(latestTicketRow.status),
        sla_days_elapsed: Number(latestTicketRow.sla_days_elapsed || 0),
        sla_limit_days: Number(latestTicketRow.sla_limit_days || 5),
      }
    : null;

  const pending_verification_ticket = pendingVerificationRow
    ? {
        ticket_id: String(pendingVerificationRow.ticket_id),
        category: String(pendingVerificationRow.category),
        ward_number: Number(pendingVerificationRow.ward_number),
        status: String(pendingVerificationRow.status),
        sla_days_elapsed: Number(pendingVerificationRow.sla_days_elapsed || 0),
        sla_limit_days: Number(pendingVerificationRow.sla_limit_days || 5),
      }
    : null;

  return {
    valid: true,
    exists: true,
    registered: true,
    is_shared_landline: false,
    masked_phone: String(row.masked_phone),
    pcn_hint: String(row.pcn),
    citizen_name: String(row.full_name),
    ward_number: Number(row.ward_number),
    latest_ticket,
    pending_verification_ticket,
  };
}

export function createPhoneOtpSms(
  phone: string,
  lang: 'ta-IN' | 'en-IN' = 'en-IN'
): { ok: boolean; error?: string; sms?: SmsMessage } {
  const norm = normalizePhone(phone);
  if (norm.length < 10) {
    return { ok: false, error: 'Enter a valid 10-digit mobile number.' };
  }

  const pHash = hashPhone(norm);
  const otp = String(crypto.randomInt(1000, 10000));
  const otpHash = hashPinScrypt(otp);

  otpStore.set(pHash, {
    otpHash,
    expiresAt: Date.now() + OTP_TTL_MS,
    verified: false,
    attempts: 0,
  });

  const masked = maskPhoneNumber(norm);
  const body =
    lang === 'ta-IN'
      ? `ஊர்-குரல்: உங்கள் 4 இலக்க OTP ${otp}. இதை யாரிடமும் பகிர வேண்டாம்.`
      : `GramaVani (Oor-Kural) OTP: ${otp} (valid 5 min). Speak or key in this 4-digit OTP to register your Permanent Citizen Number. Zero Aadhaar collected.`;

  const sms: SmsMessage = {
    sms_id: `SMS-${crypto.randomInt(100000, 999999)}`,
    to: masked,
    sender: '1600-GRAMAVANI',
    body,
    timestamp: new Date().toISOString(),
    type: 'OTP',
  };

  return { ok: true, sms };
}

export function verifyPhoneOtp(phone: string, otpInput: string): {
  verified: boolean;
  error?: string;
} {
  const norm = normalizePhone(phone);
  const pHash = hashPhone(norm);
  const rec = otpStore.get(pHash);

  if (!rec) {
    return { verified: false, error: 'No active OTP found for this mobile number. Request a new OTP.' };
  }
  if (Date.now() > rec.expiresAt) {
    otpStore.delete(pHash);
    return { verified: false, error: 'OTP expired (5-minute TTL). Request a fresh OTP.' };
  }
  if (rec.attempts >= MAX_PIN_ATTEMPTS) {
    otpStore.delete(pHash);
    return { verified: false, error: 'Too many invalid OTP attempts. Request a fresh OTP.' };
  }

  const cleanOtp = String(otpInput || '').replace(/\D/g, '');
  if (cleanOtp.length !== 4 || !verifyPinScrypt(cleanOtp, rec.otpHash)) {
    rec.attempts += 1;
    return {
      verified: false,
      error: `Invalid OTP. ${Math.max(0, MAX_PIN_ATTEMPTS - rec.attempts)} attempt(s) left.`,
    };
  }

  rec.verified = true;
  return { verified: true };
}

export function isPhoneOtpVerified(phone: string): boolean {
  const pHash = hashPhone(normalizePhone(phone));
  const rec = otpStore.get(pHash);
  return Boolean(rec && rec.verified && Date.now() <= rec.expiresAt);
}

export function consumePhoneOtp(phone: string): void {
  const pHash = hashPhone(normalizePhone(phone));
  otpStore.delete(pHash);
}

export function buildRegistrationSms(
  maskedPhone: string,
  fullName: string,
  pcn: string,
  uniquePin: string,
  wardNumber: number,
  lang: 'ta-IN' | 'en-IN' = 'en-IN'
): SmsMessage {
  const body =
    lang === 'ta-IN'
      ? `ஊர்-குரல்: வணக்கம் ${fullName}! உங்கள் PCN ${pcn} (Ward ${wardNumber}). உங்கள் 4 இலக்க Voice PIN: ${uniquePin}. இதை பாதுகாப்பாக வைக்கவும்.`
      : `Vanakkam ${fullName}! Your GramaVani Permanent Citizen Number is ${pcn} (Ward ${wardNumber}). Your unique 4-digit Voice PIN is ${uniquePin}. Keep this PIN private; it is stored only as an encrypted hash.`;

  return {
    sms_id: `SMS-${crypto.randomInt(100000, 999999)}`,
    to: maskedPhone,
    sender: '1600-GRAMAVANI',
    body,
    timestamp: new Date().toISOString(),
    type: 'REGISTRATION',
  };
}

export function createUnlockOtpSms(
  pcn: string,
  phone: string,
  lang: 'ta-IN' | 'en-IN' = 'en-IN'
): { ok: boolean; status: number; error?: string; sms?: SmsMessage } {
  if (isSharedLandline(phone)) {
    return {
      ok: false,
      status: 400,
      error:
        'Shared Panchayat landline cannot receive mobile Unlock OTP SMS. Press 0 for a human operator or visit the e-Sevai Maiyam desk.',
    };
  }

  const cleanPcn = String(pcn || '').trim();
  const norm = normalizePhone(phone);
  if (!cleanPcn || norm.length < 10) {
    return {
      ok: false,
      status: 400,
      error: 'Valid Citizen PCN and registered 10-digit mobile number are required for OTP unlock.',
    };
  }

  const db = getDb();
  const citizenRow = db
    .prepare('SELECT pcn, full_name, phone_hash, masked_phone FROM citizens WHERE pcn = ?')
    .get(cleanPcn) as Record<string, unknown> | undefined;

  if (!citizenRow) {
    return { ok: false, status: 404, error: 'PCN not found in Gram Panchayat registry.' };
  }

  const pHash = hashPhone(norm);
  const storedPhoneHash = String(citizenRow.phone_hash || '');
  if (!storedPhoneHash || storedPhoneHash !== pHash) {
    return {
      ok: false,
      status: 403,
      error:
        'This mobile number does not match the registered mobile linked to this PCN. Please visit the e-Sevai Maiyam desk to unlock.',
    };
  }

  const otp = String(crypto.randomInt(1000, 10000));
  const otpHash = hashPinScrypt(otp);
  unlockOtpStore.set(`${cleanPcn}:${pHash}`, {
    otpHash,
    expiresAt: Date.now() + OTP_TTL_MS,
    verified: false,
    attempts: 0,
  });

  const masked = maskPhoneNumber(norm);
  const body =
    lang === 'ta-IN'
      ? `ஊர்-குரல்: கணக்கைத் திறக்க உங்கள் 4 இலக்க Unlock OTP ${otp}. இதை யாரிடமும் பகிர வேண்டாம்.`
      : `GramaVani Unlock OTP: ${otp} (valid 5 min). Speak or key in this 4-digit OTP to unlock your PCN ${cleanPcn} and receive a fresh Voice PIN.`;

  const sms: SmsMessage = {
    sms_id: `SMS-${crypto.randomInt(100000, 999999)}`,
    to: masked,
    sender: '1600-GRAMAVANI',
    body,
    timestamp: new Date().toISOString(),
    type: 'OTP',
  };

  return { ok: true, status: 200, sms };
}

export function verifyUnlockOtpAndResetPin(
  pcn: string,
  phone: string,
  otpInput: string,
  lang: 'ta-IN' | 'en-IN' = 'en-IN'
): {
  ok: boolean;
  status: number;
  error?: string;
  citizenRow?: Record<string, unknown>;
  issued_pin?: string;
  sms?: SmsMessage;
} {
  if (isSharedLandline(phone)) {
    return {
      ok: false,
      status: 400,
      error: 'Shared Panchayat landline cannot use mobile OTP unlock. Visit the e-Sevai Maiyam desk.',
    };
  }

  const cleanPcn = String(pcn || '').trim();
  const norm = normalizePhone(phone);
  const pHash = hashPhone(norm);
  const storeKey = `${cleanPcn}:${pHash}`;
  const rec = unlockOtpStore.get(storeKey);

  if (!rec) {
    return {
      ok: false,
      status: 401,
      error: 'No active Unlock OTP found. Press 9 to request a fresh 4-digit Unlock OTP.',
    };
  }
  if (Date.now() > rec.expiresAt) {
    unlockOtpStore.delete(storeKey);
    return {
      ok: false,
      status: 401,
      error: 'Unlock OTP expired (5-minute TTL). Request a fresh Unlock OTP.',
    };
  }
  if (rec.attempts >= MAX_PIN_ATTEMPTS) {
    unlockOtpStore.delete(storeKey);
    return {
      ok: false,
      status: 401,
      error: 'Too many invalid Unlock OTP attempts. Request a fresh Unlock OTP.',
    };
  }

  const cleanOtp = String(otpInput || '').replace(/\D/g, '');
  if (cleanOtp.length !== 4 || !verifyPinScrypt(cleanOtp, rec.otpHash)) {
    rec.attempts += 1;
    return {
      ok: false,
      status: 401,
      error: `Invalid Unlock OTP. ${Math.max(0, MAX_PIN_ATTEMPTS - rec.attempts)} attempt(s) left.`,
    };
  }

  const db = getDb();
  const existingRow = db.prepare('SELECT * FROM citizens WHERE pcn = ?').get(cleanPcn) as
    | Record<string, unknown>
    | undefined;
  if (!existingRow) {
    unlockOtpStore.delete(storeKey);
    return { ok: false, status: 404, error: 'PCN not found in Gram Panchayat registry.' };
  }

  const { pin, pinHash } = issueNewUniquePin();
  db.prepare(
    'UPDATE citizens SET failed_attempts = 0, locked_until = NULL, pin_hash = ?, pin_masked = \'****\' WHERE pcn = ?'
  ).run(pinHash, cleanPcn);

  unlockOtpStore.delete(storeKey);

  const updatedRow = db.prepare('SELECT * FROM citizens WHERE pcn = ?').get(cleanPcn) as Record<
    string,
    unknown
  >;
  const masked = maskPhoneNumber(norm);
  const body =
    lang === 'ta-IN'
      ? `ஊர்-குரல்: உங்கள் PCN ${cleanPcn} கணக்கு திறக்கப்பட்டது. உங்கள் புதிய 4 இலக்க Voice PIN: ${pin}.`
      : `GramaVani: Your PCN ${cleanPcn} account is unlocked. Your fresh 4-digit Voice PIN is ${pin}. Keep this PIN private; it is stored strictly as an encrypted hash.`;

  const sms: SmsMessage = {
    sms_id: `SMS-${crypto.randomInt(100000, 999999)}`,
    to: masked,
    sender: '1600-GRAMAVANI',
    body,
    timestamp: new Date().toISOString(),
    type: 'REGISTRATION',
  };

  return {
    ok: true,
    status: 200,
    citizenRow: updatedRow,
    issued_pin: pin,
    sms,
  };
}

export function buildTicketConfirmationSms(
  maskedPhone: string,
  ticketId: string,
  pcn: string,
  paiCode: string,
  status: string,
  gpName: string,
  options?: {
    lang?: 'ta-IN' | 'en-IN';
    wardNumber?: number;
    slaHours?: number;
  }
): SmsMessage {
  const lang = options?.lang === 'ta-IN' ? 'ta-IN' : 'en-IN';
  const ward = options?.wardNumber ?? 3;
  const slaHours = options?.slaHours ?? 72;

  const statusNote =
    status === 'HOLD_NEEDS_CORROBORATION'
      ? 'Status: HOLD (Needs 2nd household PCN or 48h SHG photo audit).'
      : `Status: VALIDATED & ROUTED to ${gpName}.`;

  const body =
    lang === 'ta-IN'
      ? `ஊர்-குரல்: புகார் ${ticketId} பதிவு செய்யப்பட்டது (Ward ${ward}, SLA: ${slaHours} hrs). நிலை அறிய 1800-425-6000 அழைக்கவும்.`
      : `GramaVani Ticket ${ticketId} linked to ${pcn} (${paiCode}). ${statusNote} Dial 1800-425-0606 anytime for status.`;

  return {
    sms_id: `SMS-${crypto.randomInt(100000, 999999)}`,
    to: maskedPhone,
    sender: '1600-GRAMAVANI',
    body,
    timestamp: new Date().toISOString(),
    type: 'TICKET_CONFIRMATION',
  };
}
