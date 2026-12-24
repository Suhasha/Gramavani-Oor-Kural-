/**
 * GRAMA-VANI (OOR-KURAL) v3.0G — Tamil-First Voice NLU, 8-Category Official TN/India SOS Classifier,
 * Anti-Misuse Routine Civic Triage Guard, and Spoken Tamil Number/Ward/Menu Parsers.
 *
 * Handles Tamil Unicode (ta-IN), Colloquial Spoken Tamil, Tanglish, and English across
 * both Mobile 2G Button Phones and Shared Panchayat Landlines (044...).
 */

export type OfficialSosCategory =
  | 'MEDICAL_AMBULANCE_108'
  | 'FIRE_GAS_LEAK_101'
  | 'ELECTRICAL_HAZARD_1912'
  | 'CHILD_SAFETY_1098'
  | 'WOMEN_SAFETY_181_112'
  | 'ELDER_DISTRESS_14567'
  | 'POLICE_CRIME_100'
  | 'DISASTER_FLOOD_1077';

export type DispatchableSosType = OfficialSosCategory | 'SILENT_DISTRESS_99';

export type EmergencyCategory = DispatchableSosType | 'GENERIC_PENDING_DETAILS';

export type CallerChannelType = 'MOBILE_2G_BUTTON_PHONE' | 'PANCHAYAT_LANDLINE_PSTN';

export type VoiceMenuIntent = '1' | '2' | '3' | '4' | '5' | '0';

export interface SosCategoryMetadata {
  category: DispatchableSosType;
  keypadDigit: string;
  labelEn: string;
  labelTa: string;
  shortBadge: string;
  helpline: string;
  localResponderRole: string;
  slaMins: number;
  badgeClass: string;
  buttonClass: string;
  samplePhraseTa: string;
  samplePhraseEn: string;
}

export const OFFICIAL_8_CATEGORIES: OfficialSosCategory[] = [
  'MEDICAL_AMBULANCE_108',
  'FIRE_GAS_LEAK_101',
  'ELECTRICAL_HAZARD_1912',
  'CHILD_SAFETY_1098',
  'WOMEN_SAFETY_181_112',
  'ELDER_DISTRESS_14567',
  'POLICE_CRIME_100',
  'DISASTER_FLOOD_1077',
];

export const OFFICIAL_SOS_CATALOG: Record<DispatchableSosType, SosCategoryMetadata> = {
  MEDICAL_AMBULANCE_108: {
    category: 'MEDICAL_AMBULANCE_108',
    keypadDigit: '1',
    labelEn: 'Medical / Ambulance / Maternity',
    labelTa: 'மருத்துவ அவசரம் / ஆம்புலன்ஸ்',
    shortBadge: 'MEDICAL · 108/102/112',
    helpline: '108 Ambulance / 102 Maternity / 112 ERSS',
    localResponderRole: 'PHC Medical Officer + Ward Emergency Volunteer',
    slaMins: 8,
    badgeClass: 'bg-red-700 text-white border-red-800',
    buttonClass: 'bg-red-700 hover:bg-red-800 text-white border-red-800',
    samplePhraseTa: 'அவசரம்! வார்டு 4-ல மாரடைப்பு நெஞ்சு வலி, ஆம்புலன்ஸ் வேணும்',
    samplePhraseEn: 'Medical emergency! Heart attack chest pain in Ward 4, send 108 ambulance',
  },
  FIRE_GAS_LEAK_101: {
    category: 'FIRE_GAS_LEAK_101',
    keypadDigit: '2',
    labelEn: 'Fire / LPG Gas Leak',
    labelTa: 'தீ விபத்து / கேஸ் லீக்',
    shortBadge: 'FIRE / LPG · 101/1906',
    helpline: '101 Fire & Rescue / 1906 LPG Gas Leak / 112 ERSS',
    localResponderRole: 'Nearest Fire Station + GP Secretary',
    slaMins: 8,
    badgeClass: 'bg-orange-700 text-white border-orange-800',
    buttonClass: 'bg-orange-700 hover:bg-orange-800 text-white border-orange-800',
    samplePhraseTa: 'தீ பிடிச்சிருச்சு! வார்டு 3 வீட்டுல கேஸ் சிலிண்டர் லீக் ஆகுது',
    samplePhraseEn: 'Gas cylinder leak and fire inside Ward 3 house, send 101 fire rescue',
  },
  ELECTRICAL_HAZARD_1912: {
    category: 'ELECTRICAL_HAZARD_1912',
    keypadDigit: '3',
    labelEn: 'Live Electric Wire / Transformer Hazard',
    labelTa: 'மின்கம்பி அறுந்து / மின்சார ஆபத்து',
    shortBadge: 'LIVE WIRE · 1912/1077',
    helpline: '1912 TANGEDCO Minnagam + 1077 / 112 ERSS',
    localResponderRole: 'Local TNEB Lineman + Ward Disaster Volunteer',
    slaMins: 10,
    badgeClass: 'bg-amber-700 text-white border-amber-800',
    buttonClass: 'bg-amber-700 hover:bg-amber-800 text-white border-amber-800',
    samplePhraseTa: 'வார்டு 2 பள்ளிக்கூடம் பக்கத்துல கரண்ட் கம்பி அறுந்து விழுந்துருச்சு',
    samplePhraseEn: 'Live electric wire fallen near Ward 2 school, high voltage sparks',
  },
  CHILD_SAFETY_1098: {
    category: 'CHILD_SAFETY_1098',
    keypadDigit: '4',
    labelEn: 'Child Safety / Missing Child',
    labelTa: 'குழந்தை பாதுகாப்பு / காணவில்லை',
    shortBadge: 'CHILDLINE · 1098/112',
    helpline: '1098 Childline / 112 ERSS',
    localResponderRole: 'Ward SHG Convener + District Child Protection Unit',
    slaMins: 10,
    badgeClass: 'bg-purple-700 text-white border-purple-800',
    buttonClass: 'bg-purple-700 hover:bg-purple-800 text-white border-purple-800',
    samplePhraseTa: 'வார்டு 5-ல குழந்தை காணவில்லை, உடனே உதவி வேணும்',
    samplePhraseEn: 'Missing child near Ward 5 bus stand, immediate 1098 Childline help needed',
  },
  WOMEN_SAFETY_181_112: {
    category: 'WOMEN_SAFETY_181_112',
    keypadDigit: '5',
    labelEn: "Women's Safety / Domestic Violence",
    labelTa: 'பெண்கள் பாதுகாப்பு / குடும்ப வன்முறை',
    shortBadge: "WOMEN'S SAFETY · 181/112",
    helpline: '181 / 1091 Women Helpline / 112 ERSS',
    localResponderRole: 'Ward Mahalir Thittam PLF Rapid Responder',
    slaMins: 10,
    badgeClass: 'bg-rose-700 text-white border-rose-800',
    buttonClass: 'bg-rose-700 hover:bg-rose-800 text-white border-rose-800',
    samplePhraseTa: 'அவசரம்! பெண்கள் பாதுகாப்பு உதவி — வீட்டு வன்முறை நடக்குது',
    samplePhraseEn: 'Women safety emergency — domestic violence and harassment in Ward 4',
  },
  ELDER_DISTRESS_14567: {
    category: 'ELDER_DISTRESS_14567',
    keypadDigit: '6',
    labelEn: 'Elder Distress / Senior Citizen Fall',
    labelTa: 'முதியோர் உதவி / ஆபத்து',
    shortBadge: 'ELDER LINE · 14567/112',
    helpline: '14567 Elder Line (Senior Citizens) / 112 ERSS',
    localResponderRole: 'Ward SHG Volunteer + GP Secretary',
    slaMins: 15,
    badgeClass: 'bg-indigo-700 text-white border-indigo-800',
    buttonClass: 'bg-indigo-700 hover:bg-indigo-800 text-white border-indigo-800',
    samplePhraseTa: 'வார்டு 1-ல பாட்டி விழுந்துட்டாங்க, முதியோர் உதவி வேணும்',
    samplePhraseEn: 'Elderly woman fell alone at home in Ward 1, senior citizen help needed',
  },
  POLICE_CRIME_100: {
    category: 'POLICE_CRIME_100',
    keypadDigit: '7',
    labelEn: 'Police / Violent Crime / Weapon',
    labelTa: 'காவல் உதவி / கொள்ளை / தாக்குதல்',
    shortBadge: 'POLICE · 100/112',
    helpline: '100 Police Control Room / 112 ERSS',
    localResponderRole: 'Kundrathur Police Patrol + BDO Alert',
    slaMins: 8,
    badgeClass: 'bg-slate-900 text-white border-slate-950',
    buttonClass: 'bg-slate-800 hover:bg-slate-900 text-white border-slate-900',
    samplePhraseTa: 'திருடன் வீட்டுக்குள்ள புகுந்துட்டான், கத்தி வச்சிருக்கான், போலீஸ் அனுப்புங்க',
    samplePhraseEn: 'Thief inside house with knife in Ward 3, send 100 Police patrol immediately',
  },
  DISASTER_FLOOD_1077: {
    category: 'DISASTER_FLOOD_1077',
    keypadDigit: '8',
    labelEn: 'Flood / Cyclone / Structural Collapse',
    labelTa: 'வெள்ளம் / புயல் / சுவர் இடிப்பு',
    shortBadge: 'DISASTER · 1077/1070',
    helpline: '1077 District Disaster Control / 1070 TNDMA / 112 ERSS',
    localResponderRole: 'District Disaster Rescue + Ward Volunteer',
    slaMins: 15,
    badgeClass: 'bg-teal-700 text-white border-teal-800',
    buttonClass: 'bg-teal-700 hover:bg-teal-800 text-white border-teal-800',
    samplePhraseTa: 'வெள்ளம்! வார்டு 6 வீட்டுக்குள்ள தண்ணி புகுந்துருச்சு, சுவர் இடிந்தது',
    samplePhraseEn: 'Severe flood water entered house in Ward 6 and boundary wall collapsed',
  },
  SILENT_DISTRESS_99: {
    category: 'SILENT_DISTRESS_99',
    keypadDigit: '9',
    labelEn: 'Discreet 9-9 Silent Distress (Zero Audio)',
    labelTa: 'ஒலியில்லா 9-9 ரகசிய அவசர அழைப்பு',
    shortBadge: '🔇 SILENT DISTRESS 9-9',
    helpline: '181 / 1091 Women Helpline / 112 ERSS',
    localResponderRole: 'Ward Mahalir Thittam PLF Rapid Responder',
    slaMins: 10,
    badgeClass: 'bg-slate-950 text-red-100 border-red-500',
    buttonClass: 'bg-slate-950 hover:bg-red-950 text-red-100 border-red-600',
    samplePhraseTa: '9-9 ஒலியில்லா ரகசிய அவசர சைகை',
    samplePhraseEn: 'Discreet 9-9 Silent Distress beacon — Zero Loudspeaker Audio',
  },
};

export function isLandlinePhoneNumber(phone: string): boolean {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return false;
  return (
    digits === '0442478110' ||
    digits.startsWith('044') ||
    digits === '91442478110' ||
    digits.startsWith('91044')
  );
}

export function getCallerChannelType(phone: string, isLandlineFlag?: boolean): CallerChannelType {
  if (isLandlineFlag || isLandlinePhoneNumber(phone)) {
    return 'PANCHAYAT_LANDLINE_PSTN';
  }
  return 'MOBILE_2G_BUTTON_PHONE';
}

export function getChannelLocationTag(channel: CallerChannelType, wardNumber: number): string {
  if (channel === 'PANCHAYAT_LANDLINE_PSTN') {
    return 'BSNL-PSTN-0442478110 · Somangalam Panchayat Office Fixed Line';
  }
  const cellMap: Record<number, string> = {
    1: 'TN-KANCH-LAC402-CELL11',
    2: 'TN-KANCH-LAC402-CELL14',
    3: 'TN-KANCH-LAC402-CELL16',
    4: 'TN-KANCH-LAC402-CELL18',
    5: 'TN-KANCH-LAC402-CELL21',
    6: 'TN-KANCH-LAC402-CELL24',
  };
  const baseTower =
    cellMap[wardNumber] || `TN-KANCH-LAC402-CELL${String(10 + (wardNumber % 30)).padStart(2, '0')}`;
  return `${baseTower} (Cell-Tower Triangulated)`;
}

function escapeRegex(literal: string): string {
  return literal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function matchKeywordList(rawText: string, keywords: string[]): string[] {
  const lower = String(rawText || '').toLowerCase();
  const hits: string[] = [];

  for (const kw of keywords) {
    const isAscii = /^[\x20-\x7E]+$/.test(kw);
    if (isAscii) {
      const pattern = new RegExp(
        `(?:^|[\\s.,!?;:'"()\\-_/])${escapeRegex(kw)}(?:$|[\\s.,!?;:'"()\\-_/])`,
        'i'
      );
      if (pattern.test(lower)) {
        hits.push(kw);
      }
    } else if (lower.includes(kw.toLowerCase())) {
      hits.push(kw);
    }
  }
  return hits;
}

// ============================================================================
// A. Spoken Tamil Number, Ward & Confirmation Parsers
// ============================================================================

const NO_KEYWORDS = [
  'no',
  'nope',
  'cancel',
  'normal',
  'routine',
  'not emergency',
  'not an emergency',
  'false alarm',
  'back',
  'illa',
  'illai',
  'vendaam',
  'venam',
  'இல்லை',
  'இல்ல',
  'வேண்டாம்',
  'வேணாம்',
  'சாதாரண புகார்',
  'சாதாரண',
  'வழக்கமான',
  'ரத்து',
];

const YES_KEYWORDS = [
  'yes',
  'yeah',
  'yep',
  'confirm',
  'confirmed',
  'ok',
  'okay',
  'true',
  'dispatch',
  'aama',
  'aamam',
  'sari',
  'ஆம்',
  'ஆமா',
  'ஆமாம்',
  'சரி',
  'உண்மை',
  'அனுப்பு',
  'அனுப்புங்க',
  'பதிவு செய்',
  'பதிவு',
];

export function parseTamilYesNo(text: string): 'YES' | 'NO' | 'UNKNOWN' {
  const clean = String(text || '').trim().toLowerCase();
  if (!clean) return 'UNKNOWN';

  // Exact single digit shortcuts
  if (clean === '0') return 'NO';
  if (clean === '1') return 'YES';

  // Check NO first so phrases like "not emergency" or "சாதாரண புகார்" never trigger YES
  if (matchKeywordList(clean, NO_KEYWORDS).length > 0 || /\b0\b/.test(clean)) {
    return 'NO';
  }
  if (matchKeywordList(clean, YES_KEYWORDS).length > 0 || /\b1\b/.test(clean)) {
    return 'YES';
  }
  return 'UNKNOWN';
}

export function parseTamilWardNumber(text: string): number | null {
  const raw = String(text || '').trim();
  if (!raw) return null;

  // 1. Explicit numeric ward patterns: "ward 3", "w3", "வார்டு 3", "வார்ட் 3"
  const forwardMatch = raw.match(/(?:ward|வார்டு|வார்ட்|\bw)\s*[-:#]?\s*(\d{1,2})\b/i);
  if (forwardMatch) {
    const n = Number(forwardMatch[1]);
    if (Number.isInteger(n) && n >= 1 && n <= 99) return n;
  }

  // 2. Reverse numeric ordinal patterns: "3-வது வார்டு", "3வது வார்டு", "3rd ward"
  const reverseMatch = raw.match(
    /\b(\d{1,2})\s*[-]?\s*(?:வது|ம்|th|st|nd|rd)?\s*(?:ward|வார்டு|வார்ட்)/i
  );
  if (reverseMatch) {
    const n = Number(reverseMatch[1]);
    if (Number.isInteger(n) && n >= 1 && n <= 99) return n;
  }

  // 3. Spoken Tamil word forms for Wards 1-6 (both "வார்டு மூன்று" and "மூன்றாவது வார்டு")
  const tamilWardMatchers: { ward: number; rx: RegExp }[] = [
    {
      ward: 1,
      rx: /(?:வார்டு|வார்ட்)\s*(?:ஒன்று|ஒண்ணு|ஒன்னு|முதல்)|(?:முதல்|ஒன்றாவது|ஒண்ணாவது)\s*(?:வார்டு|வார்ட்)|ward\s*one\b|first\s*ward\b/i,
    },
    {
      ward: 2,
      rx: /(?:வார்டு|வார்ட்)\s*(?:இரண்டு|ரெண்டு)|(?:இரண்டாவது|ரெண்டாவது)\s*(?:வார்டு|வார்ட்)|ward\s*two\b|second\s*ward\b/i,
    },
    {
      ward: 3,
      rx: /(?:வார்டு|வார்ட்)\s*(?:மூன்று|மூணு)|(?:மூன்றாவது|மூணாவது)\s*(?:வார்டு|வார்ட்)|ward\s*three\b|third\s*ward\b/i,
    },
    {
      ward: 4,
      rx: /(?:வார்டு|வார்ட்)\s*(?:நான்கு|நாலு)|(?:நான்காவது|நாலாவது)\s*(?:வார்டு|வார்ட்)|ward\s*four\b|fourth\s*ward\b/i,
    },
    {
      ward: 5,
      rx: /(?:வார்டு|வார்ட்)\s*(?:ஐந்து|அஞ்சு)|(?:ஐந்தாவது|அஞ்சாவது)\s*(?:வார்டு|வார்ட்)|ward\s*five\b|fifth\s*ward\b/i,
    },
    {
      ward: 6,
      rx: /(?:வார்டு|வார்ட்)\s*(?:ஆறு)|(?:ஆறாவது)\s*(?:வார்டு|வார்ட்)|ward\s*six\b|sixth\s*ward\b/i,
    },
  ];

  for (const item of tamilWardMatchers) {
    if (item.rx.test(raw)) return item.ward;
  }

  return null;
}

const MENU_5_KEYWORDS = [
  'budget',
  'panchayat info',
  'info desk',
  'gram sabha',
  'gramsabha',
  'contractor',
  'sanctioned',
  'e-gramswaraj',
  'egramswaraj',
  'water schedule',
  'water timing',
  'பட்ஜெட்',
  'பஞ்சாயத்து தகவல்',
  'நிதி',
  'கிராம சபை',
  'ஒப்பந்ததாரர்',
  'செலவு',
  'பணம் எவ்வளவு',
  'வெளிப்படைத்தன்மை',
  'குடிநீர் நேரம்',
  'ஐந்து',
  'அஞ்சு',
];

const MENU_1_KEYWORDS = [
  'new complaint',
  'file complaint',
  'report complaint',
  'complaint sollanum',
  'pugaar sollanum',
  'புதிய புகார்',
  'புகார் பதிவு',
  'புகார் சொல்லணும்',
  'புகார் அளிக்க',
  'ஒன்று',
  'ஒண்ணு',
  'ஒன்னு',
];

const MENU_2_KEYWORDS = [
  'check status',
  'ticket status',
  'complaint status',
  'status sollunga',
  'நிலவரம்',
  'புகார் நிலை',
  'என் புகார் என்ன ஆச்சு',
  'நிலை அறிய',
  'இரண்டு',
  'ரெண்டு',
];

const MENU_3_KEYWORDS = [
  'family',
  'switch member',
  'family member',
  'another member',
  'குடும்பம்',
  'வேறு நபர்',
  'குடும்ப உறுப்பினர்',
  'மூன்று',
  'மூணு',
];

const MENU_4_KEYWORDS = [
  'co-sign',
  'cosign',
  'support complaint',
  'upvote',
  'கையெழுத்து',
  'ஆதரவு',
  'ஒப்புதல்',
  'நான்கு',
  'நாலு',
];

const MENU_0_KEYWORDS = [
  'repeat menu',
  'back to menu',
  'main menu',
  'human operator',
  'மீண்டும்',
  'திரும்பு',
  'வழக்கமான அழைப்பு',
  'மனித உதவியாளர்',
];

export function parseTamilVoiceMenuIntent(
  text: string,
  options?: { isLandline?: boolean }
): VoiceMenuIntent | null {
  const clean = String(text || '').trim().toLowerCase();
  if (!clean) return null;

  if (clean === '5') return '5';
  if (clean === '1') return '1';
  if (clean === '2') return '2';
  if (clean === '3') return options?.isLandline ? null : '3';
  if (clean === '4') return '4';
  if (clean === '0') return '0';

  // Check Option 5 (Budget / Info Desk) FIRST so phrases like "வார்டு 3 பட்ஜெட் எவ்வளவு?"
  // always route to Option 5 rather than accidentally matching ward digit 3!
  if (matchKeywordList(clean, MENU_5_KEYWORDS).length > 0) return '5';
  if (matchKeywordList(clean, MENU_1_KEYWORDS).length > 0) return '1';
  if (matchKeywordList(clean, MENU_2_KEYWORDS).length > 0) return '2';
  if (!options?.isLandline && matchKeywordList(clean, MENU_3_KEYWORDS).length > 0) return '3';
  if (matchKeywordList(clean, MENU_4_KEYWORDS).length > 0) return '4';
  if (matchKeywordList(clean, MENU_0_KEYWORDS).length > 0) return '0';

  return null;
}

export function isExplicitInfoDeskQuery(text: string): boolean {
  const clean = String(text || '').trim();
  if (!clean) return false;
  const infoKeywords = [
    'budget',
    'sanctioned',
    'panchayat info',
    'info desk',
    'gram sabha',
    'gramsabha',
    'contractor',
    'e-gramswaraj',
    'egramswaraj',
    'disclosure demand',
    'water timing',
    'water schedule',
    'release time',
    'panchayat secretary',
    'panchayat president',
    'official contacts',
    'how much money',
    'how much fund',
    'how much budget',
    'how much spent',
    'பட்ஜெட்',
    'பஞ்சாயத்து தகவல்',
    'நிதி',
    'கிராம சபை',
    'ஒப்பந்ததாரர்',
    'செலவு',
    'பணம் எவ்வளவு',
    'வெளிப்படைத்தன்மை',
    'குடிநீர் நேரம்',
    'தண்ணீர் நேரம்',
    'தண்ணீர் எப்போது',
    'எப்போது தண்ணீர்',
    'செயலாளர்',
  ];
  return matchKeywordList(clean, infoKeywords).length > 0;
}

export interface TamilNormalComplaintDetection {
  matched: boolean;
  topicKey:
    | 'DRINKING_WATER'
    | 'PIPE_LEAK'
    | 'OHT_MOTOR'
    | 'DRAINAGE_SANITATION'
    | 'STREETLIGHT'
    | 'SOLID_WASTE'
    | 'ROAD_DAMAGE'
    | null;
  labelTa: string;
  labelEn: string;
  englishHint: string;
  detectedWard: number | null;
  enrichedForNlp: string;
}

const NORMAL_TAMIL_COMPLAINT_RULES: {
  topicKey: NonNullable<TamilNormalComplaintDetection['topicKey']>;
  labelTa: string;
  labelEn: string;
  englishHint: string;
  keywords: string[];
}[] = [
  {
    topicKey: 'PIPE_LEAK',
    labelTa: 'குடிநீர் குழாய் உடைப்பு / கசிவு',
    labelEn: 'Drinking Water Pipeline Burst / Leak',
    englishHint: 'drinking water pipeline burst and leaking',
    keywords: [
      'குழாய் உடைப்பு',
      'குழாய் உடைஞ்சிருச்சு',
      'பைப் உடைஞ்சிருச்சு',
      'குழாய் கசிவு',
      'kuzhai udaippu',
      'pipe udanjiruchu',
      'pipeline leak',
      'pipe burst',
      'pipe leak',
      'pipe broken',
      'broken pipe',
      'water leaking',
    ],
  },
  {
    topicKey: 'OHT_MOTOR',
    labelTa: 'மேல்நிலைத் தொட்டி மோட்டார் / பம்ப் பழுது',
    labelEn: 'OHT Pump / Motor Failure',
    englishHint: 'overhead tank OHT water motor pump not working',
    keywords: [
      'மோட்டார் ஓடல',
      'மோட்டார் பழுது',
      'மோட்டார் வேலை செய்யல',
      'பம்ப் ஓடல',
      'போர்வெல் மோட்டார்',
      'motor odala',
      'motor pazhuthu',
      'pump not working',
      'oht motor',
    ],
  },
  {
    topicKey: 'DRINKING_WATER',
    labelTa: 'குடிநீர் விநியோகத் தடை',
    labelEn: 'Drinking Water Supply Shortage',
    englishHint: 'no drinking water supply in village street tap',
    keywords: [
      'தண்ணி வரல',
      'தண்ணீர் வரல',
      'தண்ணி வரவில்லை',
      'தண்ணீர் வரவில்லை',
      'குடிநீர் வரல',
      'குடிநீர் இல்லை',
      'குடிநீர்',
      'தண்ணி பிரச்சனை',
      'thanni varala',
      'kudineer illai',
      'no water',
      'tap dry',
      'dry tap',
      'tap is dry',
      'taps are dry',
      'water not coming',
      'no drinking water',
      'tap not working',
      'water problem',
      'water issue',
      'water shortage',
      'water cut',
    ],
  },
  {
    topicKey: 'DRAINAGE_SANITATION',
    labelTa: 'சாக்கடை / கழிவுநீர் வடிகால் அடைப்பு',
    labelEn: 'Drainage / Sewage Overflow',
    englishHint: 'storm water drainage blocked sewage overflowing',
    keywords: [
      'சாக்கடை',
      'கழிவுநீர்',
      'வடிகால் அடைப்பு',
      'சாக்கடை தூர்வார',
      'saakkadai',
      'kazhivuneer',
      'drainage blocked',
      'blocked drain',
      'drainage overflow',
      'drainage',
      'gutter',
      'sewage',
    ],
  },
  {
    topicKey: 'STREETLIGHT',
    labelTa: 'தெருவிளக்கு பழுது',
    labelEn: 'LED Streetlight Not Working',
    englishHint: 'village LED streetlight fused not working',
    keywords: [
      'தெருவிளக்கு எரியல',
      'தெருவிளக்கு எரியவில்லை',
      'தெருவிளக்கு',
      'தெரு விளக்கு',
      'லைட் எரியல',
      'theruvilakku',
      'light eriyala',
      'streetlight',
      'street light',
      'streetlight not working',
      'street light not working',
      'light not working',
      'bulb fused',
    ],
  },
  {
    topicKey: 'SOLID_WASTE',
    labelTa: 'குப்பை அகற்றும் பணி புகார்',
    labelEn: 'Garbage / Solid Waste Not Cleared',
    englishHint: 'solid waste garbage pile not collected',
    keywords: [
      'குப்பை அள்ளல',
      'குப்பை அள்ளவில்லை',
      'குப்பை கிடக்குது',
      'குப்பை',
      'kuppai allala',
      'kuppai',
      'garbage',
      'garbage not collected',
      'waste not collected',
    ],
  },
  {
    topicKey: 'ROAD_DAMAGE',
    labelTa: 'சாலை பள்ளம் / ரோடு சேதம்',
    labelEn: 'Village Road Damaged / Potholes',
    englishHint: 'village road damaged with deep potholes',
    keywords: [
      'சாலை பள்ளம்',
      'ரோடு பள்ளம்',
      'ரோடு சேதம்',
      'ரோடு மோசம்',
      'சாலை சேதம்',
      'ரோடு',
      'salai pallam',
      'road damaged',
      'road broken',
      'bad road',
      'pothole',
      'potholes',
    ],
  },
];

export function detectTamilNormalComplaintSummary(text: string): TamilNormalComplaintDetection {
  const clean = String(text || '').trim();
  const detectedWard = parseTamilWardNumber(clean);
  if (!clean) {
    return {
      matched: false,
      topicKey: null,
      labelTa: '',
      labelEn: '',
      englishHint: '',
      detectedWard: null,
      enrichedForNlp: '',
    };
  }

  for (const rule of NORMAL_TAMIL_COMPLAINT_RULES) {
    if (matchKeywordList(clean, rule.keywords).length > 0) {
      const hasAsciiWords = /[a-zA-Z]{4,}/.test(clean);
      const wardSuffix = detectedWard ? ` in Ward ${detectedWard}` : '';
      // Keep original Tamil transcript intact; append concise English NLP hint only if pure Tamil
      // so deterministic PAI fallback extraction NEVER misses colloquial spoken Tamil!
      const enrichedForNlp = hasAsciiWords
        ? clean
        : `${clean} [${rule.englishHint}${wardSuffix}]`;
      return {
        matched: true,
        topicKey: rule.topicKey,
        labelTa: rule.labelTa,
        labelEn: rule.labelEn,
        englishHint: rule.englishHint,
        detectedWard,
        enrichedForNlp,
      };
    }
  }

  return {
    matched: false,
    topicKey: null,
    labelTa: '',
    labelEn: '',
    englishHint: '',
    detectedWard,
    enrichedForNlp: clean,
  };
}

// ============================================================================
// B. Priority-Ordered 8-Category Official TN/India Emergency Classifier
// C. Anti-Misuse Routine Civic Complaint Triage Guard
// ============================================================================

const PRIORITY_CATEGORY_KEYWORDS: { category: OfficialSosCategory; keywords: string[] }[] = [
  // 1. MEDICAL_AMBULANCE_108 — CHECKED FIRST so "heart attack" / "asthma attack" NEVER misclassifies!
  {
    category: 'MEDICAL_AMBULANCE_108',
    keywords: [
      'heart attack',
      'heart problem',
      'chest pain',
      'cardiac',
      'stroke',
      'breathing problem',
      'cannot breathe',
      'asthma attack',
      'seizure',
      'fits',
      'unconscious',
      'fainted',
      'severe bleeding',
      'heavy bleeding',
      'accident',
      'hit by vehicle',
      'snake bite',
      'scorpion',
      'poison',
      'pregnancy labor',
      'delivery pain',
      'ambulance',
      'medical emergency',
      'maradaippu',
      'nenju vali',
      'paambu kadi',
      'pambu kadi',
      'mayakkam',
      'ஹார்ட் அட்டாக்',
      'மாரடைப்பு',
      'நெஞ்சு வலி',
      'மூச்சு திணறல்',
      'மயக்கம்',
      'மயங்கி விழுந்துட்டாங்க',
      'மயங்கி',
      'விபத்து',
      'ரத்தப்போக்கு',
      'பாம்பு கடி',
      'பாம்பு கடிச்சிருச்சு',
      'விஷம்',
      'பிரசவ வலி',
      'ஆம்புலன்ஸ்',
      'மருத்துவ அவசரம்',
    ],
  },
  // 2. FIRE_GAS_LEAK_101
  {
    category: 'FIRE_GAS_LEAK_101',
    keywords: [
      'fire',
      'on fire',
      'burning',
      'flames',
      'smoke inside',
      'gas leak',
      'lpg leak',
      'cylinder blast',
      'cylinder leak',
      'gas blast',
      'explosion',
      'thee pidichiduchu',
      'thee vipathu',
      'gas leak aaguthu',
      'தீ விபத்து',
      'தீப்பிடிச்சு',
      'தீ பிடிச்சிருச்சு',
      'தீ எரியுது',
      'கேஸ் லீக்',
      'கேஸ் சிலிண்டர்',
      'சிலிண்டர் வெடிப்பு',
      'சிலிண்டர் லீக்',
    ],
  },
  // 3. ELECTRICAL_HAZARD_1912
  {
    category: 'ELECTRICAL_HAZARD_1912',
    keywords: [
      'live wire',
      'live electric',
      'live electric wire',
      'power line fallen',
      'electric wire fallen',
      'electric shock',
      'electrocution',
      'transformer blast',
      'transformer fire',
      'high voltage',
      'short circuit spark',
      'current kambi',
      'minkambi',
      'கரண்ட் கம்பி',
      'மின்கம்பி அறுந்து',
      'மின்கம்பி விழுந்துருச்சு',
      'மின்கம்பி',
      'மின்சார ஷாக்',
      'டிரான்ஸ்பார்மர் தீ',
    ],
  },
  // 4. CHILD_SAFETY_1098
  {
    category: 'CHILD_SAFETY_1098',
    keywords: [
      'missing child',
      'child missing',
      'lost child',
      'child abuse',
      'child labor',
      'child labour',
      'child marriage',
      'kidnapped child',
      'baby in danger',
      'kuzhandhai kaanom',
      'குழந்தை காணவில்லை',
      'குழந்தைய காணோம்',
      'குழந்தை பாதுகாப்பு',
      'குழந்தை திருமணம்',
      'குழந்தை தொழிலாளர்',
    ],
  },
  // 5. WOMEN_SAFETY_181_112 — STRICTLY NO standalone ambiguous word "attack"!
  {
    category: 'WOMEN_SAFETY_181_112',
    keywords: [
      'women safety',
      'woman safety',
      'domestic violence',
      'husband beating',
      'harassment',
      'eve teasing',
      'stalking',
      'following me',
      'sexual assault',
      'unsafe woman',
      'women helpline',
      'pengal padhukappu',
      'penkal pathukappu',
      'adikiraanga',
      'பெண்கள் பாதுகாப்பு',
      'குடும்ப வன்முறை',
      'பெண் தொல்லை',
      'பின்தொடர்றாங்க',
      'வீட்டு வன்முறை',
      'பெண் ஆபத்து',
      'அடிக்கிறாங்க',
    ],
  },
  // 6. ELDER_DISTRESS_14567
  {
    category: 'ELDER_DISTRESS_14567',
    keywords: [
      'senior citizen',
      'elderly abuse',
      'elderly fall',
      'old man fell',
      'old woman fell',
      'abandoned elder',
      'elder distress',
      'முதியோர் உதவி',
      'முதியவர் விழுந்துவிட்டார்',
      'முதியவர் ஆபத்து',
      'பாட்டி விழுந்துட்டாங்க',
      'தாத்தா விழுந்துட்டாரு',
    ],
  },
  // 7. POLICE_CRIME_100
  {
    category: 'POLICE_CRIME_100',
    keywords: [
      'robbery',
      'burglary',
      'thief inside',
      'knife',
      'weapon',
      'gun',
      'mob violence',
      'street fight',
      'kidnapping',
      'murder',
      'physical assault',
      'someone attacking us',
      'கொள்ளை',
      'திருடன் வீட்டுக்குள்ள',
      'கடத்தல்',
      'ஆயுதம்',
      'கத்தி',
      'தாக்குதல்',
      'கலவரம்',
      'போலீஸ்',
    ],
  },
  // 8. DISASTER_FLOOD_1077
  {
    category: 'DISASTER_FLOOD_1077',
    keywords: [
      'flood',
      'flooding',
      'water entered house',
      'water rising',
      'drowning',
      'cyclone',
      'landslide',
      'wall collapse',
      'building collapse',
      'roof collapsed',
      'tree fell on house',
      'vellam',
      'puyal',
      'வெள்ளம்',
      'தண்ணீர் வீட்டுக்குள்',
      'வீட்டுக்குள்ள தண்ணி',
      'தண்ணீர் புகுந்தது',
      'மூழ்குது',
      'புயல்',
      'சுவர் இடிந்தது',
      'மரம் விழுந்தது',
    ],
  },
];

const GENERIC_URGENCY_KEYWORDS = [
  'emergency',
  'urgent',
  'sos',
  'help',
  'help me',
  'save me',
  'danger',
  'please help',
  'avasaram',
  'aapathu',
  'kaappaathunga',
  'udavi',
  'அவசரம்',
  'அவசரமா',
  'உதவி',
  'உடனே',
  'ஆபத்து',
  'காப்பாத்துங்க',
  'உதவுங்கள்',
];

export const ROUTINE_CIVIC_DEFLECTION_TA =
  'இது உயிர் அல்லது பாதுகாப்பு அவசரம் அல்ல; வழக்கமான குடிநீர்/ஊராட்சிப் புகார். எனவே இது அவசர SOS பிரிவிலிருந்து மாற்றப்பட்டு, சாதாரண புகாராகப் பதிவு செய்யப்படுகிறது.';

export const ROUTINE_CIVIC_DEFLECTION_EN =
  'This is a routine civic complaint, not a life-safety emergency. Moving it out of Emergency SOS and registering it as a normal GramaVani complaint.';

const ROUTINE_CIVIC_GUARD_KEYWORDS = [
  'dry tap',
  'tap dry',
  'tap is dry',
  'taps are dry',
  'no water',
  'water not coming',
  'no drinking water',
  'tap not working',
  'water problem',
  'water issue',
  'water shortage',
  'water cut',
  'water supply',
  'drinking water',
  'pipeline leak',
  'pipe leak',
  'pipe burst',
  'pipe broken',
  'broken pipe',
  'water leaking',
  'garbage',
  'garbage not collected',
  'waste',
  'pothole',
  'potholes',
  'road damaged',
  'road broken',
  'bad road',
  'drainage blocked',
  'blocked drain',
  'drainage overflow',
  'drainage',
  'gutter',
  'sewage',
  'streetlight',
  'street light',
  'streetlight not working',
  'street light not working',
  'light not working',
  'bulb fused',
  'pension',
  'ration',
  'patta',
  'toilet',
  'motor not working',
  'pump not working',
  'thanni varala',
  'kuppai',
  'saakkadai',
  'theruvilakku',
  'தண்ணி வரல',
  'தண்ணீர் வரல',
  'தண்ணி வரவில்லை',
  'தண்ணீர் வரவில்லை',
  'குடிநீர்',
  'குழாய் உடைப்பு',
  'குழாய் கசிவு',
  'பைப் உடைஞ்சிருச்சு',
  'பைப் லீக்',
  'குப்பை',
  'குப்பை அள்ளல',
  'சாலை பள்ளம்',
  'ரோடு',
  'கழிவுநீர்',
  'சாக்கடை',
  'வடிகால்',
  'தெருவிளக்கு',
  'தெரு விளக்கு',
  'பென்ஷன்',
  'ரேஷன்',
  'பட்டா',
  'கழிப்பறை',
  'மோட்டார்',
];

export type EmergencyTriageDecision =
  | 'SPECIFIC_EMERGENCY'
  | 'MISUSE_DEFLECTED_TO_CIVIC'
  | 'GENERIC_CONFIRM_NEEDED'
  | 'NORMAL_CIVIC';

export interface EmergencyClassificationResult {
  decision: EmergencyTriageDecision;
  isEmergency: boolean;
  detectedCategory: OfficialSosCategory | 'GENERIC_PENDING_DETAILS' | null;
  hasSpecificDangerDetails: boolean;
  matchedKeywords: string[];
  matchedCivicKeywords: string[];
  detectedWard: number | null;
  categoryMeta: SosCategoryMetadata | null;
  misuseReasonTa?: string;
  misuseReasonEn?: string;
}

export function classifyEmergencyUtterance(text: string): EmergencyClassificationResult {
  const clean = String(text || '').trim();
  const detectedWard = parseTamilWardNumber(clean);

  if (!clean) {
    return {
      decision: 'NORMAL_CIVIC',
      isEmergency: false,
      detectedCategory: null,
      hasSpecificDangerDetails: false,
      matchedKeywords: [],
      matchedCivicKeywords: [],
      detectedWard: null,
      categoryMeta: null,
    };
  }

  // Step 1: Check all 8 official emergency categories in STRICT PRIORITY ORDER
  for (const entry of PRIORITY_CATEGORY_KEYWORDS) {
    const hits = matchKeywordList(clean, entry.keywords);
    if (hits.length > 0) {
      const genericHits = matchKeywordList(clean, GENERIC_URGENCY_KEYWORDS);
      return {
        decision: 'SPECIFIC_EMERGENCY',
        isEmergency: true,
        detectedCategory: entry.category,
        hasSpecificDangerDetails: true,
        matchedKeywords: [...hits, ...genericHits].slice(0, 6),
        matchedCivicKeywords: [],
        detectedWard,
        categoryMeta: OFFICIAL_SOS_CATALOG[entry.category],
      };
    }
  }

  // Step 2: Anti-Misuse Routine Civic Complaint Triage Guard
  const genericHits = matchKeywordList(clean, GENERIC_URGENCY_KEYWORDS);
  const civicHits = matchKeywordList(clean, ROUTINE_CIVIC_GUARD_KEYWORDS);

  if (genericHits.length > 0 && civicHits.length > 0) {
    return {
      decision: 'MISUSE_DEFLECTED_TO_CIVIC',
      isEmergency: false,
      detectedCategory: null,
      hasSpecificDangerDetails: false,
      matchedKeywords: genericHits.slice(0, 4),
      matchedCivicKeywords: civicHits.slice(0, 4),
      detectedWard,
      categoryMeta: null,
      misuseReasonTa: ROUTINE_CIVIC_DEFLECTION_TA,
      misuseReasonEn: ROUTINE_CIVIC_DEFLECTION_EN,
    };
  }

  // Step 3: Generic distress words with NO civic words -> Ask YES/NO + Danger Details confirmation
  if (genericHits.length > 0) {
    return {
      decision: 'GENERIC_CONFIRM_NEEDED',
      isEmergency: true,
      detectedCategory: 'GENERIC_PENDING_DETAILS',
      hasSpecificDangerDetails: false,
      matchedKeywords: genericHits.slice(0, 6),
      matchedCivicKeywords: [],
      detectedWard,
      categoryMeta: null,
    };
  }

  return {
    decision: 'NORMAL_CIVIC',
    isEmergency: false,
    detectedCategory: null,
    hasSpecificDangerDetails: false,
    matchedKeywords: [],
    matchedCivicKeywords: civicHits.slice(0, 4),
    detectedWard,
    categoryMeta: null,
  };
}

/**
 * Strict Life-Safety Gate: returns true ONLY when the utterance genuinely matches
 * one of the 8 official TN/India life-safety or disaster categories.
 */
export function isOfficialLifeSafetyEmergency(
  classification: EmergencyClassificationResult
): classification is EmergencyClassificationResult & { detectedCategory: OfficialSosCategory } {
  return (
    classification.decision === 'SPECIFIC_EMERGENCY' &&
    classification.detectedCategory !== null &&
    classification.detectedCategory !== 'GENERIC_PENDING_DETAILS' &&
    OFFICIAL_8_CATEGORIES.includes(classification.detectedCategory)
  );
}

export interface StructuredEmergencyComplaint {
  summaryLine: string;
  severity: 'CRITICAL';
  category: DispatchableSosType;
  categoryBadge: string;
  helpline: string;
  localResponseTeam: string;
  slaMins: number;
}

export function buildOfficialEmergencySummary(
  text: string,
  category: DispatchableSosType,
  ward: number,
  channel: CallerChannelType = 'MOBILE_2G_BUTTON_PHONE'
): StructuredEmergencyComplaint {
  const meta = OFFICIAL_SOS_CATALOG[category] || OFFICIAL_SOS_CATALOG.WOMEN_SAFETY_181_112;
  const channelLabel =
    channel === 'PANCHAYAT_LANDLINE_PSTN'
      ? 'Panchayat Landline 044 (Fixed PSTN)'
      : '2G Mobile (Cell-Tower LAC)';

  const summaryMap: Record<DispatchableSosType, string> = {
    MEDICAL_AMBULANCE_108: `Critical medical / life-threat distress reported via ${channelLabel} in Ward ${ward} — mandatory ${meta.slaMins}-min SLA dispatch to 108 Ambulance / 102 Maternity / 112 ERSS & PHC Medical Officer`,
    FIRE_GAS_LEAK_101: `Active fire / LPG gas leak hazard reported via ${channelLabel} in Ward ${ward} — mandatory ${meta.slaMins}-min SLA dispatch to 101 Fire & Rescue / 1906 LPG / 112 ERSS & GP Secretary`,
    ELECTRICAL_HAZARD_1912: `Live electrical wire / transformer hazard reported via ${channelLabel} in Ward ${ward} — mandatory ${meta.slaMins}-min SLA dispatch to 1912 TANGEDCO Minnagam + 1077 / 112 ERSS & TNEB Lineman`,
    CHILD_SAFETY_1098: `Urgent child safety / missing child alert reported via ${channelLabel} in Ward ${ward} — mandatory ${meta.slaMins}-min SLA dispatch to 1098 Childline / 112 ERSS & Ward SHG Convener`,
    WOMEN_SAFETY_181_112: `Critical women's safety / domestic violence alert reported via ${channelLabel} in Ward ${ward} — mandatory ${meta.slaMins}-min SLA dispatch to 181/1091 Women Helpline / 112 ERSS & Mahalir Thittam PLF Responder`,
    ELDER_DISTRESS_14567: `Urgent senior citizen distress / fall alert reported via ${channelLabel} in Ward ${ward} — mandatory ${meta.slaMins}-min SLA dispatch to 14567 Elder Line / 112 ERSS & Ward SHG Volunteer`,
    POLICE_CRIME_100: `Violent crime / intrusion / weapon emergency reported via ${channelLabel} in Ward ${ward} — mandatory ${meta.slaMins}-min SLA dispatch to 100 Police Control Room / 112 ERSS & Kundrathur Patrol`,
    DISASTER_FLOOD_1077: `Severe flood / cyclone / structural collapse hazard reported via ${channelLabel} in Ward ${ward} — mandatory ${meta.slaMins}-min SLA dispatch to 1077 District Disaster / 1070 TNDMA / 112 ERSS`,
    SILENT_DISTRESS_99: `Discreet 9-9 Silent Distress beacon activated via ${channelLabel} in Ward ${ward} (Zero Loudspeaker Audio) — mandatory ${meta.slaMins}-min covert safety check by 181/112 & Mahalir Thittam PLF Responder`,
  };

  const trimmed = String(text || '').trim();
  const base = summaryMap[category];
  return {
    summaryLine: trimmed ? `${base} (Transcript: "${trimmed.slice(0, 120)}")` : base,
    severity: 'CRITICAL',
    category,
    categoryBadge: meta.shortBadge,
    helpline: meta.helpline,
    localResponseTeam: `Ward ${ward} · ${meta.localResponderRole}`,
    slaMins: meta.slaMins,
  };
}

export function formatIstClock(date = new Date()): string {
  const istMs = date.getTime() + 5.5 * 60 * 60 * 1000;
  const iso = new Date(istMs).toISOString(); // YYYY-MM-DDTHH:MM:SS.sssZ
  return `${iso.slice(11, 19)} IST`;
}

export function formatDurationMmSs(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}
