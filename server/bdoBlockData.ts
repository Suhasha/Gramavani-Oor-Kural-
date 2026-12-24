import type {
  BdoBlockOverviewResponse,
  BdoBlockTicket,
  BdoCategoryBucket,
  BdoPanchayatSummary,
  Ticket,
  TicketStatus,
} from '../src/types/gramavani.ts';

/**
 * Official complete list of all 42 Gram Panchayats under Kundrathur Block, Kancheepuram District.
 * Read-only reference dataset for BDO Block Command oversight — kept completely separate from
 * Somangalam's live SQLite tickets table and PAI 2.0 score calculations.
 */
export const KUNDRATHUR_42_PANCHAYATS: readonly string[] = [
  'Somangalam',
  'Padappai',
  'Manimangalam',
  'Amarambedu',
  'Karasangal',
  'Orathur',
  'Serapanancheri',
  'Kovur',
  'Thirumudivakkam',
  'Varadharajapuram',
  'Aadhanur',
  'Ayyappanthangal',
  'Chikkarayapuram',
  'Erumaiyur',
  'Gerugambakkam',
  'Kavanoor',
  'Kolapakkam',
  'Kozhumanivakkam',
  'Kunnathur',
  'Madambakkam',
  'Malaipattu',
  'Moulivakkam',
  'Nallur',
  'Nandambakkam',
  'Nattarasampattu',
  'Neelamangalam',
  'Paraniputhur',
  'Periyapanicheri',
  'Poonthandalam',
  'Puthuper',
  'Salamangalam',
  'Sethupattu',
  'Sirukalathur',
  'Tharapakkam',
  'Thandalam',
  'Thirusoolam',
  'Vandalur',
  'Vaipoor',
  'Vellarai',
  'Kolathur',
  'Siruvanjur',
  'Pazhanthandalam',
] as const;

const PANCHAYAT_SET = new Set<string>(KUNDRATHUR_42_PANCHAYATS);

export function normalizeKundrathurPanchayatName(raw?: string | null): string {
  const cleaned = String(raw || '')
    .split(',')[0]
    .replace(/\s+gram\s+panchayat$/i, '')
    .replace(/\s+panchayat$/i, '')
    .replace(/\s+gp$/i, '')
    .trim();

  if (!cleaned) return 'Somangalam';
  if (PANCHAYAT_SET.has(cleaned)) return cleaned;

  const lower = cleaned.toLowerCase();
  if (lower === 'kundrathur' || lower === 'kunnathur') return 'Kunnathur';

  const matched = KUNDRATHUR_42_PANCHAYATS.find((gp) => gp.toLowerCase() === lower);
  if (matched) return matched;

  const partial = KUNDRATHUR_42_PANCHAYATS.find(
    (gp) => lower.includes(gp.toLowerCase()) || gp.toLowerCase().includes(lower)
  );
  return partial || 'Somangalam';
}

export function normalizeBdoCategory(rawCategory?: string | null, description?: string | null): BdoCategoryBucket {
  const text = `${rawCategory || ''} ${description || ''}`.toLowerCase();

  if (
    text.includes('drain') ||
    text.includes('flood') ||
    text.includes('culvert') ||
    text.includes('waterlogging') ||
    text.includes('stormwater') ||
    text.includes('stagnation')
  ) {
    return 'Drainage';
  }
  if (
    text.includes('water') ||
    text.includes('oht') ||
    text.includes('borewell') ||
    text.includes('jal') ||
    text.includes('pipeline') ||
    text.includes('tap') ||
    text.includes('handpump')
  ) {
    return 'Drinking Water';
  }
  if (
    text.includes('street light') ||
    text.includes('streetlight') ||
    text.includes('lamp') ||
    text.includes('led pole') ||
    text.includes('tangedco') ||
    text.includes('lighting')
  ) {
    return 'Streetlights';
  }
  if (
    text.includes('toilet') ||
    text.includes('sanitation') ||
    text.includes('wash') ||
    text.includes('waste') ||
    text.includes('sbm') ||
    text.includes('septic') ||
    text.includes('segregation') ||
    text.includes('school')
  ) {
    return 'Sanitation';
  }
  if (
    text.includes('road') ||
    text.includes('pothole') ||
    text.includes('bitumen') ||
    text.includes('pmgsy') ||
    text.includes('approach') ||
    text.includes('causeway')
  ) {
    return 'Roads';
  }
  return 'Drinking Water';
}

interface SeedTemplate {
  category: BdoCategoryBucket;
  line_department: string;
  sla_limit_days: number;
  descriptions: string[];
}

const SEED_TEMPLATES: readonly SeedTemplate[] = [
  {
    category: 'Drinking Water',
    line_department: 'TWAD Board (RWS) & GP Water Operator',
    sla_limit_days: 3,
    descriptions: [
      'Overhead tank motor starter tripped; morning drinking water supply delayed across street taps.',
      'Tail-end habitation FHTC pipeline low pressure and hairline leak near main valve chamber.',
      'Mini power pump handpump borewell yielding turbid water; chlorination and riser pipe check needed.',
    ],
  },
  {
    category: 'Roads',
    line_department: 'TN Rural Development (Block Roads / PMGSY)',
    sla_limit_days: 7,
    descriptions: [
      'Bitumen surface eroded with deep potholes along school bus approach stretch after rain.',
      'Habitation link road shoulder washed away near culvert wing wall; gravel patching required.',
      'Cement concrete internal lane cracked near Anganwadi junction causing two-wheeler skids.',
    ],
  },
  {
    category: 'Streetlights',
    line_department: 'TANGEDCO Rural Maintenance & GP Electrician',
    sla_limit_days: 2,
    descriptions: [
      'Four LED street light poles non-functional along main bus stop road since evening outage.',
      'Timer relay switch box burnt at colony cross-street leaving women commuters in darkness.',
      'Overhead street light phase wire sagging near ration shop junction; urgent pole repair needed.',
    ],
  },
  {
    category: 'Sanitation',
    line_department: 'SBM-G Block Coordinator & GP Sanitation Team',
    sla_limit_days: 4,
    descriptions: [
      'Community sanitary complex running water tap and latch damaged; cleaning schedule overdue.',
      'Primary school WASH block toilet flush cistern broken; immediate plumbing maintenance requested.',
      'Solid waste segregation shed bin overflow and battery-cart collection skipped for 3 days.',
    ],
  },
  {
    category: 'Drainage',
    line_department: 'PWD Irrigation / Block Monsoon Drainage Cell',
    sla_limit_days: 5,
    descriptions: [
      'Stormwater masonry drain silted and blocked near colony entrance causing greywater stagnation.',
      'Culvert grating choked with plastic debris leading to monsoon waterlogging on main street.',
      'Open greywater channel broken behind school compound wall; desilting and slab cover needed.',
    ],
  },
];

const STATUS_PROFILES: readonly {
  status: TicketStatus;
  escalation_tier: number;
  slaDelta: number;
}[] = [
  { status: 'VALIDATED_ROUTED', escalation_tier: 1, slaDelta: -1 },
  { status: 'CLOSED_VERIFIED', escalation_tier: 0, slaDelta: -2 },
  { status: 'PENDING_CITIZEN_VERIFICATION', escalation_tier: 1, slaDelta: 0 },
  { status: 'SLA_BREACHED', escalation_tier: 2, slaDelta: 3 },
  { status: 'CLOSED_VERIFIED', escalation_tier: 0, slaDelta: -1 },
  { status: 'HOLD_NEEDS_CORROBORATION', escalation_tier: 0, slaDelta: 0 },
  { status: 'VALIDATED_ROUTED', escalation_tier: 1, slaDelta: 0 },
  { status: 'SLA_BREACHED', escalation_tier: 3, slaDelta: 5 },
  { status: 'CLOSED_VERIFIED', escalation_tier: 0, slaDelta: -1 },
  { status: 'PENDING_CITIZEN_VERIFICATION', escalation_tier: 1, slaDelta: 0 },
];

function deterministicHash(str: string): number {
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function buildSeededOtherGpTickets(): BdoBlockTicket[] {
  const seeded: BdoBlockTicket[] = [];
  const baseEpoch = Date.parse('2026-11-28T09:00:00.000Z');

  KUNDRATHUR_42_PANCHAYATS.forEach((gpName, gpIndex) => {
    // Somangalam uses live SQLite tickets exclusively so Somangalam counts match Module C / D 1:1
    if (gpName === 'Somangalam') return;

    const gpSeed = deterministicHash(`KUNDRATHUR-GP-${gpName}-${gpIndex}`);
    // 3 to 5 realistic tickets per GP so every GP has rich multi-category distribution
    const ticketCount = 3 + (gpSeed % 3);

    for (let i = 0; i < ticketCount; i++) {
      const itemHash = deterministicHash(`${gpName}-TKT-${i}`);
      const tpl = SEED_TEMPLATES[(gpIndex + i * 2 + (itemHash % 2)) % SEED_TEMPLATES.length];
      const profile = STATUS_PROFILES[(gpIndex * 3 + i + (itemHash % 3)) % STATUS_PROFILES.length];
      const wardNumber = 1 + ((itemHash + i) % 9);
      const description = tpl.descriptions[itemHash % tpl.descriptions.length];
      const slaElapsed = Math.max(
        1,
        profile.status === 'SLA_BREACHED'
          ? tpl.sla_limit_days + Math.max(2, profile.slaDelta)
          : Math.min(tpl.sla_limit_days, Math.max(1, tpl.sla_limit_days + profile.slaDelta))
      );

      const hoursAgo = 6 + ((gpIndex * 7 + i * 19 + (itemHash % 24)) % 190);
      const createdAt = new Date(baseEpoch - hoursAgo * 3600 * 1000).toISOString();
      const gpCode = gpName.slice(0, 3).toUpperCase();

      seeded.push({
        ticket_id: `GV-KDR-${gpCode}-${String(101 + gpIndex * 10 + i)}`,
        panchayat_name: gpName,
        ward_number: wardNumber,
        category: tpl.category,
        raw_category: tpl.category,
        description: `${gpName} Ward ${wardNumber}: ${description}`,
        status: profile.status,
        escalation_tier: profile.escalation_tier,
        sla_days_elapsed: slaElapsed,
        sla_limit_days: tpl.sla_limit_days,
        line_department: tpl.line_department,
        created_at: createdAt,
        source: 'BLOCK_SEEDED',
      });
    }
  });

  return seeded;
}

const CACHED_SEEDED_OTHER_GP_TICKETS: readonly BdoBlockTicket[] = buildSeededOtherGpTickets();

export function buildBdoBlockOverview(liveTickets: Ticket[]): BdoBlockOverviewResponse {
  const mergedLiveTickets: BdoBlockTicket[] = liveTickets.map((t) => {
    const canonicalGp = normalizeKundrathurPanchayatName(t.panchayat_name || t.nearest_gp_name);
    const bucket = normalizeBdoCategory(t.category, t.transcript_english);

    return {
      ticket_id: t.ticket_id,
      panchayat_name: canonicalGp,
      ward_number: t.ward_number,
      category: bucket,
      raw_category: t.category,
      description: t.transcript_english || t.transcript_original,
      status: t.status,
      escalation_tier: t.escalation_tier,
      sla_days_elapsed: t.sla_days_elapsed,
      sla_limit_days: t.sla_limit_days,
      line_department: t.line_department,
      created_at: t.created_at,
      source: 'LIVE_SQLITE',
    };
  });

  const blockTickets: BdoBlockTicket[] = [...mergedLiveTickets, ...CACHED_SEEDED_OTHER_GP_TICKETS];

  const byGp = new Map<string, BdoBlockTicket[]>();
  for (const gp of KUNDRATHUR_42_PANCHAYATS) {
    byGp.set(gp, []);
  }
  for (const t of blockTickets) {
    const arr = byGp.get(t.panchayat_name);
    if (arr) {
      arr.push(t);
    } else {
      byGp.get('Somangalam')!.push(t);
    }
  }

  const panchayats: BdoPanchayatSummary[] = KUNDRATHUR_42_PANCHAYATS.map((gpName) => {
    const rows = byGp.get(gpName) || [];
    let openRouted = 0;
    let pendingVerification = 0;
    let slaBreached = 0;
    let antiSpamHold = 0;
    let closedVerified = 0;

    for (const r of rows) {
      if (r.status === 'VALIDATED_ROUTED') openRouted += 1;
      else if (r.status === 'PENDING_CITIZEN_VERIFICATION') pendingVerification += 1;
      else if (r.status === 'SLA_BREACHED') slaBreached += 1;
      else if (r.status === 'HOLD_NEEDS_CORROBORATION' || r.status === 'REOPENED_DISPUTED')
        antiSpamHold += 1;
      else if (r.status === 'CLOSED_VERIFIED') closedVerified += 1;
    }

    const total = rows.length;
    const resolutionRate = total > 0 ? Math.round((closedVerified / total) * 100) : 100;

    return {
      panchayat_name: gpName,
      total,
      open_routed: openRouted,
      pending_verification: pendingVerification,
      sla_breached: slaBreached,
      anti_spam_hold: antiSpamHold,
      closed_verified: closedVerified,
      resolution_rate: resolutionRate,
    };
  });

  return {
    block_name: 'Kundrathur Block',
    district_name: 'Kancheepuram District',
    total_panchayats: KUNDRATHUR_42_PANCHAYATS.length,
    panchayats,
    block_tickets: blockTickets,
  };
}
