import { jsPDF } from 'jspdf';

export interface PortalExportMetadata {
  sync_batch_id?: string;
  portal_target: string;
  schema_version: string;
  block?: string;
  district?: string;
  state?: string;
  panchayat_scope?: string;
  panchayat_label?: string;
  exported_at_ist?: string;
  record_count?: number;
}

export interface SeasonalPreventivePlanPdfItem {
  id: string;
  order_code: string;
  panchayat_code: string;
  panchayat_name: string;
  season_window: string;
  ward_number: number;
  asset_code: string;
  work_title_en: string;
  work_title_ta: string;
  risk_trigger_reason: string;
  priority: string;
  estimated_cost_inr: number;
  funding_head: string;
  target_completion_date: string;
  status: string;
  approved_at?: string | null;
}

const UNICODE_NON_ASCII_REGEX = /[\u0B80-\u0BFF]|[^\x00-\x7F]/;

interface UnicodeTextOptions {
  fontSize?: number;
  fontWeight?: 'normal' | 'bold';
  color?: string;
  maxWidthMm?: number;
  lineHeightMm?: number;
}

function sanitizeFilename(raw: string, fallback: string): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^A-Za-z0-9._-]/g, '_');
  return cleaned || fallback;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function getIstTimestampNow(): string {
  const istMs = Date.now() + 5.5 * 60 * 60 * 1000;
  return new Date(istMs).toISOString().replace('Z', '+05:30');
}

/**
 * 1. Instant structured JSON portal sync pack download with official header metadata.
 */
export function downloadPortalJson(
  filename: string,
  metadata: PortalExportMetadata,
  records: Record<string, unknown>[]
): void {
  const safeName = sanitizeFilename(
    filename.endsWith('.json') ? filename : `${filename}.json`,
    'GramaVani_Portal_Sync.json'
  );

  const payload = {
    portal_target: metadata.portal_target,
    schema_version: metadata.schema_version,
    sync_batch_id: metadata.sync_batch_id || `SYNC-${Date.now()}`,
    block: metadata.block || 'Kundrathur',
    district: metadata.district || 'Kancheepuram',
    state: metadata.state || 'Tamil Nadu',
    panchayat_scope: metadata.panchayat_scope || 'ALL_42_KUNDRATHUR_GPS',
    panchayat_label: metadata.panchayat_label || 'All 42 Kundrathur Block GPs',
    exported_at_ist: metadata.exported_at_ist || getIstTimestampNow(),
    record_count: metadata.record_count ?? records.length,
    records,
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  triggerBlobDownload(blob, safeName);
}

/**
 * Escapes CSV values safely (handles commas, quotes, newlines, and spreadsheet formula prefixes).
 */
function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  let str = typeof value === 'object' ? JSON.stringify(value) : String(value);
  // Neutralize spreadsheet formula triggers on non-numeric strings
  if (/^[=+@\t\r]/.test(str) || (/^-/.test(str) && !Number.isFinite(Number(str)))) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * 2. UTF-8 BOM CSV download so Tamil Unicode text renders cleanly in Microsoft Excel.
 */
export function downloadPortalCsv(
  filename: string,
  records: Record<string, unknown>[]
): void {
  const safeName = sanitizeFilename(
    filename.endsWith('.csv') ? filename : `${filename}.csv`,
    'GramaVani_Portal_Sync.csv'
  );

  const headers: string[] = [];
  const headerSet = new Set<string>();
  for (const row of records) {
    for (const key of Object.keys(row)) {
      if (!headerSet.has(key)) {
        headerSet.add(key);
        headers.push(key);
      }
    }
  }

  const lines: string[] = [];
  if (headers.length > 0) {
    lines.push(headers.map((h) => escapeCsvCell(h)).join(','));
    for (const row of records) {
      lines.push(headers.map((h) => escapeCsvCell(row[h])).join(','));
    }
  } else {
    lines.push('status,message');
    lines.push('EMPTY,No records available for selected scope');
  }

  // Prepend UTF-8 BOM (\uFEFF) so Microsoft Excel auto-detects Tamil UTF-8 encoding
  const csvContent = `\uFEFF${lines.join('\r\n')}`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8' });
  triggerBlobDownload(blob, safeName);
}

/**
 * Tamil-safe high-DPI canvas renderer mirroring src/utils/pdfGenerator.ts
 * so Tamil ligatures and vowel signs never garble inside downloaded PDFs.
 */
function drawUnicodeTextToPdf(
  doc: jsPDF,
  text: string,
  x: number,
  y: number,
  options: UnicodeTextOptions = {}
): number {
  const safeText = String(text || '');
  const fontSizePt = options.fontSize ?? 9.5;
  const fontWeight = options.fontWeight ?? 'normal';
  const color = options.color ?? '#0F172A';
  const maxWidthMm = options.maxWidthMm ?? 170;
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

function formatSeasonLabel(seasonWindow: string): string {
  switch (seasonWindow) {
    case 'PRE_MONSOON_DRAINAGE':
      return 'Pre-Monsoon Drainage Safeguard';
    case 'PRE_SUMMER_WATER_OHT':
      return 'Pre-Summer Water / OHT Readiness';
    case 'CYCLONE_STREETLIGHT_SAFETY':
      return 'Cyclone Streetlight Safety';
    default:
      return seasonWindow.replace(/_/g, ' ');
  }
}

/**
 * 3. Bilingual 30-Day Seasonal Preventive Maintenance Work Order PDF (Tamil-safe)
 */
export function downloadSeasonalPreventiveOrderPdf(
  panchayatName: string,
  panchayatCode: string,
  plans: SeasonalPreventivePlanPdfItem[]
): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const gpTitle = panchayatName || 'Kundrathur Block';
  const refCode = `BDO-PREV-${String(panchayatCode || 'KUND').slice(-6).toUpperCase()}-30D`;

  // Header Banner
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 210, 32, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12.5);
  doc.text('30-DAY SEASONAL PREVENTIVE MAINTENANCE WORK ORDER', 15, 12);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  drawUnicodeTextToPdf(
    doc,
    `Kundrathur Block (RD & PR Department) · Kancheepuram District · ${gpTitle} (${panchayatCode})`,
    15,
    19,
    {
      fontSize: 9,
      fontWeight: 'normal',
      color: '#E2E8F0',
      maxWidthMm: 180,
      lineHeightMm: 4.5,
    }
  );
  doc.setTextColor(203, 213, 225);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`Order Ref: ${refCode}  |  Issued: ${new Date().toLocaleString('en-IN')}`, 15, 27);

  // Summary strip
  const totalOutlay = plans.reduce((sum, p) => sum + Number(p.estimated_cost_inr || 0), 0);
  const approvedCount = plans.filter((p) => p.status !== 'RECOMMENDED').length;

  let y = 40;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(15, y, 180, 18, 2, 2, 'FD');

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(`Jurisdiction: ${gpTitle}`, 19, y + 6.5);
  doc.text(`Total Preventive Works: ${plans.length} (${approvedCount} Approved/Dispatched)`, 19, y + 13);

  doc.setTextColor(4, 120, 87);
  doc.text(`Total 30-Day Outlay: Rs. ${totalOutlay.toLocaleString('en-IN')}/-`, 122, y + 6.5);
  doc.setTextColor(51, 65, 85);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text('Funding: 15th FC Tied & Untied Grants', 122, y + 13);

  y += 25;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('Scheduled Preventive Infrastructure Maintenance Orders (Next 30 Days)', 15, y);
  y += 6;

  if (plans.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.text('No preventive work orders found for the current filter selection.', 15, y + 6);
    y += 16;
  } else {
    for (const plan of plans) {
      if (y > 232) {
        doc.addPage();
        y = 20;
      }

      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(203, 213, 225);
      doc.roundedRect(15, y, 180, 39, 2, 2, 'FD');

      // Row 1: Order code, Ward, Asset, Priority & Status
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(29, 78, 216);
      doc.text(
        `${plan.order_code}  ·  ${plan.panchayat_name} Ward ${plan.ward_number}  ·  Asset: ${plan.asset_code}`,
        19,
        y + 6
      );

      doc.setTextColor(plan.priority === 'CRITICAL' ? 185 : 15, plan.priority === 'CRITICAL' ? 28 : 23, 28);
      doc.setFontSize(8);
      doc.text(`[${plan.priority}] ${plan.status.replace(/_/g, ' ')}`, 145, y + 6);

      // Row 2: Bilingual Work Title (English + Tamil via Unicode Canvas)
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(15, 23, 42);
      doc.text(doc.splitTextToSize(plan.work_title_en, 170)[0] || plan.work_title_en, 19, y + 11.5);

      drawUnicodeTextToPdf(doc, plan.work_title_ta, 19, y + 17, {
        fontSize: 8.5,
        fontWeight: 'normal',
        color: '#334155',
        maxWidthMm: 170,
        lineHeightMm: 4.3,
      });

      // Row 3: Trigger reason
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(71, 85, 105);
      const triggerLine = `Trigger (${formatSeasonLabel(plan.season_window)}): ${plan.risk_trigger_reason}`;
      const wrappedTrigger = doc.splitTextToSize(triggerLine, 172) as string[];
      doc.text(wrappedTrigger.slice(0, 2), 19, y + 23.5);

      // Row 4: Funding, Est Cost, Target Date
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      doc.setTextColor(15, 23, 42);
      doc.text(
        `Funding: ${plan.funding_head}  ·  Est. Cost: Rs. ${Number(plan.estimated_cost_inr || 0).toLocaleString('en-IN')}  ·  Target: ${plan.target_completion_date}`,
        19,
        y + 34.5
      );

      y += 43;
    }
  }

  // BDO Approval Signature Block
  if (y > 236) {
    doc.addPage();
    y = 24;
  }
  y += 6;
  doc.setDrawColor(148, 163, 184);
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(15, y, 180, 32, 2, 2, 'S');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Block Development Officer (BDO) Sanction & GP Dispatch Attestation', 19, y + 7);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text('________________________________________', 19, y + 21);
  doc.text('________________________________________', 112, y + 21);
  doc.text('Block Development Officer (VP), Kundrathur Block', 19, y + 26.5);
  doc.text('Panchayat Secretary / Assistant Engineer (RD)', 112, y + 26.5);

  // Footer
  doc.setDrawColor(203, 213, 225);
  doc.line(15, 278, 195, 278);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `GramaVani (Oor-Kural) v3.0D · 30-Day Preventive Work Order · ${gpTitle} · Rural Development & Panchayat Raj (TN)`,
    15,
    284
  );

  const safeSlug = sanitizeFilename(gpTitle.replace(/\s+/g, '_'), 'Kundrathur_Block');
  doc.save(`GramaVani_30Day_Preventive_Order_${safeSlug}.pdf`);
}
