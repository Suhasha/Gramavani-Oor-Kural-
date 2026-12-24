/**
 * GramaVani (Oor-Kural) v3.0P — Comprehensive Whole-App English <-> Tamil UI Dictionary
 * Used by V3LanguageContext for deep, non-destructive whole-app translation across all
 * modules, cards, headers, buttons, status pills, forms, tables, and protected panels.
 */

export const TAMIL_UNICODE_RE = /[\u0B80-\u0BFF]/;

/**
 * Exact-match English -> Tamil phrase dictionary covering the entire application:
 * TopBar, Citizen Telephony, Truth Triangulation, Action Portal, Workforce & Treasury,
 * SHG Audit & Welfare, BDO 42-GP Command, PAI 2.0 Scorecard, Comfortability Analytics,
 * and Grant-Unlock & Zero-Smartphone Inclusion Meter (v3.0C).
 */
export const V3_UI_TRANSLATIONS_TA: Record<string, string> = {
  // === Primary Navigation, Shell & Roles ===
  'GramaVani': 'கிராமவாணி',
  'Citizen Telephony': 'குடிமக்கள் தொலைபேசி',
  'Truth Triangulation': 'உண்மை முக்கோண சரிபார்ப்பு',
  'Action Portal': 'செயல்பாட்டு தளம்',
  'PAI 2.0 Scorecard': 'PAI 2.0 மதிப்பெண் அட்டை',
  'Oor-Kural Civic Console': 'ஊர்-குரல் குடிமை கட்டுப்பாட்டு மையம்',
  'Signed Role:': 'கையொப்பமிட்ட பொறுப்பு:',
  'Reset Demo': 'டெமோ மீட்டமை',
  'Resetting...': 'மீட்டமைக்கிறது...',
  'Live Scenarios:': 'நேரடி காட்சிகள்:',
  'Citizen': 'குடிமகன்',
  'e-Sevai Operator': 'இ-சேவை இயக்குநர்',
  'GP Secretary': 'ஊராட்சி செயலாளர்',
  'BDO / Official': 'வட்டார வளர்ச்சி அலுவலர்',
  'BDO Official': 'வட்டார வளர்ச்சி அலுவலர்',
  'Retry Connection': 'மீண்டும் இணைக்கவும்',
  'Loading Somangalam Gram Panchayat civic database...': 'சோமங்கலம் கிராம ஊராட்சி குடிமை தரவுத்தளம் ஏற்றப்படுகிறது...',
  'Seeded Citizen Unique Credentials (Per-User Salted scrypt PINs — Zero Shared Defaults)':
    'முன்பதிவு குடிமக்கள் தனிப்பட்ட சான்றுகள் (தனிநபர் பாதுகாப்பான scrypt PINகள்)',
  'Test valid unique PIN auth, wrong PIN rejection, or 3-attempt lockout live.':
    'சரியான தனிப்பட்ட PIN அங்கீகாரம், தவறான PIN நிராகரிப்பு அல்லது 3-முயற்சி பூட்டை நேரடியாக சோதிக்கவும்.',
  'Tip: Dial an unlisted 10-digit number (e.g. 9840911223) to test live Voice + OTP Registration':
    'குறிப்பு: நேரடி குரல் + OTP பதிவை சோதிக்க பட்டியலில் இல்லாத 10-இலக்க எண்ணை டயல் செய்யவும்',
  'Case 1 · Dry Tap (T6-14)': 'வழக்கு 1 · வறண்ட குழாய் (T6-14)',
  'Case 2 · Monsoon SAR (T6-01)': 'வழக்கு 2 · மழைநீர் SAR (T6-01)',
  'Case 3 · School SLA (T6-08)': 'வழக்கு 3 · பள்ளி SLA (T6-08)',
  'Case 4 · Anti-Spam Hold (T6-18)': 'வழக்கு 4 · போலி-தடுப்பு (T6-18)',

  // === Common Action Buttons ===
  'Submit': 'சமர்ப்பி',
  'Save': 'சேமி',
  'Reset': 'மீட்டமை',
  'Clear': 'அழி',
  'Close': 'மூடு',
  'Cancel': 'ரத்து செய்',
  'Download': 'பதிவிறக்கு',
  'Download PDF': 'PDF பதிவிறக்கு',
  'Download .pdf File': '.pdf கோப்பைப் பதிவிறக்கு',
  'Export': 'ஏற்றுமதி',
  'Export CSV': 'CSV ஏற்றுமதி',
  'Export JSON': 'JSON ஏற்றுமதி',
  'Search': 'தேடு',
  'Filter': 'வடிகட்டு',
  'Start Call': 'அழைப்பைத் தொடங்கு',
  'End Call': 'அழைப்பை முடி',
  'Hang Up': 'அழைப்பைத் துண்டி',
  'Dial': 'அழை',
  'Call': 'அழை',
  'Answer': 'பதிலளி',
  'Reject': 'நிராகரி',
  'Approve': 'ஒப்புதல் அளி',
  'Verify': 'சரிபார்',
  'Refresh': 'புதுப்பி',
  'Show All Stacked': 'அனைத்தையும் வரிசையாகக் காட்டு',
  'All Stacked': 'அனைத்தும் வரிசையாக',
  'Tabbed View': 'தாவல் பார்வை',
  'Copy': 'நகலெடு',
  'Copied': 'நகலெடுக்கப்பட்டது',
  'Print': 'அச்சிடு',
  'Preview': 'முன்னோட்டம்',
  'Preview Docket': 'ஆவண முன்னோட்டம்',
  'Hide Preview': 'முன்னோட்டத்தை மறை',
  'Preview Draft': 'வரைவு முன்னோட்டம்',
  'Hide Draft': 'வரைவை மறை',
  'Inspect Ticket': 'புகாரை ஆய்வு செய்',
  'View Details': 'விவரங்களைப் பார்',
  'Recalculate Live': 'நேரடியாக மறுகணக்கிடு',
  'Sync Copilot': 'ஒத்திசை',
  'Refresh Audits': 'தணிக்கைகளைப் புதுப்பி',
  'Refresh Agenda': 'நிகழ்ச்சி நிரலைப் புதுப்பி',
  'Mark Resolved': 'தீர்க்கப்பட்டதாக குறி',
  'Mark Restored': 'சரிசெய்யப்பட்டதாக குறி',
  'Confirm Fixed': 'சரியானது என உறுதி',
  'Dispute': 'மறுப்பு தெரிவி',
  'Dispatch 3-Peer Voice Audit': '3-நபர் குரல் தணிக்கை அனுப்பு',
  'Broadcast Ward Alert': 'வார்டு அறிவிப்பு வெளியிடு',
  'Open Action Portal': 'செயல்பாட்டு தளத்தைத் திற',
  'Switch to BDO Official': 'BDO அலுவலர் பொறுப்புக்கு மாறு',
  'Switch Role to BDO to Simulate SLA': 'SLA சோதிக்க BDO பொறுப்புக்கு மாறு',
  'Simulate SLA Breach (+7 Days)': 'SLA மீறலை உருவகப்படுத்து (+7 நாட்கள்)',
  'SLA Breach Applied (Tier 2 Active)': 'SLA மீறல் செயல்படுத்தப்பட்டது (நிலை 2)',
  'Record Citizen Opt-In & Draft RTI Form A': 'குடிமக்கள் ஒப்புதல் பதிவு & RTI படிவம் A வரைவு',
  'Download RTI Form A (.pdf)': 'RTI படிவம் A பதிவிறக்கு (.pdf)',
  'Download SabhaSaar Audit (.pdf)': 'சபாசார் தணிக்கை பதிவிறக்கு (.pdf)',
  'Citizen Opt-In: Generate Lok Adalat Packet': 'குடிமக்கள் ஒப்புதல்: லோக் அதாலத் தொகுப்பு உருவாக்கு',
  'Download Lok Adalat Packet (.pdf)': 'லோக் அதாலத் தொகுப்பு பதிவிறக்கு (.pdf)',
  'One-Click Dial NALSA 15100': 'ஒரே கிளிக்கில் NALSA 15100 அழை',
  'Download Gram Sabha Resolution Sheet (.pdf)': 'கிராம சபை தீர்மானத் தாள் பதிவிறக்கு (.pdf)',
  'Dispatch Tamil Voice IVR + Live SMS Broadcast': 'தமிழ் குரல் IVR + நேரடி SMS ஒலிபரப்பு அனுப்பு',
  'Dispatching Voice IVR & SMS...': 'குரல் IVR & SMS அனுப்பப்படுகிறது...',
  'Inspect 4-Tier Escalation & Download PDF Dockets': '4-நிலை மேல்முறையீடு ஆய்வு & PDF ஆவணங்கள் பதிவிறக்கு',
  '+1 Ward Co-Sign': '+1 வார்டு இணைக் கையொப்பம்',
  'Recording...': 'பதிவு செய்கிறது...',
  'Answer Outbound Verification Call': 'வெளிச்செல்லும் சரிபார்ப்பு அழைப்பிற்கு பதிலளி',
  'Answer Speaking Verification Call on Phone Simulator': 'தொலைபேசி உருவகத்தில் சரிபார்ப்பு அழைப்பிற்கு பதிலளி',
  'Download CAG Audit Shield PDF': 'CAG தணிக்கை பாதுகாப்பு PDF பதிவிறக்கு',
  'Print Bilingual Slip PDF': 'இருமொழி சீட்டு PDF அச்சிடு',
  'Download Slip PDF': 'சீட்டு PDF பதிவிறக்கு',
  'Download Gram Sabha Disclosure Agenda PDF': 'கிராம சபை வெளிப்படைத்தன்மை நிகழ்ச்சி நிரல் PDF',
  'Publish to e-GramSwaraj': 'இ-கிராம்சுவராஜில் வெளியிடு',
  'Mark Published': 'வெளியிடப்பட்டதாக குறி',
  'Co-Sign': 'இணைக் கையொப்பம்',
  'Co-Sign Demand': 'கோரிக்கையில் இணைக் கையொப்பமிடு',
  'Approve & Release': 'ஒப்புதல் & விடுவிப்பு',
  'Approve & Certify': 'ஒப்புதல் & சான்றளி',
  'Generate Voucher': 'பற்றுச்சீட்டு உருவாக்கு',
  'Download Voucher PDF': 'பற்றுச்சீட்டு PDF பதிவிறக்கு',
  'Log Check-In': 'வருகை பதிவு செய்',
  'Verify Beat': 'பணியை சரிபார்',
  'Flag Contradiction': 'முரண்பாடு குறி',
  'Confirm Safe': 'பாதுகாப்பாக உள்ளதை உறுதி செய்',
  'Resolve SOS': 'SOS தீர்வு குறி',
  'Dispatch SOS': 'SOS அனுப்பு',
  'Send Broadcast': 'ஒலிபரப்பு அனுப்பு',
  'Issue PCN': 'PCN வழங்கு',
  'Verify & Issue PCN': 'சரிபார்த்து PCN வழங்கு',
  'Reset PIN': 'PIN மீட்டமை',
  'Unlock Account': 'கணக்கைத் திற',
  'Upload Photo': 'புகைப்படம் பதிவேற்று',
  'Run Photo Audit': 'புகைப்பட தணிக்கை செய்',
  'Export Sync Pack': 'ஒத்திசைவு தொகுப்பு ஏற்றுமதி',

  // === Common Status Badges & Tags ===
  'Open': 'திறந்தது',
  'In Progress': 'செயல்பாட்டில் உள்ளது',
  'Resolved': 'தீர்க்கப்பட்டது',
  'Pending': 'நிலுவையில்',
  'Verified': 'சரிபார்க்கப்பட்டது',
  'Locked': 'பூட்டப்பட்டது',
  'Unlocked': 'திறக்கப்பட்டது',
  'Active': 'செயலில்',
  'Standby': 'காத்திருப்பு',
  'Triggered': 'செயல்படுத்தப்பட்டது',
  'Blocked': 'தடுக்கப்பட்டது',
  'Approved': 'ஒப்புதல் பெற்றது',
  'Rejected': 'நிராகரிக்கப்பட்டது',
  'Completed': 'நிறைவடைந்தது',
  'Overdue': 'காலதாமதம்',
  'Disputed': 'மறுக்கப்பட்டது',
  'Escalated': 'மேல்முறையீடு',
  'Opt-In Required': 'ஒப்புதல் தேவை',
  'Consent Recorded': 'ஒப்புதல் பதிவு செய்யப்பட்டது',
  'Referral Ready': 'பரிந்துரை தயார்',
  'Subscribed': 'சந்தா செயலில்',
  'DND Opt-Out ON': 'DND விலகல் இயக்கம்',
  'High Comfort': 'உயர் வசதி நிலை',
  'Moderate Comfort': 'மிதமான வசதி நிலை',
  'Needs Attention': 'கவனம் தேவை',
  'Grant Tier Unlocked': 'மானிய தகுதி திறந்தது',
  'Grant Tier Unlocked ✓': 'மானிய தகுதி திறந்தது ✓',
  'Below 75 Grant Tier': '75 மானிய எல்லைக்குக் கீழ்',
  'Unlocked — Front-Runner Tier': 'திறந்தது — முன்னணி தகுதி',
  'Partial Tranche 1 Unlocked': 'பகுதி தவணை 1 திறந்தது',
  'Locked — Below 75 Threshold': 'பூட்டப்பட்டது — 75 எல்லைக்குக் கீழ்',
  'Front-Runner': 'முன்னணி',
  'Performer': 'செயல்பாட்டாளர்',
  'Aspirant': 'முயற்சியாளர்',
  '0 (Aspirant)': '0 (முயற்சியாளர்)',
  '50 (Performer)': '50 (செயல்பாட்டாளர்)',
  '75 — Front-Runner / 20% 15th FC Performance Grant Unlock Tier':
    '75 — முன்னணி நிலை / 20% 15வது நிதிக்குழு செயல்திறன் மானிய எல்லை',
  'Published on e-GramSwaraj ✓': 'இ-கிராம்சுவராஜில் வெளியிடப்பட்டது ✓',
  'Queued for Gram Sabha': 'கிராம சபை வரிசையில் உள்ளது',
  'Validated & Routed': 'சரிபார்க்கப்பட்டு அனுப்பப்பட்டது',
  'Closed Verified': 'சரிபார்த்து மூடப்பட்டது',
  'Pending Citizen Verification': 'குடிமக்கள் சரிபார்ப்பு நிலுவை',
  'SLA Breached': 'காலக்கெடு மீறப்பட்டது',
  'Anti-Spam Hold / Reopened': 'போலி-தடுப்பு / மறுதிறப்பு',
  'Held Pending Corroboration': 'இணைச் சரிபார்ப்பு நிலுவை',
  'Temporarily OK (Provisional)': 'தற்காலிகமாக சரி (முதற்கட்ட)',
  'Provisional check-in logged': 'தற்காலிக வருகை பதிவு செய்யப்பட்டது',
  'Overdue / Unreported ⚠️': 'காலதாமதம் / பதிவில்லை ⚠️',
  'Citizen Contradicted 🚨': 'குடிமகன் முரண்பாடு 🚨',
  '180-Day Deposit Released ✓': '180-நாள் வைப்பு விடுவிக்கப்பட்டது ✓',
  '180-Day Retention Lock': '180-நாள் தக்கவைப்பு பூட்டு',
  'Duplicate Blocked': 'நகல் தடுக்கப்பட்டது',
  '100% Grounded': '100% ஆதாரபூர்வமானது',
  '100% e-GramSwaraj Grounded · 0 Hallucinations': '100% இ-கிராம்சுவராஜ் ஆதாரம் · 0 தவறான தகவல்',
  'Ready for 1-click PLF verdict': '1-கிளிக் PLF தீர்ப்புக்கு தயார்',
  'Unilateral payout halted': 'தன்னிச்சையான பணம் செலுத்தல் நிறுத்தப்பட்டது',
  'Tamper-evident hash issued': 'மாற்ற-எதிர்ப்பு ஹாஷ் வழங்கப்பட்டது',
  'WARRANTY BREACH (180-Day DLP) · ZERO NEW PAYMENT ALLOWED':
    'உத்தரவாத மீறல் (180-நாள் DLP) · புதிய பணம் அனுமதியில்லை',

  // === Module A: Citizen Telephony, Feature Phone, Voice, Location, SMS, SOS, Info Desk, e-Sevai ===
  '2G Feature Phone & Voice IVR': '2G பட்டன் போன் & குரல் IVR',
  'e-Sevai & Shared Landline': 'இ-சேவை & பகிரப்பட்ட தரைவழி',
  'e-Sevai Desk': 'இ-சேவை மேசை',
  'e-Sevai Maiyam': 'இ-சேவை மையம்',
  'e-Sevai Offline KYC': 'இ-சேவை நேரடி KYC',
  'e-Sevai & Shared Panchayat Landline Desk': 'இ-சேவை & பகிரப்பட்ட ஊராட்சி தரைவழி மேசை',
  'Panchayat Info Desk': 'ஊராட்சி தகவல் மையம்',
  'Press 5 · Info Desk': 'அழுத்தவும் 5 · தகவல் மையம்',
  'Emergency SOS Lifeline': 'அவசர SOS உதவிக்கரம்',
  'Live Citizen SMS Inbox': 'நேரடி குடிமக்கள் SMS இன்பாக்ஸ்',
  'No SMS received yet': 'இதுவரை SMS வரவில்லை',
  'Live PSTN Webhook Bridge (Twilio TwiML & Exotel India Add-On)':
    'நேரடி PSTN வெப்ஹுக் பாலம் (Twilio TwiML & Exotel இந்தியா)',
  'Twilio Voice Webhook (TwiML XML)': 'Twilio குரல் வெப்ஹுக் (TwiML XML)',
  'Exotel India Passthru / Voice Webhook': 'Exotel இந்தியா பாஸ்த்ரூ / குரல் வெப்ஹுக்',
  'Recent Verified Call & Voice Auth Audit Log': 'சமீபத்திய சரிபார்க்கப்பட்ட அழைப்பு & குரல் அங்கீகார பதிவேடு',
  'Call ID': 'அழைப்பு எண்',
  'PCN / CLI': 'PCN / எண்',
  'Channel & DTMF (Masked)': 'தடம் & DTMF (மறைக்கப்பட்டது)',
  'Summary': 'சுருக்கம்',
  'Duration': 'நேரம்',
  'Nearest GP Control': 'அருகிலுள்ள ஊராட்சி கட்டுப்பாடு',
  'Nearest Gram Panchayat Control': 'அருகிலுள்ள கிராம ஊராட்சி கட்டுப்பாடு',
  'Block Control Office (BDO)': 'வட்டார கட்டுப்பாட்டு அலுவலகம் (BDO)',
  'Active Jurisdiction:': 'செயலில் உள்ள அதிகார எல்லை:',
  'Active Scope:': 'செயலில் உள்ள வரம்பு:',
  '8 kHz GSM Voice': '8 kHz GSM குரல்',
  '2G Mobile': '2G மொபைல்',
  'Opening Menu:': 'தொடக்க மெனு:',
  'Landline Menu:': 'தரைவழி மெனு:',
  'Landline Channel:': 'தரைவழி தடம்:',
  'Post-PIN Voice/DTMF Menu:': 'PIN-க்குப் பிந்தைய குரல்/DTMF மெனு:',
  'Panchayat Landline PCN': 'ஊராட்சி தரைவழி PCN',
  'New PCN Issued Successfully': 'புதிய PCN வெற்றிகரமாக வழங்கப்பட்டது',
  'Account Unlocked & Fresh 4-Digit Voice PIN Issued': 'கணக்கு திறக்கப்பட்டு புதிய 4-இலக்க குரல் PIN வழங்கப்பட்டது',
  'One-Time Unique PIN': 'ஒருமுறை தனிப்பட்ட PIN',
  'DPDP Act 2023 Privacy Guarantee:': 'DPDP சட்டம் 2023 தனியுரிமை உத்தரவாதம்:',
  'TN Smart Family Card (Ration)': 'தமிழ்நாடு குடும்ப அட்டை (ரேஷன்)',
  'Electoral Voter ID (EPIC)': 'வாக்காளர் அடையாள அட்டை (EPIC)',
  'Full Name': 'முழுப் பெயர்',
  'Manual SOS Simulator': 'கைமுறை SOS உருவகப்படுத்துதல்',
  '8-Helpline Guard Armed · Ready on Call': '8-உதவி எண் பாதுகாப்பு தயார் · அழைப்பில் செயல்படும்',
  'Distress Signal / Transcript:': 'அவசர சமிக்ஞை / உரை:',
  'Recognized Danger Voice:': 'கண்டறியப்பட்ட ஆபத்து குரல்:',
  'Recognized Trigger Voice:': 'கண்டறியப்பட்ட தூண்டுதல் குரல்:',
  'Local Responder:': 'உள்ளூர் மீட்பு அலுவலர்:',
  'Responder:': 'மீட்பு அலுவலர்:',
  'Responder Name': 'மீட்பு அலுவலர் பெயர்',
  'Target Action By:': 'இலக்கு நடவடிக்கை நேரம்:',
  'No resolved SOS records logged yet.': 'தீர்க்கப்பட்ட SOS பதிவுகள் இன்னும் இல்லை.',
  '🛡️ SOS MISUSE GUARD — ROUTINE CIVIC GRIEVANCE DEFLECTED':
    '🛡️ SOS தவறான பயன்பாடு தடுப்பு — வழக்கமான புகார் திருப்பிவிடப்பட்டது',
  '108/100/181 Protected · Forwarded to Normal GramaVani Intake':
    '108/100/181 பாதுகாக்கப்பட்டது · வழக்கமான கிராமவாணி பதிவிற்கு மாற்றப்பட்டது',
  '1-Click Voice / Keypad Quick Queries (Somangalam GP · e-GramSwaraj Grounded)':
    '1-கிளிக் குரல் / விசைப்பலகை விரைவு கேள்விகள் (சோமங்கலம் ஊராட்சி · இ-கிராம்சுவராஜ் ஆதாரம்)',
  'More grounded lookups:': 'மேலும் ஆதாரபூர்வ தேடல்கள்:',
  '1-click Tamil/English phrases or type custom utterance':
    '1-கிளிக் தமிழ்/ஆங்கில வாக்கியங்கள் அல்லது உங்கள் குரல்/உரையை உள்ளிடவும்',
  '2G Feature Phones: Cell-Tower ID/LAC Triangulation · PSTN Landlines: Exchange Prefix + PCN Registry':
    '2G பட்டன் போன்கள்: டவர் ID/LAC இடநிர்ணயம் · தரைவழி: தொலைபேசி முன்னொட்டு + PCN பதிவேடு',
  'Seeded Citizen CLI...': 'முன்பதிவு குடிமகன் எண்...',
  '-- Custom / Manual 10-Digit Number --': '-- தனிப்பட்ட / கைமுறை 10-இலக்க எண் --',
  'NALSA Toll-Free Helpline 15100 Active:': 'NALSA கட்டணமில்லா உதவி எண் 15100 செயலில்:',
  'Sender CLI: 1600-GRAMAVANI (TRAI 2026)': 'அனுப்புநர் எண்: 1600-GRAMAVANI (TRAI 2026)',
  'RBAC Guard Active: Operator Role Required': 'RBAC பாதுகாப்பு செயலில்: இயக்குநர் பொறுப்பு தேவை',
  'AI disclosure active: Half-duplex mic pauses during AI speech and listens automatically 500ms after':
    'AI அறிவிப்பு செயலில்: AI பேசும்போது மைக் நிறுத்தப்பட்டு 500ms-க்குப் பிறகு தானாகக் கேட்கும்',

  // === Module B: Truth Triangulation ===
  '3-Layer Truth Triangulation': '3-அடுக்கு உண்மை முக்கோண சரிபார்ப்பு',
  'Layer 1: Spatial & GIS Asset Match': 'அடுக்கு 1: இடஞ்சார்ந்த GIS சொத்து பொருத்தம்',
  'Layer 2: Crowd Consensus & Utility Logs': 'அடுக்கு 2: மக்கள் ஒத்த கருத்து & துறை பதிவுகள்',
  'Layer 3: Institutional Photo Audit': 'அடுக்கு 3: நிறுவன புகைப்பட தணிக்கை',
  '01. Spatial & GIS Asset Verification': '01. இடஞ்சார்ந்த & GIS சொத்து சரிபார்ப்பு',
  '02. Utility Logs & Crowd Consensus': '02. துறை பதிவுகள் & மக்கள் ஒத்த கருத்து',
  '03. Institutional Photo & BRP Audit': '03. நிறுவன புகைப்படம் & BRP தணிக்கை',
  'Sentinel-1 SAR Flood Overlay': 'சென்டினல்-1 SAR வெள்ள அடுக்கு',
  'No field photo uploaded yet': 'களப் புகைப்படம் இன்னும் பதிவேற்றப்படவில்லை',
  'Anti-Spam Hold Active — Official Resolution Blocked': 'போலி-தடுப்பு செயலில் — அதிகாரப்பூர்வ மூடல் தடுக்கப்பட்டது',
  'Held Pending Corroboration (Anti-Spam Guard — Layer 2 Passed: False)':
    'இணைச் சரிபார்ப்பு நிலுவையில் (போலி-தடுப்பு — அடுக்கு 2 தேர்ச்சி: இல்லை)',

  // === Module C: Action Portal, Workforce, Treasury, SHG, Welfare, BDO Command ===
  'Tickets & Resolution': 'புகார்கள் & தீர்வு',
  'Workforce & Treasury': 'பணியாளர்கள் & கருவூலம்',
  'SHG Audit & Welfare': 'மகளிர் குழு தணிக்கை & நலத்திட்டம்',
  'BDO 42-GP Command': 'BDO 42-ஊராட்சி கட்டுப்பாடு',
  'Total Horizontal Tickets': 'மொத்த புகார் சீட்டுகள்',
  'Awaiting Citizen Call Verification': 'குடிமக்கள் அழைப்பு சரிபார்ப்பு நிலுவை',
  'Active 14-Day Warranties': 'செயலில் உள்ள 14-நாள் உத்தரவாதங்கள்',
  'SLA Breached / Escalated': 'காலக்கெடு மீறிய / மேல்முறையீடுகள்',
  'Officials cannot self-close': 'அலுவலர்கள் தாமாக மூட முடியாது',
  'Instant reopen if failure recurs': 'மீண்டும் பழுதானால் உடனடி மறுதிறப்பு',
  'Panchayat & Line-Department Action Queue': 'ஊராட்சி & துறை சார்ந்த நடவடிக்கை வரிசை',
  'All': 'அனைத்தும்',
  'Action Needed': 'நடவடிக்கை தேவை',
  'Pending Call': 'அழைப்பு நிலுவை',
  'Verified Closed': 'சரிபார்த்து மூடப்பட்டது',
  'All Categories': 'அனைத்து வகைகள்',
  'All Statuses': 'அனைத்து நிலைகள்',
  'All 42 GPs (Block Roll-Up)': 'அனைத்து 42 ஊராட்சிகள் (வட்டார தொகுப்பு)',
  'All 42 Block GPs': 'அனைத்து 42 வட்டார ஊராட்சிகள்',
  'Gram Panchayat Authority': 'கிராம ஊராட்சி அதிகாரி',
  'Line Department': 'துறை அலுவலகம்',
  'Line Department Co-Assignee': 'துறை இணைப் பொறுப்பாளர்',
  'Automated O&M Scheme & Grant Matcher': 'தானியங்கி பராமரிப்பு திட்டம் & மானிய இணைப்பி',
  'Oor-Sakshi Ward Audit': 'ஊர்-சாட்சி வார்டு தணிக்கை',
  'Oor-Arivippu: Ward Voice Broadcasts': 'ஊர்-அறிவிப்பு: வார்டு குரல் ஒலிபரப்பு',
  '180-Day Asset Warranty & Defect Liability Registry (DLP)': '180-நாள் சொத்து உத்தரவாதம் & பழுது பொறுப்பு பதிவேடு (DLP)',
  'Templates:': 'மாதிரிகள்:',
  'Ward': 'வார்டு',
  'Category': 'வகை',
  'Category & Mode': 'வகை & முறை',
  'Expected ETA': 'எதிர்பார்க்கப்படும் நேரம்',
  'Channel': 'தடம்',
  'Status': 'நிலை',
  'Actions': 'நடவடிக்கைகள்',
  'Actions & PCN Card': 'நடவடிக்கைகள் & PCN அட்டை',
  'Ticket ID': 'புகார் எண்',
  'Ticket Reference:': 'புகார் குறிப்பு:',
  'Citizen & PCN': 'குடிமகன் & PCN',
  'Citizen PCN:': 'குடிமகன் PCN:',
  'Panchayat': 'ஊராட்சி',
  'Rank': 'தரம்',
  'Role': 'பொறுப்பு',
  'Age': 'வயது',
  'Tier': 'நிலை',
  'Score': 'மதிப்பெண்',
  'Volume': 'அளவு',
  'Scope': 'வரம்பு',
  'Format': 'வடிவம்',
  'Records': 'பதிவுகள்',
  'Window': 'காலம்',
  'Works': 'பணிகள்',
  'Assets:': 'சொத்துக்கள்:',
  'Asset Code': 'சொத்து குறியீடு',
  'Asset / Repair Label': 'சொத்து / பழுதுபார்க்கும் விவரம்',
  'Ward & Asset Code': 'வார்டு & சொத்து குறியீடு',
  'Ward & Proposed Work': 'வார்டு & முன்மொழியப்பட்ட பணி',
  'Worker & Phone': 'பணியாளர் & தொலைபேசி',
  'Assigned Ward, Task & 1-Line Duty SMS': 'ஒதுக்கப்பட்ட வார்டு, பணி & 1-வரி பணி SMS',
  'Assigned to': 'ஒதுக்கப்பட்டது',
  'Technician Checks': 'தொழில்நுட்ப ஆய்வுகள்',
  'Smart Daily Workforce Roster, Provisional Check-Ins & Technician Inspection':
    'தினசரி பணியாளர் பட்டியல், வருகை & தொழில்நுட்ப ஆய்வு',
  'v3.0A Sidecar · Live SQLite Sync': 'v3.0A பக்க இணைப்பு · நேரடி SQLite ஒத்திசைவு',
  '15th FC Tied-Grant Voucher, M-Book Copilot & 180-Day Retention Lock':
    '15வது நிதிக்குழு மானிய பற்றுச்சீட்டு, எம்-புக் & 180-நாள் தக்கவைப்பு பூட்டு',
  '15th FC Tied-Grant Voucher, M-Book Copilot & 180-Day Retention Lock (v3.0B)':
    '15வது நிதிக்குழு மானிய பற்றுச்சீட்டு, எம்-புக் & 180-நாள் தக்கவைப்பு பூட்டு (v3.0B)',
  '1-Click 15th FC Voucher & M-Book Certification Copilot':
    '1-கிளிக் 15வது நிதிக்குழு பற்றுச்சீட்டு & எம்-புக் சான்றிதழ் துணைவர்',
  'v3.0B Treasury Sidecar · Live SQLite Sync': 'v3.0B கருவூல இணைப்பு · நேரடி SQLite ஒத்திசைவு',
  '15th FC Tied — Water (30%)': '15வது நிதிக்குழு பிணைப்பு — குடிநீர் (30%)',
  '15th FC Tied — Sanitation (30%)': '15வது நிதிக்குழு பிணைப்பு — சுகாதாரம் (30%)',
  '15th FC Untied (40%)': '15வது நிதிக்குழு பிணைப்பற்றது (40%)',
  'Voucher & M-Book Ref': 'பற்றுச்சீட்டு & எம்-புக் எண்',
  'Gross / Retention / Net': 'மொத்தம் / தக்கவைப்பு / நிகரம்',
  '180-Day DLP Status': '180-நாள் DLP நிலை',
  'Statutory Vouchers Generated': 'உருவாக்கப்பட்ட சட்டப்பூர்வ பற்றுச்சீட்டுகள்',
  'Active 180-Day Warranty Locks': 'செயலில் உள்ள 180-நாள் உத்தரவாத பூட்டுகள்',
  'Contractor Retention Held': 'ஒப்பந்ததாரர் தக்கவைப்பு தொகை',
  'Retention Held': 'தக்கவைப்பு தொகை',
  'Duplicate Payouts Blocked': 'தடுக்கப்பட்ட நகல் கொடுப்பனவுகள்',
  '5%–10% deposit locked across 180-day DLP': '180-நாள் DLP முழுவதும் 5%–10% வைப்பு பூட்டப்பட்டது',
  'Auto-Fill from Ticket:': 'புகாரிலிருந்து தானியங்கி நிரப்பு:',
  'Win-Win Panchayat Copilot: Leadership-Credited Broadcasts & Welfare Saturation (v3.0C)':
    'ஊராட்சி துணைவர்: தலைமை அறிவிப்புகள் & நலத்திட்ட நிறைவு (v3.0C)',
  'Leadership-Credited Oor-Arivippu Broadcasts': 'தலைமைப் பெயருடன் ஊர்-அறிவிப்பு ஒலிபரப்பு',
  'Complaint-to-Benefit Welfare Saturation': 'புகாரிலிருந்து நலத்திட்ட பயன் இணைப்பு',
  'Auto-matches callers to unavailed Tamil Nadu & Central DBT schemes':
    'அழைப்பாளர்களை பெறாத தமிழ்நாடு & மத்திய DBT திட்டங்களுடன் தானாக இணைக்கிறது',
  'Mahalir Thittam (PLF) Certified SHG Social Audit & CAG Audit Shield (v3.0C)':
    'மகளிர் திட்டம் (PLF) சான்றளிக்கப்பட்ட சமூக தணிக்கை & CAG பாதுகாப்பு (v3.0C)',
  'Doorstep Welfare Eligibility Slip Queue (Complaint-to-Benefit Saturation)':
    'வீட்டு வாசல் நலத்திட்ட தகுதிச் சீட்டு வரிசை',
  'SHG Federation Group': 'மகளிர் சுயஉதவிக் குழு கூட்டமைப்பு',
  'Matched Scheme (Tamil + English)': 'பொருந்திய திட்டம் (தமிழ் + ஆங்கிலம்)',
  'Required Documents': 'தேவையான ஆவணங்கள்',
  'e-Sevai & Doorstep Actions': 'இ-சேவை & வீட்டு வாசல் நடவடிக்கைகள்',
  'CAG Shielded Closures ✓': 'CAG பாதுகாப்பு பெற்ற தீர்வுகள் ✓',
  'CAG Audit-Shielded Closures ✓': 'CAG தணிக்கை-பாதுகாப்பு மூடல்கள் ✓',
  'Contested Closures Blocked 🚨': 'மறுக்கப்பட்ட மூடல்கள் தடுக்கப்பட்டன 🚨',
  'Awaiting SHG Voice Check': 'மகளிர் குழு சரிபார்ப்பு நிலுவை',
  'Audit Shield Rate (%)': 'தணிக்கை பாதுகாப்பு விகிதம் (%)',
  'Routine Calls Deflected': 'தவிர்க்கப்பட்ட வழக்கமான அழைப்புகள்',
  'Doorstep Welfare Slips Delivered': 'வீட்டு வாசலில் வழங்கப்பட்ட நலத்திட்ட சீட்டுகள்',
  'Leadership-credited Oor-Arivippu broadcasts': 'தலைமைப் பெயருடன் ஊர்-அறிவிப்பு ஒலிபரப்புகள்',
  'BDO Block Oversight Command · All 42 Gram Panchayats (Kundrathur Block)':
    'BDO வட்டார கண்காணிப்பு கட்டளை · அனைத்து 42 கிராம ஊராட்சிகள் (குன்றத்தூர் வட்டாரம்)',
  'BDO Official Exclusive View': 'BDO அலுவலர் சிறப்பு பார்வை',
  'BDO · SabhaSaar · RTI · NALSA': 'BDO · சபாசார் · RTI · NALSA',
  '42-GP Contractor Defect Scoreboard & 180-Day Retention Shield (v3.0B)':
    '42-ஊராட்சி ஒப்பந்ததாரர் குறைபாடு மதிப்பெண் & 180-நாள் தக்கவைப்பு பாதுகாப்பு (v3.0B)',
  'Auto-scored from 180-day DLP breaches & forfeitures':
    '180-நாள் DLP மீறல்கள் & பறிமுதல்களிலிருந்து தானாக மதிப்பிடப்பட்டது',
  'Contractor': 'ஒப்பந்ததாரர்',
  'Contractor & Reg Code': 'ஒப்பந்ததாரர் & பதிவு எண்',
  'Specialty': 'சிறப்புத் துறை',
  'Defect Score': 'குறைபாடு மதிப்பெண்',
  'Standing': 'நிலைப்பாடு',
  '30-Day Seasonal Preventive Planner & 1-Click Multi-Portal Sync Pack (v3.0D)':
    '30-நாள் பருவகால தடுப்பு திட்டமிடல் & 1-கிளிக் பல-தள ஒத்திசைவு (v3.0D)',
  '30-Day Seasonal Preventive Planner': '30-நாள் பருவகால தடுப்பு திட்டமிடல்',
  '1-Click Multi-Portal Sync Pack (e-GramSwaraj · JJMIS · CM 1100)':
    '1-கிளிக் பல-தள ஒத்திசைவு (இ-கிராம்சுவராஜ் · JJMIS · CM 1100)',
  '30-Day Est. Outlay': '30-நாள் மதிப்பீட்டு செலவு',
  'Est. Cost (₹)': 'மதிப்பீட்டு செலவு (₹)',
  'Recommended': 'பரிந்துரைக்கப்பட்டது',
  'Recommended Scheme': 'பரிந்துரைக்கப்பட்ட திட்டம்',
  'Target Portal': 'இலக்கு தளம்',
  'Batch ID': 'தொகுப்பு எண்',
  'Exported (IST)': 'ஏற்றுமதி நேரம் (IST)',
  'Approved Orders': 'ஒப்புதல் பெற்ற ஆணைகள்',
  'Complaint Type': 'புகார் வகை',
  'Complaint Type Classification (Click to Filter)': 'புகார் வகைப்பாடு (வடிகட்ட கிளிக் செய்க)',
  'Drinking Water': 'குடிநீர்',
  'Roads & Drainage': 'சாலைகள் & வடிகால்',
  'Power / Streetlights': 'மின்சாரம் / தெருவிளக்குகள்',
  'Sanitation': 'சுகாதாரம்',
  'Breaches': 'மீறல்கள்',
  'Annual Sovereign TNSDC Operating Cost (42 GPs)': 'ஆண்டு இறையாண்மை TNSDC இயக்கச் செலவு (42 ஊராட்சிகள்)',
  'Active GPDP Draft:': 'செயலில் உள்ள GPDP வரைவு:',
  'Financial Year:': 'நிதியாண்டு:',
  'Analyzed Complaints:': 'பகுப்பாய்வு செய்யப்பட்ட புகார்கள்:',
  'Generating scheme-mapped GPDP draft...': 'திட்ட-இணைக்கப்பட்ட GPDP வரைவு உருவாக்கப்படுகிறது...',
  'Historical Risk Trigger:': 'முந்தைய இடர் தூண்டுதல்:',
  'Announcement (English)': 'அறிவிப்பு (ஆங்கிலம்)',

  // === Module D: PAI 2.0 Scorecard, Grant-Unlock Meter (v3.0C) & Zero-Smartphone Inclusion ===
  'PAI 2.0 Performance Grant-Unlock Meter & Zero-Smartphone Inclusion Index (v3.0C)':
    'PAI 2.0 செயல்திறன் மானிய-திறப்பு அளவி & ஸ்மார்ட்போன் இல்லா உள்ளடக்க குறியீடு (v3.0C)',
  'Zero-Smartphone Inclusion Index': 'ஸ்மார்ட்போன் இல்லா உள்ளடக்க குறியீடு',
  'Grant Unlock Progress': 'மானிய திறப்பு முன்னேற்றம்',
  'Unlocked Grant Amount': 'திறக்கப்பட்ட மானியத் தொகை',
  'Eligible Grant Cap': 'தகுதியான மானிய உச்சவரம்பு',
  'Tranche Status': 'தவணை நிலை',
  'Unlock Milestones': 'மானிய திறப்பு மைல்கற்கள்',
  'Panchayat Rank': 'ஊராட்சி தரம்',
  'PAI Block Rank': 'PAI வட்டார தரம்',
  'Inclusion Rank': 'உள்ளடக்க தரம்',
  '2G Missed Calls': '2G மிஸ்டு அழைப்புகள்',
  'Button-Phone IVR': 'பட்டன் போன் IVR',
  'Shared Landline': 'பகிரப்பட்ட தரைவழி தொலைபேசி',
  'Smartphone / Web': 'ஸ்மார்ட்போன் / இணையம்',
  '2G Missed Call + Button IVR + Shared Landline Equity':
    '2G மிஸ்டு கால் + பட்டன் IVR + பகிரப்பட்ட தரைவழி சமத்துவம்',
  'Last-Mile Rural Equity Proof': 'கடைசி-மைல் கிராமப்புற சமத்துவ சான்று',
  '(No App · No 4G Needed)': '(செயலி இல்லை · 4G தேவையில்லை)',
  'Front-Runner Grant Protection Checklist': 'முன்னணி மானிய பாதுகாப்பு சரிபார்ப்புப் பட்டியல்',
  'Fastest Actions for GP Secretary to Unlock Grant': 'மானியம் திறக்க ஊராட்சி செயலாளருக்கான விரைவு நடவடிக்கைகள்',
  'On-Paper PAI 2.0 Portal Score': 'காகிதத்தில் PAI 2.0 மதிப்பெண்',
  'Citizen-Verified Live Uptime': 'குடிமக்கள் சரிபார்த்த நேரடி செயல்பாடு',
  'Paper-to-Ground Truth Gap': 'காகிதத்திற்கும் கள உண்மைக்கும் இடைவெளி',
  'SabhaSaar & Statutory Escalations': 'சபாசார் & சட்டப்பூர்வ மேல்முறையீடுகள்',
  '18-Indicator PAI 2.0 Theme 6 Scorecard': '18-குறியீட்டு PAI 2.0 கருப்பொருள் 6 மதிப்பெண்',
  '4-Tier SLA Escalation & PDF Dockets': '4-நிலை காலக்கெடு மேல்முறையீடு & PDF ஆவணங்கள்',
  'TRAI 2026 Broadcast Console & DND': 'TRAI 2026 ஒலிபரப்பு & DND கட்டுப்பாடு',
  'Gram Sabha Auto-Agenda': 'கிராம சபை தானியங்கி நிகழ்ச்சி நிரல்',
  'Filter: Highlight Denominator Gaps': 'வடிகட்டி: இடைவெளிகளை மட்டும் காட்டு',
  'Showing Denominator & Uptime Gaps Only': 'இடைவெளி உள்ள குறியீடுகள் மட்டும்',
  'Code / Ref': 'குறியீடு / எண்',
  'Theme 6 Indicator': 'கருப்பொருள் 6 குறியீடு',
  'On-Paper': 'காகிதத்தில்',
  'Live Uptime': 'நேரடி நிலை',
  'Paper vs. Live Bar': 'காகிதம் vs நேரடி ஒப்பீடு',
  'Denominator & Ground Truth Audit Note': 'கள உண்மை தணிக்கை குறிப்பு',
  'Water & Sanitation Comfort': 'குடிநீர் & சுகாதார வசதி',
  'Mobility & Street Comfort': 'சாலை & தெருவிளக்கு வசதி',
  'Civic SLA & Safety Comfort': 'சேவை காலக்கெடு & பாதுகாப்பு வசதி',
  'Governance & Welfare Comfort': 'ஆளுமை & நலத்திட்ட வசதி',
  'Composite Comfortability Index': 'ஒருங்கிணைந்த ஊராட்சி வசதி குறியீடு',
  'Citizen-Triggered Gram Sabha Public Disclosure Demands (Press 5 Transparency Loop · v3.0F)':
    'குடிமக்கள் தூண்டிய கிராம சபை வெளிப்படைத்தன்மை கோரிக்கைகள் (அழுத்தவும் 5 · v3.0F)',
  'Total Press-5 Voice Queries Answered': 'பதிலளிக்கப்பட்ட அழுத்தவும்-5 குரல் கேள்விகள்',
  'Zero-Hallucination Refusals Protected': 'தவறான தகவல் தடுப்பு பாதுகாப்பு',
  'Open Gram Sabha Disclosure Demands': 'நிலுவை கிராம சபை வெளிப்படைத்தன்மை கோரிக்கைகள்',
  'Records Newly Published': 'புதிதாக வெளியிடப்பட்ட பதிவுகள்',
  'Demand Code': 'கோரிக்கை எண்',
  'Co-Signs': 'கையொப்பங்கள்',
  'Tier 1 · Block Development Officer (BDO) Alert': 'நிலை 1 · வட்டார வளர்ச்சி அலுவலர் (BDO) எச்சரிக்கை',
  'Tier 2 · PAI Deduction & SabhaSaar Gram Sabha Audit': 'நிலை 2 · PAI கழிப்பு & சபாசார் கிராம சபை தணிக்கை',
  'Tier 3 · Citizen-Consented Auto-Drafted RTI Form A': 'நிலை 3 · குடிமக்கள் ஒப்புதலுடன் RTI படிவம் A வரைவு',
  'Tier 4 · Permanent Lok Adalat & NALSA Free Legal Aid (15100)':
    'நிலை 4 · நிரந்தர லோக் அதாலத் & NALSA இலவச சட்ட உதவி (15100)',
  'SabhaSaar — Gram Sabha Social Audit Agenda Docket': 'சபாசார் — கிராம சபை சமூக தணிக்கை நிகழ்ச்சி நிரல் ஆவணம்',
  'SabhaSaar Gram Sabha Social Audit Agenda': 'சபாசார் கிராம சபை சமூக தணிக்கை நிகழ்ச்சி நிரல்',
  'Tamil Nadu Statutory Gram Sabha Social Audit Agenda': 'தமிழ்நாடு சட்டப்பூர்வ கிராம சபை சமூக தணிக்கை நிகழ்ச்சி நிரல்',
  'Official PAI 2.0 Indicator:': 'அதிகாரப்பூர்வ PAI 2.0 குறியீடு:',
  'SLA Breach Status:': 'SLA மீறல் நிலை:',
  'Accountable Departments:': 'பொறுப்புத் துறைகள்:',
  'Matched Eligible Grant:': 'பொருந்திய தகுதி மானியம்:',
  'TRAI 2026 Verified CLI Series': 'TRAI 2026 சரிபார்க்கப்பட்ட CLI எண் வரிசை',
  'Declared A2P Purpose Tag': 'அறிவிக்கப்பட்ட A2P நோக்கக் குறிச்சொல்',
  'Compliance Standard': 'இணக்கத் தரம்',
  'DND Opt-Out Excluded Households': 'DND விலகிய குடும்பங்கள்',
  'TRAI Third Amendment (2026) · DPDP Opt-Out': 'TRAI மூன்றாவது திருத்தம் (2026) · DPDP விலகல்',
  'Proactive Tamil Voice IVR & SMS Broadcast Console': 'முன்கூட்டிய தமிழ் குரல் IVR & SMS ஒலிபரப்பு மையம்',
  'Speaks Tamil outbound broadcast aloud AND delivers a TRAI-verified SMS to the Live Inbox':
    'தமிழ் வெளிச்செல்லும் ஒலிபரப்பை குரலாக ஒலித்து, TRAI-சரிபார்க்கப்பட்ட SMS-ஐ நேரடி இன்பாக்ஸில் வழங்குகிறது',
  'Daily Water Release Timing': 'தினசரி குடிநீர் திறப்பு நேரம்',
  'Water Quality Test Status': 'குடிநீர் தரப் பரிசோதனை நிலை',
  'Scheme Document Checklist': 'திட்ட ஆவண சரிபார்ப்புப் பட்டியல்',
  'Pre-Monsoon Disaster Shelter': 'மழைக்கால பேரிடர் பாதுகாப்பு முகாம்',
  'Tamil Outbound Voice Script:': 'தமிழ் வெளிச்செல்லும் குரல் உரை:',
  'English Reference:': 'ஆங்கிலக் குறிப்பு:',
  'Citizen DND / Broadcast Opt-Out Preferences': 'குடிமக்கள் DND / ஒலிபரப்பு விலகல் விருப்பங்கள்',
  'Toggle DND opt-out to immediately exclude a citizen from non-emergency broadcasts':
    'அவசரமற்ற ஒலிபரப்புகளிலிருந்து குடிமகனை உடனடியாக விலக்க DND-ஐ மாற்றவும்',
  'Excluded from non-emergency A2P civic broadcasts': 'அவசரமற்ற A2P குடிமை ஒலிபரப்புகளிலிருந்து விலக்கப்பட்டது',
  'Subscribed to GP water & scheme voice alerts': 'ஊராட்சி குடிநீர் & திட்ட குரல் எச்சரிக்கைகளில் சந்தா உள்ளது',
  'Dispatched Broadcast History (TRAI 2026 Audit Trail)': 'அனுப்பப்பட்ட ஒலிபரப்பு வரலாறு (TRAI 2026 தணிக்கை)',
  'No Escalated Items in Current Gram Sabha Agenda': 'தற்போதைய கிராம சபை நிகழ்ச்சி நிரலில் மேல்முறையீடுகள் இல்லை',
  'Loading Statutory Gram Sabha Agenda...': 'சட்டப்பூர்வ கிராம சபை நிகழ்ச்சி நிரல் ஏற்றப்படுகிறது...',
  'One or more Theme 6 tickets have breached statutory SLA and deducted Live Uptime points.':
    'ஒன்று அல்லது அதற்கு மேற்பட்ட கருப்பொருள் 6 புகார்கள் சட்டப்பூர்வ காலக்கெடுவை மீறி நேரடி புள்ளிகளைக் குறைத்துள்ளன.',
  'Simulate SLA Breach (+7 Days) above to generate the SabhaSaar Social Audit PDF.':
    'சபாசார் சமூக தணிக்கை PDF உருவாக்க மேலே உள்ள SLA மீறலை (+7 நாட்கள்) உருவகப்படுத்தவும்.',

  // === Common Placeholders, Tooltips & Aria Labels ===
  'Search all 42 Kundrathur Block GPs...': 'குன்றத்தூர் வட்டாரம் அனைத்து 42 ஊராட்சிகளைத் தேடு...',
  'Search all 42 Kundrathur Block Gram Panchayats': 'குன்றத்தூர் வட்டாரம் அனைத்து 42 கிராம ஊராட்சிகளைத் தேடு',
  '10-digit mobile / landline': '10-இலக்க மொபைல் / தரைவழி எண்',
  'Describe certified repair / installation work...': 'சான்றளிக்கப்பட்ட பழுதுபார்ப்பு / நிறுவல் பணியை விவரிக்கவும்...',
  'Select ticket for SLA escalation': 'SLA மேல்முறையீட்டிற்கு புகாரைத் தேர்ந்தெடு',
  'Select ticket to triangulate': 'முக்கோண சரிபார்ப்பிற்கு புகாரைத் தேர்ந்தெடு',
  'Select rural cell tower preset': 'கிராமப்புற செல் டவர் முன்னமைப்பைத் தேர்ந்தெடு',
  'Pick seeded citizen phone': 'முன்பதிவு குடிமகன் தொலைபேசியைத் தேர்ந்தெடு',
  'Active RBAC Role': 'செயலில் உள்ள RBAC பொறுப்பு',
  'App Language Toggle': 'செயலி மொழி மாற்றி',
  'Primary modules': 'முதன்மைப் பிரிவுகள்',
  'Clear inbox preview': 'இன்பாக்ஸ் முன்னோட்டத்தை அழி',
  'Copy unique 4-digit PIN': 'தனிப்பட்ட 4-இலக்க PIN-ஐ நகலெடு',
  'Refresh workforce roster': 'பணியாளர் பட்டியலைப் புதுப்பி',
  'Open / Active tickets': 'திறந்த / செயல்பாட்டில் உள்ள புகார்கள்',
  'SLA Breached tickets': 'காலக்கெடு மீறிய புகார்கள்',
  'Missed Call (₹0 Callback)': 'மிஸ்டு கால் (₹0 திரும்ப அழைப்பு)',
  'Shared Panchayat Landline (dial with e-Sevai PCN + PIN)': 'பகிரப்பட்ட ஊராட்சி தரைவழி (இ-சேவை PCN + PIN உடன் அழை)',
  'Speech Recognition Language': 'பேச்சு அங்கீகார மொழி',
  'Voice Recognition Language': 'குரல் அங்கீகார மொழி',
  'Info Desk Speech Language': 'தகவல் மைய பேச்சு மொழி',
  'SOS Speech Language': 'SOS பேச்சு மொழி',
  'Last 4 digits of Masked Aadhaar': 'மறைக்கப்பட்ட ஆதார் கடைசி 4 இலக்கங்கள்',
  'Dual-Dispatch Emergency SOS Lifeline': 'இரட்டை-அனுப்புதல் அவசர SOS உதவிக்கரம்',
  'Grounded Voice Panchayat Info and Budget Desk': 'ஆதாரபூர்வ குரல் ஊராட்சி தகவல் & வரவு-செலவு மையம்',
  'BDO Kundrathur Block 42-Panchayat Oversight Command': 'BDO குன்றத்தூர் வட்டாரம் 42-ஊராட்சி கண்காணிப்பு கட்டளை',
  'Kundrathur Block 42 Gram Panchayats': 'குன்றத்தூர் வட்டாரம் 42 கிராம ஊராட்சிகள்',
  'Citizen-Triggered Gram Sabha Public Disclosure Demands': 'குடிமக்கள் தூண்டிய கிராம சபை வெளிப்படைத்தன்மை கோரிக்கைகள்',
};

/**
 * Dynamic regex pattern replacements for compound UI strings with numbers, dates,
 * wards, or panchayat names that don't match an exact dictionary key.
 */
const PATTERN_RULES_TA: Array<{ re: RegExp; replace: (...args: string[]) => string }> = [
  {
    re: /^Elapsed:\s*(\d+)\s*days?\s*\(SLA Limit:\s*(\d+)d\)$/i,
    replace: (_m, d, lim) => `கடந்த நாட்கள்: ${d} நாட்கள் (SLA வரம்பு: ${lim}நாள்)`,
  },
  {
    re: /^(\d+)\s+days?\s+elapsed\s*\(Limit:\s*(\d+)d\)$/i,
    replace: (_m, d, lim) => `${d} நாட்கள் கடந்தன (வரம்பு: ${lim}நாள்)`,
  },
  {
    re: /^(\d+)\s+recent calls?$/i,
    replace: (_m, n) => `${n} சமீபத்திய அழைப்புகள்`,
  },
  {
    re: /^(\d+)\s+broadcasts?$/i,
    replace: (_m, n) => `${n} ஒலிபரப்புகள்`,
  },
  {
    re: /^(\d+)\s+HH reached$/i,
    replace: (_m, n) => `${n} குடும்பங்கள் சென்றடைந்தன`,
  },
  {
    re: /^(\d+)\s+DND excluded$/i,
    replace: (_m, n) => `${n} DND விலக்கப்பட்டது`,
  },
  {
    re: /^(\d+)\s+Opted Out$/i,
    replace: (_m, n) => `${n} விலகியவர்கள்`,
  },
  {
    re: /^(\d+)\s+registered household\(s\) excluded$/i,
    replace: (_m, n) => `${n} பதிவுசெய்த குடும்பம்(கள்) விலக்கப்பட்டது`,
  },
  {
    re: /^(\d+)\s+Citizens Co-Signed \(Upvotes\)$/i,
    replace: (_m, n) => `${n} குடிமக்கள் இணைக் கையொப்பம்`,
  },
  {
    re: /^(\d+)\s+contested closure\(s\) blocked$/i,
    replace: (_m, n) => `${n} மறுக்கப்பட்ட மூடல்(கள்) தடுக்கப்பட்டன`,
  },
  {
    re: /^Out of\s+(\d+)\s+matched citizens$/i,
    replace: (_m, n) => `${n} பொருந்திய குடிமக்களில்`,
  },
  {
    re: /^Ward\s+(\d+)$/i,
    replace: (_m, w) => `வார்டு ${w}`,
  },
  {
    re: /^Status:\s*(.+)$/i,
    replace: (_m, st) => `நிலை: ${translatePhraseSegment(st.trim())}`,
  },
  {
    re: /^Assigned:\s*(.+)$/i,
    replace: (_m, rest) => `ஒதுக்கீடு: ${rest}`,
  },
  {
    re: /^Kancheepuram District\s*·\s*(Kunnathur|Kundrathur)\s*Block\s*·\s*(.+)$/i,
    replace: (_m, _b, gp) => `காஞ்சிபுரம் மாவட்டம் · குன்றத்தூர் வட்டாரம் · ${gp.replace(/Somangalam/i, 'சோமங்கலம்').replace(/\bGP\b/i, 'ஊராட்சி')}`,
  },
  {
    re: /^Active\s*\(-([\d.]+)\s*pts\)$/i,
    replace: (_m, pts) => `செயலில் (-${pts} புள்ளிகள்)`,
  },
  {
    re: /^·\s*(\d+)\s+open verified ticket\(s\)$/i,
    replace: (_m, n) => `· ${n} திறந்த சரிபார்க்கப்பட்ட புகார்(கள்)`,
  },
  {
    re: /^·\s*-([\d.]+)\s+SLA penalty$/i,
    replace: (_m, pts) => `· -${pts} SLA அபராதம்`,
  },
  {
    re: /^Demo Credentials\s*\((\d+)\s*Unique PINs\)$/i,
    replace: (_m, n) => `டெமோ சான்றுகள் (${n} தனிப்பட்ட PINகள்)`,
  },
  {
    re: /^ETA:\s*(.+)$/i,
    replace: (_m, eta) => `எதிர்பார்க்கும் நேரம்: ${eta}`,
  },
  {
    re: /^Next Statutory Meeting Date:\s*(.+)$/i,
    replace: (_m, d) => `அடுத்த சட்டப்பூர்வ கூட்டத் தேதி: ${d}`,
  },
  {
    re: /^(.+)\s+—\s+Statutory Gram Sabha Auto-Agenda$/i,
    replace: (_m, gp) => `${gp.replace(/Somangalam/i, 'சோமங்கலம்')} — சட்டப்பூர்வ கிராம சபை தானியங்கி நிகழ்ச்சி நிரல்`,
  },
  {
    re: /^GRANT TIER UNLOCKED ✓ \(Est\. ₹([\d.]+)\s*Lakh\)$/i,
    replace: (_m, amt) => `மானிய தகுதி திறந்தது ✓ (மதிப்பீடு ₹${amt} லட்சம்)`,
  },
  {
    re: /^\+([\d.]+)\s+Points?\s+Needed to Unlock ₹([\d.]+)\s*Lakh Grant$/i,
    replace: (_m, pts, amt) => `₹${amt} லட்சம் மானியம் திறக்க +${pts} புள்ளிகள் தேவை`,
  },
  {
    re: /^(\d+)\s*\/\s*42\s+GPs?\s+Unlocked$/i,
    replace: (_m, n) => `${n} / 42 ஊராட்சிகள் திறந்தன`,
  },
];

/**
 * Targeted sub-phrase replacements for common English UI fragments inside mixed labels
 * (e.g., "Somangalam · Composite PAI 2.0 Live Readiness Score").
 */
const SUBPHRASE_PAIRS_TA: ReadonlyArray<readonly [string, string]> = [
  ['Composite PAI 2.0 Live Readiness Score', 'ஒருங்கிணைந்த PAI 2.0 நேரடி தயார்நிலை மதிப்பெண்'],
  ['Zero-Smartphone Inclusion Index', 'ஸ்மார்ட்போன் இல்லா உள்ளடக்க குறியீடு'],
  ['Performance Grant-Unlock Meter', 'செயல்திறன் மானிய-திறப்பு அளவி'],
  ['Gram Panchayat', 'கிராம ஊராட்சி'],
  ['Kancheepuram District', 'காஞ்சிபுரம் மாவட்டம்'],
  ['Kundrathur Block', 'குன்றத்தூர் வட்டாரம்'],
  ['Kunnathur Block', 'குன்றத்தூர் வட்டாரம்'],
  ['All 42 Panchayats', 'அனைத்து 42 ஊராட்சிகள்'],
  ['All 42 GPs', 'அனைத்து 42 ஊராட்சிகள்'],
  ['Block Overview', 'வட்டார பார்வை'],
  ['Block Mean', 'வட்டார சராசரி'],
  ['Open Tickets', 'திறந்த புகார்கள்'],
  ['Verified Closed', 'சரிபார்த்து மூடப்பட்டது'],
  ['Pending Verification', 'சரிபார்ப்பு நிலுவை'],
  ['In Progress', 'செயல்பாட்டில் உள்ளது'],
  ['Needs Attention', 'கவனம் தேவை'],
  ['Moderate Comfort', 'மிதமான வசதி'],
  ['High Comfort', 'உயர் வசதி'],
  ['Download PDF', 'PDF பதிவிறக்கு'],
  ['Front-Runner Tier', 'முன்னணி தகுதி'],
  ['Retention Lock', 'தக்கவைப்பு பூட்டு'],
  ['Social Audit', 'சமூக தணிக்கை'],
  ['Gram Sabha', 'கிராம சபை'],
  ['Welfare Slip', 'நலத்திட்ட சீட்டு'],
  ['Denominator Gap', 'கணக்கீட்டு இடைவெளி'],
  ['Anganwadi Denominator Loophole', 'அங்கன்வாடி கணக்கீட்டு இடைவெளி'],
];

/**
 * Returns true if the string must NEVER be translated:
 * pure numbers, currency-only, phone numbers, ticket IDs, PCNs, LGD/asset codes,
 * or strings that already contain Tamil Unicode (\u0B80-\u0BFF).
 */
export function isProtectedUiString(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length < 2) return true;
  // Already contains Tamil Unicode
  if (TAMIL_UNICODE_RE.test(trimmed)) return true;
  // Pure numbers, symbols, percentages, currency, dates, slashes, colons
  if (/^[\d.,₹$€%+\-/:()·•|#—–✓✗⚠🚨🛡️\s]+$/.test(trimmed)) return true;
  // Phone numbers & emergency helpline numbers (044..., 108, 181, 100, 112, 1600..., 1800..., 15100, 10-digit)
  if (/^(?:\+?91[\s-]?)?(?:044[\s-]?\d+|\d{3,5}|\d{10})$/.test(trimmed)) return true;
  // Ticket IDs, PCNs, LGD codes, asset/demand/voucher codes, hashes
  if (
    /^(?:GV|PCN|T6|GS|SHG|SLIP|SOS|OHT|TN|LGD|VCH|MBK|BLK|SMS|CALL|SOMA|CON|RTI|SABHA)[-_A-Z0-9.:/]*$/i.test(
      trimmed
    )
  ) {
    return true;
  }
  // Must contain at least two Latin letters to be an English UI label
  if (!/[A-Za-z]{2,}/.test(trimmed)) return true;
  return false;
}

function translatePhraseSegment(segment: string): string {
  const exact = V3_UI_TRANSLATIONS_TA[segment];
  if (exact) return exact;

  for (const rule of PATTERN_RULES_TA) {
    if (rule.re.test(segment)) {
      return segment.replace(rule.re, rule.replace);
    }
  }
  return segment;
}

/**
 * Translates an English UI string to Tamil using:
 * 1) Strict exclusion check (returns null if protected or already Tamil)
 * 2) Exact dictionary lookup
 * 3) Dynamic regex pattern match
 * 4) Safe sub-phrase replacement (only when an exact known UI phrase matches)
 * Returns null if no confident translation exists (so unknown user/DB text is untouched).
 */
export function translateUiTextToTamil(raw: string): string | null {
  if (isProtectedUiString(raw)) return null;
  const trimmed = raw.trim();

  // 1. Exact lookup
  const exact = V3_UI_TRANSLATIONS_TA[trimmed];
  if (exact) return exact;

  // 2. Normalized whitespace lookup
  const normalized = trimmed.replace(/\s+/g, ' ');
  const exactNorm = V3_UI_TRANSLATIONS_TA[normalized];
  if (exactNorm) return exactNorm;

  // 3. Pattern rules
  for (const rule of PATTERN_RULES_TA) {
    if (rule.re.test(normalized)) {
      return normalized.replace(rule.re, rule.replace);
    }
  }

  // 4. Delimited multi-part labels (e.g. "A · B" or "A — B") where segments are known phrases
  if (normalized.includes(' · ')) {
    const parts = normalized.split(' · ');
    let changed = false;
    const mapped = parts.map((p) => {
      const partTrim = p.trim();
      if (isProtectedUiString(partTrim)) return p;
      const tr = translatePhraseSegment(partTrim);
      if (tr !== partTrim) {
        changed = true;
        return tr;
      }
      return p;
    });
    if (changed) return mapped.join(' · ');
  }

  // 5. Known sub-phrase substitution for compound headings/cards
  let replaced = normalized;
  let subChanged = false;
  for (const [en, ta] of SUBPHRASE_PAIRS_TA) {
    if (replaced.includes(en)) {
      replaced = replaced.split(en).join(ta);
      subChanged = true;
    }
  }
  if (subChanged) return replaced;

  return null;
}
