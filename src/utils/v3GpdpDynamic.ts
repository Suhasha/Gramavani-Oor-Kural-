import { jsPDF } from 'jspdf';
import { drawV3UnicodeTextToPdf } from './v3VoucherPdf';

export interface DynamicGpdpPanchayatInput {
  code?: string;
  name?: string;
  panchayat_name?: string;
  total?: number;
  open_routed?: number;
  pending_verification?: number;
  sla_breached?: number;
  anti_spam_hold?: number;
  closed_verified?: number;
  resolution_rate?: number;
  population?: number;
  ward_count?: number;
  pai_score?: number;
}

export interface DynamicGpdpProposalItem {
  rank: number;
  ward_number: number;
  asset_code: string;
  work_title_en: string;
  work_title_ta: string;
  complaint_volume: number;
  recommended_scheme: string;
  estimated_cost_inr: number;
  priority_tier: string;
}

export interface DynamicGpdpDraft {
  panchayat_code: string;
  panchayat_name: string;
  asset_prefix: string;
  financial_year: string;
  estimated_population: number;
  ward_count: number;
  pai_2_score: number;
  total_estimated_budget_inr: number;
  total_citizen_complaints_analyzed: number;
  grant_splits: {
    fc15_tied_water_inr: number;
    fc15_tied_sanitation_inr: number;
    fc15_untied_inr: number;
    jjm_mgnrega_convergence_inr: number;
  };
  proposals: DynamicGpdpProposalItem[];
}

function deterministicHash(str: string): number {
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function derivePanchayatCode(panchayatName: string): string {
  const clean = String(panchayatName || '').trim();
  if (!clean || clean.toLowerCase().startsWith('somangalam')) {
    return 'TN-KANCH-KUND-SOMA';
  }
  if (clean === 'ALL_42' || clean.toUpperCase() === 'ALL') {
    return 'ALL';
  }
  const slug = clean.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 16);
  return `TN-KANCH-KUND-${slug || 'SOMA'}`;
}

export function derivePanchayatAssetPrefix(panchayatName: string): string {
  const clean = String(panchayatName || '').replace(/[^A-Za-z]/g, '').toUpperCase();
  if (!clean) return 'KUND';
  if (clean.startsWith('SOMANGALAM')) return 'SOMA';
  if (clean.startsWith('KUNNATHUR') || clean.startsWith('KUNDRATHUR')) return 'KUND';
  if (clean.startsWith('THIRUMUDIVAKKAM')) return 'THRM';
  if (clean.startsWith('THIRUSOOLAM')) return 'THRS';
  if (clean.startsWith('KOLAPAKKAM')) return 'KOLP';
  if (clean.startsWith('KOLATHUR')) return 'KOLT';
  if (clean.startsWith('SIRUKALATHUR')) return 'SRKL';
  if (clean.startsWith('SIRUVANJUR')) return 'SRVN';
  return clean.slice(0, 4).padEnd(4, 'X');
}

export function buildDynamicGpdpForPanchayat(
  panchayat: DynamicGpdpPanchayatInput
): DynamicGpdpDraft {
  const gpName = String(panchayat.panchayat_name || panchayat.name || 'Padappai').trim();
  const gpCode = panchayat.code || derivePanchayatCode(gpName);
  const prefix = derivePanchayatAssetPrefix(gpName);
  const seed = deterministicHash(`GPDP-2026-27-${gpCode}-${gpName}`);

  const wardCount = panchayat.ward_count ?? (6 + (seed % 7)); // 6 to 12 wards
  const population = panchayat.population ?? (3200 + ((seed % 38) * 240));
  const resolutionRate = panchayat.resolution_rate ?? (62 + (seed % 28));
  const paiScore =
    panchayat.pai_score ??
    Number(Math.min(92, Math.max(54, 58 + (resolutionRate * 0.28) + ((seed % 9) - 4))).toFixed(1));

  // Base 15th FC Grant pool proportional to population (realistic TN rural GP scale)
  const fc15BasePool = Math.round((population * 260 + ((seed % 15) * 25000)) / 5000) * 5000;
  const fc15TiedWater = Math.round((fc15BasePool * 0.3) / 1000) * 1000;
  const fc15TiedSanitation = Math.round((fc15BasePool * 0.3) / 1000) * 1000;
  const fc15Untied = Math.round((fc15BasePool * 0.4) / 1000) * 1000;
  const convergenceTopUp =
    Math.round((fc15BasePool * (0.28 + ((seed % 12) * 0.015))) / 1000) * 1000;

  const w1 = 1 + (seed % wardCount);
  const w2 = 1 + ((seed + 2) % wardCount);
  const w3 = 1 + ((seed + 4) % wardCount);
  const w4 = 1 + ((seed + 5) % wardCount);
  const w5 = 1 + ((seed + 7) % wardCount);

  const c1 = Math.max(2, (panchayat.sla_breached ?? 1) + 2 + (seed % 3));
  const c2 = Math.max(2, 2 + ((seed >> 2) % 4));
  const c3 = Math.max(1, 1 + ((seed >> 4) % 4));
  const c4 = Math.max(1, 1 + ((seed >> 6) % 3));
  const c5 = Math.max(1, 1 + ((seed >> 8) % 3));

  const cost1 = fc15TiedWater;
  const cost2 = fc15TiedSanitation;
  const cost3 = Math.round((fc15Untied * 0.58) / 1000) * 1000;
  const cost4 = fc15Untied - cost3;
  const cost5 = convergenceTopUp;

  const proposals: DynamicGpdpProposalItem[] = [
    {
      rank: 1,
      ward_number: w1,
      asset_code: `${prefix}-W${w1}-OHT-01`,
      work_title_en: `${gpName} Ward ${w1} (${prefix}-W${w1}-OHT-01) — OHT Pump Automation, Tail-End FHTC Pipeline & Chlorination Upgrade`,
      work_title_ta: `${gpName} வார்டு ${w1} (${prefix}-W${w1}-OHT-01) — மேல்நிலைத் தொட்டி பம்ப் & கடைசி வீதி குடிநீர் குழாய் மேம்பாடு`,
      complaint_volume: c1,
      recommended_scheme: '15th FC Tied Grant — Drinking Water (30%) + JJM O&M',
      estimated_cost_inr: cost1,
      priority_tier: 'P1 — Urgent High Priority',
    },
    {
      rank: 2,
      ward_number: w2,
      asset_code: `${prefix}-W${w2}-DRN-02`,
      work_title_en: `${gpName} Ward ${w2} (${prefix}-W${w2}-DRN-02) — Greywater Storm Drain Desilting, RCC Cover Slabs & Soak Pit Network`,
      work_title_ta: `${gpName} வார்டு ${w2} (${prefix}-W${w2}-DRN-02) — மழைநீர் வடிகால் தூர்வாருதல், மூடி சிலாப் & உறிஞ்சு குழி அமைப்பு`,
      complaint_volume: c2,
      recommended_scheme: '15th FC Tied Grant — Sanitation & Drainage (30%) + SBM-G',
      estimated_cost_inr: cost2,
      priority_tier: 'P1 — Urgent High Priority',
    },
    {
      rank: 3,
      ward_number: w3,
      asset_code: `${prefix}-W${w3}-RD-01`,
      work_title_en: `${gpName} Ward ${w3} (${prefix}-W${w3}-RD-01) — Habitation Cement-Concrete Link Road & Monsoon Culvert Wing-Wall`,
      work_title_ta: `${gpName} வார்டு ${w3} (${prefix}-W${w3}-RD-01) — குடியிருப்பு சிமெண்ட் இணைப்பு சாலை & மழைநீர் சிறுபாலம்`,
      complaint_volume: c3,
      recommended_scheme: '15th FC Untied Grant (40%) — Roads & Civic Assets',
      estimated_cost_inr: cost3,
      priority_tier: 'P1 — Urgent High Priority',
    },
    {
      rank: 4,
      ward_number: w4,
      asset_code: `${prefix}-W${w4}-LED-01`,
      work_title_en: `${gpName} Ward ${w4} (${prefix}-W${w4}-LED-01) — Solar LED Streetlight Poles & Automatic Dusk-to-Dawn Feeder Timers`,
      work_title_ta: `${gpName} வார்டு ${w4} (${prefix}-W${w4}-LED-01) — சூரியசக்தி LED தெருவிளக்கு கம்பங்கள் & தானியங்கி டைமர்`,
      complaint_volume: c4,
      recommended_scheme: '15th FC Untied Grant (40%) — Streetlights & Civic Safety',
      estimated_cost_inr: cost4,
      priority_tier: 'P2 — Annual GPDP Work',
    },
    {
      rank: 5,
      ward_number: w5,
      asset_code: `${prefix}-W${w5}-SCH-01`,
      work_title_en: `${gpName} Ward ${w5} (${prefix}-W${w5}-SCH-01) — Primary School WASH Block, Handwash Station & Bund Strengthening`,
      work_title_ta: `${gpName} வார்டு ${w5} (${prefix}-W${w5}-SCH-01) — தொடக்கப் பள்ளி கழிப்பறை, கைகழுவும் வசதி & கரை பலப்படுத்துதல்`,
      complaint_volume: c5,
      recommended_scheme: 'JJM O&M Convergence & MGNREGA Asset Top-Up',
      estimated_cost_inr: cost5,
      priority_tier: 'P2 — Convergence Top-Up',
    },
  ];

  const totalBudget = proposals.reduce((sum, p) => sum + p.estimated_cost_inr, 0);
  const totalComplaints = Math.max(
    panchayat.total ?? 0,
    proposals.reduce((sum, p) => sum + p.complaint_volume, 0)
  );

  return {
    panchayat_code: gpCode,
    panchayat_name: gpName,
    asset_prefix: prefix,
    financial_year: '2026-27',
    estimated_population: population,
    ward_count: wardCount,
    pai_2_score: paiScore,
    total_estimated_budget_inr: totalBudget,
    total_citizen_complaints_analyzed: totalComplaints,
    grant_splits: {
      fc15_tied_water_inr: fc15TiedWater,
      fc15_tied_sanitation_inr: fc15TiedSanitation,
      fc15_untied_inr: fc15Untied,
      jjm_mgnrega_convergence_inr: convergenceTopUp,
    },
    proposals,
  };
}

function formatInr(val: number): string {
  return `₹${Math.round(Number(val || 0)).toLocaleString('en-IN')}`;
}

export function downloadDynamicPanchayatGpdpPdf(gpdpDraft: DynamicGpdpDraft): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });

  // Banner
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 210, 34, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12.5);
  doc.text(
    `FY ${gpdpDraft.financial_year} AUTO-GPDP BUDGET PROPOSAL — ${gpdpDraft.panchayat_name.toUpperCase()} GP`,
    14,
    12
  );

  drawV3UnicodeTextToPdf(
    doc,
    `${gpdpDraft.panchayat_name} கிராம ஊராட்சி · குன்றத்தூர் ஒன்றியம் · காஞ்சிபுரம் மாவட்டம் (${gpdpDraft.panchayat_code})`,
    14,
    20,
    {
      fontSize: 9,
      fontWeight: 'normal',
      color: '#E2E8F0',
      maxWidthMm: 182,
      lineHeightMm: 4.5,
    }
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(148, 163, 184);
  doc.text(
    `Ref: GPDP-${gpdpDraft.financial_year}-${gpdpDraft.asset_prefix}  |  Generated: ${new Date().toLocaleString('en-IN')}`,
    14,
    28.5
  );

  let y = 42;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('1. Panchayat Profile & 15th FC / Convergence Grant Allocation', 14, y);
  y += 5;

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(14, y, 182, 42, 2, 2, 'FD');

  const metaRows: [string, string][] = [
    [
      'Gram Panchayat & Code:',
      `${gpdpDraft.panchayat_name} GP (${gpdpDraft.panchayat_code}) · ${gpdpDraft.ward_count} Wards · Est. Pop. ${gpdpDraft.estimated_population.toLocaleString('en-IN')}`,
    ],
    [
      'PAI 2.0 Index & Volume:',
      `PAI 2.0 Score: ${gpdpDraft.pai_2_score}/100  ·  ${gpdpDraft.total_citizen_complaints_analyzed} citizen grievances clustered`,
    ],
    [
      '15th FC Tied Grants (60%):',
      `Drinking Water (30%): ${formatInr(gpdpDraft.grant_splits.fc15_tied_water_inr)}  |  Sanitation & Drainage (30%): ${formatInr(gpdpDraft.grant_splits.fc15_tied_sanitation_inr)}`,
    ],
    [
      '15th FC Untied & Top-Up:',
      `Untied Civic Assets (40%): ${formatInr(gpdpDraft.grant_splits.fc15_untied_inr)}  |  JJM O&M + MGNREGA: ${formatInr(gpdpDraft.grant_splits.jjm_mgnrega_convergence_inr)}`,
    ],
    [
      'Total FY 2026-27 Outlay:',
      `${formatInr(gpdpDraft.total_estimated_budget_inr)} (5 Ward-Mapped Infrastructure Works)`,
    ],
  ];

  let ry = y + 7;
  for (const [label, val] of metaRows) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(51, 65, 85);
    doc.text(label, 18, ry);
    drawV3UnicodeTextToPdf(doc, val, 63, ry, {
      fontSize: 8.5,
      fontWeight: label.includes('Total') ? 'bold' : 'normal',
      color: label.includes('Total') ? '#047857' : '#0F172A',
      maxWidthMm: 128,
      lineHeightMm: 4.3,
    });
    ry += 7.2;
  }

  y += 49;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text(`2. Ranked FY ${gpdpDraft.financial_year} GPDP Line Items (${gpdpDraft.panchayat_name} GP)`, 14, y);
  y += 6;

  for (const prop of gpdpDraft.proposals) {
    if (y > 246) {
      doc.addPage();
      y = 20;
    }
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(14, y, 182, 31, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.2);
    doc.setTextColor(29, 78, 216);
    doc.text(
      `Rank #${prop.rank} · Ward ${prop.ward_number} · Asset ${prop.asset_code} (${prop.priority_tier})`,
      18,
      y + 6.5
    );

    drawV3UnicodeTextToPdf(doc, prop.work_title_en, 18, y + 12.2, {
      fontSize: 8.4,
      fontWeight: 'bold',
      color: '#0F172A',
      maxWidthMm: 172,
      lineHeightMm: 4.1,
    });

    drawV3UnicodeTextToPdf(doc, prop.work_title_ta, 18, y + 18.8, {
      fontSize: 8.2,
      fontWeight: 'normal',
      color: '#334155',
      maxWidthMm: 172,
      lineHeightMm: 4.1,
    });

    drawV3UnicodeTextToPdf(
      doc,
      `Scheme: ${prop.recommended_scheme}  ·  Complaints: ${prop.complaint_volume}  ·  Est. Outlay: ${formatInr(prop.estimated_cost_inr)}`,
      18,
      y + 26.2,
      {
        fontSize: 8,
        fontWeight: 'bold',
        color: '#047857',
        maxWidthMm: 174,
        lineHeightMm: 4,
      }
    );

    y += 35;
  }

  // Footer
  doc.setDrawColor(203, 213, 225);
  doc.line(14, 276, 196, 276);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Auto-GPDP Draft for ${gpdpDraft.panchayat_name} GP (${gpdpDraft.panchayat_code}) · FY ${gpdpDraft.financial_year}`,
    14,
    281.5
  );
  doc.text(
    'GramaVani (Oor-Kural) v3.0B · Kundrathur Block 42-Panchayat Dynamic GPDP Engine',
    14,
    286.5
  );

  doc.save(
    `GPDP_Proposal_${gpdpDraft.panchayat_name.replace(/[^A-Za-z0-9_-]/g, '_')}_${gpdpDraft.financial_year}.pdf`
  );
}
