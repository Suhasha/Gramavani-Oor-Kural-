import type {
  ControlCenterDirectoryEntry,
  GisAsset,
  PaiIndicator,
  SarFloodZone,
  SchemeMatch,
} from '../src/types/gramavani.ts';

export const PHOTO_TAILEND_TAP = '/src/assets/images/audit_tailend_tap_1795795167511.jpg';
export const PHOTO_SCHOOL_TOILET = '/src/assets/images/audit_school_toilet_1795795173682.jpg';
export const PHOTO_MONSOON_ROAD = '/src/assets/images/audit_monsoon_road_1795795174393.jpg';

export const PANCHAYAT_META = {
  district: 'Kancheepuram',
  block: 'Kunnathur',
  gram_panchayat: 'Somangalam Gram Panchayat',
  lgd_code: '221409',
  wards_count: 9,
  households: 1480,
  center_lat: 12.9482,
  center_lng: 80.0446,
  block_lat: 12.9968,
  block_lng: 80.0974,
};

/**
 * Realistic Kancheepuram / Chennai-Belt Gram Panchayat & Block Control Directory
 * used for Haversine nearest-control-center routing from live caller geolocation.
 */
export const CONTROL_DIRECTORY: ControlCenterDirectoryEntry[] = [
  {
    gp_code: 'GP-TN-KPM-SOM',
    gp_name: 'Somangalam Gram Panchayat',
    block_name: 'Kunnathur Block',
    district: 'Kancheepuram',
    lgd_code: '221409',
    gp_lat: 12.9482,
    gp_lng: 80.0446,
    block_office_name: 'Kunnathur Panchayat Union (BDO Office)',
    block_lat: 12.9968,
    block_lng: 80.0974,
    bdo_helpline: '044-2478-0210',
  },
  {
    gp_code: 'GP-TN-KPM-KUN',
    gp_name: 'Kundrathur Rural Control (Pazhanthandalam GP)',
    block_name: 'Kunnathur Block',
    district: 'Kancheepuram',
    lgd_code: '221418',
    gp_lat: 12.9876,
    gp_lng: 80.0884,
    block_office_name: 'Kunnathur Panchayat Union (BDO Office)',
    block_lat: 12.9968,
    block_lng: 80.0974,
    bdo_helpline: '044-2478-0210',
  },
  {
    gp_code: 'GP-TN-KPM-MNG',
    gp_name: 'Mangadu Town / Kovur Gram Panchayat',
    block_name: 'Kunnathur Block',
    district: 'Kancheepuram',
    lgd_code: '221425',
    gp_lat: 13.0358,
    gp_lng: 80.1145,
    block_office_name: 'Kunnathur Panchayat Union (BDO Office)',
    block_lat: 12.9968,
    block_lng: 80.0974,
    bdo_helpline: '044-2478-0210',
  },
  {
    gp_code: 'GP-TN-KPM-GER',
    gp_name: 'Gerugambakkam Gram Panchayat',
    block_name: 'Kunnathur Block',
    district: 'Kancheepuram',
    lgd_code: '221431',
    gp_lat: 13.0124,
    gp_lng: 80.1362,
    block_office_name: 'Kunnathur Panchayat Union (BDO Office)',
    block_lat: 12.9968,
    block_lng: 80.0974,
    bdo_helpline: '044-2478-0210',
  },
  {
    gp_code: 'GP-TN-KPM-SRP',
    gp_name: 'Sriperumbudur Rural (Mambakkam GP)',
    block_name: 'Sriperumbudur Block',
    district: 'Kancheepuram',
    lgd_code: '221502',
    gp_lat: 12.9675,
    gp_lng: 79.9419,
    block_office_name: 'Sriperumbudur Panchayat Union (BDO Office)',
    block_lat: 12.9712,
    block_lng: 79.9488,
    bdo_helpline: '044-2716-2245',
  },
  {
    gp_code: 'GP-TN-KPM-WLJ',
    gp_name: 'Walajabad Rural (Thenneri GP)',
    block_name: 'Walajabad Block',
    district: 'Kancheepuram',
    lgd_code: '221614',
    gp_lat: 12.7962,
    gp_lng: 79.8214,
    block_office_name: 'Walajabad Panchayat Union (BDO Office)',
    block_lat: 12.7929,
    block_lng: 79.8191,
    bdo_helpline: '044-2725-6018',
  },
  {
    gp_code: 'GP-TN-KPM-UTR',
    gp_name: 'Uttiramerur Rural (Salavakkam GP)',
    block_name: 'Uttiramerur Block',
    district: 'Kancheepuram',
    lgd_code: '221708',
    gp_lat: 12.6148,
    gp_lng: 79.7541,
    block_office_name: 'Uttiramerur Panchayat Union (BDO Office)',
    block_lat: 12.6164,
    block_lng: 79.7589,
    bdo_helpline: '044-2727-2231',
  },
];

export const SAR_FLOOD_ZONES: SarFloodZone[] = [
  {
    zone_id: 'SAR-KPM-SOM-01',
    name: 'Somangalam Lake Surplus & Ward 5 Culvert Waterlogging Zone',
    ward_number: 5,
    severity: 'HIGH',
    backscatter_db: -18.4,
    rainfall_24h_mm: 94.2,
    coordinates: [
      [12.9452, 80.0476],
      [12.9456, 80.0512],
      [12.9424, 80.0516],
      [12.9421, 80.0479],
    ],
  },
  {
    zone_id: 'SAR-KPM-SOM-02',
    name: 'Ward 7 Low-Lying Burial Ground Approach Channel',
    ward_number: 7,
    severity: 'MODERATE',
    backscatter_db: -15.2,
    rainfall_24h_mm: 68.5,
    coordinates: [
      [12.9426, 80.0454],
      [12.9424, 80.0478],
      [12.9403, 80.0476],
      [12.9406, 80.0451],
    ],
  },
];

/**
 * Exact 18 Official PAI 2.0 LSDG Theme 6 Indicators (15 Mandatory, 3 Optional)
 */
export const OFFICIAL_PAI_INDICATORS: PaiIndicator[] = [
  {
    code: 'T6-01',
    official_ref_id: 347,
    mandatory_status: 'Mandatory',
    name: '% of habitations connected with all-weather roads',
    category: 'Roads & Connectivity',
    on_paper_score: 91.0,
    live_uptime_score: 80.5,
    denominator_note:
      'Bitumen length logged 91% paved, excluding Ward 5 monsoon culvert inundation confirmed by Sentinel-1 SAR.',
    denominator_gap_flagged: true,
    open_verified_issues: 0,
    sla_deductions: 0,
  },
  {
    code: 'T6-02',
    official_ref_id: 265,
    mandatory_status: 'Optional',
    name: 'Access to nearby Livestock Center (0–5 km)',
    category: 'Livestock & Veterinary',
    on_paper_score: 80.0,
    live_uptime_score: 77.0,
    denominator_note:
      'Veterinary sub-center at Kunnathur (3.8 km) active; cold-chain vaccine storage functional.',
    denominator_gap_flagged: false,
    open_verified_issues: 0,
    sla_deductions: 0,
  },
  {
    code: 'T6-03',
    official_ref_id: 619,
    mandatory_status: 'Optional',
    name: 'Identified Disaster Shelter building',
    category: 'Disaster Resilience',
    on_paper_score: 90.0,
    live_uptime_score: 84.0,
    denominator_note:
      'Somangalam Community Hall designated cyclone shelter; backup inverter battery due for pre-monsoon test.',
    denominator_gap_flagged: false,
    open_verified_issues: 0,
    sla_deductions: 0,
  },
  {
    code: 'T6-04',
    official_ref_id: 621,
    mandatory_status: 'Mandatory',
    name: 'Burial / Cremation Ground with basic facilities (water, toilet, sitting)',
    category: 'Community Assets',
    on_paper_score: 82.0,
    live_uptime_score: 66.0,
    denominator_note:
      'Shed marked complete on register, but Ward 7 approach path floods and water tank tap needs repair.',
    denominator_gap_flagged: true,
    open_verified_issues: 0,
    sla_deductions: 0,
  },
  {
    code: 'T6-05',
    official_ref_id: 625,
    mandatory_status: 'Mandatory',
    name: 'Ayushman Bharat Health & Wellness Center / Health Sub-Center (HSC) with electricity, drinking water, separate men/women toilets',
    category: 'Health Infrastructure',
    on_paper_score: 92.0,
    live_uptime_score: 88.0,
    denominator_note:
      'HSC Somangalam operational with 3-phase power and drinking water; minor outpatient toilet latch maintenance.',
    denominator_gap_flagged: false,
    open_verified_issues: 0,
    sla_deductions: 0,
  },
  {
    code: 'T6-06',
    official_ref_id: 613,
    mandatory_status: 'Mandatory',
    name: 'Functional Common Service Center (CSC / e-Sevai) with electricity, internet, printer, computer, manpower',
    category: 'Digital & e-Sevai',
    on_paper_score: 100.0,
    live_uptime_score: 95.0,
    denominator_note:
      'e-Sevai Maiyam co-located at Panchayat Bhawan issuing Offline KYC PCNs 6 days/week.',
    denominator_gap_flagged: false,
    open_verified_issues: 0,
    sla_deductions: 0,
  },
  {
    code: 'T6-07',
    official_ref_id: 624,
    mandatory_status: 'Mandatory',
    name: 'Functional and ready-to-use Community Hall',
    category: 'Community Assets',
    on_paper_score: 90.0,
    live_uptime_score: 87.5,
    denominator_note:
      'Used for quarterly Gram Sabha sessions, SHG meetings, and monsoon shelter backup.',
    denominator_gap_flagged: false,
    open_verified_issues: 0,
    sla_deductions: 0,
  },
  {
    code: 'T6-08',
    official_ref_id: 612,
    mandatory_status: 'Mandatory',
    name: '% of Primary Schools with own building, electricity, drinking water, separate boys/girls toilets',
    category: 'School WASH & Building',
    on_paper_score: 100.0,
    live_uptime_score: 81.0,
    denominator_note:
      'UDISE portal reports PUPS Somangalam 100% WASH compliant; verified girls toilet flush & pipe fracture pending 5 days.',
    denominator_gap_flagged: true,
    open_verified_issues: 1,
    sla_deductions: 0,
  },
  {
    code: 'T6-09',
    official_ref_id: 608,
    mandatory_status: 'Mandatory',
    name: 'GP Bhawan / Panchayat Ghar having own building with electricity, drinking water, separate men/women toilets',
    category: 'Governance Infrastructure',
    on_paper_score: 95.0,
    live_uptime_score: 92.0,
    denominator_note:
      'Own pucca Panchayat Bhawan operational with ramp access and drinking water dispenser.',
    denominator_gap_flagged: false,
    open_verified_issues: 0,
    sla_deductions: 0,
  },
  {
    code: 'T6-10',
    official_ref_id: 97,
    mandatory_status: 'Mandatory',
    name: '% of Anganwadi Centers having own building with electricity, drinking water, toilet',
    category: 'Child Infrastructure',
    on_paper_score: 100.0,
    live_uptime_score: 50.0,
    denominator_note:
      'DENOMINATOR LOOPHOLE: Portal denominator counts only GP-owned AWC #1 (1/1 = 100%), hiding Ward 4 AWC #2 operating in a rented room with no child toilet.',
    denominator_gap_flagged: true,
    open_verified_issues: 1,
    sla_deductions: 0,
  },
  {
    code: 'T6-11',
    official_ref_id: 702,
    mandatory_status: 'Mandatory',
    name: '% of habitations / villages having street lights',
    category: 'Street Lighting',
    on_paper_score: 94.0,
    live_uptime_score: 89.5,
    denominator_note:
      '218 of 236 LED poles operational; Bus Stand Pole #14 currently under 14-day post-closure warranty.',
    denominator_gap_flagged: false,
    open_verified_issues: 0,
    sla_deductions: 0,
  },
  {
    code: 'T6-12',
    official_ref_id: 348,
    mandatory_status: 'Mandatory',
    name: 'All-weather roads connected from Gram Panchayat to main road',
    category: 'Roads & Connectivity',
    on_paper_score: 92.0,
    live_uptime_score: 81.0,
    denominator_note:
      'Somangalam–Pazhanthandalam link road to Kundrathur main corridor experiences culvert overtopping in monsoon.',
    denominator_gap_flagged: true,
    open_verified_issues: 0,
    sla_deductions: 0,
  },
  {
    code: 'T6-13',
    official_ref_id: 226,
    mandatory_status: 'Mandatory',
    name: 'GP Bhawan / Panchayat Ghar having Computer with Internet facility',
    category: 'Digital Governance',
    on_paper_score: 100.0,
    live_uptime_score: 91.0,
    denominator_note:
      'TANFINET / BharatNet FTTH link active with 91% verified monthly uptime at GP office.',
    denominator_gap_flagged: false,
    open_verified_issues: 0,
    sla_deductions: 0,
  },
  {
    code: 'T6-14',
    official_ref_id: 712,
    mandatory_status: 'Mandatory',
    name: 'Declared Har Ghar Jal certified',
    category: 'Drinking Water (JJM)',
    on_paper_score: 100.0,
    live_uptime_score: 76.5,
    denominator_note:
      'Portal certifies Har Ghar Jal (100% piped), but citizen voice telemetry detects chronic Ward 3 tail-end dry taps.',
    denominator_gap_flagged: true,
    open_verified_issues: 2,
    sla_deductions: 0,
  },
  {
    code: 'T6-15',
    official_ref_id: 719,
    mandatory_status: 'Mandatory',
    name: 'Declared ODF Plus',
    category: 'Sanitation & SLWM',
    on_paper_score: 90.0,
    live_uptime_score: 75.5,
    denominator_note:
      'ODF Plus Model status declared; greywater soak-pit desilting & e-cart segregation irregular in Wards 6–7.',
    denominator_gap_flagged: true,
    open_verified_issues: 0,
    sla_deductions: 0,
  },
  {
    code: 'T6-16',
    official_ref_id: 738,
    mandatory_status: 'Mandatory',
    name: 'Facilities (shelter, water, food, medical) for stray animals',
    category: 'Animal Welfare',
    on_paper_score: 65.0,
    live_uptime_score: 52.0,
    denominator_note:
      'Water trough installed near Ward 6 tank; dedicated block-cluster stray shelter & ABC medical camp pending.',
    denominator_gap_flagged: true,
    open_verified_issues: 0,
    sla_deductions: 0,
  },
  {
    code: 'T6-17',
    official_ref_id: 365,
    mandatory_status: 'Mandatory',
    name: 'Availability of Playground during reference year',
    category: 'Youth & Sports',
    on_paper_score: 80.0,
    live_uptime_score: 74.0,
    denominator_note:
      'Shared school playground usable dry season; perimeter leveling & boundary fencing requested.',
    denominator_gap_flagged: false,
    open_verified_issues: 0,
    sla_deductions: 0,
  },
  {
    code: 'T6-18',
    official_ref_id: 124,
    mandatory_status: 'Optional',
    name: 'Functional public library available in GP area',
    category: 'Knowledge & Library',
    on_paper_score: 85.0,
    live_uptime_score: 82.0,
    denominator_note:
      'Rural Knowledge Centre & Branch Library open 09:00 AM–05:00 PM with competitive exam periodicals.',
    denominator_gap_flagged: false,
    open_verified_issues: 0,
    sla_deductions: 0,
  },
];

/**
 * Full 18-Indicator Central + Tamil Nadu Scheme & Grant Catalog
 */
export const SCHEME_CATALOG: Record<string, SchemeMatch[]> = {
  'T6-01': [
    {
      scheme_code: 'MGSMT-HAB-RD',
      scheme_name: 'Mudhalvarin Grama Saalaigal Membattu Thittam (MGSMT)',
      level: 'Tamil Nadu State',
      grant_type: 'Rural Habitation Road & Culvert Strengthening',
      utilization_note:
        'Priority state sanction for upgrading waterlogged habitation roads and storm culverts corroborated by Sentinel-1 SAR data.',
      eligible_cap_inr: '₹18,50,000 / km stretch',
    },
    {
      scheme_code: 'PMGSY-IV',
      scheme_name: 'Pradhan Mantri Gram Sadak Yojana — Phase IV (PMGSY-IV)',
      level: 'Central',
      grant_type: 'All-Weather Habitation Connectivity',
      utilization_note:
        'Eligible for unconnected or weather-cut rural habitations needing permanent all-weather bitumen/CC pavement.',
      eligible_cap_inr: '₹45,00,000 / link package',
    },
    {
      scheme_code: 'MGNREGS-DRAIN',
      scheme_name: 'MGNREGS — Storm Drain & Culvert Convergence',
      level: 'Central',
      grant_type: 'Wage + 40% Material Convergence',
      utilization_note:
        'Deploy GP job-card workers immediately for earthen side-drain desilting and culvert clearance.',
      eligible_cap_inr: '₹2,40,000 / work estimate',
    },
  ],
  'T6-02': [
    {
      scheme_code: 'NADCP-LIVESTOCK',
      scheme_name: 'National Animal Disease Control & TN Mobile Veterinary Unit',
      level: 'Convergence',
      grant_type: 'State Animal Husbandry + Central Livestock Grant',
      utilization_note:
        'Schedules weekly mobile veterinary outreach and cold-chain access for habitations within 0–5 km.',
      eligible_cap_inr: '₹1,80,000 / camp cycle',
    },
    {
      scheme_code: '16FC-UNTIED-VET',
      scheme_name: '16th Finance Commission — Untied Grant',
      level: 'Central',
      grant_type: 'GP Untied Local Priority (40%)',
      utilization_note:
        'Covers veterinary camp shed, livestock water trough, and shade infrastructure at GP level.',
      eligible_cap_inr: '₹1,50,000 / facility',
    },
  ],
  'T6-03': [
    {
      scheme_code: 'TNSDMA-SHELTER',
      scheme_name: 'TNSDMA — Multi-Purpose Disaster Shelter & Preparedness Grant',
      level: 'Tamil Nadu State',
      grant_type: 'State Disaster Mitigation Fund (SDMF)',
      utilization_note:
        'Funds solar inverter backup, potable water storage, sanitation, and cyclone relief kit restocking at designated shelters.',
      eligible_cap_inr: '₹6,00,000 / shelter upgrade',
    },
    {
      scheme_code: '16FC-UNTIED-DRR',
      scheme_name: '16th Finance Commission — Untied Grant (Pre-Monsoon O&M)',
      level: 'Central',
      grant_type: 'Untied Local Resilience O&M',
      utilization_note:
        'Permits rapid pre-monsoon roof waterproofing, lighting, and accessible ramp maintenance.',
      eligible_cap_inr: '₹2,50,000 / GP',
    },
  ],
  'T6-04': [
    {
      scheme_code: 'AGAMT-II-BURIAL',
      scheme_name: 'Anaithu Grama Anna Marumalarchi Thittam II (AGAMT-II)',
      level: 'Tamil Nadu State',
      grant_type: 'Mandatory Burial Ground Infrastructure Component',
      utilization_note:
        'Dedicated TN allocation for burial ground approach roads, burning platform sheds, water tanks, toilets, and seating.',
      eligible_cap_inr: '₹8,50,000 / burial ground',
    },
    {
      scheme_code: 'MGNREGS-BG-PATH',
      scheme_name: 'MGNREGS + 16th FC Tied Sanitation Convergence',
      level: 'Convergence',
      grant_type: 'Approach Path & Water/Toilet Maintenance',
      utilization_note:
        'Raises flood-prone approach embankments and repairs burial ground water standposts.',
      eligible_cap_inr: '₹3,20,000 / work',
    },
  ],
  'T6-05': [
    {
      scheme_code: 'NHM-AAM-HSC',
      scheme_name: 'National Health Mission (NHM) — Ayushman Arogya Mandir / HSC Grant',
      level: 'Central',
      grant_type: 'NHM Untied Facility & Infrastructure Maintenance',
      utilization_note:
        'Funds uninterrupted electricity, drinking water, separate men/women toilets, and diagnostic upkeep at Health Sub-Centers.',
      eligible_cap_inr: '₹2,50,000 / HSC annually',
    },
    {
      scheme_code: '16FC-HEALTH',
      scheme_name: '16th Finance Commission — Primary Health Sector Grant',
      level: 'Central',
      grant_type: 'Health Infra Support Grant',
      utilization_note:
        'Supports building strengthening, solar power backup, and WASH compliance at rural HSCs.',
      eligible_cap_inr: '₹5,00,000 / unit',
    },
  ],
  'T6-06': [
    {
      scheme_code: 'ESEVAI-2-TN',
      scheme_name: 'Tamil Nadu e-Sevai 2.0 (TNeGA) — Rural CSC Modernization',
      level: 'Tamil Nadu State',
      grant_type: 'TNeGA Equipment & Operator Support',
      utilization_note:
        'Funds desktop terminals, biometric/printer maintenance, UPS backup, and trained Village Level Entrepreneur (VLE) staffing.',
      eligible_cap_inr: '₹1,40,000 / center',
    },
    {
      scheme_code: 'RGSA-CSC',
      scheme_name: 'Rashtriya Gram Swaraj Abhiyan (RGSA) — Co-located CSC Support',
      level: 'Central',
      grant_type: 'Panchayat Digital Service Delivery',
      utilization_note:
        'Supports co-located CSC power backup and citizen Offline KYC facilitation.',
      eligible_cap_inr: '₹2,00,000 / GP',
    },
  ],
  'T6-07': [
    {
      scheme_code: 'AGAMT-II-HALL',
      scheme_name: 'AGAMT-II — Community Hall & Gram Sabha Space Maintenance',
      level: 'Tamil Nadu State',
      grant_type: 'Village Community Asset Grant',
      utilization_note:
        'Covers roof repair, ventilation, accessible seating, and sanitation upkeep for Gram Sabha halls.',
      eligible_cap_inr: '₹6,50,000 / hall',
    },
    {
      scheme_code: 'NAMAKKU-NAAME-HALL',
      scheme_name: 'Namakku Naame Thittam (NNT) — Community Co-Funded Upgrade',
      level: 'Tamil Nadu State',
      grant_type: '1/3 Public + 2/3 State Matching Grant',
      utilization_note:
        'Accelerates community hall expansion, kitchen annex, or PA sound system upgrades with local participation.',
      eligible_cap_inr: '₹10,00,000 / work',
    },
  ],
  'T6-08': [
    {
      scheme_code: 'SAMAGRA-SHIKSHA',
      scheme_name: 'Samagra Shiksha — School Sanitation & WASH Repair Grant',
      level: 'Central',
      grant_type: 'Composite School Grant + Swachh Vidyalaya Top-Up',
      utilization_note:
        'Dedicated funds for restoring running water, flush cisterns, and separate functional girls/boys toilets in PUPS schools.',
      eligible_cap_inr: '₹1,25,000 / school block',
    },
    {
      scheme_code: 'PERASIRIYAR-ANBAZHAGAN',
      scheme_name: 'Perasiriyar Anbazhagan School Development Scheme (TN)',
      level: 'Tamil Nadu State',
      grant_type: 'State School Infrastructure Modernization',
      utilization_note:
        'Funds new classrooms, compound walls, drinking water RO units, and sanitation block reconstruction in TN Govt schools.',
      eligible_cap_inr: '₹12,00,000 / school',
    },
    {
      scheme_code: '16FC-TIED-SCHOOL-SAN',
      scheme_name: '16th Finance Commission — Tied Grant (Sanitation)',
      level: 'Central',
      grant_type: 'Tied Institutional WASH O&M',
      utilization_note:
        'Immediate GP-level plumbing, soak-pit desilting, and tap replacement without waiting for annual state cycles.',
      eligible_cap_inr: '₹1,75,000 / institution',
    },
  ],
  'T6-09': [
    {
      scheme_code: 'RGSA-GP-BHAWAN',
      scheme_name: 'Rashtriya Gram Swaraj Abhiyan (RGSA) — Panchayat Bhawan Grant',
      level: 'Central',
      grant_type: 'Panchayat Secretariat Infrastructure',
      utilization_note:
        'Funds own Panchayat Bhawan construction/renovation with electricity, drinking water, ramp, and separate toilets.',
      eligible_cap_inr: '₹20,00,000 / GP Bhawan',
    },
    {
      scheme_code: '16FC-UNTIED-BHAWAN',
      scheme_name: '16th Finance Commission — Untied Grant',
      level: 'Central',
      grant_type: 'GP Office O&M',
      utilization_note:
        'Supports routine electrical, water tank, and restroom maintenance at the Panchayat Office.',
      eligible_cap_inr: '₹2,00,000 / year',
    },
  ],
  'T6-10': [
    {
      scheme_code: 'SAKSHAM-ANGANWADI',
      scheme_name: 'Saksham Anganwadi & Poshan 2.0 (Central + ICDS)',
      level: 'Central',
      grant_type: 'Anganwadi Upgradation & Child WASH',
      utilization_note:
        'Funds drinking water, child-friendly toilets, electricity, and LED/learning upgrades for Anganwadi centers.',
      eligible_cap_inr: '₹2,50,000 / AWC upgrade',
    },
    {
      scheme_code: 'MGNREGS-AGAMT-AWC',
      scheme_name: 'MGNREGS + AGAMT-II Convergence — Own Anganwadi Building',
      level: 'Convergence',
      grant_type: 'Capital Construction Convergence',
      utilization_note:
        'Closes the PAI T6-10 denominator loophole by moving rented AWCs (like Ward 4 AWC #2) into GP-owned buildings with child toilets.',
      eligible_cap_inr: '₹14,20,000 / new AWC',
    },
  ],
  'T6-11': [
    {
      scheme_code: '16FC-UNTIED-LED',
      scheme_name: '16th Finance Commission — Untied Grant (Street Lighting O&M)',
      level: 'Central',
      grant_type: 'GP Untied Maintenance Grant',
      utilization_note:
        'Covers LED luminaire replacement, pole timers, and TANGEDCO streetlight feeder cable repairs.',
      eligible_cap_inr: '₹1,20,000 / ward batch',
    },
    {
      scheme_code: 'AGAMT-II-LIGHTS',
      scheme_name: 'AGAMT-II — Habitation LED & Solar Streetlight Expansion',
      level: 'Tamil Nadu State',
      grant_type: 'Village Streetlight Coverage',
      utilization_note:
        'Extends LED/solar poles to uncovered tail-end habitations and dark school/bus-stand corridors.',
      eligible_cap_inr: '₹3,50,000 / GP',
    },
  ],
  'T6-12': [
    {
      scheme_code: 'MGSMT-MAIN-LINK',
      scheme_name: 'Mudhalvarin Grama Saalaigal Membattu Thittam (MGSMT)',
      level: 'Tamil Nadu State',
      grant_type: 'GP-to-Main-Road Corridor Strengthening',
      utilization_note:
        'Priority sanction for heavy-traffic GP-to-highway link roads damaged by monsoon flooding.',
      eligible_cap_inr: '₹24,00,000 / corridor',
    },
    {
      scheme_code: 'PMGSY-IV-LINK',
      scheme_name: 'PMGSY-IV + 16th FC Untied Culvert Repair',
      level: 'Convergence',
      grant_type: 'All-Weather Major Link Maintenance',
      utilization_note:
        'Provides durable cross-drainage box culverts and shoulders connecting GP to main arterial roads.',
      eligible_cap_inr: '₹15,00,000 / link',
    },
  ],
  'T6-13': [
    {
      scheme_code: 'TANFINET-BHARATNET',
      scheme_name: 'TANFINET / BharatNet — GP Fiber-to-the-Home (FTTH) Connectivity',
      level: 'Convergence',
      grant_type: 'State Fiber Corporation + USOF BharatNet',
      utilization_note:
        'Ensures SLA-backed optical fiber restoration, ONT router replacement, and high-speed broadband at GP Bhawan.',
      eligible_cap_inr: '₹95,000 / SLA restoration',
    },
    {
      scheme_code: 'RGSA-IT',
      scheme_name: 'Rashtriya Gram Swaraj Abhiyan (RGSA) — e-GramSwaraj IT Hardware',
      level: 'Central',
      grant_type: 'GP Computer & Peripherals Grant',
      utilization_note:
        'Funds desktop PCs, printers, and battery backup for Panchayat accounting and PAI 2.0 reporting.',
      eligible_cap_inr: '₹1,20,000 / GP',
    },
  ],
  'T6-14': [
    {
      scheme_code: '16FC-TIED-WATER',
      scheme_name: '16th Finance Commission — Tied Grant (Drinking Water & O&M)',
      level: 'Central',
      grant_type: 'Tied Water Grant (60% Allocation)',
      utilization_note:
        'Directly eligible for tail-end pipeline valve replacement, air-lock purging, and OHT feeder booster O&M to sustain Har Ghar Jal 55 LPCD.',
      eligible_cap_inr: '₹4,50,000 / GP quarter',
    },
    {
      scheme_code: 'JJM-OM-TN',
      scheme_name: 'Jal Jeevan Mission (JJM) — Har Ghar Jal Tail-End O&M',
      level: 'Convergence',
      grant_type: 'TWAD Board + GP VWSC Joint Maintenance',
      utilization_note:
        'Coordinates TWAD Assistant Engineer and VWSC for tail-end pressure balancing and FTK water quality compliance.',
      eligible_cap_inr: '₹2,80,000 / scheme repair',
    },
    {
      scheme_code: 'AGAMT-II-WATER',
      scheme_name: 'AGAMT-II — Mini Power Pump & Distribution Augmentation',
      level: 'Tamil Nadu State',
      grant_type: 'Rural Drinking Water Augmentation',
      utilization_note:
        'Adds supplementary mini-OHT or distribution extension for chronically dry tail-end streets.',
      eligible_cap_inr: '₹3,20,000 / habitation',
    },
  ],
  'T6-15': [
    {
      scheme_code: 'SBM-G-ODF-PLUS',
      scheme_name: 'Swachh Bharat Mission (Grameen) Phase II — ODF Plus SLWM',
      level: 'Central',
      grant_type: 'Solid & Liquid Waste Management Grant',
      utilization_note:
        'Funds greywater soak pits, plastic waste sheds, compost pits, and electric waste-collection carts.',
      eligible_cap_inr: '₹5,40,000 / GP',
    },
    {
      scheme_code: '16FC-TIED-SLWM',
      scheme_name: '16th Finance Commission — Tied Sanitation & ODF Plus Sustenance',
      level: 'Central',
      grant_type: 'Tied Sanitation O&M',
      utilization_note:
        'Covers daily Thooimai Kaavalargal (sanitation worker) equipment, e-cart battery repair, and drain clearing.',
      eligible_cap_inr: '₹3,00,000 / GP quarter',
    },
  ],
  'T6-16': [
    {
      scheme_code: 'AWBI-STRAY-CLUSTER',
      scheme_name: 'AWBI / Block-Cluster Stray Animal Shelter & ABC Medical Grant',
      level: 'Convergence',
      grant_type: 'Animal Welfare Board + TN Local Body Convergence',
      utilization_note:
        'Supports cluster-level stray cattle/dog shelter, potable water troughs, fodder, and anti-rabies/ABC veterinary care.',
      eligible_cap_inr: '₹4,00,000 / block cluster',
    },
    {
      scheme_code: '16FC-UNTIED-ANIMAL',
      scheme_name: '16th Finance Commission — Untied Grant (Community Water Troughs)',
      level: 'Central',
      grant_type: 'GP Untied Local Priority',
      utilization_note:
        'Permits immediate construction and filling of shaded drinking water troughs and feeding stations.',
      eligible_cap_inr: '₹80,000 / GP',
    },
  ],
  'T6-17': [
    {
      scheme_code: 'MGNREGS-PLAYGROUND',
      scheme_name: 'MGNREGS — Rural Playground Development & Leveling',
      level: 'Central',
      grant_type: 'Permissible Community Asset Work',
      utilization_note:
        'Funds earthwork leveling, drainage trenching, and boundary bunding for youth playgrounds.',
      eligible_cap_inr: '₹4,50,000 / ground',
    },
    {
      scheme_code: 'AGAMT-II-SPORTS',
      scheme_name: 'AGAMT-II + Namakku Naame Thittam (NNT) — Sports & Fencing',
      level: 'Tamil Nadu State',
      grant_type: 'Youth Recreation Infrastructure',
      utilization_note:
        'Provides compound fencing, volleyball/kabaddi courts, and basic sports equipment.',
      eligible_cap_inr: '₹5,00,000 / GP',
    },
  ],
  'T6-18': [
    {
      scheme_code: 'AGAMT-II-LIBRARY',
      scheme_name: 'AGAMT-II — Village Library & Rural Knowledge Centre Grant',
      level: 'Tamil Nadu State',
      grant_type: 'Mandatory Library Upgradation',
      utilization_note:
        'Funds book racks, exam-prep collections, fans/lighting, seating, and building repairs for GP libraries.',
      eligible_cap_inr: '₹3,00,000 / library',
    },
    {
      scheme_code: 'NNT-LIBRARY',
      scheme_name: 'Namakku Naame Thittam (NNT) — Digital Reading Room',
      level: 'Tamil Nadu State',
      grant_type: '1/3 Public + 2/3 State Matching Grant',
      utilization_note:
        'Supports community-backed reading room expansion and study terminals for rural youth.',
      eligible_cap_inr: '₹4,00,000 / center',
    },
  ],
};

export function getSchemesForIndicator(code: string): SchemeMatch[] {
  return SCHEME_CATALOG[code] || SCHEME_CATALOG['T6-14'];
}

/**
 * Full 18-Indicator Horizontal Routing (Gram Panchayat + State Line Department)
 */
export function getLineDepartmentForIndicator(
  code: string,
  gpName = 'Somangalam GP',
  blockName = 'Kunnathur Block'
): { dept: string; gpRole: string } {
  switch (code) {
    case 'T6-01':
    case 'T6-12':
      return {
        dept: `Rural Development & Panchayat Raj (RDPR — ${blockName} Engineering Wing)`,
        gpRole: `${gpName} Secretary & Ward Works Overseer`,
      };
    case 'T6-02':
      return {
        dept: `Department of Animal Husbandry & Veterinary Services (${blockName})`,
        gpRole: `${gpName} Agriculture & Livestock Standing Committee`,
      };
    case 'T6-03':
      return {
        dept: `Revenue & Disaster Management Dept. (TNSDMA / Tahsildar, Kancheepuram)`,
        gpRole: `${gpName} Disaster Preparedness Committee & President`,
      };
    case 'T6-04':
      return {
        dept: `Rural Development & Panchayat Raj (AGAMT-II Asset Cell, ${blockName})`,
        gpRole: `${gpName} President & Community Asset Maintenance Clerk`,
      };
    case 'T6-05':
      return {
        dept: `Directorate of Public Health & Preventive Medicine (PHC / NHM, ${blockName})`,
        gpRole: `${gpName} Village Health, Sanitation & Nutrition Committee (VHSNC)`,
      };
    case 'T6-06':
      return {
        dept: `Tamil Nadu e-Governance Agency (TNeGA — Kancheepuram e-Sevai Wing)`,
        gpRole: `${gpName} Panchayat Secretary & Co-located VLE Coordinator`,
      };
    case 'T6-07':
    case 'T6-09':
      return {
        dept: `Rural Development & Panchayat Raj (BDO Engineering Wing, ${blockName})`,
        gpRole: `${gpName} President & Panchayat Bhawan Estate Clerk`,
      };
    case 'T6-08':
      return {
        dept: `Department of School Education (Block Educational Officer, ${blockName})`,
        gpRole: `${gpName} President & School Management Committee (SMC)`,
      };
    case 'T6-10':
      return {
        dept: `ICDS / Social Welfare & Nutritious Meal Programme Dept. (CDPO, ${blockName})`,
        gpRole: `${gpName} Ward Standing Committee & Anganwadi Monitoring Desk`,
      };
    case 'T6-11':
      return {
        dept: `TNEB / TANGEDCO (${blockName} Rural Distribution Section)`,
        gpRole: `${gpName} Overhead & Electrical Maintenance Clerk`,
      };
    case 'T6-13':
      return {
        dept: `TANFINET / BharatNet Operations Cell (Kancheepuram District)`,
        gpRole: `${gpName} Panchayat Secretary & e-GramSwaraj Operator`,
      };
    case 'T6-14':
      return {
        dept: `TWAD Board (Tamil Nadu Water Supply & Drainage Board — ${blockName})`,
        gpRole: `${gpName} President & Village Water & Sanitation Committee (VWSC)`,
      };
    case 'T6-15':
      return {
        dept: `Swachh Bharat Mission (Grameen) District Cell & RDPR Sanitation Wing`,
        gpRole: `${gpName} VWSC & Thooimai Kaavalargal Supervisor`,
      };
    case 'T6-16':
      return {
        dept: `Animal Husbandry Dept. & AWBI Block Stray Animal Welfare Cell (${blockName})`,
        gpRole: `${gpName} Sanitation & Community Welfare Committee`,
      };
    case 'T6-17':
      return {
        dept: `Rural Development (MGNREGS Overseer) & SDAT Youth Wing (${blockName})`,
        gpRole: `${gpName} Youth & Sports Standing Committee`,
      };
    case 'T6-18':
      return {
        dept: `Directorate of Public Libraries (Kancheepuram District Central Library)`,
        gpRole: `${gpName} Secretary & Rural Knowledge Centre Caretaker`,
      };
    default:
      return {
        dept: `Rural Development & Panchayat Raj (${blockName})`,
        gpRole: `${gpName} Secretary`,
      };
  }
}

export const INITIAL_GIS_ASSETS: GisAsset[] = [
  {
    asset_id: 'AST-W3-TAP-01',
    name: 'Tail-End Drinking Water Standpost — Mariamman Koil St',
    asset_type: 'pipeline',
    ward_number: 3,
    lat: 12.9504,
    lng: 80.0472,
    source_layer: 'Gram Manchitra',
    pai_indicator_code: 'T6-14',
    status: 'DISRUPTED',
    institutional: false,
    metadata_note: 'Feeder: OHT-SOM-02 (60,000L), 48 tail-end households dependent (Har Ghar Jal T6-14).',
  },
  {
    asset_id: 'AST-W3-OHT-02',
    name: 'Somangalam Ward 3 Overhead Tank (OHT-SOM-02)',
    asset_type: 'pipeline',
    ward_number: 3,
    lat: 12.9491,
    lng: 80.0451,
    source_layer: 'TNGIS',
    pai_indicator_code: 'T6-14',
    status: 'OPERATIONAL',
    institutional: false,
    metadata_note: '60,000L RCC OHT, daily pump release 06:00–07:30 AM.',
  },
  {
    asset_id: 'AST-W5-RD-04',
    name: 'Somangalam–Pazhanthandalam Link Road & Culvert',
    asset_type: 'road',
    ward_number: 5,
    lat: 12.9438,
    lng: 80.0494,
    source_layer: 'Gram Manchitra',
    pai_indicator_code: 'T6-01',
    status: 'DEGRADED',
    institutional: false,
    metadata_note: '1.4 km bitumen link road crossing lake surplus drain; prone to monsoon pooling (T6-01 / T6-12).',
  },
  {
    asset_id: 'AST-W2-SCH-01',
    name: 'Panchayat Union Primary School (PUPS) Sanitation Block',
    asset_type: 'school',
    ward_number: 2,
    lat: 12.9519,
    lng: 80.0415,
    source_layer: 'TNGIS',
    pai_indicator_code: 'T6-08',
    status: 'DISRUPTED',
    institutional: true,
    metadata_note: '142 enrolled students; 3-cubicle girls sanitation unit requiring valve & flush repair (T6-08).',
  },
  {
    asset_id: 'AST-W4-ANG-01',
    name: 'Anganwadi Centre #2 (Rented Building)',
    asset_type: 'anganwadi',
    ward_number: 4,
    lat: 12.9462,
    lng: 80.0422,
    source_layer: 'Gram Manchitra',
    pai_indicator_code: 'T6-10',
    status: 'DEGRADED',
    institutional: true,
    metadata_note: 'Operating in rented premises without child toilet — flagged as PAI T6-10 denominator loophole.',
  },
  {
    asset_id: 'AST-W1-SL-14',
    name: 'LED Streetlight Pole #14 — Bus Stand Junction',
    asset_type: 'streetlight',
    ward_number: 1,
    lat: 12.9478,
    lng: 80.0448,
    source_layer: 'TNGIS',
    pai_indicator_code: 'T6-11',
    status: 'OPERATIONAL',
    institutional: false,
    metadata_note: '45W LED fixture under 14-day post-repair warranty (T6-11).',
  },
  {
    asset_id: 'AST-W6-HSC-01',
    name: 'Ayushman Bharat Health Sub-Centre (HSC Somangalam)',
    asset_type: 'health',
    ward_number: 6,
    lat: 12.9450,
    lng: 80.0398,
    source_layer: 'TNGIS',
    pai_indicator_code: 'T6-05',
    status: 'OPERATIONAL',
    institutional: true,
    metadata_note: 'Serves 4,900 rural residents with electricity, water & separate toilets (T6-05).',
  },
  {
    asset_id: 'AST-W7-BG-01',
    name: 'Village Burial Ground & Approach Shed',
    asset_type: 'burial_ground',
    ward_number: 7,
    lat: 12.9415,
    lng: 80.0466,
    source_layer: 'Gram Manchitra',
    pai_indicator_code: 'T6-04',
    status: 'DEGRADED',
    institutional: true,
    metadata_note: 'Burial ground water & approach path requiring SHG/Panchayat photo audit (T6-04).',
  },
  {
    asset_id: 'AST-W1-GPB-01',
    name: 'Somangalam Panchayat Bhawan & e-Sevai Maiyam',
    asset_type: 'panchayat_bhawan',
    ward_number: 1,
    lat: 12.9485,
    lng: 80.0442,
    source_layer: 'TNGIS',
    pai_indicator_code: 'T6-09',
    status: 'OPERATIONAL',
    institutional: true,
    metadata_note: 'GP Secretariat + BharatNet FTTH (T6-13) + e-Sevai CSC Desk (T6-06).',
  },
  {
    asset_id: 'AST-W8-LIB-01',
    name: 'Rural Public Library & Youth Playground',
    asset_type: 'library',
    ward_number: 8,
    lat: 12.9471,
    lng: 80.0485,
    source_layer: 'Gram Manchitra',
    pai_indicator_code: 'T6-18',
    status: 'OPERATIONAL',
    institutional: true,
    metadata_note: 'Branch Public Library (T6-18) adjacent to community playground (T6-17).',
  },
];
