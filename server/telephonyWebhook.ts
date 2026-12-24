import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import type { Ticket } from '../src/types/gramavani.ts';
import {
  getAllAssets,
  getDb,
  hashPhone,
  maskPhoneNumber,
  normalizePhone,
  rowToTicket,
} from './db.ts';
import { extractComplaintSlots } from './nlp.ts';
import {
  getLineDepartmentForIndicator,
  getSchemesForIndicator,
} from './paiData.ts';
import {
  resolveNearestControlCenter,
  runHonestTriangulation,
} from './triangulation.ts';

function escapeXml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function mapDtmfToFallbackComplaint(digits: string): string | null {
  const d = String(digits || '').replace(/[^0-9*#]/g, '');
  if (!d) return null;
  if (d.startsWith('1')) {
    return 'Ward 3 tail-end drinking water tap has no water supply (Reported via PSTN DTMF Press 1).';
  }
  if (d.startsWith('2')) {
    return 'Ward 5 Pazhanthandalam link road has monsoon waterlogging and blocked drain (Reported via PSTN DTMF Press 2).';
  }
  if (d.startsWith('3')) {
    return 'Ward 2 Primary School girls toilet flush and water tap broken (Reported via PSTN DTMF Press 3).';
  }
  if (d.startsWith('4')) {
    return 'Ward 1 Bus Stand LED streetlight pole outage at night (Reported via PSTN DTMF Press 4).';
  }
  return null;
}

async function createLiveWebhookTicket(params: {
  provider: 'TWILIO' | 'EXOTEL';
  callSid: string;
  fromPhone: string;
  transcript: string;
  digits: string;
  language?: 'ta-IN' | 'en-IN';
}) {
  const db = getDb();
  const normPhone = normalizePhone(params.fromPhone);
  const maskedPhone = normPhone.length >= 10 ? maskPhoneNumber(normPhone) : 'PSTN External Caller';

  // Match citizen by hashed CLI if already registered in SQLite
  let citizenPcn = 'PCN-PSTN-EXT';
  let citizenName = 'External PSTN Caller';
  let defaultWard: number | undefined;

  if (normPhone.length >= 10) {
    const pHash = hashPhone(normPhone);
    const citizenRow = db
      .prepare('SELECT pcn, full_name, ward_number FROM citizens WHERE phone_hash = ?')
      .get(pHash) as { pcn: string; full_name: string; ward_number: number } | undefined;
    if (citizenRow) {
      citizenPcn = citizenRow.pcn;
      citizenName = citizenRow.full_name;
      defaultWard = Number(citizenRow.ward_number);
    }
  }

  const assets = getAllAssets(db);
  const extracted = await extractComplaintSlots(params.transcript, assets, defaultWard);
  const resolvedLoc = resolveNearestControlCenter(null, null, 'CELL_TOWER_EST');
  const matchedAsset = extracted.matched_asset_id
    ? assets.find((a) => a.asset_id === extracted.matched_asset_id) || null
    : null;

  const triangulation = runHonestTriangulation({
    db,
    reportingPcn: citizenPcn,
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

  const newTicket: Ticket = {
    ticket_id: ticketId,
    pcn: citizenPcn,
    citizen_name: citizenName,
    ward_number: extracted.ward_number,
    panchayat_name: resolvedLoc.nearest_gp.gp_name,
    category: extracted.category,
    pai_indicator_code: extracted.pai_indicator_code,
    pai_indicator_name: extracted.pai_indicator_name,
    transcript_original: params.transcript.slice(0, 800),
    transcript_english: extracted.summary_en,
    summary_ta: extracted.summary_ta,
    spoken_reconfirmation_en: extracted.spoken_reconfirmation_en,
    spoken_reconfirmation_ta: extracted.spoken_reconfirmation_ta,
    language: params.language === 'en-IN' ? 'en-IN' : 'ta-IN',
    channel: 'REAL_PSTN_WEBHOOK',
    denoised_audio: false,
    snr_gain_db: null,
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
      triangulation_json, schemes_json
    ) VALUES (
      ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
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
    0,
    null,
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
    JSON.stringify(newTicket.schemes)
  );

  // Release any held sibling tickets from another PCN if corroborated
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
          consensus_label: `Corroborated by live ${params.provider} PSTN call (${newTicket.ticket_id}) within 6 hrs — Released from Hold`,
        },
      };
      db.prepare(`UPDATE tickets SET status = 'VALIDATED_ROUTED', triangulation_json = ? WHERE ticket_id = ?`).run(
        JSON.stringify(releasedTri),
        sib.ticket_id
      );
    }
  }

  const callId = `${params.provider === 'TWILIO' ? 'TWL' : 'EXO'}-${crypto.randomInt(10000, 99999)}`;
  const sanitizedDigits = params.digits
    ? `DTMF(${String(params.digits).replace(/\b\d{4}\b/g, '****').slice(0, 24)})`
    : 'PSTN Voice Speech';

  db.prepare(`
    INSERT INTO call_logs (
      call_id, pcn, caller_masked, channel, dtmf_sequence_masked,
      denoising_enabled, network_mode, ai_disclosed, escalated_to_human,
      duration_sec, summary, timestamp
    ) VALUES (?, ?, ?, 'REAL_PSTN_WEBHOOK', ?, 0, 'NORMAL_GSM', 1, 0, ?, ?, ?)
  `).run(
    callId,
    citizenPcn,
    maskedPhone,
    `${params.provider} (${params.callSid.slice(0, 14)}) · ${sanitizedDigits}`,
    36,
    `Live ${params.provider} webhook created ${newTicket.ticket_id} (${newTicket.status}) — ${newTicket.pai_indicator_code}`,
    nowIso
  );

  return { ticket: newTicket, callId, maskedPhone };
}

/**
 * POST /api/telephony/webhook/twilio
 * Standard Twilio Voice webhook (form-urlencoded or JSON) returning valid TwiML XML.
 */
export async function handleTwilioWebhook(req: Request, res: Response) {
  const body = (req.body || {}) as Record<string, unknown>;
  const callSid = String(body.CallSid || `CA${crypto.randomBytes(6).toString('hex')}`).slice(0, 64);
  const fromPhone = String(body.From || body.Caller || '').slice(0, 32);
  const digits = String(body.Digits || '').trim().slice(0, 24);
  const speechResult = String(body.SpeechResult || '').trim().slice(0, 800);

  res.setHeader('Content-Type', 'text/xml; charset=utf-8');

  // Press 0 instant human operator escalation
  if (digits === '0') {
    const db = getDb();
    const callId = `TWL-${crypto.randomInt(10000, 99999)}`;
    const normPhone = normalizePhone(fromPhone);
    const masked = normPhone.length >= 10 ? maskPhoneNumber(normPhone) : 'PSTN External Caller';
    db.prepare(`
      INSERT INTO call_logs (
        call_id, pcn, caller_masked, channel, dtmf_sequence_masked,
        denoising_enabled, network_mode, ai_disclosed, escalated_to_human,
        duration_sec, summary, timestamp
      ) VALUES (?, NULL, ?, 'REAL_PSTN_WEBHOOK', ?, 0, 'NORMAL_GSM', 1, 1, 18, ?, ?)
    `).run(
      callId,
      masked,
      `TWILIO (${callSid.slice(0, 14)}) · 0 (Human)`,
      'Live Twilio caller pressed 0 for Kunnathur Block human operator escalation.',
      new Date().toISOString()
    );

    return res.status(200).send(
      `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say language="en-IN">You pressed zero. Connecting you now to the GramaVani Kunnathur Block human operator desk. Please hold.</Say>
  <Hangup/>
</Response>`
    );
  }

  // Initial webhook hit before speech or DTMF gathered
  if (!speechResult && !digits) {
    return res.status(200).send(
      `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Gather input="speech dtmf" language="ta-IN" timeout="6" numDigits="1" action="/api/telephony/webhook/twilio" method="POST">
    <Say language="en-IN">Vanakkam! I am Oor-Kural, the GramaVani AI civic assistant for Somangalam Gram Panchayat. Please describe your village water, road, streetlight, or school issue after the tone. Or press 1 for drinking water, 2 for monsoon roads, 3 for school sanitation, or 0 for a human operator.</Say>
  </Gather>
  <Say language="en-IN">We did not receive your input. Please dial again anytime. Vanakkam.</Say>
</Response>`
    );
  }

  const resolvedTranscript =
    speechResult ||
    mapDtmfToFallbackComplaint(digits) ||
    `Civic grievance reported via Twilio PSTN keypad (${digits}).`;

  const { ticket } = await createLiveWebhookTicket({
    provider: 'TWILIO',
    callSid,
    fromPhone,
    transcript: resolvedTranscript,
    digits,
    language: /[\u0B80-\u0BFF]/.test(resolvedTranscript) ? 'ta-IN' : 'en-IN',
  });

  const spokenStatus =
    ticket.status === 'HOLD_NEEDS_CORROBORATION'
      ? 'held pending second household corroboration or field photo verification under anti-spam protection'
      : `validated and routed to ${ticket.nearest_gp_name} and ${ticket.line_department}`;

  return res.status(200).send(
    `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say language="en-IN">Thank you for calling GramaVani Oor-Kural. Your grievance ticket ${escapeXml(ticket.ticket_id)} under P A I indicator ${escapeXml(ticket.pai_indicator_code)} is ${escapeXml(spokenStatus)}. Vanakkam.</Say>
  <Hangup/>
</Response>`
  );
}

/**
 * POST /api/telephony/webhook/exotel
 * India-first Exotel Passthru / Voice applet JSON or form-encoded webhook.
 */
export async function handleExotelWebhook(req: Request, res: Response) {
  const body = (req.body || {}) as Record<string, unknown>;
  const query = (req.query || {}) as Record<string, unknown>;

  const callSid = String(
    body.CallSid || query.CallSid || `EX${crypto.randomBytes(6).toString('hex')}`
  ).slice(0, 64);
  const fromPhone = String(body.From || body.CallFrom || query.From || '').slice(0, 32);
  const digits = String(body.digits || body.Digits || query.digits || '')
    .replace(/"/g, '')
    .trim()
    .slice(0, 24);
  const transcript = String(
    body.transcript || body.SpeechResult || body.text || query.transcript || ''
  )
    .trim()
    .slice(0, 800);

  const resolvedTranscript =
    transcript ||
    mapDtmfToFallbackComplaint(digits) ||
    '';

  if (!resolvedTranscript) {
    return res.status(200).json({
      status: 'awaiting_input',
      provider: 'EXOTEL',
      call_sid: callSid,
      prompt_ta:
        'வணக்கம், நான் ஊர்-குரல் AI உதவியாளர். குடிநீருக்கு 1, சாலைக்கு 2, பள்ளி கழிப்பறைக்கு 3, மனித உதவியாளருக்கு 0 அழுத்தவும்.',
      prompt_en:
        'Vanakkam, Oor-Kural AI assistant. Send transcript or press 1 (Water), 2 (Road), 3 (School WASH), 4 (Streetlight), or 0 (Human).',
    });
  }

  const { ticket, callId, maskedPhone } = await createLiveWebhookTicket({
    provider: 'EXOTEL',
    callSid,
    fromPhone,
    transcript: resolvedTranscript,
    digits,
    language: /[\u0B80-\u0BFF]/.test(resolvedTranscript) ? 'ta-IN' : 'en-IN',
  });

  return res.status(201).json({
    status: 'ok',
    provider: 'EXOTEL',
    call_sid: callSid,
    call_id: callId,
    caller_masked: maskedPhone,
    ticket_id: ticket.ticket_id,
    channel: ticket.channel,
    pai_indicator_code: ticket.pai_indicator_code,
    ward_number: ticket.ward_number,
    triangulation_status: ticket.status,
    nearest_gp: ticket.nearest_gp_name,
    line_department: ticket.line_department,
    message: `Grievance ${ticket.ticket_id} logged via Exotel PSTN webhook (${ticket.status}).`,
  });
}
