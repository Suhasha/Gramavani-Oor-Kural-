import { jsPDF } from 'jspdf';

export interface V3VoucherPdfInput {
  id: string;
  voucher_no: string;
  mbook_ref: string;
  source_ticket_id?: string | null;
  panchayat_code: string;
  panchayat_name: string;
  ward_number: number;
  asset_code: string;
  work_category: string;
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
  oor_sakshi_verified: number | boolean;
  retention_status: string;
  blocked_repeat_bill_inr?: number;
  breach_ticket_id?: string | null;
  breach_reason?: string | null;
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
 * Exact Tamil-safe 3x high-DPI off-screen HTML5 Canvas renderer matching pdfGenerator.ts.
 * Prevents Tamil vowel/ligature & Indian Rupee (₹) glyph corruption in jsPDF.
 */
export function drawV3UnicodeTextToPdf(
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

function formatInr(amount: number): string {
  return `₹${Math.round(Number(amount || 0)).toLocaleString('en-IN')}`;
}

function humanStatusLabel(status: string): string {
  switch (status) {
    case 'LOCKED_180_DLP':
      return 'LOCKED UNDER 180-DAY DLP';
    case 'FROZEN_BREACH':
      return 'FROZEN · WARRANTY BREACH DETECTED';
    case 'FORFEITED_RECTIFICATION':
      return 'FORFEITED · MANDATORY FREE RECTIFICATION';
    case 'ELIGIBLE_FOR_RELEASE':
      return 'ELIGIBLE FOR 180-DAY DEPOSIT RELEASE';
    case 'RELEASED':
      return 'RETENTION DEPOSIT RELEASED (CLEAN DLP)';
    default:
      return status;
  }
}

export function download15thFcVoucherMBookPdf(voucher: V3VoucherPdfInput): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const isBreach =
    voucher.retention_status === 'FROZEN_BREACH' ||
    voucher.retention_status === 'FORFEITED_RECTIFICATION';

  // Official Bilingual Header Banner
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 210, 36, 'F');

  drawV3UnicodeTextToPdf(
    doc,
    'தமிழ்நாடு ஊரக வளர்ச்சி மற்றும் ஊராட்சித் துறை · 15-வது நிதிக்குழு மானியப் பற்றுச்சீட்டு & அளவீட்டுப் புத்தகப் பதிவு',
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
  doc.setFontSize(10.5);
  doc.text(
    '15th Finance Commission Tied-Grant Voucher, Measurement Book (M-Book) & Work Completion Certificate',
    14,
    22.5
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(203, 213, 225);
  doc.text(
    `Voucher: ${voucher.voucher_no}  |  M-Book: ${voucher.mbook_ref}  |  Generated: ${new Date().toLocaleString('en-IN')}`,
    14,
    30.5
  );

  let y = 44;

  // Section 1: Jurisdiction & Statutory Accounting Metadata
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('1. Statutory Accounting & Gram Panchayat Jurisdiction', 14, y);
  y += 4;

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(14, y, 182, 28, 2, 2, 'FD');

  const metaLeft: [string, string][] = [
    ['Gram Panchayat:', `${voucher.panchayat_name} GP (${voucher.panchayat_code})`],
    ['Block / District:', 'Kundrathur Block · Kancheepuram District, Tamil Nadu'],
    ['Scheme Head:', voucher.scheme_head],
  ];
  const metaRight: [string, string][] = [
    ['Voucher No:', voucher.voucher_no],
    ['M-Book Ref:', voucher.mbook_ref],
    ['Date:', voucher.completion_date],
  ];

  let my = y + 7;
  for (const [k, v] of metaLeft) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(k, 18, my);
    drawV3UnicodeTextToPdf(doc, v, 47, my, {
      fontSize: 8.5,
      fontWeight: 'bold',
      color: '#0F172A',
      maxWidthMm: 82,
      lineHeightMm: 4.2,
    });
    my += 7.5;
  }

  my = y + 7;
  for (const [k, v] of metaRight) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(k, 134, my);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(v, 155, my);
    my += 7.5;
  }

  y += 35;

  // Section 2: Measurement Book Work Certification & Oor-Sakshi Stamp
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('2. Physical Asset Certification & Oor-Sakshi Social Audit Verification', 14, y);
  y += 4;

  const sec2Top = y;
  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(14, sec2Top, 182, 54, 2, 2, 'FD');

  // Oor-Sakshi Verification Stamp (top right inside Section 2)
  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(16, 185, 129);
  doc.setLineWidth(0.5);
  doc.roundedRect(146, sec2Top + 4, 46, 15, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(6, 95, 70);
  doc.text('OOR-SAKSHI AUDIT', 151, sec2Top + 9.5);
  drawV3UnicodeTextToPdf(
    doc,
    voucher.oor_sakshi_verified ? 'VERIFIED ✓' : 'PENDING',
    155,
    sec2Top + 15,
    { fontSize: 8.5, fontWeight: 'bold', color: '#047857', maxWidthMm: 36 }
  );

  let cy = sec2Top + 8;
  const certRows: { label: string; value: string; unicode?: boolean }[] = [
    {
      label: 'Ward & Asset Code:',
      value: `Ward ${voucher.ward_number}  ·  Asset ID: ${voucher.asset_code}${voucher.source_ticket_id ? `  ·  Ticket: ${voucher.source_ticket_id}` : ''}`,
    },
    {
      label: 'Contractor & Reg:',
      value: `${voucher.contractor_name}${voucher.contractor_reg_code ? ` (${voucher.contractor_reg_code})` : ` (${voucher.contractor_id})`}`,
    },
    {
      label: 'Completion & DLP:',
      value: `Completed: ${voucher.completion_date}  ·  180-Day DLP Expiry: ${voucher.warranty_expiry_date}`,
    },
    {
      label: 'Work Description (EN):',
      value: voucher.work_description_en,
      unicode: true,
    },
    {
      label: 'Work Description (TA):',
      value: voucher.work_description_ta,
      unicode: true,
    },
  ];

  for (const row of certRows) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(row.label, 18, cy);

    const maxW = cy < sec2Top + 22 ? 88 : 136;
    if (row.unicode) {
      const h = drawV3UnicodeTextToPdf(doc, row.value, 56, cy, {
        fontSize: 8.5,
        fontWeight: 'normal',
        color: '#0F172A',
        maxWidthMm: maxW,
        lineHeightMm: 4.3,
      });
      cy += Math.max(6.8, h + 1.8);
    } else {
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(15, 23, 42);
      const wrapped = doc.splitTextToSize(row.value, maxW) as string[];
      doc.text(wrapped, 56, cy);
      cy += Math.max(6.8, wrapped.length * 4.3 + 2);
    }
  }

  y = Math.max(sec2Top + 60, cy + 6);

  // Section 3: Financial & 180-Day Retention Breakdown
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('3. Financial Sanction & 180-Day Contractor Retention Lock Breakdown', 14, y);
  y += 4;

  // Table header
  doc.setFillColor(241, 245, 249);
  doc.setDrawColor(203, 213, 225);
  doc.rect(14, y, 182, 8, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text('Accounting Line Item', 18, y + 5.5);
  doc.text('Statutory Rule / DLP Status', 102, y + 5.5);
  doc.text('Amount (INR)', 166, y + 5.5);
  y += 8;

  const finRows: [string, string, string, string][] = [
    [
      'Gross Certified Work Value (M-Book)',
      `Measured & Certified (${voucher.mbook_ref})`,
      formatInr(voucher.gross_amount_inr),
      '#0F172A',
    ],
    [
      `Less: ${voucher.retention_pct}% 180-Day DLP Retention Hold`,
      `Locked till ${voucher.warranty_expiry_date} (${humanStatusLabel(voucher.retention_status)})`,
      `- ${formatInr(voucher.retention_held_inr)}`,
      '#B45309',
    ],
    [
      'Net Payable Now to Contractor',
      isBreach ? 'PAYMENT FROZEN — BREACH ACTIVE' : 'Payable via PFMS / e-GramSwaraj',
      isBreach ? '₹0 (FROZEN)' : formatInr(voucher.net_payable_inr),
      isBreach ? '#B91C1C' : '#047857',
    ],
  ];

  for (const [label, rule, amt, amtColor] of finRows) {
    doc.setDrawColor(226, 232, 240);
    doc.setFillColor(255, 255, 255);
    doc.rect(14, y, 182, 11, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(label, 18, y + 6.8);

    drawV3UnicodeTextToPdf(doc, rule, 102, y + 6.8, {
      fontSize: 7.8,
      fontWeight: 'normal',
      color: '#475569',
      maxWidthMm: 60,
      lineHeightMm: 3.8,
    });

    drawV3UnicodeTextToPdf(doc, amt, 164, y + 6.8, {
      fontSize: 9,
      fontWeight: 'bold',
      color: amtColor,
      maxWidthMm: 30,
      lineHeightMm: 4.2,
    });
    y += 11;
  }

  y += 6;

  // Prominent Red Breach Stamp when FROZEN_BREACH or FORFEITED_RECTIFICATION
  if (isBreach) {
    doc.setFillColor(254, 242, 242);
    doc.setDrawColor(185, 28, 28);
    doc.setLineWidth(0.9);
    doc.roundedRect(14, y, 182, 24, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(185, 28, 28);
    doc.text('WARRANTY BREACH DETECTED · ZERO NEW PAYMENT ALLOWED', 20, y + 8);

    const breachNote = `${voucher.breach_reason || 'Repeat asset failure recorded within 180-day Defect Liability Period.'} Duplicate contractor bill blocked: ${formatInr(voucher.blocked_repeat_bill_inr || voucher.gross_amount_inr)}.`;
    drawV3UnicodeTextToPdf(doc, breachNote, 20, y + 14.5, {
      fontSize: 8.3,
      fontWeight: 'normal',
      color: '#7F1D1D',
      maxWidthMm: 170,
      lineHeightMm: 4.1,
    });
    y += 30;
  } else {
    doc.setFillColor(239, 246, 255);
    doc.setDrawColor(147, 197, 253);
    doc.setLineWidth(0.4);
    doc.roundedRect(14, y, 182, 14, 2, 2, 'FD');
    drawV3UnicodeTextToPdf(
      doc,
      `180-Day DLP Shield Active: ${voucher.retention_pct}% deposit (${formatInr(voucher.retention_held_inr)}) remains locked until ${voucher.warranty_expiry_date}. Automatic zero-payment freeze triggers if ${voucher.asset_code} fails again.`,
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
    y += 20;
  }

  // Section 4: Official Signature Blocks
  y = Math.max(y + 8, 224);
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('4. Statutory Certification & Disbursement Signatures (RD & PR Department)', 14, y);
  y += 18;

  const sigCols = [
    { x: 14, title: 'Panchayat Secretary', sub: `${voucher.panchayat_name} GP` },
    { x: 76, title: 'Village Panchayat President', sub: `${voucher.panchayat_name} GP` },
    { x: 138, title: 'Block Overseer / Asst. Engineer', sub: 'Kundrathur Block (RD & PR)' },
  ];

  doc.setDrawColor(100, 116, 139);
  doc.setLineWidth(0.35);
  for (const col of sigCols) {
    doc.line(col.x, y, col.x + 54, y);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(col.title, col.x, y + 5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(71, 85, 105);
    doc.text(col.sub, col.x, y + 9.5);
  }

  // Footer Seal
  doc.setDrawColor(203, 213, 225);
  doc.line(14, 276, 196, 276);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `15th FC Voucher ${voucher.voucher_no} · M-Book ${voucher.mbook_ref} · Asset ${voucher.asset_code}`,
    14,
    281.5
  );
  doc.text(
    'GramaVani (Oor-Kural) v3.0B · Treasury & 180-Day Retention Lock Sidecar · e-GramSwaraj Ready',
    14,
    286.5
  );

  doc.save(`15thFC_Voucher_MBook_${voucher.voucher_no.replace(/[^A-Za-z0-9_-]/g, '_')}.pdf`);
}
