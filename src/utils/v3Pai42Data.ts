import type { PaiIndicator, Ticket } from '../types/gramavani';

export type ComfortTier = 'HIGH_COMFORT' | 'MODERATE_COMFORT' | 'NEEDS_ATTENTION';

export type ComfortMetricKey =
  | 'compositeComfortIndex'
  | 'livePaiScore'
  | 'waterSanitationComfort'
  | 'mobilityStreetComfort'
  | 'civicSlaSafetyComfort'
  | 'governanceWelfareComfort';

export interface GpComfortSubMetrics {
  tapSupplyReliabilityPct: number;
  dryTapIncidents30d: number;
  drainageFlowPct: number;
  solidWasteCleanlinessPct: number;
  roadQualityPct: number;
  monsoonResiliencePct: number;
  streetlightUptimePct: number;
  avgClosureDays: number;
  citizenVerifiedClosurePct: number;
  hazardReadinessPct: number;
  gramSabhaOpennessPct: number;
  welfareDeliveryPct: number;
  auditAccountabilityPct: number;
}

export interface GpLsdgThemeScore {
  themeNo: number;
  nameEn: string;
  nameTa: string;
  score: number;
}

export interface GpDisclosureItem {
  demandCode: string;
  wardNumber: number;
  topicEn: string;
  topicTa: string;
  coSigns: number;
  status: 'QUEUED_FOR_GRAM_SABHA' | 'PUBLISHED_ON_EGRAMSWARAJ';
  sanctionedInr: number;
}

export type GrantTrancheStatus =
  | 'UNLOCKED_FRONT_RUNNER'
  | 'PARTIAL_TRANCHE_1'
  | 'LOCKED_BELOW_THRESHOLD';

export interface GpUnlockMilestone {
  id: string;
  labelEn: string;
  labelTa: string;
  completed: boolean;
  weightPct: number;
}

export interface GpInclusionChannels {
  missedCall2gPct: number;
  buttonPhoneIvrPct: number;
  sharedLandlinePct: number;
  smartphoneWebPct: number;
}

export interface GpPai42Record {
  index: number; // 1..42
  gpName: string;
  gpNameTa: string;
  gpCode: string;
  lgdCode: string;
  wardCount: number;
  households: number;
  isSomangalam: boolean;
  liveTicketsCount: number;
  liveOpenCount: number;
  liveBreachedCount: number;
  liveVerifiedClosedCount: number;

  // PAI 2.0 metrics
  onPaperPaiScore: number;
  livePaiScore: number;
  paperToGroundGap: number;
  grantUnlocked: boolean;
  projectedGrantLakhs: number;
  paiRank: number; // 1..42

  // v3.0C Grant-Unlock & Zero-Smartphone Inclusion metrics (distinct per GP)
  grantUnlockPercent: number; // 0..100
  eligibleGrantCapInr: number;
  unlockedAmountInr: number;
  trancheStatus: GrantTrancheStatus;
  pointsToUnlock: number;
  unlockMilestones: GpUnlockMilestone[];
  zeroSmartphoneInclusionIndex: number; // 0..100 (feature phone + landline + voice share)
  inclusionChannels: GpInclusionChannels;
  inclusionRank: number; // 1..42
  cagShieldedCount: number;
  contestedBlockedCount: number;
  callsDeflectedCount: number;
  welfareSlipsDelivered: number;
  welfareSlipsTotal: number;
  nextActionsEn: string[];
  nextActionsTa: string[];

  // 5 Wide Panchayat Comfortability Classes
  waterSanitationComfort: number;
  mobilityStreetComfort: number;
  civicSlaSafetyComfort: number;
  governanceWelfareComfort: number;
  compositeComfortIndex: number;
  comfortTier: ComfortTier;
  comfortRank: number; // 1..42

  subMetrics: GpComfortSubMetrics;
  lsdgThemes: GpLsdgThemeScore[];
  indicators: PaiIndicator[];
  disclosureQueue: GpDisclosureItem[];
}

export interface Block42Statistics {
  totalGps: number;
  blockMean: {
    onPaperPaiScore: number;
    livePaiScore: number;
    paperToGroundGap: number;
    waterSanitationComfort: number;
    mobilityStreetComfort: number;
    civicSlaSafetyComfort: number;
    governanceWelfareComfort: number;
    compositeComfortIndex: number;
  };
  topGp: GpPai42Record;
  lowestGp: GpPai42Record;
  somangalamGp: GpPai42Record;
  spreadComposite: number;
  medianComposite: number;
  grantUnlockedCount: number;
  tierCounts: {
    high: number;
    moderate: number;
    needsAttention: number;
  };
  blockGrantSummary: {
    totalEligibleGrantCapInr: number;
    totalUnlockedAmountInr: number;
    meanGrantUnlockPercent: number;
    meanZeroSmartphoneInclusionIndex: number;
    meanInclusionChannels: GpInclusionChannels;
    totalCagShielded: number;
    totalContestedBlocked: number;
    totalCallsDeflected: number;
    totalWelfareSlipsDelivered: number;
    totalWelfareSlipsTotal: number;
  };
}

export interface Pai42Dataset {
  panchayats: GpPai42Record[];
  byName: Record<string, GpPai42Record>;
  stats: Block42Statistics;
  blockAverageIndicators: PaiIndicator[];
}

interface RawGpMeta {
  gpName: string;
  gpNameTa: string;
  lgdCode: string;
  wardCount: number;
  households: number;
}

/**
 * Official complete 42 Gram Panchayats of Kundrathur Block, Kancheepuram District
 * (Matches server/bdoBlockData.ts KUNDRATHUR_42_PANCHAYATS 1-for-1).
 */
export const KUNDRATHUR_42_GPS: readonly RawGpMeta[] = [
  { gpName: 'Somangalam', gpNameTa: 'சோமங்கலம்', lgdCode: '229541', wardCount: 9, households: 1842 },
  { gpName: 'Padappai', gpNameTa: 'படப்பை', lgdCode: '229532', wardCount: 12, households: 3420 },
  { gpName: 'Manimangalam', gpNameTa: 'மணிமங்கலம்', lgdCode: '229524', wardCount: 12, households: 2980 },
  { gpName: 'Amarambedu', gpNameTa: 'அமரம்பேடு', lgdCode: '229502', wardCount: 9, households: 1410 },
  { gpName: 'Karasangal', gpNameTa: 'கரசங்கால்', lgdCode: '229515', wardCount: 9, households: 1965 },
  { gpName: 'Orathur', gpNameTa: 'ஒரத்தூர்', lgdCode: '229531', wardCount: 9, households: 1680 },
  { gpName: 'Serapanancheri', gpNameTa: 'சேரப்பனஞ்சேரி', lgdCode: '229539', wardCount: 9, households: 1520 },
  { gpName: 'Kovur', gpNameTa: 'கோவூர்', lgdCode: '229520', wardCount: 12, households: 4120 },
  { gpName: 'Thirumudivakkam', gpNameTa: 'திருமுடிவாக்கம்', lgdCode: '229546', wardCount: 12, households: 3890 },
  { gpName: 'Varadharajapuram', gpNameTa: 'வரதராஜபுரம்', lgdCode: '229549', wardCount: 12, households: 3560 },
  { gpName: 'Aadhanur', gpNameTa: 'ஆதனூர்', lgdCode: '229501', wardCount: 9, households: 2410 },
  { gpName: 'Ayyappanthangal', gpNameTa: 'அய்யப்பன்தாங்கல்', lgdCode: '229504', wardCount: 12, households: 4860 },
  { gpName: 'Chikkarayapuram', gpNameTa: 'சிக்கராயபுரம்', lgdCode: '229507', wardCount: 9, households: 2290 },
  { gpName: 'Erumaiyur', gpNameTa: 'எருமையூர்', lgdCode: '229509', wardCount: 9, households: 1740 },
  { gpName: 'Gerugambakkam', gpNameTa: 'கெருகம்பாக்கம்', lgdCode: '229511', wardCount: 12, households: 4310 },
  { gpName: 'Kavanoor', gpNameTa: 'கவனூர்', lgdCode: '229517', wardCount: 6, households: 1125 },
  { gpName: 'Kolapakkam', gpNameTa: 'கொளப்பாக்கம்', lgdCode: '229518', wardCount: 12, households: 3940 },
  { gpName: 'Kozhumanivakkam', gpNameTa: 'கொழுமணிவாக்கம்', lgdCode: '229521', wardCount: 9, households: 1580 },
  { gpName: 'Kunnathur', gpNameTa: 'குன்றத்தூர்', lgdCode: '229522', wardCount: 12, households: 3650 },
  { gpName: 'Madambakkam', gpNameTa: 'மாடம்பாக்கம்', lgdCode: '229523', wardCount: 9, households: 2640 },
  { gpName: 'Malaipattu', gpNameTa: 'மலைப்பட்டு', lgdCode: '229525', wardCount: 6, households: 1090 },
  { gpName: 'Moulivakkam', gpNameTa: 'மௌலிவாக்கம்', lgdCode: '229526', wardCount: 12, households: 4480 },
  { gpName: 'Nallur', gpNameTa: 'நல்லூர்', lgdCode: '229527', wardCount: 6, households: 1190 },
  { gpName: 'Nandambakkam', gpNameTa: 'நந்தம்பாக்கம்', lgdCode: '229528', wardCount: 9, households: 2180 },
  { gpName: 'Nattarasampattu', gpNameTa: 'நாட்டரசன்பட்டு', lgdCode: '229529', wardCount: 6, households: 1045 },
  { gpName: 'Neelamangalam', gpNameTa: 'நீலமங்கலம்', lgdCode: '229530', wardCount: 6, households: 1260 },
  { gpName: 'Paraniputhur', gpNameTa: 'பரணிபுத்தூர்', lgdCode: '229533', wardCount: 9, households: 2510 },
  { gpName: 'Periyapanicheri', gpNameTa: 'பெரியபணிச்சேரி', lgdCode: '229535', wardCount: 9, households: 2340 },
  { gpName: 'Poonthandalam', gpNameTa: 'பூந்தண்டலம்', lgdCode: '229536', wardCount: 9, households: 1895 },
  { gpName: 'Puthuper', gpNameTa: 'புதுப்பேர்', lgdCode: '229537', wardCount: 6, households: 1320 },
  { gpName: 'Salamangalam', gpNameTa: 'சாலமங்கலம்', lgdCode: '229538', wardCount: 9, households: 1715 },
  { gpName: 'Sethupattu', gpNameTa: 'சேத்துப்பட்டு', lgdCode: '229540', wardCount: 6, households: 1140 },
  { gpName: 'Sirukalathur', gpNameTa: 'சிறுகளத்தூர்', lgdCode: '229542', wardCount: 9, households: 2475 },
  { gpName: 'Tharapakkam', gpNameTa: 'தரப்பாக்கம்', lgdCode: '229544', wardCount: 9, households: 2820 },
  { gpName: 'Thandalam', gpNameTa: 'தண்டலம்', lgdCode: '229543', wardCount: 9, households: 2150 },
  { gpName: 'Thirusoolam', gpNameTa: 'திரிசூலம்', lgdCode: '229547', wardCount: 12, households: 3780 },
  { gpName: 'Vandalur', gpNameTa: 'வண்டலூர்', lgdCode: '229548', wardCount: 12, households: 4210 },
  { gpName: 'Vaipoor', gpNameTa: 'வைப்பூர்', lgdCode: '229550', wardCount: 6, households: 1210 },
  { gpName: 'Vellarai', gpNameTa: 'வெள்ளறை', lgdCode: '229551', wardCount: 6, households: 1080 },
  { gpName: 'Kolathur', gpNameTa: 'கொளத்தூர்', lgdCode: '229519', wardCount: 9, households: 1640 },
  { gpName: 'Siruvanjur', gpNameTa: 'சிறுவஞ்சூர்', lgdCode: '229545', wardCount: 6, households: 1175 },
  { gpName: 'Pazhanthandalam', gpNameTa: 'பழந்தண்டலம்', lgdCode: '229534', wardCount: 9, households: 2060 },
] as const;

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0);
}

function seededFloat(seed: string, min: number, max: number): number {
  const h = hashString(seed);
  const unit = (h % 10000) / 10000;
  return min + unit * (max - min);
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

export function classifyComfortTier(compositeScore: number): ComfortTier {
  if (compositeScore >= 78) return 'HIGH_COMFORT';
  if (compositeScore >= 64) return 'MODERATE_COMFORT';
  return 'NEEDS_ATTENTION';
}

function normalizeGpMatch(rawName?: string | null): string {
  const clean = String(rawName || '')
    .split(',')[0]
    .replace(/\s+gram\s+panchayat$/i, '')
    .replace(/\s+panchayat$/i, '')
    .replace(/\s+gp$/i, '')
    .trim()
    .toLowerCase();
  if (!clean) return 'somangalam';
  if (clean.includes('somangalam')) return 'somangalam';
  const exact = KUNDRATHUR_42_GPS.find((g) => g.gpName.toLowerCase() === clean);
  if (exact) return exact.gpName.toLowerCase();
  const partial = KUNDRATHUR_42_GPS.find(
    (g) => clean.includes(g.gpName.toLowerCase()) || g.gpName.toLowerCase().includes(clean)
  );
  return partial ? partial.gpName.toLowerCase() : 'somangalam';
}

function buildGpDisclosureQueue(gp: RawGpMeta): GpDisclosureItem[] {
  const w1 = (hashString(`${gp.gpName}:w1`) % gp.wardCount) + 1;
  const w2 = ((w1 + 2) % gp.wardCount) + 1;
  const codePrefix = gp.gpName.slice(0, 4).toUpperCase();
  const amt1 = Math.round(seededFloat(`${gp.gpName}:amt1`, 24, 78)) * 1000;
  const amt2 = Math.round(seededFloat(`${gp.gpName}:amt2`, 18, 56)) * 1000;
  const co1 = Math.round(seededFloat(`${gp.gpName}:co1`, 4, 19));
  const co2 = Math.round(seededFloat(`${gp.gpName}:co2`, 3, 14));
  const publishedSecond = hashString(`${gp.gpName}:pub`) % 3 !== 0;

  return [
    {
      demandCode: `GS-DISC-${codePrefix}-01`,
      wardNumber: w1,
      topicEn: `Ward ${w1} Tail-End OHT Pipeline & Streetlight Budget Ledger`,
      topicTa: `வார்டு ${w1} கடைசி குழாய் & தெருவிளக்கு நிதி பதிவேடு`,
      coSigns: co1,
      status: 'QUEUED_FOR_GRAM_SABHA',
      sanctionedInr: amt1,
    },
    {
      demandCode: `GS-DISC-${codePrefix}-02`,
      wardNumber: w2,
      topicEn: `Ward ${w2} Stormwater Culvert & 15th FC Tied Grant Work Order`,
      topicTa: `வார்டு ${w2} மழைநீர் வடிகால் & 15வது நிதிக்குழு பணி ஆணை`,
      coSigns: co2,
      status: publishedSecond ? 'PUBLISHED_ON_EGRAMSWARAJ' : 'QUEUED_FOR_GRAM_SABHA',
      sanctionedInr: amt2,
    },
  ];
}

/**
 * Generates the complete, consistent All-42 Kundrathur Block PAI 2.0 + 5-Class Comfortability dataset.
 * Blends live SQLite indicators & tickets for Somangalam (and any live tickets routed to neighboring GPs)
 * with realistic, deterministic PAI 2.0 + Comfortability distributions across all 42 Gram Panchayats.
 */
export function buildPai42Dataset(
  liveIndicators: PaiIndicator[],
  liveTickets: Ticket[]
): Pai42Dataset {
  // Bucket live tickets by normalized GP name
  const ticketsByGp = new Map<string, Ticket[]>();
  for (const tk of liveTickets) {
    const key = normalizeGpMatch(tk.nearest_gp_name || tk.panchayat_name);
    const list = ticketsByGp.get(key) || [];
    list.push(tk);
    ticketsByGp.set(key, list);
  }

  const baseLiveAvgOnPaper =
    liveIndicators.reduce((acc, i) => acc + i.on_paper_score, 0) /
    Math.max(liveIndicators.length, 1);
  const baseLiveAvgUptime =
    liveIndicators.reduce((acc, i) => acc + i.live_uptime_score, 0) /
    Math.max(liveIndicators.length, 1);

  // Assign deterministic performance bands across the 42 GPs so there is a realistic
  // distribution across High Comfort (~13 GPs), Moderate Comfort (~19 GPs), and Needs Attention (~10 GPs).
  const rawRecords: Omit<GpPai42Record, 'paiRank' | 'comfortRank' | 'inclusionRank'>[] = KUNDRATHUR_42_GPS.map(
    (gp, idx) => {
      const isSomangalam = gp.gpName === 'Somangalam';
      const gpKey = gp.gpName.toLowerCase();
      const gpLiveTickets = ticketsByGp.get(gpKey) || [];
      const liveBreachedCount = gpLiveTickets.filter(
        (t) => t.status === 'SLA_BREACHED' || t.escalation_tier >= 2
      ).length;
      const liveVerifiedClosedCount = gpLiveTickets.filter(
        (t) => t.status === 'CLOSED_VERIFIED'
      ).length;
      const liveOpenCount = gpLiveTickets.filter(
        (t) =>
          t.status === 'VALIDATED_ROUTED' ||
          t.status === 'HOLD_NEEDS_CORROBORATION' ||
          t.status === 'REOPENED_DISPUTED' ||
          t.status === 'SLA_BREACHED' ||
          t.status === 'PENDING_CITIZEN_VERIFICATION'
      ).length;

      // Baseline tier tilt for realistic 42-GP block spread
      const bucket = hashString(`${gp.gpName}:tier-v3`) % 10;
      const baselineCenter = isSomangalam
        ? baseLiveAvgUptime
        : bucket >= 7
          ? seededFloat(`${gp.gpName}:hi`, 79.2, 88.6)
          : bucket >= 3
            ? seededFloat(`${gp.gpName}:mid`, 65.4, 77.8)
            : seededFloat(`${gp.gpName}:lo`, 51.5, 63.4);

      const ticketPenalty = isSomangalam
        ? 0 // already embedded in liveIndicators
        : Math.min(6, liveBreachedCount * 2.4 + Math.max(0, liveOpenCount - 1) * 0.8);

      // Compute 18 Theme 6 indicators for this GP
      const gpIndicators: PaiIndicator[] = isSomangalam
        ? liveIndicators.map((ind) => ({ ...ind }))
        : liveIndicators.map((ind) => {
            const deltaShift = baselineCenter - baseLiveAvgUptime;
            const indJitter = seededFloat(`${gp.gpName}:${ind.code}:j`, -6.5, 6.5);
            const paperJitter = seededFloat(`${gp.gpName}:${ind.code}:p`, -4.2, 4.2);
            const onPaper = round1(clamp(ind.on_paper_score + deltaShift * 0.35 + paperJitter, 58, 99.5));
            const liveUp = round1(
              clamp(ind.live_uptime_score + deltaShift + indJitter - ticketPenalty, 38, onPaper)
            );
            const gap = onPaper - liveUp;
            const openIssues =
              gap >= 16 ? 2 : gap >= 9 ? 1 : 0;
            const slaDed = gap >= 18 ? round1(seededFloat(`${gp.gpName}:${ind.code}:s`, 2.0, 6.0)) : 0;
            return {
              ...ind,
              on_paper_score: onPaper,
              live_uptime_score: liveUp,
              denominator_gap_flagged: gap >= 11,
              open_verified_issues: openIssues,
              sla_deductions: slaDed,
            };
          });

      const onPaperPaiScore = isSomangalam
        ? round1(baseLiveAvgOnPaper)
        : round1(
            gpIndicators.reduce((acc, i) => acc + i.on_paper_score, 0) /
              Math.max(gpIndicators.length, 1)
          );
      const livePaiScore = isSomangalam
        ? round1(baseLiveAvgUptime)
        : round1(
            gpIndicators.reduce((acc, i) => acc + i.live_uptime_score, 0) /
              Math.max(gpIndicators.length, 1)
          );
      const paperToGroundGap = round1(Math.max(0, onPaperPaiScore - livePaiScore));

      // Derive 5 Wide Panchayat Comfortability Classes (0-100) anchored to PAI & live indicators
      const findInd = (codes: string[]) => {
        const subset = gpIndicators.filter((i) => codes.includes(i.code));
        if (subset.length === 0) return livePaiScore;
        return subset.reduce((acc, i) => acc + i.live_uptime_score, 0) / subset.length;
      };

      const waterBase = findInd(['T6-14', 'T6-15', 'T6-13', 'T6-12']);
      const mobilityBase = findInd(['T6-01', 'T6-02', 'T6-12']);
      const civicBase = findInd(['T6-08', 'T6-10', 'T6-11', 'T6-17']);
      const govBase = findInd(['T6-05', 'T6-06', 'T6-07', 'T6-18']);

      const waterSanitationComfort = round1(
        clamp(
          waterBase * 0.72 +
            seededFloat(`${gp.gpName}:ws`, 14, 24) -
            (isSomangalam ? liveBreachedCount * 1.4 : ticketPenalty * 0.5),
          42,
          96
        )
      );

      const mobilityStreetComfort = round1(
        clamp(
          mobilityBase * 0.72 +
            seededFloat(`${gp.gpName}:ms`, 13, 25) -
            (isSomangalam ? liveOpenCount * 0.6 : ticketPenalty * 0.4),
          40,
          95
        )
      );

      const civicSlaSafetyComfort = round1(
        clamp(
          civicBase * 0.68 +
            seededFloat(`${gp.gpName}:cs`, 15, 27) +
            liveVerifiedClosedCount * 1.2 -
            liveBreachedCount * 3.1,
          41,
          96
        )
      );

      const governanceWelfareComfort = round1(
        clamp(
          govBase * 0.68 +
            seededFloat(`${gp.gpName}:gw`, 17, 28) +
            (isSomangalam ? 3.4 : 0),
          45,
          97
        )
      );

      const compositeComfortIndex = round1(
        waterSanitationComfort * 0.28 +
          mobilityStreetComfort * 0.24 +
          civicSlaSafetyComfort * 0.24 +
          governanceWelfareComfort * 0.24
      );

      const comfortTier = classifyComfortTier(compositeComfortIndex);

      const subMetrics: GpComfortSubMetrics = {
        tapSupplyReliabilityPct: round1(clamp(waterSanitationComfort + seededFloat(`${gp.gpName}:s1`, -3, 4), 40, 99)),
        dryTapIncidents30d: Math.max(0, Math.round((100 - waterSanitationComfort) / 5.5)),
        drainageFlowPct: round1(clamp(waterSanitationComfort - seededFloat(`${gp.gpName}:s2`, 0, 5), 36, 97)),
        solidWasteCleanlinessPct: round1(clamp(waterSanitationComfort + seededFloat(`${gp.gpName}:s3`, -2, 5), 44, 98)),
        roadQualityPct: round1(clamp(mobilityStreetComfort + seededFloat(`${gp.gpName}:s4`, -3, 4), 38, 97)),
        monsoonResiliencePct: round1(clamp(mobilityStreetComfort - seededFloat(`${gp.gpName}:s5`, 1, 7), 32, 95)),
        streetlightUptimePct: round1(clamp(mobilityStreetComfort + seededFloat(`${gp.gpName}:s6`, 2, 8), 48, 99)),
        avgClosureDays: round1(clamp(9.4 - (civicSlaSafetyComfort - 45) * 0.12, 1.8, 10.5)),
        citizenVerifiedClosurePct: round1(clamp(civicSlaSafetyComfort + seededFloat(`${gp.gpName}:s7`, -2, 6), 44, 99)),
        hazardReadinessPct: round1(clamp(civicSlaSafetyComfort + seededFloat(`${gp.gpName}:s8`, -4, 4), 42, 97)),
        gramSabhaOpennessPct: round1(clamp(governanceWelfareComfort + seededFloat(`${gp.gpName}:s9`, -2, 5), 48, 99)),
        welfareDeliveryPct: round1(clamp(governanceWelfareComfort + seededFloat(`${gp.gpName}:s10`, -3, 4), 46, 98)),
        auditAccountabilityPct: round1(clamp(governanceWelfareComfort + seededFloat(`${gp.gpName}:s11`, -4, 5), 45, 99)),
      };

      const lsdgThemes: GpLsdgThemeScore[] = [
        {
          themeNo: 4,
          nameEn: 'Water Sufficient Panchayat',
          nameTa: 'தண்ணீர் நிறைந்த ஊராட்சி',
          score: waterSanitationComfort,
        },
        {
          themeNo: 5,
          nameEn: 'Clean & Green Panchayat',
          nameTa: 'தூய்மை & பசுமை ஊராட்சி',
          score: round1(clamp((waterSanitationComfort + mobilityStreetComfort) / 2, 42, 96)),
        },
        {
          themeNo: 6,
          nameEn: 'Self-Sufficient Infrastructure',
          nameTa: 'சுயசார்பு உட்கட்டமைப்பு',
          score: livePaiScore,
        },
        {
          themeNo: 7,
          nameEn: 'Socially Just & Secured',
          nameTa: 'சமூக நீதி & பாதுகாப்பு',
          score: civicSlaSafetyComfort,
        },
        {
          themeNo: 8,
          nameEn: 'Good Governance Panchayat',
          nameTa: 'நல்லாட்சி ஊராட்சி',
          score: governanceWelfareComfort,
        },
      ];

      const grantUnlocked = livePaiScore >= 75;
      const projectedGrantLakhs = isSomangalam
        ? 8.4
        : round1(5.8 + (gp.households / 1000) * 1.45);
      const eligibleGrantCapInr = Math.round(projectedGrantLakhs * 100000);
      const pointsToUnlock = round1(Math.max(0, 75 - livePaiScore));

      // Distinct per-GP Zero-Smartphone Inclusion Index & 4-channel voice/landline breakdown
      const missedCall2gPct = round1(
        clamp(
          seededFloat(`${gp.gpName}:ch-2g`, 34.5, 48.2) + (gp.wardCount <= 6 ? 3.2 : -1.1),
          31.0,
          51.5
        )
      );
      const buttonPhoneIvrPct = round1(
        clamp(seededFloat(`${gp.gpName}:ch-ivr`, 24.5, 36.8), 22.0, 38.5)
      );
      const sharedLandlinePct = round1(
        clamp(seededFloat(`${gp.gpName}:ch-ll`, 11.2, 20.6), 9.5, 22.5)
      );
      const rawNonSmartphone = round1(
        clamp(missedCall2gPct + buttonPhoneIvrPct + sharedLandlinePct, 79.4, 96.4)
      );
      const smartphoneWebPct = round1(Math.max(3.6, 100 - rawNonSmartphone));
      // Re-balance sharedLandlinePct slightly if clamped so all 4 channels sum cleanly to 100.0
      const adjustedLandlinePct = round1(
        Math.max(8.0, 100 - smartphoneWebPct - missedCall2gPct - buttonPhoneIvrPct)
      );
      const zeroSmartphoneInclusionIndex = round1(
        missedCall2gPct + buttonPhoneIvrPct + adjustedLandlinePct
      );
      const inclusionChannels: GpInclusionChannels = {
        missedCall2gPct,
        buttonPhoneIvrPct,
        sharedLandlinePct: adjustedLandlinePct,
        smartphoneWebPct: round1(Math.max(0, 100 - zeroSmartphoneInclusionIndex)),
      };

      // Distinct per-GP Grant-Unlock Milestones, Tranche Status & Unlocked INR
      const m1Pai = livePaiScore >= 75;
      const m2Audit = subMetrics.auditAccountabilityPct >= 76;
      const m3Dlp = subMetrics.citizenVerifiedClosurePct >= 74;
      const m4Inclusion = zeroSmartphoneInclusionIndex >= 85;

      const unlockMilestones: GpUnlockMilestone[] = [
        {
          id: 'PAI_FRONT_RUNNER',
          labelEn: `PAI 2.0 Theme 6 Live Uptime >= 75.0 (Now ${livePaiScore.toFixed(1)})`,
          labelTa: `PAI 2.0 கருப்பொருள் 6 நேரடி நிலை >= 75.0 (தற்போது ${livePaiScore.toFixed(1)})`,
          completed: m1Pai,
          weightPct: 40,
        },
        {
          id: 'SHG_AUDIT_SHIELD',
          labelEn: `PLF SHG Social Audit & CAG Shield >= 76% (Now ${subMetrics.auditAccountabilityPct.toFixed(0)}%)`,
          labelTa: `மகளிர் குழு சமூக தணிக்கை & CAG பாதுகாப்பு >= 76% (தற்போது ${subMetrics.auditAccountabilityPct.toFixed(0)}%)`,
          completed: m2Audit,
          weightPct: 25,
        },
        {
          id: 'DLP_RETENTION_LOCK',
          labelEn: `15th FC 180-Day DLP Citizen Verification >= 74% (Now ${subMetrics.citizenVerifiedClosurePct.toFixed(0)}%)`,
          labelTa: `15வது நிதிக்குழு 180-நாள் DLP சரிபார்ப்பு >= 74% (தற்போது ${subMetrics.citizenVerifiedClosurePct.toFixed(0)}%)`,
          completed: m3Dlp,
          weightPct: 20,
        },
        {
          id: 'ZERO_SMARTPHONE_EQUITY',
          labelEn: `Zero-Smartphone Voice & Landline Equity >= 85% (Now ${zeroSmartphoneInclusionIndex.toFixed(1)}%)`,
          labelTa: `ஸ்மார்ட்போன் இல்லா குரல் & தரைவழி சமத்துவம் >= 85% (தற்போது ${zeroSmartphoneInclusionIndex.toFixed(1)}%)`,
          completed: m4Inclusion,
          weightPct: 15,
        },
      ];

      const milestoneScore = unlockMilestones.reduce(
        (acc, m) => acc + (m.completed ? m.weightPct : 0),
        0
      );
      const scoreRatioPct = clamp((livePaiScore / 75) * 100, 35, 100);
      const grantUnlockPercent = grantUnlocked
        ? round1(clamp(82 + milestoneScore * 0.18, 86, 100))
        : round1(clamp(scoreRatioPct * 0.72 + milestoneScore * 0.28, 32, 94.5));

      const trancheStatus: GrantTrancheStatus = grantUnlocked
        ? 'UNLOCKED_FRONT_RUNNER'
        : livePaiScore >= 64
          ? 'PARTIAL_TRANCHE_1'
          : 'LOCKED_BELOW_THRESHOLD';

      const unlockedAmountInr =
        trancheStatus === 'UNLOCKED_FRONT_RUNNER'
          ? Math.round((eligibleGrantCapInr * grantUnlockPercent) / 100)
          : trancheStatus === 'PARTIAL_TRANCHE_1'
            ? Math.round(eligibleGrantCapInr * (grantUnlockPercent / 100) * 0.55)
            : Math.round(eligibleGrantCapInr * 0.15);

      const cagShieldedCount = Math.max(
        2,
        Math.round(seededFloat(`${gp.gpName}:cag`, 4, 19) + (grantUnlocked ? 5 : 0))
      );
      const contestedBlockedCount = Math.max(
        0,
        Math.round(seededFloat(`${gp.gpName}:blk`, 0, 4) + (liveBreachedCount > 0 ? 1 : 0))
      );
      const callsDeflectedCount = Math.max(
        14,
        Math.round((gp.households / 65) * seededFloat(`${gp.gpName}:def`, 0.75, 1.35))
      );
      const welfareSlipsTotal = Math.max(
        10,
        Math.round((gp.households / 120) * seededFloat(`${gp.gpName}:wft`, 0.8, 1.25))
      );
      const welfareSlipsDelivered = Math.min(
        welfareSlipsTotal,
        Math.max(4, Math.round(welfareSlipsTotal * (subMetrics.welfareDeliveryPct / 100)))
      );

      // Find the weakest Theme 6 indicator for actionable GP-specific guidance
      const weakestInd = [...gpIndicators].sort(
        (a, b) => a.live_uptime_score - b.live_uptime_score
      )[0];
      const nextActionsEn = grantUnlocked
        ? [
            `Maintain Front-Runner status (#${gp.lgdCode}) by keeping ${weakestInd?.code || 'T6-14'} above 75% live uptime.`,
            `Verify remaining ${Math.max(0, welfareSlipsTotal - welfareSlipsDelivered)} doorstep welfare slip(s) through e-Sevai Maiyam before quarter close.`,
            `Retain 180-day DLP contractor retention locks across ${gp.wardCount} wards to keep CAG Audit Shield active.`,
          ]
        : [
            `Close +${pointsToUnlock.toFixed(1)} PAI points in ${gp.gpName} by resolving ${weakestInd?.code || 'T6-14'} (${weakestInd?.name || 'Water & WASH'}) open ward issues.`,
            `Complete PLF SHG voice verification on pending closures to lift Audit Shield above 76% (now ${subMetrics.auditAccountabilityPct.toFixed(0)}%).`,
            `Dispatch Oor-Arivippu Tamil voice schedules across all ${gp.wardCount} wards to sustain ${zeroSmartphoneInclusionIndex.toFixed(1)}% zero-smartphone equity.`,
          ];
      const nextActionsTa = grantUnlocked
        ? [
            `${gp.gpNameTa} முன்னணி தகுதியைத் தக்கவைக்க ${weakestInd?.code || 'T6-14'} குறியீட்டை 75%-க்கு மேல் பராமரிக்கவும்.`,
            `காலாண்டு முடிவதற்குள் மீதமுள்ள ${Math.max(0, welfareSlipsTotal - welfareSlipsDelivered)} வீட்டு வாசல் நலத்திட்ட சீட்டுகளை இ-சேவை வழியாக வழங்கவும்.`,
            `CAG தணிக்கை பாதுகாப்பிற்காக ${gp.wardCount} வார்டுகளிலும் 180-நாள் DLP ஒப்பந்த தக்கவைப்பைத் தொடரவும்.`,
          ]
        : [
            `${gp.gpNameTa} ஊராட்சியில் +${pointsToUnlock.toFixed(1)} PAI புள்ளிகளை அடைய ${weakestInd?.code || 'T6-14'} குறியீட்டுப் புகார்களை விரைந்து தீர்க்கவும்.`,
            `தணிக்கை பாதுகாப்பை 76%-க்கு உயர்த்த (தற்போது ${subMetrics.auditAccountabilityPct.toFixed(0)}%) மகளிர் குழு குரல் சரிபார்ப்பை முடிக்கவும்.`,
            `${zeroSmartphoneInclusionIndex.toFixed(1)}% ஸ்மார்ட்போன் இல்லா சமத்துவத்தை வலுப்படுத்த ${gp.wardCount} வார்டுகளிலும் ஊர்-அறிவிப்பு ஒலிபரப்பவும்.`,
          ];

      return {
        index: idx + 1,
        gpName: gp.gpName,
        gpNameTa: gp.gpNameTa,
        gpCode: `TN-KANCH-KUND-${gp.gpName.slice(0, 6).toUpperCase()}`,
        lgdCode: gp.lgdCode,
        wardCount: gp.wardCount,
        households: gp.households,
        isSomangalam,
        liveTicketsCount: gpLiveTickets.length,
        liveOpenCount,
        liveBreachedCount,
        liveVerifiedClosedCount,
        onPaperPaiScore,
        livePaiScore,
        paperToGroundGap,
        grantUnlocked,
        projectedGrantLakhs,
        grantUnlockPercent,
        eligibleGrantCapInr,
        unlockedAmountInr,
        trancheStatus,
        pointsToUnlock,
        unlockMilestones,
        zeroSmartphoneInclusionIndex,
        inclusionChannels,
        cagShieldedCount,
        contestedBlockedCount,
        callsDeflectedCount,
        welfareSlipsDelivered,
        welfareSlipsTotal,
        nextActionsEn,
        nextActionsTa,
        waterSanitationComfort,
        mobilityStreetComfort,
        civicSlaSafetyComfort,
        governanceWelfareComfort,
        compositeComfortIndex,
        comfortTier,
        subMetrics,
        lsdgThemes,
        indicators: gpIndicators,
        disclosureQueue: buildGpDisclosureQueue(gp),
      };
    }
  );

  // Rank by livePaiScore, compositeComfortIndex, and zeroSmartphoneInclusionIndex
  const byPaiDesc = [...rawRecords].sort((a, b) => b.livePaiScore - a.livePaiScore);
  const byComfortDesc = [...rawRecords].sort(
    (a, b) => b.compositeComfortIndex - a.compositeComfortIndex
  );
  const byInclusionDesc = [...rawRecords].sort(
    (a, b) => b.zeroSmartphoneInclusionIndex - a.zeroSmartphoneInclusionIndex
  );

  const paiRankMap = new Map<string, number>();
  byPaiDesc.forEach((r, i) => paiRankMap.set(r.gpName, i + 1));

  const comfortRankMap = new Map<string, number>();
  byComfortDesc.forEach((r, i) => comfortRankMap.set(r.gpName, i + 1));

  const inclusionRankMap = new Map<string, number>();
  byInclusionDesc.forEach((r, i) => inclusionRankMap.set(r.gpName, i + 1));

  const panchayats: GpPai42Record[] = rawRecords.map((r) => ({
    ...r,
    paiRank: paiRankMap.get(r.gpName) || 42,
    comfortRank: comfortRankMap.get(r.gpName) || 42,
    inclusionRank: inclusionRankMap.get(r.gpName) || 42,
  }));

  const byName: Record<string, GpPai42Record> = {};
  for (const gp of panchayats) {
    byName[gp.gpName] = gp;
  }

  const count = Math.max(panchayats.length, 1);
  const meanOf = (fn: (g: GpPai42Record) => number) =>
    round1(panchayats.reduce((acc, g) => acc + fn(g), 0) / count);

  const sortedByComposite = [...panchayats].sort(
    (a, b) => b.compositeComfortIndex - a.compositeComfortIndex
  );
  const topGp = sortedByComposite[0];
  const lowestGp = sortedByComposite[sortedByComposite.length - 1];
  const somangalamGp = byName['Somangalam'] || panchayats[0];

  const mid = Math.floor(sortedByComposite.length / 2);
  const medianComposite = round1(
    sortedByComposite.length % 2 === 0
      ? (sortedByComposite[mid - 1].compositeComfortIndex +
          sortedByComposite[mid].compositeComfortIndex) /
          2
      : sortedByComposite[mid].compositeComfortIndex
  );

  const blockAverageIndicators: PaiIndicator[] = liveIndicators.map((ind, idx) => {
    const avgOnPaper = round1(
      panchayats.reduce((acc, g) => acc + (g.indicators[idx]?.on_paper_score ?? ind.on_paper_score), 0) /
        count
    );
    const avgLive = round1(
      panchayats.reduce(
        (acc, g) => acc + (g.indicators[idx]?.live_uptime_score ?? ind.live_uptime_score),
        0
      ) / count
    );
    const openSum = panchayats.reduce(
      (acc, g) => acc + (g.indicators[idx]?.open_verified_issues ?? 0),
      0
    );
    const slaAvg = round1(
      panchayats.reduce((acc, g) => acc + (g.indicators[idx]?.sla_deductions ?? 0), 0) / count
    );
    return {
      ...ind,
      on_paper_score: avgOnPaper,
      live_uptime_score: avgLive,
      denominator_gap_flagged: avgOnPaper - avgLive >= 11,
      open_verified_issues: openSum,
      sla_deductions: slaAvg,
    };
  });

  const stats: Block42Statistics = {
    totalGps: panchayats.length,
    blockMean: {
      onPaperPaiScore: meanOf((g) => g.onPaperPaiScore),
      livePaiScore: meanOf((g) => g.livePaiScore),
      paperToGroundGap: meanOf((g) => g.paperToGroundGap),
      waterSanitationComfort: meanOf((g) => g.waterSanitationComfort),
      mobilityStreetComfort: meanOf((g) => g.mobilityStreetComfort),
      civicSlaSafetyComfort: meanOf((g) => g.civicSlaSafetyComfort),
      governanceWelfareComfort: meanOf((g) => g.governanceWelfareComfort),
      compositeComfortIndex: meanOf((g) => g.compositeComfortIndex),
    },
    topGp,
    lowestGp,
    somangalamGp,
    spreadComposite: round1(topGp.compositeComfortIndex - lowestGp.compositeComfortIndex),
    medianComposite,
    grantUnlockedCount: panchayats.filter((g) => g.grantUnlocked).length,
    tierCounts: {
      high: panchayats.filter((g) => g.comfortTier === 'HIGH_COMFORT').length,
      moderate: panchayats.filter((g) => g.comfortTier === 'MODERATE_COMFORT').length,
      needsAttention: panchayats.filter((g) => g.comfortTier === 'NEEDS_ATTENTION').length,
    },
    blockGrantSummary: {
      totalEligibleGrantCapInr: panchayats.reduce((acc, g) => acc + g.eligibleGrantCapInr, 0),
      totalUnlockedAmountInr: panchayats.reduce((acc, g) => acc + g.unlockedAmountInr, 0),
      meanGrantUnlockPercent: meanOf((g) => g.grantUnlockPercent),
      meanZeroSmartphoneInclusionIndex: meanOf((g) => g.zeroSmartphoneInclusionIndex),
      meanInclusionChannels: {
        missedCall2gPct: meanOf((g) => g.inclusionChannels.missedCall2gPct),
        buttonPhoneIvrPct: meanOf((g) => g.inclusionChannels.buttonPhoneIvrPct),
        sharedLandlinePct: meanOf((g) => g.inclusionChannels.sharedLandlinePct),
        smartphoneWebPct: meanOf((g) => g.inclusionChannels.smartphoneWebPct),
      },
      totalCagShielded: panchayats.reduce((acc, g) => acc + g.cagShieldedCount, 0),
      totalContestedBlocked: panchayats.reduce((acc, g) => acc + g.contestedBlockedCount, 0),
      totalCallsDeflected: panchayats.reduce((acc, g) => acc + g.callsDeflectedCount, 0),
      totalWelfareSlipsDelivered: panchayats.reduce((acc, g) => acc + g.welfareSlipsDelivered, 0),
      totalWelfareSlipsTotal: panchayats.reduce((acc, g) => acc + g.welfareSlipsTotal, 0),
    },
  };

  return {
    panchayats,
    byName,
    stats,
    blockAverageIndicators,
  };
}
