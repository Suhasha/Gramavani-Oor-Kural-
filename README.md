# GramaVani (Oor-Kural) v2.1 — Civic Accountability Platform (PAI 2.0 LSDG Theme 6)

**GramaVani (Oor-Kural)** is an open-source, CPU-friendly, zero-literacy and zero-smartphone Voice-AI civic accountability platform aligned with India’s **Panchayat Advancement Index (PAI 2.0) — LSDG Theme 6 (Panchayat with Self-Sufficient Infrastructure)**.

Pre-seeded with realistic Tamil Nadu rural governance data for **Somangalam Gram Panchayat (LGD 221409), Kunnathur Block, Kancheepuram District**, alongside neighboring Kancheepuram/Chennai-belt Gram Panchayats for live GPS jurisdiction routing.

---

## Architecture Overview (Unified Single-Command Full-Stack Runtime)

GramaVani v2.1 runs as a single authoritative **Node.js + Express + SQLite + Vite** full-stack server on port `3000` (`server.ts`):

- **Modular Backend (`/server.ts` & `/server/*`)**
  - `server.ts`: Express API server with strict CORS (`APP_URL` + `localhost:3000`, never `*`), URL-encoded PSTN form parsing, HMAC-SHA256 signed Bearer RBAC enforcement, honest client-measured audio telemetry echo (`/api/audio/denoise`), state-machine idempotency guards, and embedded Vite middleware in development.
  - `server/db.ts`: Portable `node:sqlite` (`Database` / `DatabaseSync`) initialization, v2.1 schema auto-migration (nullable `snr_gain_db`), unique per-citizen PIN seeding (`scrypt` hashed), HMAC-SHA256 phone hashing with stable `PHONE_HASH_SALT`, and public DTO stripping (zero raw hashes/PII exposed).
  - `server/auth.ts`: Cryptographic `scrypt` + `timingSafeEqual` PIN verification with 3-attempt lockout (`423`), 5-minute TTL SMS OTP store, collision-free PCN generation (`PCN-TN-KPM-XXXX`), TRAI-compliant SMS builders (`1600-GRAMAVANI`), and **server-signed HMAC-SHA256 RBAC session tokens** (`POST /api/auth/role-session`, 2h TTL, `timingSafeEqual` verification, strictly rejecting missing/invalid/spoofed tokens with `401` and insufficient roles with `403`).
  - `server/telephonyWebhook.ts`: Live PSTN telephony webhook bridge supporting **Twilio Voice TwiML** (`POST /api/telephony/webhook/twilio` with `<Gather input="speech dtmf" language="ta-IN">`) and **Exotel Passthru** (`POST /api/telephony/webhook/exotel`), running incoming caller speech/DTMF through real NLP + 3-Layer Truth Triangulation and tagging resulting tickets as `REAL_PSTN_WEBHOOK`.
  - `server/nlp.ts`: Server-side `@google/genai` (`gemini-2.5-flash`) structured Tamil/English Voice-of-Customer extraction with a comprehensive 18-indicator deterministic offline fallback that preserves the caller's actual spoken words.
  - `server/triangulation.ts`: Haversine live-GPS nearest Gram Panchayat & Block Control resolver (`/api/location/resolve`) + honest 3-Layer Truth Triangulation engine distinguishing `VALIDATED_ROUTED` from anti-spam `HOLD_NEEDS_CORROBORATION`.
  - `server/paiData.ts`: Exact **18 Official PAI 2.0 LSDG Theme 6 Indicators** (`T6-01`–`T6-18`, 15 Mandatory & 3 Optional), full Central + Tamil Nadu O&M scheme catalog, line-department routing, *Gram Manchitra*/TNGIS assets, Sentinel-1 SAR monsoon flood polygons, and GP/Block coordinate directory.
- **Modular React Frontend (`/src/*`)**
  - `src/utils/api.ts`: Centralized API helper that requests server-signed Bearer tokens from `/api/auth/role-session`, caches them strictly in JavaScript memory (never `localStorage`/`sessionStorage`), attaches `Authorization: Bearer <token>` on every request, and auto-recovers once on `401`.
  - `src/hooks/useTelephonyCall.ts`: Speaking-first hands-free telephony state machine (ringback, CLI lookup, new-caller DPDP voice consent + SMS OTP + registration, existing-caller PCN + `scrypt` PIN auth, spoken grievance recording, mandatory read-back confirmation, outbound verification calls, NALSA 15100 handoff, and honest `snr_gain_db` reporting — sending `null` unless the interactive DSP filter demo was run).
  - `src/components/telephony/*`: `FeaturePhonePanel`, `LiveSmsInbox`, `LiveLocationRouter`, `VoiceDialoguePanel`, `LiveWebhookBridge` (collapsible Twilio/Exotel PSTN webhook drawer with copyable `curl` tests and live `REAL_PSTN_WEBHOOK` badge), and `ESevaiLandlineDesk`.
  - `src/components/ModuleBTriangulation.tsx`: Leaflet GIS map with live **Complaint → Nearest GP → Block Office** dashed routing polyline, Sentinel-1 SAR flood overlay, automatic offline vector ward fallback on tile errors, anti-spam `HOLD_NEEDS_CORROBORATION` banner, and client-side `<canvas>` JPEG photo compression (`< 200 KB`).
  - `src/components/ModuleCActionPortal.tsx` & `src/components/ModuleDScorecard.tsx`: Horizontal GP + Line-Department queue, RBAC role prompts, 18-indicator PAI 2.0 Live Uptime scorecard, TRAI Third Amendment (2026) broadcast console with live per-citizen DND opt-out toggles, and 4 direct `.pdf` downloads.
  - `src/utils/audioEngine.ts`: Real ITU-T Q.23 Web Audio DTMF tones, PSTN ringback, SMS chime, **Interactive 300–3400 Hz Telephony Band-Pass Filter Demo (Synthetic Signal)** with real Float32 PCM RMS & SNR gain (dB) calculation, speaking-first TTS turn-taking, and Tamil/English spoken digit/confirmation parsers.
  - `src/utils/pdfGenerator.ts`: Direct device `.pdf` generation via `jsPDF` for PCN Identity Cards, SabhaSaar Social Audit Dockets, RTI Form A (Section 6(1)), and Permanent Lok Adalat / NALSA 15100 packets.

---

## Key v2.1 Capabilities & Honest Engineering Guarantees

- **Dual-Mode Telephony (Offline-Safe Simulator + Live PSTN Webhook Bridge):**
  - *Mode 1 — Browser Feature-Phone Simulator + Live SMS Inbox:* Offline-safe Nokia-style button-phone/landline simulator directly beside a real-time `1600-GRAMAVANI` SMS inbox delivering OTPs, newly issued unique PCN+PIN receipts, ticket confirmations, verification notices, and TRAI broadcasts.
  - *Mode 2 — Live Twilio & Exotel PSTN Webhook Bridge:* Real telephony endpoints (`POST /api/telephony/webhook/twilio` returning XML-escaped TwiML `<Gather input="speech dtmf" language="ta-IN">` and `POST /api/telephony/webhook/exotel` for Exotel Passthru applets) that ingest live rural phone calls straight into SQLite (`channel: "REAL_PSTN_WEBHOOK"`) and surface them in the live dashboard, with copyable `curl` commands in the collapsible **Live PSTN Webhook Bridge** drawer.
- **Honest Audio DSP Labeling (Zero Fabricated Metrics):** The Web Audio filter widget is transparently labeled as an **Interactive 300–3400 Hz Telephony Band-Pass Filter Demo (Synthetic Signal)**. All RMS and SNR gain (dB) numbers are computed directly from the generated Float32 PCM buffers in real time; no hardcoded `12.4 dB` values or unsourced WER reduction percentages exist anywhere in client or server code, and tickets store `snr_gain_db: null` whenever the filter demo was not run.
- **Server-Signed HMAC-SHA256 RBAC Sessions:** Protected governance endpoints (`POST /api/kyc/register`, `POST /api/tickets/:id/mark-resolved`, `POST /api/tickets/:id/simulate-sla-breach`, `POST /api/broadcasts`) require an `Authorization: Bearer <token>` signed by `SESSION_HMAC_SECRET` via `POST /api/auth/role-session` and verified with `crypto.timingSafeEqual`. Spoofing raw headers returns `401 Unauthorized`, while insufficient roles return `403 Forbidden`. The TopBar 1-click Role Switcher transparently obtains and caches short-lived signed tokens in memory for smooth demos.
- **Zero Raw Aadhaar & Cryptographic Per-User Auth:** Every citizen receives a unique collision-free PCN and unique cryptographically random 4-digit PIN stored exclusively as a salted `scrypt` hash with `timingSafeEqual` verification, masked `****` logs/LCD, and 3-attempt lockout.
- **Official 18 PAI 2.0 Theme 6 Indicators & Scheme Matcher:** Maps Tamil/English complaints to exact official indicators (`T6-01`–`T6-18`) and matches Central + Tamil Nadu O&M grants (16th Finance Commission, JJM, AGAMT-II, MGSMT, MGNREGS, Samagra Shiksha, NHM, SBM-G ODF Plus).
- **Honest 3-Layer Truth Triangulation & Anti-Spam Hold:** Cross-checks GIS/SAR assets, independent household clusters (excluding the caller's own PCN), utility telemetry, and 48h geo-tagged SHG/BRP photo audits. Single uncorroborated claims are placed in `HOLD_NEEDS_CORROBORATION` and blocked from self-closure or PAI deductions until corroborated.
- **TRAI 2026 Compliance & Direct PDF Downloads:** TRAI Third Amendment (2026) A2P CLI/purpose/DND opt-out controls and one-click `.pdf` downloads for PCN cards, SabhaSaar dockets, RTI Form A, and Permanent Lok Adalat packets.

---

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Configure local environment variables
cp .env.example .env
# Edit .env and set:
#   GEMINI_API_KEY="your-gemini-api-key"              (optional — offline 18-indicator NLP works without it)
#   PHONE_HASH_SALT="your-stable-32-byte-secret-salt"
#   SESSION_HMAC_SECRET="your-stable-32-byte-session-hmac-secret"

# 3. Start the unified full-stack server (Express + SQLite + Vite)
npm run dev
```

Open **`http://localhost:3000`**.

For production builds:
```bash
npm run lint   # TypeScript type-check (tsc --noEmit)
npm run build  # Vite production bundle
npm start      # Runs server.ts
```

---

## 90-Second Stage Demo Walkthrough (4 Live Scenarios)

Use the **Live Scenarios** toolbar and the **Demo Credentials** drawer directly beneath the top header (click **Reset Demo** anytime to restore the clean SQLite seed state).

### Security Quick-Check (0:00–0:15): Unique `scrypt` PIN Auth, Wrong-PIN Lockout, 4-Digit OTP & Landline e-Sevai PCN Calling
1. Open **Demo Credentials (5 Unique PINs)** in the toolbar to view the 5 distinct per-citizen PINs (zero shared defaults).
2. Dial `1800-425-6000` with a seeded citizen to hear the ₹0 native Tamil neural voice (`ta-IN-ValluvarNeural` via `/api/audio/tts`) and test valid unique PIN verification — or intentionally enter a wrong PIN 3 times to trigger the `423` lockout.
3. Click **Fresh Unlisted** and dial `1800-425-6000` → press `1` (New User) to experience hands-free DPDP consent → live **4-digit OTP** in the **Live Citizen SMS Inbox** → spoken name → newly generated unique PCN + PIN SMS.
4. Click **Panchayat Landline** (`0442478110`) and dial `1800-425-6000` → press `2` (Existing PCN) → enter the last 4 digits of any freshly registered e-Sevai PCN (looked up live via `GET /api/auth/lookup-pcn/:suffix`) + 4-digit PIN with zero duplicate citizen creation.

### Case 1 (0:15–0:35): Dry Tail-End Tap Cluster (`T6-14` · Ward 3) → Outbound Speaking Verification → 14-Day Warranty
1. Click **`Case 1 · Dry Tap (T6-14)`** and click **Run Spoken Scenario**.
2. Toggle **8 kHz Telephony Denoising ON/OFF** and click **Play 8 kHz PCM Sample** to show measured Float32 RMS and SNR gain (dB) on the live canvas waveform.
3. Confirm the mandatory spoken read-back (**Press 1**), inspect the ticket receipt SMS, and jump to **Truth Triangulation** to view the live **Complaint → GP → Block** routing polyline and Ward 3 3-household crowd consensus.
4. Open **Action Portal**, switch Role to **GP Secretary**, click **Mark Resolved** → the phone simulator rings and speaks the Outbound Verification Call aloud. Press **1** to close with an active **14-Day Warranty**.

### Case 2 (0:35–0:55): Monsoon Road & Sentinel-1 SAR Flood (`T6-01` / `T6-12` · Ward 5)
1. Click **`Case 2 · Monsoon SAR (T6-01)`**, run the spoken scenario, and confirm read-back.
2. In **Truth Triangulation**, verify the **Sentinel-1 SAR Monsoon Flood Overlay** (`-18.4 dB`, `94.2 mm` 24h rain) intersecting `AST-W5-RD-04` and inspect automatic **MGSMT + MGNREGS** grant matching in **Action Portal**.

### Case 3 (0:55–1:15): Stalled School Girls' Toilet SLA Breach (`T6-08` · Ward 2) → Direct PDF Dockets & NALSA 15100
1. Click **`Case 3 · School SLA (T6-08)`** (selects stalled ticket `GV-2026-0289`).
2. Switch Role to **BDO / Official** and click **Simulate SLA Breach (+7 Days)**.
3. In **PAI 2.0 Scorecard**, inspect the `-6.0 pt` Live Uptime deduction, the **T6-10 Anganwadi denominator loophole**, and download real `.pdf` files for **SabhaSaar Audit Docket**, **Citizen-Consented RTI Form A**, and **Permanent Lok Adalat Packet**, plus click **One-Click Dial NALSA 15100** for the speaking legal-aid handoff.

### Case 4 (1:15–1:30): Uncorroborated / Rival Claim (`T6-18` · Ward 8) → Anti-Spam `HOLD_NEEDS_CORROBORATION`
1. Click **`Case 4 · Anti-Spam Hold (T6-18)`**, run the spoken scenario, and confirm read-back.
2. Observe that Layer 2 detects zero corroborating neighbor PCNs or utility anomalies (`layer2.passed = false`) and places the ticket in **`HOLD_NEEDS_CORROBORATION`** (officials are blocked from marking it resolved until either a 2nd independent PCN corroborates within 6 hours or a **48h geo-tagged SHG/BRP photo audit** is uploaded/verified in Truth Triangulation).
