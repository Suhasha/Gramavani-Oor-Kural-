export type ModuleTab = 'telephony' | 'triangulation' | 'portal' | 'scorecard';

export type GramaVaniRole =
  | 'CITIZEN'
  | 'ESEVAI_OPERATOR'
  | 'GP_SECRETARY'
  | 'BDO_OFFICIAL';

export type TicketStatus =
  | 'TRIAGING'
  | 'HOLD_NEEDS_CORROBORATION'
  | 'VALIDATED_ROUTED'
  | 'IN_PROGRESS'
  | 'PENDING_CITIZEN_VERIFICATION'
  | 'CLOSED_VERIFIED'
  | 'REOPENED_DISPUTED'
  | 'SLA_BREACHED';

export type LocationMode = 'LIVE_GPS' | 'CELL_TOWER_EST' | 'MANUAL_GP_SELECT' | 'SEEDED_DEMO';

export interface Citizen {
  pcn: string;
  full_name: string;
  age: number;
  ward_number: number;
  panchayat_name: string;
  auth_channel: 'FEATURE_PHONE_CLI' | 'ESEVAI_OFFLINE_KYC' | 'LANDLINE_PCN';
  masked_phone: string;
  pin_masked: string;
  dpdp_consent_version: string;
  dpdp_consented_at: string;
  zero_aadhaar_verified: boolean;
  dnd_opt_out: boolean;
  locked: boolean;
  failed_attempts: number;
  /** Stripped from public API responses; retained only as optional legacy field */
  voiceprint_hash?: string;
}

export interface DemoCredential {
  pcn: string;
  full_name: string;
  ward_number: number;
  masked_phone: string;
  demo_phone: string;
  unique_pin: string;
  auth_channel: Citizen['auth_channel'];
  role_note: string;
}

export interface SmsMessage {
  sms_id: string;
  to: string;
  sender: string;
  body: string;
  timestamp: string;
  type: 'OTP' | 'REGISTRATION' | 'TICKET_CONFIRMATION' | 'VERIFICATION' | 'BROADCAST';
}

export interface ControlCenterDirectoryEntry {
  gp_code: string;
  gp_name: string;
  block_name: string;
  district: string;
  lgd_code: string;
  gp_lat: number;
  gp_lng: number;
  block_office_name: string;
  block_lat: number;
  block_lng: number;
  bdo_helpline: string;
}

export interface ResolvedLocation {
  caller_lat: number;
  caller_lng: number;
  location_mode: LocationMode;
  nearest_gp: ControlCenterDirectoryEntry;
  distance_to_gp_km: number;
  distance_to_block_km: number;
  within_local_belt: boolean;
  routing_summary: string;
}

export interface GisAsset {
  asset_id: string;
  name: string;
  asset_type:
    | 'pipeline'
    | 'streetlight'
    | 'road'
    | 'anganwadi'
    | 'school'
    | 'health'
    | 'burial_ground'
    | 'panchayat_bhawan'
    | 'csc'
    | 'community_hall'
    | 'shelter'
    | 'sanitation'
    | 'playground'
    | 'library'
    | 'livestock';
  ward_number: number;
  lat: number;
  lng: number;
  source_layer: 'Gram Manchitra' | 'TNGIS';
  pai_indicator_code: string;
  status: 'OPERATIONAL' | 'DEGRADED' | 'DISRUPTED';
  institutional: boolean;
  metadata_note: string;
}

export interface SarFloodZone {
  zone_id: string;
  name: string;
  ward_number: number;
  severity: 'HIGH' | 'MODERATE';
  backscatter_db: number;
  rainfall_24h_mm: number;
  coordinates: [number, number][];
}

export interface UtilityLog {
  log_id: string;
  department: string;
  ward_number: number;
  asset_ref: string;
  pai_indicator_code?: string;
  timestamp: string;
  reading_summary: string;
  anomaly_detected: boolean;
}

export interface SchemeMatch {
  scheme_code: string;
  scheme_name: string;
  level: 'Central' | 'Tamil Nadu State' | 'Convergence';
  grant_type: string;
  utilization_note: string;
  eligible_cap_inr: string;
}

export interface NlpExtractionResult {
  engine: string;
  ward_number: number;
  pai_indicator_code: string;
  pai_indicator_name: string;
  category: string;
  matched_asset_id: string | null;
  matched_asset_name: string;
  transcript_original: string;
  summary_en: string;
  summary_ta: string;
  spoken_reconfirmation_en: string;
  spoken_reconfirmation_ta: string;
  /** Alias preserved for v1 UI compatibility */
  transcript_english: string;
  dialect_notes: string;
  confidence: number;
  schemes: SchemeMatch[];
}

export interface TriangulationReport {
  overall_verdict: 'VALIDATED_ROUTED' | 'HOLD_NEEDS_CORROBORATION';
  hold_reason: string | null;
  layer1_spatial: {
    passed: boolean;
    matched_asset_id: string | null;
    matched_asset_name: string;
    gis_source: string;
    sar_flood_overlap: boolean;
    summary: string;
  };
  layer2_consensus: {
    passed: boolean;
    cluster_count: number;
    independent_other_households: number;
    window_hours: number;
    consensus_label: string;
    utility_log_matched: boolean;
    utility_summary: string;
  };
  layer3_institutional: {
    required: boolean;
    status: 'NOT_REQUIRED' | 'AWAITING_48H_PHOTO' | 'PHOTO_VERIFIED';
    deadline_hours: number;
    assigned_verifier: string;
    brp_spot_audit_flagged: boolean;
    brp_audit_reason: string;
    photo_url: string | null;
    geo_tag: string | null;
    verified_at: string | null;
  };
}

export interface Ticket {
  ticket_id: string;
  pcn: string;
  citizen_name: string;
  ward_number: number;
  panchayat_name: string;
  category: string;
  pai_indicator_code: string;
  pai_indicator_name: string;
  transcript_original: string;
  transcript_english: string;
  summary_ta?: string;
  spoken_reconfirmation_en?: string;
  spoken_reconfirmation_ta?: string;
  language: 'ta-IN' | 'en-IN';
  channel:
    | 'FEATURE_PHONE_VOICE'
    | 'DTMF_2G_FALLBACK'
    | 'ESEVAI_KIOSK'
    | 'LANDLINE_VOICE'
    | 'REAL_PSTN_WEBHOOK';
  denoised_audio: boolean;
  snr_gain_db: number | null;
  asset_id: string | null;
  line_department: string;
  panchayat_role: string;
  status: TicketStatus;
  created_at: string;
  sla_days_elapsed: number;
  sla_limit_days: number;
  escalation_tier: number;
  rti_consented: boolean;
  rti_draft_ref: string | null;
  nalsa_consented: boolean;
  nalsa_referral_ref: string | null;
  sabhasaar_agenda_id: string | null;
  warranty_active: boolean;
  warranty_days_left: number;
  reopen_count: number;
  caller_lat: number | null;
  caller_lng: number | null;
  location_mode: LocationMode;
  nearest_gp_name: string;
  nearest_block_name: string;
  gp_lat: number;
  gp_lng: number;
  block_lat: number;
  block_lng: number;
  triangulation: TriangulationReport;
  schemes: SchemeMatch[];
  co_verification_status?:
    | 'NOT_DISPATCHED'
    | 'AWAITING_PEERS'
    | 'COMMUNITY_VERIFIED'
    | 'CONTESTED_CLOSURE';
  asset_code?: string | null;
  warranty_breach?: number;
  warranty_ref_id?: string | null;
}

export interface AssetWarranty {
  id: string;
  asset_code: string;
  panchayat_code: string;
  ward_number: number;
  category: string;
  contractor_name: string;
  work_order_ref: string;
  resolved_ticket_id: string | null;
  warranty_start_date: string;
  warranty_end_date: string;
  breach_count: number;
  status: 'ACTIVE_WARRANTY' | 'BREACHED' | 'EXPIRED';
  days_remaining?: number;
}

export interface PaiIndicator {
  code: string;
  official_ref_id: number;
  mandatory_status: 'Mandatory' | 'Optional';
  name: string;
  category: string;
  on_paper_score: number;
  live_uptime_score: number;
  denominator_note: string;
  denominator_gap_flagged: boolean;
  open_verified_issues: number;
  sla_deductions: number;
}

export interface BroadcastRecord {
  broadcast_id: string;
  topic: 'WATER_TIMING' | 'WATER_QUALITY' | 'SCHEME_CHECKLIST' | 'MONSOON_SHELTER';
  title: string;
  message_ta: string;
  message_en: string;
  target_wards: string;
  channel: 'Voice IVR + SMS' | 'Voice IVR Outbound' | 'SMS Alert';
  reached_households: number;
  cli_series: string;
  a2p_purpose_tag: string;
  consent_audit_ref: string;
  dnd_excluded_households: number;
  sent_at: string;
}

export interface CallLog {
  call_id: string;
  pcn: string | null;
  caller_masked: string;
  channel: string;
  dtmf_sequence_masked: string;
  denoising_enabled: boolean;
  network_mode: 'NORMAL_GSM' | 'POOR_RURAL_2G';
  ai_disclosed: boolean;
  escalated_to_human: boolean;
  duration_sec: number;
  summary: string;
  timestamp: string;
}

export interface BootstrapPayload {
  panchayat: {
    district: string;
    block: string;
    gram_panchayat: string;
    lgd_code: string;
    wards_count: number;
    households: number;
    center_lat: number;
    center_lng: number;
    block_lat: number;
    block_lng: number;
  };
  control_directory: ControlCenterDirectoryEntry[];
  citizens: Citizen[];
  demo_credentials: DemoCredential[];
  gis_assets: GisAsset[];
  sar_flood_zones: SarFloodZone[];
  utility_logs: UtilityLog[];
  tickets: Ticket[];
  pai_indicators: PaiIndicator[];
  broadcasts: BroadcastRecord[];
  call_logs: CallLog[];
}

export interface DemoScenarioPreset {
  id: 'case1' | 'case2' | 'case3' | 'case4';
  label: string;
  shortTitle: string;
  citizenPcn: string;
  language: 'ta-IN' | 'en-IN';
  channel: 'FEATURE_PHONE_VOICE' | 'DTMF_2G_FALLBACK' | 'ESEVAI_KIOSK' | 'LANDLINE_VOICE';
  transcriptTa: string;
  transcriptEn: string;
  wardNumber: number;
  category: string;
  expectedWorkflow: string;
}

export type BdoCategoryBucket =
  | 'Drinking Water'
  | 'Roads'
  | 'Streetlights'
  | 'Sanitation'
  | 'Drainage';

export interface BdoPanchayatSummary {
  panchayat_name: string;
  total: number;
  open_routed: number;
  pending_verification: number;
  sla_breached: number;
  anti_spam_hold: number;
  closed_verified: number;
  resolution_rate: number;
}

export interface BdoBlockTicket {
  ticket_id: string;
  panchayat_name: string;
  ward_number: number;
  category: BdoCategoryBucket;
  raw_category: string;
  description: string;
  status: TicketStatus;
  escalation_tier: number;
  sla_days_elapsed: number;
  sla_limit_days: number;
  line_department: string;
  created_at: string;
  source: 'LIVE_SQLITE' | 'BLOCK_SEEDED';
}

export interface BdoBlockOverviewResponse {
  block_name: string;
  district_name: string;
  total_panchayats: number;
  panchayats: BdoPanchayatSummary[];
  block_tickets: BdoBlockTicket[];
}

export interface LandlinePreregistration {
  otp_code: string;
  full_name: string;
  age: number;
  ward_number: number;
  panchayat_name: string;
  status: 'PENDING' | 'USED';
  created_at: string;
}

export interface WardAlert {
  id: string;
  panchayat_code: string;
  ward_number: number;
  category: string;
  title_ta: string;
  title_en: string;
  eta_text: string;
  is_active: boolean;
  deflected_calls_count: number;
  created_by: string;
  created_at: string;
}

export type CoVerifyConsensusStatus =
  | 'VERIFIED_BY_COMMUNITY'
  | 'CONTESTED_BY_WARD'
  | 'AWAITING_PEERS';

export interface CommunityAuditRecord {
  id: string;
  ticket_id: string;
  ward_number: number;
  auditor_pcn: string;
  auditor_name: string;
  verdict: 'PENDING' | 'CONFIRMED' | 'DISPUTED';
  channel: string;
  created_at: string;
}

export interface TicketCoVerifySummary {
  ticket_id: string;
  audits: CommunityAuditRecord[];
  consensus_status: CoVerifyConsensusStatus;
  co_verification_status:
    | 'NOT_DISPATCHED'
    | 'AWAITING_PEERS'
    | 'COMMUNITY_VERIFIED'
    | 'CONTESTED_CLOSURE';
  confirmed_count: number;
  disputed_count: number;
  pending_count: number;
}


