import { jsPDF } from 'jspdf';

export interface CagAuditShieldPdfInput {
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
  shg_verdict: string;
  audit_status: string;
  shield_hash: string | null;
  notes: string | null;
  verified_at: string | null;
}

export interface WelfareSlipPdfInput {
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
  status: string;
  delivered_by: string | null;
  updated_at: string;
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
 * Exact Tamil-safe 3x high-DPI off-screen HTML5 Canvas renderer matching src/utils/pdfGenerator.ts.
 * Prevents Tamil vowel/ligature & Indian Rupee (₹) glyph corruption in jsPDF.
 */
function drawStage3UnicodeText(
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
  const ascenderAdjustMm = (fontPx * 0.84 + padPx) / MM_TO_PX;
  doc.addImage(dataUrl, 'PNG', x - padPx / MM_TO_PX, y - ascenderAdjustMm, widthMm, heightMm);

  return Math.max(lineHeightMm, lines.length * (lineHeightPx / MM_TO_PX));
}

/**
 * 1. Mahalir Thittam PLF Social Audit & CAG Audit Shield Verification Certificate PDF
 */
export function downloadCagAuditShieldPdf(audit: CagAuditShieldPdfInput): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const isVerified = audit.audit_status === 'CAG_SHIELD_VERIFIED';
  const isContested = audit.audit_status === 'CONTESTED_CLOSURE';

  // Bilingual Header Banner
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 210, 38, 'F');

  drawStage3UnicodeText(
    doc,
    'மகளிர் திட்டம் ஊராட்சி அளவிலான கூட்டமைப்பு (PLF) சமூகத் தணிக்கை & CAG பாதுகாப்புச் சான்றிதழ்',
    14,
    10.5,
    {
      fontSize: 9.2,
      fontWeight: 'bold',
      color: '#F8FAFC',
      maxWidthMm: 182,
      lineHeightMm: 4.8,
    }
  );

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.8);
  doc.text(
    'Mahalir Thittam PLF Social Audit & CAG Audit Shield Verification Certificate',
    14,
    24
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(203, 213, 225);
  doc.text(
    `Audit Code: ${audit.audit_code}  |  Ticket Ref: ${audit.ticket_ref}  |  Issued: ${new Date().toLocaleString('en-IN')}`,
    14,
    32
  );

  let y = 46;

  // Prominent Verification Status Stamp Box
  if (isVerified) {
    doc.setFillColor(236, 253, 245);
    doc.setDrawColor(5, 150, 105);
  } else if (isContested) {
    doc.setFillColor(254, 242, 242);
    doc.setDrawColor(185, 28, 28);
  } else {
    doc.setFillColor(255, 251, 235);
    doc.setDrawColor(217, 119, 6);
  }
  doc.setLineWidth(0.8);
  doc.roundedRect(14, y, 182, 22, 2.5, 2.5, 'FD');

  const stampText = isVerified
    ? 'SOCIAL AUDIT & CAG SHIELD VERIFIED ✓'
    : isContested
      ? 'CONTESTED CLOSURE — PAYMENT BLOCKED'
      : 'AWAITING FINAL PLF SHG VOICE VERDICT';
  const stampColor = isVerified ? '#047857' : isContested ? '#B91C1C' : '#B45309';

  drawStage3UnicodeText(doc, stampText, 20, y + 8.5, {
    fontSize: 11.5,
    fontWeight: 'bold',
    color: stampColor,
    maxWidthMm: 170,
    lineHeightMm: 5.5,
  });

  const stampSub = isVerified
    ? `Tamper-Evident Shield Hash: ${audit.shield_hash || 'VERIFIED'}  ·  Verified At (IST): ${audit.verified_at || new Date().toISOString()}`
    : isContested
      ? 'Independent ward peer poll & PLF SHG committee contested work completion. Unilateral closure & disbursement blocked.'
      : 'Pending final PLF 5-Member SHG Social Audit Convener confirmation.';

  drawStage3UnicodeText(doc, stampSub, 20, y + 16, {
    fontSize: 8.2,
    fontWeight: 'normal',
    color: '#334155',
    maxWidthMm: 170,
    lineHeightMm: 4,
  });

  y += 30;

  // Section 1: Gram Panchayat & Audited Work Details
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('1. Gram Panchayat Jurisdiction & Audited Public Work Record', 14, y);
  y += 5;

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.4);
  doc.roundedRect(14, y, 182, 62, 2, 2, 'FD');

  const rows: { label: string; value: string; unicode?: boolean }[] = [
    { label: 'Audit Code / Ticket:', value: `${audit.audit_code}  ·  Linked Grievance: ${audit.ticket_ref}` },
    {
      label: 'Gram Panchayat / Ward:',
      value: `${audit.panchayat_name} (${audit.panchayat_code})  ·  Ward ${audit.ward_number}`,
    },
    { label: 'Work Title (English):', value: audit.work_title_en },
    { label: 'Work Title (தமிழ்):', value: audit.work_title_ta, unicode: true },
    { label: 'PLF Audit Committee:', value: audit.plf_committee_name, unicode: true },
    {
      label: 'Certified SHG Auditor:',
      value: `${audit.shg_auditor_name}  ·  ${audit.shg_group_name}`,
    },
  ];

  let ry = y + 8;
  for (const r of rows) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.6);
    doc.setTextColor(71, 85, 105);
    doc.text(r.label, 18, ry);
    if (r.unicode) {
      const h = drawStage3UnicodeText(doc, r.value, 60, ry, {
        fontSize: 8.8,
        fontWeight: 'normal',
        color: '#0F172A',
        maxWidthMm: 130,
        lineHeightMm: 4.4,
      });
      ry += Math.max(7.2, h + 1.8);
    } else {
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(15, 23, 42);
      const wrapped = doc.splitTextToSize(r.value, 130) as string[];
      doc.text(wrapped, 60, ry);
      ry += Math.max(7.2, wrapped.length * 4.4 + 2);
    }
  }

  y = Math.max(y + 68, ry + 6);

  // Section 2: 3-Peer Independent Ward Voice Poll & SHG Findings
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('2. Independent 3-Peer Ward Voice Poll & Social Audit Findings', 14, y);
  y += 5;

  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(14, y, 182, 46, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text(
    `3-Peer Independent Household Poll Tally:   ${audit.peer_confirm_count}/3 Confirmed   |   ${audit.peer_dispute_count}/3 Disputed   |   SHG Verdict: ${audit.shg_verdict}`,
    18,
    y + 9
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text('Tamper-Evident CAG Shield Hash:', 18, y + 17);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(isVerified ? 4 : 185, isVerified ? 120 : 28, isVerified ? 87 : 28);
  doc.text(
    audit.shield_hash || 'NOT ISSUED — CONTESTED OR PENDING SOCIAL AUDIT',
    72,
    y + 17
  );

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(71, 85, 105);
  doc.text('Social Audit Verification Notes:', 18, y + 25);
  drawStage3UnicodeText(
    doc,
    audit.notes ||
      'Verified independently under Tamil Nadu G.O. 125 Mahalir Thittam PLF Social Audit guidelines.',
    18,
    y + 31.5,
    {
      fontSize: 8.6,
      fontWeight: 'normal',
      color: '#0F172A',
      maxWidthMm: 172,
      lineHeightMm: 4.3,
    }
  );

  y += 54;

  // Legal / Audit Shield Protections Clause
  doc.setFillColor(239, 246, 255);
  doc.setDrawColor(147, 197, 253);
  doc.roundedRect(14, y, 182, 18, 2, 2, 'FD');
  drawStage3UnicodeText(
    doc,
    'CAG Audit Shield Assurance: This certificate binds independent 2G citizen peer voice verification with Mahalir Thittam PLF 5-member SHG attestation (G.O. 125), protecting honest Gram Panchayat Secretaries against frivolous complaints while preventing phantom closures.',
    18,
    y + 6.5,
    {
      fontSize: 8.2,
      fontWeight: 'normal',
      color: '#1E3A8A',
      maxWidthMm: 174,
      lineHeightMm: 4.2,
    }
  );

  // Official Sign-off Lines
  const sigY = Math.max(y + 42, 240);
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('3. Statutory Sign-Off & Social Audit Attestation', 14, sigY - 12);

  const signers = [
    { x: 14, title: 'PLF Social Audit Convener', sub: `${audit.shg_auditor_name} (${audit.shg_group_name})` },
    { x: 76, title: 'GP Secretary', sub: `${audit.panchayat_name}` },
    { x: 138, title: 'Village Panchayat President', sub: `${audit.panchayat_name}` },
  ];

  doc.setDrawColor(100, 116, 139);
  doc.setLineWidth(0.35);
  for (const s of signers) {
    doc.line(s.x, sigY, s.x + 54, sigY);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(s.title, s.x, sigY + 5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.6);
    doc.setTextColor(71, 85, 105);
    doc.text(doc.splitTextToSize(s.sub, 54) as string[], s.x, sigY + 9.5);
  }

  // Footer
  doc.setDrawColor(203, 213, 225);
  doc.line(14, 276, 196, 276);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Certificate ${audit.audit_code}  ·  Hash: ${audit.shield_hash || 'PENDING'}  ·  TN Mahalir Thittam PLF G.O. 125`,
    14,
    281.5
  );
  doc.text(
    'GramaVani (Oor-Kural) v3.0C · Independent SHG Social Audit & CAG Audit Shield Sidecar',
    14,
    286.5
  );

  doc.save(`CAG_Audit_Shield_${audit.audit_code.replace(/[^A-Za-z0-9_-]/g, '_')}.pdf`);
}

/**
 * 2. Doorstep Welfare Entitlement Eligibility Slip PDF (Complaint-to-Benefit Saturation)
 */
export function downloadWelfareEligibilitySlipPdf(slip: WelfareSlipPdfInput): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });

  // Bilingual Header Banner
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 210, 38, 'F');

  drawStage3UnicodeText(
    doc,
    'இல்லம் தேடி நலத்திட்டத் தகுதிச் சீட்டு · இ-சேவை மையம்',
    14,
    11,
    {
      fontSize: 10.5,
      fontWeight: 'bold',
      color: '#F8FAFC',
      maxWidthMm: 182,
      lineHeightMm: 5,
    }
  );

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text(
    'Doorstep Welfare Entitlement Eligibility Slip — Complaint-to-Benefit Saturation',
    14,
    23.5
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(203, 213, 225);
  doc.text(
    `Slip Code: ${slip.slip_code}  |  Citizen PCN: ${slip.pcn_number}  |  Generated: ${new Date().toLocaleString('en-IN')}`,
    14,
    31.5
  );

  let y = 46;

  // Highlighted Matched Welfare Benefit Box
  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(16, 185, 129);
  doc.setLineWidth(0.7);
  doc.roundedRect(14, y, 182, 29, 2.5, 2.5, 'FD');

  drawStage3UnicodeText(doc, slip.scheme_name_ta, 20, y + 8.5, {
    fontSize: 10.5,
    fontWeight: 'bold',
    color: '#065F46',
    maxWidthMm: 170,
    lineHeightMm: 5.2,
  });
  drawStage3UnicodeText(doc, slip.scheme_name_en, 20, y + 16.5, {
    fontSize: 9.5,
    fontWeight: 'bold',
    color: '#0F172A',
    maxWidthMm: 170,
    lineHeightMm: 4.5,
  });
  drawStage3UnicodeText(
    doc,
    `Entitlement Value: ${slip.benefit_value_label}   ·   Status: ${slip.status.replace(/_/g, ' ')}`,
    20,
    y + 23.5,
    {
      fontSize: 8.6,
      fontWeight: 'bold',
      color: '#047857',
      maxWidthMm: 170,
      lineHeightMm: 4.2,
    }
  );

  y += 37;

  // Section 1: Citizen & Triggering Complaint Metadata
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('1. Beneficiary Identity & Proactive Grievance-to-Welfare Match', 14, y);
  y += 5;

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.4);
  doc.roundedRect(14, y, 182, 54, 2, 2, 'FD');

  const metaRows: { label: string; value: string; unicode?: boolean }[] = [
    { label: 'Slip Reference Code:', value: slip.slip_code },
    { label: 'Citizen Full Name:', value: slip.citizen_name, unicode: true },
    { label: 'Permanent Citizen No:', value: `${slip.pcn_number}  ·  Somangalam GP, Ward ${slip.ward_number}` },
    { label: 'Triggering Call Ref:', value: slip.trigger_complaint_ref, unicode: true },
    { label: 'Eligibility Basis:', value: slip.eligibility_reason, unicode: true },
  ];

  let my = y + 8;
  for (const r of metaRows) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.6);
    doc.setTextColor(71, 85, 105);
    doc.text(r.label, 18, my);
    if (r.unicode) {
      const h = drawStage3UnicodeText(doc, r.value, 58, my, {
        fontSize: 8.8,
        fontWeight: 'normal',
        color: '#0F172A',
        maxWidthMm: 132,
        lineHeightMm: 4.4,
      });
      my += Math.max(7.2, h + 1.8);
    } else {
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(15, 23, 42);
      const wrapped = doc.splitTextToSize(r.value, 132) as string[];
      doc.text(wrapped, 58, my);
      my += Math.max(7.2, wrapped.length * 4.4 + 2);
    }
  }

  y = Math.max(y + 60, my + 6);

  // Section 2: Required Documents Checklist
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('2. Required Documents Checklist (Bring to Somangalam e-Sevai Maiyam or Hand Over at Doorstep)', 14, y);
  y += 5;

  const docsList = slip.required_docs
    .split(',')
    .map((d) => d.trim())
    .filter(Boolean);

  const checklistHeight = Math.max(28, docsList.length * 8 + 10);
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(14, y, 182, checklistHeight, 2, 2, 'FD');

  let dy = y + 8;
  for (const item of docsList) {
    doc.setDrawColor(71, 85, 105);
    doc.rect(19, dy - 3.2, 3.6, 3.6, 'S');
    drawStage3UnicodeText(doc, item, 26, dy, {
      fontSize: 9,
      fontWeight: 'normal',
      color: '#0F172A',
      maxWidthMm: 164,
      lineHeightMm: 4.5,
    });
    dy += 7.5;
  }

  y += checklistHeight + 8;

  // Tamil Doorstep Help Guidance Box
  doc.setFillColor(239, 246, 255);
  doc.setDrawColor(147, 197, 253);
  doc.roundedRect(14, y, 182, 20, 2, 2, 'FD');
  drawStage3UnicodeText(
    doc,
    'இல்லம் தேடி சேவை குறிப்பு: ஸ்மார்ட்போன் தேவையில்லை. உங்கள் வார்டு உறுப்பினர் அல்லது இ-சேவை மையப் பணியாளரிடம் மேற்கண்ட ஆவணங்களைக் காட்டி இலவசமாக விண்ணப்பிக்கலாம்.',
    18,
    y + 7,
    {
      fontSize: 8.6,
      fontWeight: 'bold',
      color: '#1E3A8A',
      maxWidthMm: 174,
      lineHeightMm: 4.5,
    }
  );

  // Section 3: e-Sevai / Ward Member Doorstep Assistance Signature Block
  const sigY = Math.max(y + 42, 238);
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('3. e-Sevai Maiyam & Ward Member Doorstep Assistance Block', 14, sigY - 12);

  const blocks = [
    {
      x: 14,
      title: 'e-Sevai Centre Operator',
      sub: slip.delivered_by || 'Somangalam e-Sevai Maiyam',
    },
    {
      x: 76,
      title: `Ward ${slip.ward_number} Member / PLF`,
      sub: 'Doorstep Handover Verification',
    },
    {
      x: 138,
      title: 'Citizen / Beneficiary Ack.',
      sub: `${slip.citizen_name} (${slip.pcn_number})`,
    },
  ];

  doc.setDrawColor(100, 116, 139);
  doc.setLineWidth(0.35);
  for (const b of blocks) {
    doc.line(b.x, sigY, b.x + 54, sigY);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(b.title, b.x, sigY + 5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.6);
    doc.setTextColor(71, 85, 105);
    doc.text(doc.splitTextToSize(b.sub, 54) as string[], b.x, sigY + 9.5);
  }

  // Footer
  doc.setDrawColor(203, 213, 225);
  doc.line(14, 276, 196, 276);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Welfare Slip ${slip.slip_code}  ·  PCN ${slip.pcn_number}  ·  Zero Raw Aadhaar Stored (DPDP Act 2023)`,
    14,
    281.5
  );
  doc.text(
    'GramaVani (Oor-Kural) v3.0C · Complaint-to-Benefit Doorstep Welfare Saturation Engine',
    14,
    286.5
  );

  doc.save(`Doorstep_Welfare_Slip_${slip.slip_code.replace(/[^A-Za-z0-9_-]/g, '_')}.pdf`);
}
