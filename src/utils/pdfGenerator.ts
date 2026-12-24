import { jsPDF } from 'jspdf';
import type { Citizen, ResolvedLocation, Ticket } from '../types/gramavani';

interface PanchayatInfo {
  district: string;
  block: string;
  gram_panchayat: string;
  lgd_code?: string;
}

const UNICODE_NON_ASCII_REGEX = /[\u0B80-\u0BFF]|[^\x00-\x7F]/;

interface UnicodeTextOptions {
  fontSize?: number;
  fontWeight?: 'normal' | 'bold';
  color?: string;
  maxWidthMm?: number;
  lineHeightMm?: number;
}

/**
 * Renders pure ASCII/English via standard jsPDF Helvetica vector text, and automatically
 * renders Tamil / non-Latin Unicode strings via a 3x high-DPI off-screen HTML5 Canvas
 * so Tamil ligatures and vowel signs never garble inside downloaded PDFs.
 * Returns total vertical height consumed in mm.
 */
function drawUnicodeTextToPdf(
  doc: jsPDF,
  text: string,
  x: number,
  y: number,
  options: UnicodeTextOptions = {}
): number {
  const safeText = String(text || '');
  const fontSizePt = options.fontSize ?? 10;
  const fontWeight = options.fontWeight ?? 'normal';
  const color = options.color ?? '#0F172A';
  const maxWidthMm = options.maxWidthMm ?? 118;
  const lineHeightMm = options.lineHeightMm ?? fontSizePt * 0.52;

  const needsUnicodeCanvas =
    UNICODE_NON_ASCII_REGEX.test(safeText) && typeof document !== 'undefined';

  if (!needsUnicodeCanvas) {
    doc.setFont('helvetica', fontWeight);
    doc.setFontSize(fontSizePt);
    const wrapped = doc.splitTextToSize(safeText, maxWidthMm) as string[];
    doc.text(wrapped, x, y);
    return Math.max(lineHeightMm, wrapped.length * lineHeightMm);
  }

  const MM_TO_PX = 96 / 25.4;
  const PT_TO_PX = 96 / 72;
  const SCALE = 3;

  const fontPx = fontSizePt * PT_TO_PX;
  const lineHeightPx = Math.max(fontPx * 1.38, lineHeightMm * MM_TO_PX);
  const maxWidthPx = Math.max(40, maxWidthMm * MM_TO_PX);
  const fontCss = `${fontWeight} ${fontPx}px 'Noto Sans Tamil', 'Nirmala UI', 'Latha', 'Segoe UI', sans-serif`;

  const measureCanvas = document.createElement('canvas');
  const mCtx = measureCanvas.getContext('2d');
  if (!mCtx) {
    doc.setFont('helvetica', fontWeight);
    doc.setFontSize(fontSizePt);
    const wrapped = doc.splitTextToSize(safeText, maxWidthMm) as string[];
    doc.text(wrapped, x, y);
    return Math.max(lineHeightMm, wrapped.length * lineHeightMm);
  }
  mCtx.font = fontCss;

  // Word-wrap respecting explicit newlines and long unbroken tokens
  const lines: string[] = [];
  for (const para of safeText.split(/\r?\n/)) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (mCtx.measureText(candidate).width <= maxWidthPx) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        if (mCtx.measureText(word).width <= maxWidthPx) {
          current = word;
        } else {
          // Character-level fallback wrap for very long unbroken Tamil/code strings
          let chunk = '';
          for (const ch of Array.from(word)) {
            if (mCtx.measureText(chunk + ch).width > maxWidthPx && chunk) {
              lines.push(chunk);
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          current = chunk;
        }
      }
    }
    if (current) lines.push(current);
  }
  if (lines.length === 0) lines.push('');

  const padPx = 4;
  const widthPx = Math.ceil(maxWidthPx + padPx * 2);
  const heightPx = Math.ceil(lines.length * lineHeightPx + padPx * 2);

  const canvas = document.createElement('canvas');
  canvas.width = widthPx * SCALE;
  canvas.height = heightPx * SCALE;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    doc.setFont('helvetica', fontWeight);
    doc.setFontSize(fontSizePt);
    const wrapped = doc.splitTextToSize(safeText, maxWidthMm) as string[];
    doc.text(wrapped, x, y);
    return Math.max(lineHeightMm, wrapped.length * lineHeightMm);
  }

  ctx.scale(SCALE, SCALE);
  ctx.clearRect(0, 0, widthPx, heightPx);
  ctx.font = fontCss;
  ctx.fillStyle = color;
  ctx.textBaseline = 'top';

  lines.forEach((line, idx) => {
    ctx.fillText(line, padPx, padPx + idx * lineHeightPx);
  });

  const dataUrl = canvas.toDataURL('image/png');
  const widthMm = widthPx / MM_TO_PX;
  const heightMm = heightPx / MM_TO_PX;
  // Align top-rendered Tamil text neatly with jsPDF Helvetica baseline y
  const ascenderAdjustMm = (fontPx * 0.84 + padPx) / MM_TO_PX;
  doc.addImage(dataUrl, 'PNG', x - padPx / MM_TO_PX, y - ascenderAdjustMm, widthMm, heightMm);

  return Math.max(lineHeightMm, lines.length * (lineHeightPx / MM_TO_PX));
}

function addHeaderBanner(doc: jsPDF, title: string, subtitle: string, docCode: string) {
  doc.setFillColor(15, 23, 42); // Deep Civic Slate
  doc.rect(0, 0, 210, 30, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(title, 15, 13);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  drawUnicodeTextToPdf(doc, subtitle, 15, 20, {
    fontSize: 9,
    fontWeight: 'normal',
    color: '#FFFFFF',
    maxWidthMm: 180,
    lineHeightMm: 4.5,
  });
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Ref: ${docCode}  |  Generated: ${new Date().toLocaleString('en-IN')}`, 15, 26);

  doc.setTextColor(15, 23, 42);
}

function addFooterSeal(doc: jsPDF, note: string) {
  doc.setDrawColor(203, 213, 225);
  doc.line(15, 276, 195, 276);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(note, 15, 282);
  doc.text('GramaVani (Oor-Kural) · PAI 2.0 LSDG Theme 6 Civic Accountability Platform · DPDP Act 2023 Compliant', 15, 287);
}

/**
 * 1. e-Sevai / Voice Permanent Citizen Number (PCN) Identity Card PDF
 */
export function downloadPcnCardPdf(citizen: Citizen, issuedPin?: string): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const jurisdictionLabel = citizen.panchayat_name || 'Gram Panchayat';
  addHeaderBanner(
    doc,
    'GRAMAVANI (OOR-KURAL) — PERMANENT CITIZEN NUMBER CARD',
    `${jurisdictionLabel} · Offline KYC Identity Slip (Zero Raw Aadhaar Stored)`,
    citizen.pcn
  );

  // Outer Card Box
  doc.setDrawColor(29, 78, 216);
  doc.setLineWidth(0.6);
  doc.roundedRect(15, 38, 180, 118, 3, 3, 'S');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(29, 78, 216);
  doc.text(`PERMANENT CITIZEN NUMBER: ${citizen.pcn}`, 22, 49);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10);
  const rows: { label: string; val: string; unicode?: boolean }[] = [
    { label: 'Citizen Full Name:', val: citizen.full_name, unicode: true },
    { label: 'Age / Ward:', val: `${citizen.age} Years  ·  Ward ${citizen.ward_number}` },
    { label: 'Jurisdiction / GP:', val: jurisdictionLabel, unicode: true },
    { label: 'Auth Channel:', val: citizen.auth_channel },
    { label: 'Registered Contact:', val: citizen.masked_phone },
    { label: 'KYC Verification Proof:', val: citizen.dpdp_consent_version, unicode: true },
    { label: 'Privacy Seal:', val: 'ZERO RAW 12-DIGIT AADHAAR STORAGE VERIFIED (DPDP ACT 2023)' },
  ];

  let y = 59;
  for (const row of rows) {
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text(row.label, 22, y);

    if (row.unicode) {
      const hMm = drawUnicodeTextToPdf(doc, row.val, 72, y, {
        fontSize: 10,
        fontWeight: 'normal',
        color: '#0F172A',
        maxWidthMm: 116,
        lineHeightMm: 5.2,
      });
      y += hMm + 2.4;
    } else {
      doc.setFont('helvetica', 'normal');
      const wrapped = doc.splitTextToSize(row.val, 116) as string[];
      doc.text(wrapped, 72, y);
      y += wrapped.length * 5.2 + 2.4;
    }
  }

  // Highlighted Voice PIN Box
  const pinBoxY = Math.max(y + 2, 120);
  const pinBoxHeight = 28;
  if (issuedPin) {
    doc.setFillColor(239, 246, 255); // Soft Blue Highlight
    doc.setDrawColor(29, 78, 216);
  } else {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(148, 163, 184);
  }
  doc.setLineWidth(0.5);
  doc.roundedRect(22, pinBoxY, 166, pinBoxHeight, 2.5, 2.5, 'FD');

  if (issuedPin) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(29, 78, 216);
    doc.text(`4-Digit Voice PIN: ${issuedPin}`, 28, pinBoxY + 10);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(30, 58, 138);
    const pinNote = doc.splitTextToSize(
      'Keep this PIN private. Stored strictly as a salted scrypt hash (****) in the Panchayat registry.',
      154
    ) as string[];
    doc.text(pinNote, 28, pinBoxY + 17);
  } else {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(51, 65, 85);
    doc.text('4-Digit Voice PIN: ****', 28, pinBoxY + 10);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    const encNote = doc.splitTextToSize(
      'Encrypted — use e-Sevai Unlock & Reissue PIN to generate a printable PIN.',
      154
    ) as string[];
    doc.text(encNote, 28, pinBoxY + 17);
  }

  const instStartY = Math.max(pinBoxY + pinBoxHeight + 14, 166);
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('How to File & Verify Grievances Without a Smartphone:', 15, instStartY);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  const instructions = [
    '1. Dial Toll-Free 1800-425-6000 from any button phone, neighbor phone, or Panchayat landline.',
    '2. Speak or enter your 4-digit PCN suffix and your unique 4-digit Voice PIN (masked as **** in all logs).',
    '3. Describe your village infrastructure issue in Tamil or English. Press 0 anytime for a human operator.',
    '4. Officials cannot close your ticket until you confirm restoration on the outbound verification call (14-day warranty).',
  ];
  let iy = instStartY + 8;
  for (const line of instructions) {
    doc.text(doc.splitTextToSize(line, 180), 15, iy);
    iy += 9;
  }

  addFooterSeal(doc, `Issued for ${citizen.pcn} · Zero Raw Aadhaar digits collected or persisted.`);
  doc.save(`GramaVani_PCN_${citizen.pcn}.pdf`);
}

/**
 * 2. SabhaSaar Gram Sabha Social Audit Agenda Docket PDF
 */
export function downloadSabhaSaarPdf(ticket: Ticket, panchayat: PanchayatInfo): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const docketId = ticket.sabhasaar_agenda_id || `SABHASAAR-TN-KPM-${ticket.ticket_id.slice(-4)}`;

  addHeaderBanner(
    doc,
    'SABHASAAR — GRAM SABHA SOCIAL AUDIT AGENDA DOCKET',
    `${panchayat.gram_panchayat} · ${panchayat.block} Block · ${panchayat.district} District (PAI 2.0 Theme 6)`,
    docketId
  );

  let y = 42;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('1. Mandatory Public Audit Item Details', 15, y);
  y += 7;

  doc.setFontSize(9.5);
  const details: [string, string][] = [
    ['Grievance Ticket ID:', ticket.ticket_id],
    ['Citizen PCN (Masked):', `${ticket.pcn} (${ticket.citizen_name}, Ward ${ticket.ward_number})`],
    ['Official PAI 2.0 Indicator:', `${ticket.pai_indicator_code} — ${ticket.pai_indicator_name}`],
    ['Category:', ticket.category],
    ['SLA Breach Status:', `${ticket.sla_days_elapsed} days elapsed vs ${ticket.sla_limit_days}-day service guarantee (Tier ${ticket.escalation_tier})`],
    ['PAI Score Consequence:', 'Tier 2 automatic -6.0 pt Live Uptime deduction applied to Theme 6 Scorecard'],
    ['Gram Panchayat Authority:', ticket.panchayat_role],
    ['Line Department Co-Assignee:', ticket.line_department],
    ['Routing Coordinates:', `${ticket.nearest_gp_name} -> ${ticket.nearest_block_name}`],
  ];

  for (const [k, v] of details) {
    doc.setFont('helvetica', 'bold');
    doc.text(k, 15, y);
    doc.setFont('helvetica', 'normal');
    const lines = doc.splitTextToSize(v, 128);
    doc.text(lines, 68, y);
    y += lines.length * 4.8 + 2.5;
  }

  y += 4;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('2. Citizen Voice Record & 3-Layer Triangulation Findings', 15, y);
  y += 7;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);

  const findings = [
    `Reported Issue: ${ticket.transcript_english}`,
    `Layer 1 (Spatial GIS / SAR): ${ticket.triangulation.layer1_spatial.summary}`,
    `Layer 2 (Utility & Crowd Consensus): ${ticket.triangulation.layer2_consensus.consensus_label} — ${ticket.triangulation.layer2_consensus.utility_summary}`,
    `Layer 3 (Institutional Photo / BRP Audit): ${ticket.triangulation.layer3_institutional.status} — ${ticket.triangulation.layer3_institutional.brp_audit_reason}`,
  ];
  for (const f of findings) {
    const wrapped = doc.splitTextToSize(f, 180);
    doc.text(wrapped, 15, y);
    y += wrapped.length * 4.8 + 3;
  }

  y += 4;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('3. Matched Central & Tamil Nadu O&M Grants for Immediate Sanction', 15, y);
  y += 7;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  for (const s of ticket.schemes) {
    const line = `• ${s.scheme_name} (${s.eligible_cap_inr}): ${s.utilization_note}`;
    const wrapped = doc.splitTextToSize(line, 180);
    doc.text(wrapped, 15, y);
    y += wrapped.length * 4.8 + 2.5;
  }

  y += 5;
  doc.setFillColor(248, 250, 252);
  doc.rect(15, y, 180, 22, 'F');
  doc.setDrawColor(203, 213, 225);
  doc.rect(15, y, 180, 22, 'S');
  doc.setFont('helvetica', 'bold');
  doc.text('Gram Sabha Resolution Requirement:', 19, y + 7);
  doc.setFont('helvetica', 'normal');
  doc.text(
    doc.splitTextToSize(
      'To be read aloud at the next scheduled Gram Sabha sitting. Responsible Line Department Engineer and Panchayat Secretary shall record the confirmed completion date and grant voucher reference in SabhaSaar minutes.',
      172
    ),
    19,
    y + 13
  );

  addFooterSeal(doc, `SabhaSaar Docket ${docketId} · Linked to Ticket ${ticket.ticket_id}`);
  doc.save(`SabhaSaar_Audit_${ticket.ticket_id}.pdf`);
}

/**
 * 3. Citizen-Consented RTI Form A Application (Section 6(1), RTI Act 2005) PDF
 */
export function downloadRtiFormAPdf(ticket: Ticket, panchayat: PanchayatInfo): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const rtiRef = ticket.rti_draft_ref || `RTI-TN-KPM-${ticket.ticket_id.slice(-4)}-${new Date().getFullYear()}`;

  addHeaderBanner(
    doc,
    'APPLICATION FOR INFORMATION UNDER SECTION 6(1) — RTI ACT, 2005',
    'Form A · Citizen-Consented Tier 3 Statutory Escalation (Tamil Nadu Rural Local Bodies)',
    rtiRef
  );

  let y = 42;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('To:', 15, y);
  doc.setFont('helvetica', 'normal');
  doc.text(
    doc.splitTextToSize(
      `The Public Information Officer (PIO),\n${ticket.line_department} / Block Development Office (${panchayat.block} Block),\n${panchayat.district} District, Tamil Nadu.`,
      165
    ),
    28,
    y
  );

  y += 24;
  const fields: [string, string][] = [
    ['1. Applicant Name & PCN:', `${ticket.citizen_name}  (Permanent Citizen Number: ${ticket.pcn})`],
    ['2. Address:', `Ward ${ticket.ward_number}, ${panchayat.gram_panchayat}, ${panchayat.block} Block, ${panchayat.district} District`],
    ['3. Consent Audit:', 'Explicit citizen voice/DTMF opt-in consent recorded via GramaVani Tier 3 Escalation'],
    ['4. Reference Grievance:', `Ticket ${ticket.ticket_id} (${ticket.pai_indicator_code}: ${ticket.category})`],
    ['5. SLA Breach Timeline:', `${ticket.sla_days_elapsed} days elapsed beyond ${ticket.sla_limit_days}-day statutory service guarantee`],
  ];

  doc.setFontSize(9.5);
  for (const [label, val] of fields) {
    doc.setFont('helvetica', 'bold');
    doc.text(label, 15, y);
    doc.setFont('helvetica', 'normal');
    const wrapped = doc.splitTextToSize(val, 128);
    doc.text(wrapped, 66, y);
    y += wrapped.length * 4.8 + 3;
  }

  y += 5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('Particulars of Information Requested:', 15, y);
  y += 7;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);

  const questions = [
    `(a) Certified copies of daily progress reports, site inspection notes, and work orders issued for Grievance Ticket ${ticket.ticket_id} concerning "${ticket.transcript_english}" (GIS Asset: ${ticket.asset_id || 'Ward Asset'}).`,
    `(b) Details of eligible O&M funds sanctioned or remaining unutilized under ${ticket.schemes[0]?.scheme_name || '16th Finance Commission Tied/Untied Grants'} for this Gram Panchayat during the current financial year.`,
    `(c) Name, designation, and official contact of the officer responsible for the ${ticket.sla_days_elapsed}-day delay beyond the stipulated ${ticket.sla_limit_days}-day resolution SLA, and action taken on the SabhaSaar Social Audit notice (${ticket.sabhasaar_agenda_id || 'Pending Docket'}).`,
    `(d) Expected date of physical restoration and citizen verification confirmation.`,
  ];

  for (const q of questions) {
    const wrapped = doc.splitTextToSize(q, 180);
    doc.text(wrapped, 15, y);
    y += wrapped.length * 5 + 3.5;
  }

  y += 8;
  doc.setFont('helvetica', 'bold');
  doc.text('Fee Exemption Note:', 15, y);
  doc.setFont('helvetica', 'normal');
  doc.text(
    doc.splitTextToSize(
      'BPL/eligible rural applicants are exempt under Section 7(5) of the RTI Act, 2005; otherwise standard Rs. 10/- Tamil Nadu RTI fee applies. Please furnish information within 30 days (or 48 hours where life/essential drinking water is affected).',
      180
    ),
    15,
    y + 6
  );

  y += 28;
  doc.text(`Date: ${new Date().toLocaleDateString('en-IN')}`, 15, y);
  doc.text(`Signature / Voice-Verified PCN: ${ticket.pcn}`, 115, y);

  addFooterSeal(doc, `RTI Reference ${rtiRef} · Pre-filled strictly upon explicit citizen opt-in consent.`);
  doc.save(`RTI_FormA_${ticket.ticket_id}.pdf`);
}

/**
 * 4. Permanent Lok Adalat & NALSA Free Legal Aid (Helpline 15100) Referral Packet PDF
 */
export function downloadLokAdalatPacketPdf(ticket: Ticket, panchayat: PanchayatInfo): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const nalsaRef = ticket.nalsa_referral_ref || `NALSA-PLA-15100-${ticket.ticket_id.slice(-4)}`;

  addHeaderBanner(
    doc,
    'PERMANENT LOK ADALAT & NALSA (15100) PUBLIC UTILITY REFERRAL PACKET',
    'Section 22C Legal Services Authorities Act, 1987 · Tier 4 Citizen-Consented Escalation',
    nalsaRef
  );

  let y = 42;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('District Legal Services Authority (DLSA) / Permanent Lok Adalat Filing Summary', 15, y);
  y += 8;

  const rows: [string, string][] = [
    ['Referral Reference:', nalsaRef],
    ['NALSA Toll-Free Helpline:', '15100 (Free Legal Aid — Zero Court Fee)'],
    ['Applicant (Citizen PCN):', `${ticket.citizen_name} · ${ticket.pcn} · Ward ${ticket.ward_number}`],
    ['Jurisdiction:', `${panchayat.gram_panchayat}, ${panchayat.block} Block, ${panchayat.district} District, Tamil Nadu`],
    ['Public Utility Service:', `${ticket.pai_indicator_code} — ${ticket.category}`],
    ['Respondent Authorities:', `1) ${ticket.panchayat_role}\n2) ${ticket.line_department}`],
    ['Grievance & SLA Proof:', `Ticket ${ticket.ticket_id} unresolved for ${ticket.sla_days_elapsed} days (SLA: ${ticket.sla_limit_days} days)`],
    ['Prior Escalation Record:', `Tier 1 BDO Alert + Tier 2 SabhaSaar (${ticket.sabhasaar_agenda_id || 'Issued'}) + Tier 3 RTI (${ticket.rti_draft_ref || 'Optional'})`],
  ];

  doc.setFontSize(9.5);
  for (const [label, val] of rows) {
    doc.setFont('helvetica', 'bold');
    doc.text(label, 15, y);
    doc.setFont('helvetica', 'normal');
    const wrapped = doc.splitTextToSize(val, 128);
    doc.text(wrapped, 66, y);
    y += wrapped.length * 5 + 2.5;
  }

  y += 5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('Statement of Verified Ground Truth & Relief Sought:', 15, y);
  y += 7;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);

  const body = [
    `1. Citizen Voice Complaint: "${ticket.transcript_english}"`,
    `2. Triangulated Evidence: ${ticket.triangulation.layer1_spatial.summary} | ${ticket.triangulation.layer2_consensus.consensus_label}.`,
    `3. Relief Requested: Conciliation and binding direction under Section 22C of the Legal Services Authorities Act, 1987 for immediate restoration of the public utility service using matched grants (${ticket.schemes[0]?.scheme_name || '16th Finance Commission Grants'}) with mandatory citizen-verified closure.`,
  ];
  for (const p of body) {
    const wrapped = doc.splitTextToSize(p, 180);
    doc.text(wrapped, 15, y);
    y += wrapped.length * 5 + 3.5;
  }

  addFooterSeal(doc, `NALSA Referral Packet ${nalsaRef} · Free legal aid available 24x7 via Helpline 15100.`);
  doc.save(`NALSA_LokAdalat_Packet_${ticket.ticket_id}.pdf`);
}

/**
 * 5. Panchayat Landline Grievance Acknowledgement & Dispatch Slip PDF
 */
export function downloadLandlineAcknowledgementPdf(
  ticket: Ticket,
  citizen?: Citizen | null,
  resolvedLocation?: ResolvedLocation | null
): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const locationHeader = resolvedLocation
    ? `${resolvedLocation.nearest_gp.gp_name} · ${resolvedLocation.nearest_gp.block_name} Block · ${resolvedLocation.nearest_gp.district} District`
    : citizen?.panchayat_name || ticket.panchayat_name || ticket.nearest_gp_name;

  const createdDate = new Date(ticket.created_at || Date.now());
  const slaDeadlineDate = new Date(
    createdDate.getTime() + (ticket.sla_limit_days || 5) * 24 * 60 * 60 * 1000
  );
  const slaDeadlineLabel = `${ticket.sla_limit_days} Days (${ticket.sla_limit_days * 24} hrs) · Due by ${slaDeadlineDate.toLocaleDateString('en-IN')}`;

  addHeaderBanner(
    doc,
    'GRAMAVANI (OOR-KURAL) — LANDLINE GRIEVANCE ACKNOWLEDGEMENT SLIP',
    `${locationHeader} · Voice-Callback & Physical Dispatch Receipt`,
    ticket.ticket_id
  );

  doc.setDrawColor(15, 118, 110);
  doc.setLineWidth(0.6);
  doc.roundedRect(15, 38, 180, 128, 3, 3, 'S');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 118, 110);
  doc.text(`GRIEVANCE TICKET ID: ${ticket.ticket_id}`, 22, 49);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10);
  const spokenSummary =
    ticket.transcript_original && ticket.transcript_original !== ticket.transcript_english
      ? `${ticket.transcript_original} (${ticket.transcript_english})`
      : ticket.transcript_english || ticket.transcript_original;

  const rows: { label: string; val: string; unicode?: boolean }[] = [
    { label: 'Jurisdiction:', val: locationHeader, unicode: true },
    { label: 'Citizen Name:', val: citizen?.full_name || ticket.citizen_name, unicode: true },
    { label: 'Citizen PCN:', val: ticket.pcn },
    { label: 'Ward Number:', val: `Ward ${ticket.ward_number}` },
    { label: 'Issue Category:', val: `${ticket.pai_indicator_code} — ${ticket.category}` },
    { label: 'Reported Issue:', val: spokenSummary, unicode: true },
    { label: 'Current Status:', val: ticket.status.replace(/_/g, ' '), unicode: true },
    { label: 'SLA Deadline:', val: slaDeadlineLabel },
    { label: 'Line Department:', val: ticket.line_department },
    { label: 'Dispatch Mode:', val: 'e-Sevai Desk Printout / Optional Gramin Dak Sevak Home Delivery' },
    { label: 'Notification Mode:', val: 'Automated Tamil Voice Callback (No Mobile SMS Required)' },
  ];

  let y = 59;
  for (const row of rows) {
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text(row.label, 22, y);

    if (row.unicode) {
      const hMm = drawUnicodeTextToPdf(doc, row.val, 72, y, {
        fontSize: 9.5,
        fontWeight: 'normal',
        color: '#0F172A',
        maxWidthMm: 116,
        lineHeightMm: 4.9,
      });
      y += hMm + 2.2;
    } else {
      doc.setFont('helvetica', 'normal');
      const wrapped = doc.splitTextToSize(row.val, 116) as string[];
      doc.text(wrapped, 72, y);
      y += wrapped.length * 4.9 + 2.2;
    }
  }

  y = Math.max(y + 10, 174);
  doc.setFillColor(248, 250, 252);
  doc.rect(15, y, 180, 42, 'F');
  doc.setDrawColor(203, 213, 225);
  doc.rect(15, y, 180, 42, 'S');

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('How to Check Your Complaint Status From Any Landline or Button Phone:', 20, y + 9);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  const steps = [
    '1. Dial Toll-Free 1800-425-6000 from the Panchayat Landline or any shared phone.',
    '2. Press 2 (Existing PCN) -> Enter last 4 digits of your PCN -> Enter your 4-digit Voice PIN.',
    '3. Press 2 (Check Status) to hear live resolution progress & SLA countdown in Tamil or English.',
  ];
  let sy = y + 18;
  for (const line of steps) {
    doc.text(doc.splitTextToSize(line, 170), 20, sy);
    sy += 7.5;
  }

  addFooterSeal(
    doc,
    `Landline Acknowledgement Slip for ${ticket.ticket_id} (${ticket.pcn}) · Automated Voice Callback Queued.`
  );
  doc.save(`GramaVani_Landline_Slip_${ticket.ticket_id}.pdf`);
}

export interface GpdpProposalData {
  panchayat_name: string;
  financial_year: string;
  total_estimated_budget_inr: number;
  total_citizen_complaints_analyzed: number;
  proposals: {
    rank: number;
    ward_number: number;
    work_title_en: string;
    work_title_ta: string;
    complaint_volume: number;
    recommended_scheme: string;
    estimated_cost_inr: number;
    priority_tier: string;
  }[];
}

export function generateGpdpProposalPdf(draftData: GpdpProposalData): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  addHeaderBanner(
    doc,
    'GRAM PANCHAYAT DEVELOPMENT PLAN (GPDP) — AUTO-MAPPED BUDGET PROPOSAL',
    `${draftData.panchayat_name} · Financial Year ${draftData.financial_year} · Scheme-Mapped Infrastructure Works`,
    `GPDP-2026-${draftData.panchayat_name.slice(0, 3).toUpperCase()}`
  );

  let y = 42;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('1. Summary of Citizen Voice Complaints & Estimated Outlay', 15, y);
  y += 7;

  doc.setFontSize(9.5);
  const summaryRows: [string, string][] = [
    ['Gram Panchayat:', draftData.panchayat_name],
    ['Financial Year:', draftData.financial_year],
    ['Total Complaints Analyzed:', `${draftData.total_citizen_complaints_analyzed} citizen grievance tickets`],
    ['Total Proposed Budget:', `₹${draftData.total_estimated_budget_inr.toLocaleString('en-IN')} (Mapped to Central & State Grants)`],
  ];

  for (const [k, v] of summaryRows) {
    doc.setFont('helvetica', 'bold');
    doc.text(k, 15, y);
    doc.setFont('helvetica', 'normal');
    doc.text(v, 68, y);
    y += 6;
  }

  y += 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('2. Ranked Scheme-Mapped GPDP Infrastructure Proposals', 15, y);
  y += 8;

  for (const prop of draftData.proposals) {
    if (y > 250) {
      doc.addPage();
      y = 20;
    }
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(15, y, 180, 26, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(29, 78, 216);
    doc.text(`Rank #${prop.rank} · Ward ${prop.ward_number} (${prop.priority_tier})`, 19, y + 6);

    doc.setFont('helvetica', 'normal');
    drawUnicodeTextToPdf(doc, prop.work_title_ta, 19, y + 11, {
      fontSize: 9.5,
      fontWeight: 'bold',
      color: '#0F172A',
      maxWidthMm: 140,
      lineHeightMm: 4.5,
    });

    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(`Scheme: ${prop.recommended_scheme}  ·  Complaints: ${prop.complaint_volume}  ·  Est. Cost: ₹${prop.estimated_cost_inr.toLocaleString('en-IN')}`, 19, y + 21);

    y += 30;
  }

  addFooterSeal(doc, `GPDP Work Proposal for ${draftData.panchayat_name} (${draftData.financial_year}) · Generated via GramaVani PAI 2.0.`);
  doc.save(`GPDP_Proposal_${draftData.panchayat_name}_${draftData.financial_year}.pdf`);
}

export interface GramSabhaAgendaItem {
  agenda_serial: number;
  ticket_id: string;
  ward_number: number;
  category: string;
  citizen_name: string;
  upvote_count: number;
  gram_sabha_escalated: boolean;
  gram_sabha_reason: string;
  line_department: string;
  status: string;
}

export interface GramSabhaAgendaData {
  panchayat_name: string;
  statutory_gram_sabha_date: string;
  total_escalated_items: number;
  agenda_items: GramSabhaAgendaItem[];
}

export function generateGramSabhaResolutionPdf(agendaData: GramSabhaAgendaData): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  addHeaderBanner(
    doc,
    'TAMIL NADU GRAM SABHA STATUTORY AGENDA & RESOLUTION SHEET',
    'Government of Tamil Nadu · Rural Development & Panchayat Raj Department · PAI 2.0 Social Audit',
    `GS-AGENDA-${new Date().getFullYear()}`
  );

  let y = 42;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('1. Statutory Meeting & Panchayat Metadata', 15, y);
  y += 7;

  doc.setFontSize(9.5);
  const metaRows: [string, string][] = [
    ['Gram Panchayat:', agendaData.panchayat_name],
    ['Statutory Occasion:', 'Republic Day / May Day / Independence Day / Gandhi Jayanti Gram Sabha'],
    ['Next Statutory Date:', agendaData.statutory_gram_sabha_date],
    ['Total Escalated Items:', `${agendaData.total_escalated_items} community verified & threshold-escalated grievances`],
  ];

  for (const [k, v] of metaRows) {
    doc.setFont('helvetica', 'bold');
    doc.text(k, 15, y);
    doc.setFont('helvetica', 'normal');
    doc.text(v, 68, y);
    y += 6;
  }

  y += 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('2. Numbered Resolution Table (Gram Sabha Social Audit)', 15, y);
  y += 8;

  if (agendaData.agenda_items.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.text('No items currently escalated to Gram Sabha agenda. All ward grievances within SLA.', 15, y);
    y += 10;
  } else {
    for (const item of agendaData.agenda_items) {
      if (y > 230) {
        doc.addPage();
        y = 20;
      }
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(203, 213, 225);
      doc.roundedRect(15, y, 180, 32, 2, 2, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(29, 78, 216);
      doc.text(`GS-RES-${String(item.agenda_serial).padStart(2, '0')} · Ticket ${item.ticket_id} (Ward ${item.ward_number})`, 19, y + 6);

      doc.setFont('helvetica', 'normal');
      drawUnicodeTextToPdf(doc, `Issue: ${item.category}`, 19, y + 11, {
        fontSize: 9,
        fontWeight: 'normal',
        color: '#0F172A',
        maxWidthMm: 140,
        lineHeightMm: 4.2,
      });

      doc.setFontSize(8.5);
      doc.setTextColor(71, 85, 105);
      doc.text(`Trigger: ${item.gram_sabha_reason}  ·  Supporters: 👥 ${item.upvote_count} Citizens  ·  Dept: ${item.line_department}`, 19, y + 21);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(15, 23, 42);
      doc.text('[  ] Approved for Action      [  ] Referred to BDO', 19, y + 27);

      y += 36;
    }
  }

  if (y > 220) {
    doc.addPage();
    y = 20;
  }

  y += 10;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Official Signatures & Committee Attestation:', 15, y);
  y += 12;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text('____________________________________', 15, y);
  doc.text('____________________________________', 115, y);
  y += 5;
  doc.text('Panchayat President', 15, y);
  doc.text('Panchayat Secretary', 115, y);

  y += 14;
  doc.text('____________________________________', 15, y);
  y += 5;
  doc.text('Gram Sabha Ward Observer / BRP', 15, y);

  addFooterSeal(doc, `Gram Sabha Resolution Sheet for ${agendaData.panchayat_name} · Generated via GramaVani PAI 2.0.`);
  doc.save(`GramSabha_Resolution_Sheet_${agendaData.panchayat_name.replace(/\s+/g, '_')}.pdf`);
}


