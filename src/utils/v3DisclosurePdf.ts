import { jsPDF } from 'jspdf';

export interface DisclosureDemandPdfItem {
  id: string;
  demand_code: string;
  panchayat_code: string;
  panchayat_name: string;
  ward_number: number;
  requested_topic: string;
  caller_phone: string;
  caller_query_text: string;
  co_sign_count: number;
  status: 'QUEUED_FOR_GRAM_SABHA' | 'PUBLISHED_ON_EGRAMSWARAJ' | string;
  linked_record_id?: string | null;
  created_at: string;
  resolved_at?: string | null;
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
function drawDisclosureUnicodeText(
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

function addFooter(doc: jsPDF, pageNum: number, panchayatName: string) {
  doc.setDrawColor(203, 213, 225);
  doc.line(14, 276, 196, 276);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `${panchayatName} · Gram Sabha Proactive Disclosure Agenda (Press-5 Zero-Hallucination Desk) · Page ${pageNum}`,
    14,
    281.5
  );
  doc.text(
    'GramaVani (Oor-Kural) v3.0F · Tamil Nadu Panchayats Act & Section 4 Proactive Disclosure Compliance',
    14,
    286.5
  );
}

/**
 * Generates and downloads the bilingual Tamil + English Gram Sabha Statutory Public Disclosure Demand Agenda PDF.
 */
export function downloadGramSabhaDisclosureAgendaPdf(
  demands: DisclosureDemandPdfItem[]
): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const panchayatName = demands[0]?.panchayat_name || 'Somangalam GP';
  const panchayatCode = demands[0]?.panchayat_code || 'TN-KANCH-KUND-SOMA';
  let pageNum = 1;

  // Bilingual Header Banner
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 210, 40, 'F');

  drawDisclosureUnicodeText(
    doc,
    'கிராம சபை பொது வெளிப்படைத்தன்மை கோரிக்கை நிகழ்ச்சி நிரல் · e-GramSwaraj தரவு வெளிப்பாடு',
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
  doc.setFontSize(10.2);
  doc.text(
    'Gram Sabha Statutory Public Disclosure Demand Agenda Sheet',
    14,
    23.5
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(203, 213, 225);
  doc.text(
    '(Under TN Panchayats Act & Proactive Disclosure Norms)  |  ' +
      `${panchayatName} (${panchayatCode})  |  Generated: ${new Date().toLocaleString('en-IN')}`,
    14,
    31.5
  );

  let y = 48;

  // Summary Metadata Strip
  const queuedCount = demands.filter((d) => d.status === 'QUEUED_FOR_GRAM_SABHA').length;
  const publishedCount = demands.filter((d) => d.status === 'PUBLISHED_ON_EGRAMSWARAJ').length;
  const totalCoSigns = demands.reduce((acc, d) => acc + Number(d.co_sign_count || 1), 0);

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.4);
  doc.roundedRect(14, y, 182, 22, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(15, 23, 42);
  doc.text(
    `Next Statutory Gram Sabha: 26 January 2027 (Republic Day · 11:00 AM · Somangalam PUPS Ground)`,
    18,
    y + 7.5
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.4);
  doc.setTextColor(51, 65, 85);
  doc.text(
    `Total Demands Logged: ${demands.length}   |   Queued for Gram Sabha: ${queuedCount}   |   Published on e-GramSwaraj: ${publishedCount}   |   Total Citizen Co-Signs: ${totalCoSigns}`,
    18,
    y + 15.5
  );

  y += 29;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('1. Citizen-Triggered Public Disclosure Demands (Press-5 Zero-Hallucination Desk)', 14, y);
  y += 6;

  if (demands.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.2);
    doc.setTextColor(71, 85, 105);
    doc.text(
      'No pending Gram Sabha public disclosure demands recorded. All queried ward budgets are currently published on e-GramSwaraj.',
      14,
      y + 5
    );
    y += 18;
  } else {
    for (let i = 0; i < demands.length; i++) {
      const d = demands[i];
      const isPublished = d.status === 'PUBLISHED_ON_EGRAMSWARAJ';

      if (y > 224) {
        addFooter(doc, pageNum, panchayatName);
        doc.addPage();
        pageNum += 1;
        y = 18;
      }

      const cardHeight = 36;
      doc.setFillColor(isPublished ? 236 : 255, isPublished ? 253 : 251, isPublished ? 245 : 235);
      doc.setDrawColor(isPublished ? 16 : 217, isPublished ? 185 : 119, isPublished ? 129 : 6);
      doc.setLineWidth(0.45);
      doc.roundedRect(14, y, 182, cardHeight, 2, 2, 'FD');

      // Row 1: Demand Code + Ward + Co-Sign + Status Badge
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.2);
      doc.setTextColor(15, 23, 42);
      doc.text(
        `#${i + 1}  ${d.demand_code}   ·   Ward ${d.ward_number}   ·   Citizen Co-Signs: ${d.co_sign_count}`,
        18,
        y + 7
      );

      const statusText = isPublished
        ? 'PUBLISHED ON e-GRAMSWARAJ ✓'
        : 'QUEUED FOR NEXT GRAM SABHA';
      drawDisclosureUnicodeText(doc, statusText, 128, y + 7, {
        fontSize: 8.2,
        fontWeight: 'bold',
        color: isPublished ? '#047857' : '#B45309',
        maxWidthMm: 64,
        lineHeightMm: 4,
      });

      // Row 2: Requested Budget / Work Topic
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      doc.setTextColor(71, 85, 105);
      doc.text('Requested Topic:', 18, y + 14.5);
      drawDisclosureUnicodeText(doc, d.requested_topic, 46, y + 14.5, {
        fontSize: 8.5,
        fontWeight: 'bold',
        color: '#0F172A',
        maxWidthMm: 144,
        lineHeightMm: 4.2,
      });

      // Row 3: Triggering 2G Voice Query (Tamil-safe)
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      doc.setTextColor(71, 85, 105);
      doc.text('2G Voice Query:', 18, y + 22.5);
      drawDisclosureUnicodeText(doc, `"${d.caller_query_text}"`, 46, y + 22.5, {
        fontSize: 8.4,
        fontWeight: 'normal',
        color: '#1E293B',
        maxWidthMm: 144,
        lineHeightMm: 4.2,
      });

      // Row 4: Metadata footer inside card
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.6);
      doc.setTextColor(100, 116, 139);
      const dateStr = d.created_at ? d.created_at.slice(0, 16).replace('T', ' ') : '';
      const resolvedPart = d.resolved_at
        ? `   ·   Published At: ${d.resolved_at.slice(0, 16).replace('T', ' ')}`
        : '   ·   Action Required: Read aloud & publish sanctioned estimate + contractor on e-GramSwaraj';
      doc.text(
        `Caller CLI: ${d.caller_phone}   ·   Filed: ${dateStr}${resolvedPart}`,
        18,
        y + 31.5
      );

      y += cardHeight + 4.5;
    }
  }

  // Ensure room for statutory note + official sign-off block
  if (y > 215) {
    addFooter(doc, pageNum, panchayatName);
    doc.addPage();
    pageNum += 1;
    y = 22;
  }

  // Statutory Compliance Note
  doc.setFillColor(239, 246, 255);
  doc.setDrawColor(147, 197, 253);
  doc.roundedRect(14, y, 182, 18, 2, 2, 'FD');
  drawDisclosureUnicodeText(
    doc,
    'Statutory Transparency Note: Every demand above was triggered automatically when a citizen queried an unpublished ward budget via GramaVani Press-5 Voice Info Desk and the Zero-Hallucination Guard refused to guess missing figures.',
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
  const sigY = Math.max(y + 42, 244);
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('2. Official Gram Sabha Disclosure Attestation & Sign-Off', 14, sigY - 12);

  const signers = [
    { x: 14, title: 'GP Secretary', sub: `${panchayatName} · e-GramSwaraj Custodian` },
    { x: 76, title: 'Village Panchayat President', sub: `${panchayatName} · Gram Sabha Chair` },
    { x: 138, title: 'Gram Sabha Observer', sub: 'Block / Social Audit Observer' },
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

  addFooter(doc, pageNum, panchayatName);
  doc.save(
    `GramSabha_Disclosure_Agenda_${panchayatName.replace(/[^A-Za-z0-9]+/g, '_')}.pdf`
  );
}
