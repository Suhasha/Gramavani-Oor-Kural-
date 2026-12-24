import type {
  ControlCenterDirectoryEntry,
  GisAsset,
  LocationMode,
  ResolvedLocation,
  TriangulationReport,
} from '../src/types/gramavani.ts';
import type { SqliteDatabaseLike } from './db.ts';
import {
  CONTROL_DIRECTORY,
  PHOTO_MONSOON_ROAD,
  PHOTO_SCHOOL_TOILET,
  PHOTO_TAILEND_TAP,
  SAR_FLOOD_ZONES,
} from './paiData.ts';

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Haversine great-circle distance in kilometers.
 */
export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(2));
}

export function resolveNearestControlCenter(
  lat?: number | null,
  lng?: number | null,
  mode: LocationMode = 'SEEDED_DEMO'
): ResolvedLocation {
  const validCoords =
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180;

  const callerLat = validCoords ? lat : CONTROL_DIRECTORY[0].gp_lat;
  const callerLng = validCoords ? lng : CONTROL_DIRECTORY[0].gp_lng;

  let nearest: ControlCenterDirectoryEntry = CONTROL_DIRECTORY[0];
  let bestDist = Infinity;

  for (const entry of CONTROL_DIRECTORY) {
    const d = haversineKm(callerLat, callerLng, entry.gp_lat, entry.gp_lng);
    if (d < bestDist) {
      bestDist = d;
      nearest = entry;
    }
  }

  const blockDist = haversineKm(callerLat, callerLng, nearest.block_lat, nearest.block_lng);
  const withinLocalBelt = bestDist <= 65;

  const routingSummary = withinLocalBelt
    ? `Routed caller (${callerLat.toFixed(4)}°N, ${callerLng.toFixed(4)}°E) -> ${nearest.gp_name} (${bestDist} km) & ${nearest.block_office_name} (${blockDist} km).`
    : `Caller outside Kancheepuram belt (${bestDist} km from ${nearest.gp_name}); routed to nearest active GramaVani control center (${nearest.gp_name}) for demonstration.`;

  return {
    caller_lat: callerLat,
    caller_lng: callerLng,
    location_mode: validCoords ? mode : 'SEEDED_DEMO',
    nearest_gp: nearest,
    distance_to_gp_km: bestDist,
    distance_to_block_km: blockDist,
    within_local_belt: withinLocalBelt,
    routing_summary: routingSummary,
  };
}

/**
 * Honest 3-Layer Truth Triangulation Engine with Anti-Spam Pass vs. Hold Logic:
 * - Excludes the reporting caller's own PCN when counting independent household consensus (WHERE pcn != ?).
 * - Dynamically computes layer2.passed (NEVER hardcoded true).
 * - If a single uncorroborated caller has NO SAR/flood overlap and NO matching utility anomaly,
 *   places the ticket into HOLD_NEEDS_CORROBORATION (requiring a 2nd independent PCN or 48h SHG/BRP photo audit).
 */
export function runHonestTriangulation(params: {
  db: SqliteDatabaseLike;
  reportingPcn: string;
  wardNumber: number;
  paiCode: string;
  matchedAsset: GisAsset | null;
  callerLat?: number | null;
  callerLng?: number | null;
  locationMode?: LocationMode;
}): TriangulationReport {
  const { db, reportingPcn, wardNumber, paiCode, matchedAsset, callerLat, callerLng, locationMode } =
    params;

  // Layer 1: Spatial & GIS Asset Verification + Sentinel-1 SAR Overlap
  const sarOverlap = SAR_FLOOD_ZONES.some(
    (z) => z.ward_number === wardNumber && (paiCode === 'T6-01' || paiCode === 'T6-12' || paiCode === 'T6-04')
  );

  const layer1Passed = Boolean(matchedAsset) || sarOverlap;
  const layer1 = {
    passed: layer1Passed,
    matched_asset_id: matchedAsset?.asset_id ?? null,
    matched_asset_name: matchedAsset?.name ?? `Ward ${wardNumber} Unmapped Point`,
    gis_source: matchedAsset
      ? `${matchedAsset.source_layer} (TNGIS / MoPR)`
      : 'Live GPS / Manual GIS Field Check Required',
    sar_flood_overlap: sarOverlap,
    summary: matchedAsset
      ? sarOverlap
        ? `Verified asset ${matchedAsset.asset_id} in Ward ${wardNumber} on ${matchedAsset.source_layer} + Sentinel-1 SAR monsoon flood overlap confirmed (-18.4 dB).`
        : `Verified physical asset ${matchedAsset.asset_id} (${matchedAsset.name}) exists in Ward ${wardNumber} on ${matchedAsset.source_layer}.`
      : `No pre-mapped Gram Manchitra/TNGIS asset matches Ward ${wardNumber} (${paiCode}); flagged for field GIS verification.`,
  };

  // Layer 2: Utility Logs & Crowd-Cluster Consensus (STRICTLY excluding reportingPcn!)
  const sixHoursAgo = new Date(Date.now() - 6 * 3600 * 1000).toISOString();
  const otherHouseholdsRow = db
    .prepare(
      `SELECT COUNT(DISTINCT pcn) as cnt
       FROM tickets
       WHERE ward_number = ?
         AND pai_indicator_code = ?
         AND created_at >= ?
         AND pcn != ?`
    )
    .get(wardNumber, paiCode, sixHoursAgo, reportingPcn) as { cnt: number };

  const independentOtherHouseholds = Number(otherHouseholdsRow?.cnt || 0);
  const totalClusterCount = independentOtherHouseholds + 1;

  // Check utility anomaly matching BOTH ward AND relevant indicator
  const utilityAnomalyRow = db
    .prepare(
      `SELECT * FROM utility_logs
       WHERE ward_number = ?
         AND pai_indicator_code = ?
         AND anomaly_detected = 1
       ORDER BY timestamp DESC
       LIMIT 1`
    )
    .get(wardNumber, paiCode) as Record<string, unknown> | undefined;

  const hasUtilityAnomaly = Boolean(utilityAnomalyRow);
  const hasClusterConsensus = independentOtherHouseholds >= 1; // At least 2 independent households total (caller + >=1 other)
  const layer2Passed = hasClusterConsensus || hasUtilityAnomaly || sarOverlap;

  let consensusLabel: string;
  if (totalClusterCount >= 3) {
    consensusLabel = `Ward Crowd-Cluster Consensus Verified (${totalClusterCount} independent households in 6 hrs)`;
  } else if (hasClusterConsensus) {
    consensusLabel = `Corroborated by ${totalClusterCount} independent households in Ward ${wardNumber} within 6 hrs`;
  } else if (sarOverlap) {
    consensusLabel = 'Sentinel-1 SAR Flood Overlay + Monsoon Hydrology Corroborated';
  } else if (hasUtilityAnomaly) {
    consensusLabel = 'Departmental Utility Anomaly Log Corroborated';
  } else {
    consensusLabel =
      'Single Uncorroborated Caller — Placed on Anti-Spam Hold (0 other households, no utility/SAR anomaly)';
  }

  const layer2 = {
    passed: layer2Passed,
    cluster_count: totalClusterCount,
    independent_other_households: independentOtherHouseholds,
    window_hours: 6,
    consensus_label: consensusLabel,
    utility_log_matched: hasUtilityAnomaly,
    utility_summary: utilityAnomalyRow
      ? `${String(utilityAnomalyRow.department)}: ${String(utilityAnomalyRow.reading_summary)}`
      : `No matching anomaly detected in Ward ${wardNumber} departmental supply or sensor logs for ${paiCode}.`,
  };

  // Determine honest overall verdict: Pass vs. Hold
  const overallVerdict: TriangulationReport['overall_verdict'] = layer2Passed
    ? 'VALIDATED_ROUTED'
    : 'HOLD_NEEDS_CORROBORATION';

  const holdReason = layer2Passed
    ? null
    : `Single uncorroborated claim in Ward ${wardNumber} (${paiCode}) with zero other independent PCN reports in 6 hours, no SAR overlap, and no departmental utility anomaly. Held pending a 2nd independent household PCN report or a 48-hour geo-tagged SHG/BRP photo audit.`;

  // Layer 3: Institutional Photo Audit OR Anti-Spam Hold Photo Verification Task
  const isInstitutional = Boolean(matchedAsset?.institutional);
  const requiresPhoto = isInstitutional || overallVerdict === 'HOLD_NEEDS_CORROBORATION';

  // Only attach seeded inspection photos when the ticket matches a seeded asset in demo mode (never attach unrelated stock photos to fresh live complaints)
  let initialPhoto: string | null = null;
  if (locationMode === 'SEEDED_DEMO' || !callerLat) {
    if (matchedAsset?.asset_id === 'AST-W3-TAP-01') initialPhoto = PHOTO_TAILEND_TAP;
    else if (matchedAsset?.asset_id === 'AST-W2-SCH-01') initialPhoto = PHOTO_SCHOOL_TOILET;
    else if (matchedAsset?.asset_id === 'AST-W5-RD-04') initialPhoto = PHOTO_MONSOON_ROAD;
  }

  const geoTagStr =
    typeof callerLat === 'number' && typeof callerLng === 'number'
      ? `${callerLat.toFixed(4)}° N, ${callerLng.toFixed(4)}° E`
      : matchedAsset
        ? `${matchedAsset.lat.toFixed(4)}° N, ${matchedAsset.lng.toFixed(4)}° E`
        : null;

  const layer3: TriangulationReport['layer3_institutional'] = requiresPhoto
    ? {
        required: true,
        status: 'AWAITING_48H_PHOTO',
        deadline_hours: 48,
        assigned_verifier: `Ward ${wardNumber} Mahalir Thittam SHG / Panchayat Secretary`,
        brp_spot_audit_flagged: true,
        brp_audit_reason: isInstitutional
          ? 'Random Block Resource Person (BRP) Spot-Audit triggered to prevent local gatekeeping on institutional premises.'
          : 'Anti-spam hold guardrail: 48-hour geo-tagged SHG/BRP field photo audit required before official departmental routing.',
        photo_url: initialPhoto,
        geo_tag: geoTagStr,
        verified_at: null,
      }
    : {
        required: false,
        status: 'NOT_REQUIRED',
        deadline_hours: 0,
        assigned_verifier: 'N/A (Corroborated Public Network Asset)',
        brp_spot_audit_flagged: false,
        brp_audit_reason: 'Corroborated via Layer 1 GIS/SAR + Layer 2 Independent Cluster / Utility Telemetry',
        photo_url: initialPhoto,
        geo_tag: geoTagStr,
        verified_at: null,
      };

  return {
    overall_verdict: overallVerdict,
    hold_reason: holdReason,
    layer1_spatial: layer1,
    layer2_consensus: layer2,
    layer3_institutional: layer3,
  };
}
