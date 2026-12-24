import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type { GisAsset, NlpExtractionResult } from '../src/types/gramavani.ts';
import { OFFICIAL_PAI_INDICATORS, getSchemesForIndicator } from './paiData.ts';

const GEMINI_MODEL = 'gemini-4-hydrogen';

const INDICATOR_REFERENCE_TEXT = OFFICIAL_PAI_INDICATORS.map(
  (ind) => `${ind.code} (${ind.mandatory_status} [${ind.official_ref_id}]): ${ind.name}`
).join('\n');

const VALID_PAI_CODES = new Set(OFFICIAL_PAI_INDICATORS.map((i) => i.code));

let cachedAiClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  if (!cachedAiClient) {
    cachedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedAiClient;
}

function matchAssetForIndicator(
  assets: GisAsset[],
  paiCode: string,
  wardNumber: number
): GisAsset | null {
  const exactWardAndCode = assets.find(
    (a) => a.ward_number === wardNumber && a.pai_indicator_code === paiCode
  );
  if (exactWardAndCode) return exactWardAndCode;

  const sameCode = assets.find((a) => a.pai_indicator_code === paiCode);
  if (sameCode) return sameCode;

  // Map road T6-12 to road T6-01 asset if present
  if (paiCode === 'T6-12') {
    const roadAsset = assets.find((a) => a.asset_type === 'road');
    if (roadAsset) return roadAsset;
  }
  if (paiCode === 'T6-13' || paiCode === 'T6-06') {
    const gpb = assets.find((a) => a.asset_type === 'panchayat_bhawan');
    if (gpb) return gpb;
  }

  return null;
}

/**
 * Non-overwriting deterministic 18-indicator offline classifier.
 * Preserves the caller's actual spoken words verbatim (never injects hardcoded Ward 3 text).
 */
export function deterministicOfflineExtract(
  transcript: string,
  assets: GisAsset[],
  preferredWard?: number
): NlpExtractionResult {
  const cleaned = String(transcript || '').trim();
  const lower = cleaned.toLowerCase();
  const hasTamil = /[\u0B80-\u0BFF]/.test(cleaned);

  // Multi-digit ward extraction (fixes single-digit \d bug)
  const wardMatch = lower.match(/(?:ward|வார்டு)\s*(\d+)/i);
  let ward = wardMatch ? Math.max(1, Math.min(99, Number(wardMatch[1]))) : preferredWard || 3;

  let paiCode = 'T6-14';
  let category = 'Har Ghar Jal — Drinking Water Supply';
  let confidence = 0.78;

  if (/பள்ளி|தொடக்கப் பள்ளி|school|student|classroom|girls toilet|boys toilet|pups/.test(lower)) {
    paiCode = 'T6-08';
    category = 'Primary School Infrastructure & WASH';
    if (!wardMatch && !preferredWard) ward = 2;
    confidence = 0.91;
  } else if (/அங்கன்வாடி|anganwadi|balwadi|rented building|வாடகை கட்டிடம்/.test(lower)) {
    paiCode = 'T6-10';
    category = 'Anganwadi Own Building & Child WASH';
    if (!wardMatch && !preferredWard) ward = 4;
    confidence = 0.9;
  } else if (/மெயின் ரோடு|நெடுஞ்சாலை|highway|main road|gp to main/.test(lower)) {
    paiCode = 'T6-12';
    category = 'GP-to-Main-Road All-Weather Connectivity';
    if (!wardMatch && !preferredWard) ward = 5;
    confidence = 0.87;
  } else if (/ரோடு|சாலை|மழை|வடிகால்|culvert|road|flood|monsoon|waterlog|pothole|drainage/.test(lower)) {
    paiCode = 'T6-01';
    category = 'Habitation All-Weather Roads & Monsoon Drainage';
    if (!wardMatch && !preferredWard) ward = 5;
    confidence = 0.9;
  } else if (/விளக்கு|கம்பம்|இருட்டு|streetlight|street light|lamp|pole|led|dark/.test(lower)) {
    paiCode = 'T6-11';
    category = 'Habitation Street Lighting';
    if (!wardMatch && !preferredWard) ward = 1;
    confidence = 0.91;
  } else if (/சுடுகாடு|இடுகாடு|burial|cremation|crematorium/.test(lower)) {
    paiCode = 'T6-04';
    category = 'Burial / Cremation Ground Facilities';
    if (!wardMatch && !preferredWard) ward = 7;
    confidence = 0.92;
  } else if (/மருத்துவ|சுகாதார|ஆஸ்பத்திரி|health|clinic|hsc|ayushman|phc|hospital/.test(lower)) {
    paiCode = 'T6-05';
    category = 'Ayushman Bharat Health Sub-Center (HSC)';
    if (!wardMatch && !preferredWard) ward = 6;
    confidence = 0.89;
  } else if (/இ-சேவை|e-sevai|esevai|csc|common service|printer|operator/.test(lower)) {
    paiCode = 'T6-06';
    category = 'Common Service Center (CSC / e-Sevai)';
    if (!wardMatch && !preferredWard) ward = 1;
    confidence = 0.88;
  } else if (/சமுதாயக் கூடம்|community hall|mandapam|gram sabha hall/.test(lower)) {
    paiCode = 'T6-07';
    category = 'Community Hall Readiness';
    if (!wardMatch && !preferredWard) ward = 1;
    confidence = 0.88;
  } else if (/கணினி|இன்டர்நெட்|broadband|internet|computer|bharatnet|tanfinet|wifi/.test(lower)) {
    paiCode = 'T6-13';
    category = 'GP Bhawan Computer & Internet Facility';
    if (!wardMatch && !preferredWard) ward = 1;
    confidence = 0.88;
  } else if (/ஊராட்சி மன்ற அலுவலகம்|பஞ்சாயத்து அலுவலகம்|panchayat bhawan|panchayat ghar|gp office/.test(lower)) {
    paiCode = 'T6-09';
    category = 'GP Bhawan Own Building & Facilities';
    if (!wardMatch && !preferredWard) ward = 1;
    confidence = 0.86;
  } else if (/கால்நடை|மாடு மருத்துவம்|livestock|veterinary|vet center|cattle clinic/.test(lower)) {
    paiCode = 'T6-02';
    category = 'Livestock & Veterinary Center Access';
    confidence = 0.87;
  } else if (/பேரிடர்|புயல் முகாம்|disaster shelter|cyclone shelter|relief camp/.test(lower)) {
    paiCode = 'T6-03';
    category = 'Identified Disaster Shelter Building';
    confidence = 0.89;
  } else if (/குப்பை|கழிவு|சாக்கடை|odf|garbage|waste|slwm|soak pit|sewage|sanitation/.test(lower)) {
    paiCode = 'T6-15';
    category = 'ODF Plus — Solid & Liquid Waste Management';
    confidence = 0.87;
  } else if (/தெருநாய்|கால்நடை காப்பகம்|stray|stray animal|stray dog|stray cattle|animal shelter/.test(lower)) {
    paiCode = 'T6-16';
    category = 'Stray Animal Shelter, Water & Medical Facilities';
    confidence = 0.89;
  } else if (/விளையாட்டு மைதானம்|playground|sports ground|play area/.test(lower)) {
    paiCode = 'T6-17';
    category = 'Village Playground Availability';
    if (!wardMatch && !preferredWard) ward = 8;
    confidence = 0.89;
  } else if (/நூலகம்|library|reading room|books/.test(lower)) {
    paiCode = 'T6-18';
    category = 'Functional Public Library';
    if (!wardMatch && !preferredWard) ward = 8;
    confidence = 0.9;
  } else if (/தண்ணி|குடிநீர்|குழாய்|தண்ணீர்|tap|water|oht|pipe|dry|har ghar jal/.test(lower)) {
    paiCode = 'T6-14';
    category = 'Har Ghar Jal — Piped Drinking Water Uptime';
    confidence = 0.92;
  } else {
    // Unknown civic issue: keep caller's exact words and route under GP Bhawan / general T6-09 with moderate confidence
    paiCode = 'T6-09';
    category = 'Gram Panchayat Local Civic Grievance';
    confidence = 0.62;
  }

  const paiObj = OFFICIAL_PAI_INDICATORS.find((p) => p.code === paiCode) || OFFICIAL_PAI_INDICATORS[13];
  const matchedAsset = matchAssetForIndicator(assets, paiCode, ward);

  // CRITICAL: Preserve the caller's actual spoken words verbatim — never overwrite with hardcoded Ward 3 text
  const summaryEn = hasTamil
    ? `[Ward ${ward} · ${paiCode}] Caller reported (Tamil): "${cleaned}"`
    : cleaned;
  const summaryTa = hasTamil
    ? cleaned
    : `[வார்டு ${ward} · ${paiCode}] குடிமகன் புகார்: "${cleaned}"`;

  return {
    engine: 'deterministic-18-indicator-offline-fallback',
    ward_number: ward,
    pai_indicator_code: paiCode,
    pai_indicator_name: paiObj.name,
    category,
    matched_asset_id: matchedAsset ? matchedAsset.asset_id : null,
    matched_asset_name: matchedAsset ? matchedAsset.name : `Ward ${ward} Unmapped Location`,
    transcript_original: cleaned,
    summary_en: summaryEn,
    summary_ta: summaryTa,
    spoken_reconfirmation_en: `We recorded your Ward ${ward} complaint under ${paiCode} (${category}): "${cleaned}". Press 1 to confirm or 2 to re-record.`,
    spoken_reconfirmation_ta: `வார்டு ${ward} பிரிவு ${paiCode} (${category}) கீழ் உங்கள் புகார் பதிவு செய்யப்பட்டது. உறுதிப்படுத்த 1 அழுத்தவும்.`,
    transcript_english: summaryEn,
    dialect_notes: hasTamil
      ? 'Preserved verbatim Tamil transcript and mapped to official PAI 2.0 Theme 6 indicator (offline mode).'
      : 'Preserved verbatim English transcript and mapped to official PAI 2.0 Theme 6 indicator (offline mode).',
    confidence,
    schemes: getSchemesForIndicator(paiCode),
  };
}

/**
 * Primary server-side Voice-of-Customer NLP extractor using @google/genai (gemini-4-hydrogen)
 * with strict JSON schema output and graceful offline deterministic fallback.
 */
export async function extractComplaintSlots(
  transcript: string,
  assets: GisAsset[],
  preferredWard?: number
): Promise<NlpExtractionResult> {
  const cleaned = String(transcript || '').trim();
  const fallback = deterministicOfflineExtract(cleaned, assets, preferredWard);

  if (!cleaned) return fallback;

  const ai = getGeminiClient();
  if (!ai) {
    return fallback;
  }

  const assetContext = assets
    .map((a) => `${a.asset_id} | Ward ${a.ward_number} | ${a.pai_indicator_code} | ${a.name}`)
    .join('\n');

  const prompt = [
    'You are the Voice-of-Customer civic grievance intake NLP engine for GramaVani (Oor-Kural) in Tamil Nadu, India.',
    'Analyze the citizen transcript verbatim. NEVER invent unrelated street names or replace the citizen complaint with a different issue.',
    'Classify into exactly ONE of the 18 official PAI 2.0 Theme 6 indicators:',
    INDICATOR_REFERENCE_TEXT,
    '',
    'Available GIS assets in Somangalam GP (match ONLY if genuinely relevant, otherwise return empty string for matched_asset_id):',
    assetContext,
    '',
    `Preferred/Caller Ward (use if no ward number is spoken): ${preferredWard ?? 3}`,
    `Citizen Transcript: "${cleaned}"`,
  ].join('\n');

  try {
    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            pai_indicator_code: {
              type: Type.STRING,
              description: 'Exact official PAI code from T6-01 to T6-18',
            },
            category: {
              type: Type.STRING,
              description: 'Concise civic grievance category matching the caller complaint',
            },
            ward_number: {
              type: Type.INTEGER,
              description: 'Ward number mentioned in transcript or fallback preferred ward',
            },
            summary_en: {
              type: Type.STRING,
              description: 'Faithful English summary of the exact citizen complaint without fabricating details',
            },
            summary_ta: {
              type: Type.STRING,
              description: 'Faithful Tamil summary of the exact citizen complaint',
            },
            spoken_reconfirmation_en: {
              type: Type.STRING,
              description: 'Short 1-sentence polite English IVR readback asking caller to confirm',
            },
            spoken_reconfirmation_ta: {
              type: Type.STRING,
              description: 'Short 1-sentence polite Tamil IVR readback asking caller to confirm',
            },
            matched_asset_id: {
              type: Type.STRING,
              description: 'Matching GIS asset_id from the list, or empty string if none matches',
            },
            confidence: {
              type: Type.NUMBER,
              description: 'Confidence score between 0 and 1',
            },
          },
          required: [
            'pai_indicator_code',
            'category',
            'ward_number',
            'summary_en',
            'summary_ta',
            'spoken_reconfirmation_en',
            'spoken_reconfirmation_ta',
            'matched_asset_id',
            'confidence',
          ],
        },
      },
    });

    const rawText = (response.text ?? '').trim();
    if (!rawText) return fallback;

    const parsed = JSON.parse(rawText) as {
      pai_indicator_code?: string;
      category?: string;
      ward_number?: number;
      summary_en?: string;
      summary_ta?: string;
      spoken_reconfirmation_en?: string;
      spoken_reconfirmation_ta?: string;
      matched_asset_id?: string;
      confidence?: number;
    };

    const code =
      parsed.pai_indicator_code && VALID_PAI_CODES.has(parsed.pai_indicator_code)
        ? parsed.pai_indicator_code
        : fallback.pai_indicator_code;
    const paiObj = OFFICIAL_PAI_INDICATORS.find((p) => p.code === code) || OFFICIAL_PAI_INDICATORS[13];
    const ward =
      typeof parsed.ward_number === 'number' && parsed.ward_number >= 1 && parsed.ward_number <= 99
        ? Math.round(parsed.ward_number)
        : fallback.ward_number;

    const explicitAsset = parsed.matched_asset_id
      ? assets.find((a) => a.asset_id === parsed.matched_asset_id) || null
      : null;
    const matchedAsset = explicitAsset || matchAssetForIndicator(assets, code, ward);

    const summaryEn = parsed.summary_en?.trim() || fallback.summary_en;
    const summaryTa = parsed.summary_ta?.trim() || fallback.summary_ta;

    return {
      engine: `gemini/${GEMINI_MODEL} (structured JSON schema)`,
      ward_number: ward,
      pai_indicator_code: code,
      pai_indicator_name: paiObj.name,
      category: parsed.category?.trim() || fallback.category,
      matched_asset_id: matchedAsset ? matchedAsset.asset_id : null,
      matched_asset_name: matchedAsset ? matchedAsset.name : `Ward ${ward} Unmapped Location`,
      transcript_original: cleaned,
      summary_en: summaryEn,
      summary_ta: summaryTa,
      spoken_reconfirmation_en:
        parsed.spoken_reconfirmation_en?.trim() || fallback.spoken_reconfirmation_en,
      spoken_reconfirmation_ta:
        parsed.spoken_reconfirmation_ta?.trim() || fallback.spoken_reconfirmation_ta,
      transcript_english: summaryEn,
      dialect_notes: `Extracted via Gemini ${GEMINI_MODEL} preserving caller's exact spoken complaint.`,
      confidence:
        typeof parsed.confidence === 'number'
          ? Math.max(0.1, Math.min(1.0, Number(parsed.confidence.toFixed(2))))
          : 0.92,
      schemes: getSchemesForIndicator(code),
    };
  } catch (err) {
    console.warn('Gemini NLP fallback engaged:', err instanceof Error ? err.message : err);
    return fallback;
  }
}
