import { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  KeyRound,
  Languages,
  Moon,
  RotateCcw,
  Shield,
  Sun,
  Copy,
  Check,
} from 'lucide-react';
import type {
  DemoCredential,
  DemoScenarioPreset,
  GramaVaniRole,
  ModuleTab,
} from '../types/gramavani';
import { useV3Language } from '../context/V3LanguageContext';
import { useV3Theme } from '../context/V3ThemeContext';
import { GramaVaniLogo } from './GramaVaniLogo';

interface TopBarProps {
  activeTab: ModuleTab;
  onSelectTab: (tab: ModuleTab) => void;
  activeRole: GramaVaniRole;
  onChangeRole: (role: GramaVaniRole) => void;
  demoCredentials: DemoCredential[];
  onResetDemo: () => void;
  resetting: boolean;
  onLaunchScenario: (scenarioId: DemoScenarioPreset['id']) => void;
  activeScenarioId: DemoScenarioPreset['id'] | null;
  pendingVerificationCount: number;
  panchayatSummary: string;
}

const NAV_ITEMS: { id: ModuleTab; labelEn: string; labelTa: string }[] = [
  { id: 'telephony', labelEn: 'Citizen Telephony', labelTa: 'குடிமக்கள் தொலைபேசி' },
  { id: 'triangulation', labelEn: 'Truth Triangulation', labelTa: 'உண்மை சரிபார்ப்பு' },
  { id: 'portal', labelEn: 'Action Portal', labelTa: 'செயல்பாட்டு தளம்' },
  { id: 'scorecard', labelEn: 'PAI 2.0 Scorecard', labelTa: 'PAI 2.0 மதிப்பெண்' },
];

export const ROLE_OPTIONS: {
  value: GramaVaniRole;
  label: string;
  labelTa: string;
  shortLabel: string;
}[] = [
  { value: 'CITIZEN', label: 'Citizen', labelTa: 'குடிமகன்', shortLabel: 'Citizen' },
  {
    value: 'ESEVAI_OPERATOR',
    label: 'e-Sevai Operator',
    labelTa: 'இ-சேவை இயக்குநர்',
    shortLabel: 'e-Sevai Op',
  },
  {
    value: 'GP_SECRETARY',
    label: 'GP Secretary',
    labelTa: 'ஊராட்சி செயலாளர்',
    shortLabel: 'GP Sec',
  },
  {
    value: 'BDO_OFFICIAL',
    label: 'BDO / Official',
    labelTa: 'வட்டார வளர்ச்சி அலுவலர்',
    shortLabel: 'BDO',
  },
];

export const DEMO_SCENARIOS: DemoScenarioPreset[] = [
  {
    id: 'case1',
    label: 'Case 1: Dry Tail-End Tap Cluster (Ward 3 · T6-14)',
    shortTitle: 'Case 1 · Dry Tap (T6-14)',
    citizenPcn: 'PCN-TN-KPM-0482',
    language: 'ta-IN',
    channel: 'ESEVAI_KIOSK',
    transcriptTa:
      'வணக்கம், வார்டு 3 மாரியம்மன் கோவில் தெரு கடைசி குழாயில மூணு நாளா தண்ணி வரல. வயசானவங்க ரொம்ப கஷ்டப்படுறோம்.',
    transcriptEn:
      'Vanakkam, in Ward 3 Mariamman Koil Street tail-end tap, water has not come for three days. Elderly residents are struggling.',
    wardNumber: 3,
    category: 'Declared Har Ghar Jal Certified — Tail-End Dry Tap (T6-14)',
    expectedWorkflow:
      'Unique PCN + scrypt PIN -> Spoken Read-Back -> Layer 2 Crowd Consensus (3 HH) -> 16th FC / JJM Match -> Outbound Verification -> 14-Day Warranty',
  },
  {
    id: 'case2',
    label: 'Case 2: Monsoon Road & SAR Flood (Ward 5 · T6-01/T6-12)',
    shortTitle: 'Case 2 · Monsoon SAR (T6-01)',
    citizenPcn: 'PCN-TN-KPM-0529',
    language: 'ta-IN',
    channel: 'LANDLINE_VOICE',
    transcriptTa:
      'வார்டு 5 பழந்தண்டலம் இணைப்பு ரோட்டுல மழை தண்ணி முழங்கால் அளவு நிக்குது, வடிகால் அடைஞ்சிருக்கு.',
    transcriptEn:
      'Ward 5 Pazhanthandalam link road has knee-deep monsoon waterlogging because the culvert drain is blocked.',
    wardNumber: 5,
    category: 'All-Weather Road & Culvert Drainage — Monsoon Waterlogging (T6-01 / T6-12)',
    expectedWorkflow:
      'Landline PCN -> Gram Manchitra GIS + Sentinel-1 SAR Flood Overlay -> MGSMT & MGNREGS Scheme Match',
  },
  {
    id: 'case3',
    label: 'Case 3: Stalled School Girls Toilet SLA Breach (Ward 2 · T6-08)',
    shortTitle: 'Case 3 · School SLA (T6-08)',
    citizenPcn: 'PCN-TN-KPM-0611',
    language: 'en-IN',
    channel: 'FEATURE_PHONE_VOICE',
    transcriptTa:
      'வார்டு 2 ஊராட்சி ஒன்றிய தொடக்கப் பள்ளி மாணவிகள் கழிப்பறை பழுது இன்னும் சரிசெய்யப்படவில்லை.',
    transcriptEn:
      'Ward 2 Panchayat Union Primary School girls toilet repair has been stalled for 5 days with no water.',
    wardNumber: 2,
    category: 'Primary Schools Own Building + WASH — Girls Toilet Broken (T6-08)',
    expectedWorkflow:
      'Stalled Ticket GV-2026-0289 -> Simulate +7 Day SLA Breach -> SabhaSaar PDF + Consented RTI Form A & NALSA 15100 Packet',
  },
  {
    id: 'case4',
    label: 'Case 4: Uncorroborated / Rival Claim (Ward 8 · T6-18)',
    shortTitle: 'Case 4 · Anti-Spam Hold (T6-18)',
    citizenPcn: 'PCN-TN-KPM-0529',
    language: 'en-IN',
    channel: 'FEATURE_PHONE_VOICE',
    transcriptTa: 'வார்டு 8 நூலகம் கூரை ஒழுகுது, புத்தகங்கள் நனையுது என்று தனி நபர் புகார்.',
    transcriptEn:
      'Ward 8 public library roof is leaking during rain and shelves are damaged. Request inspection.',
    wardNumber: 8,
    category: 'Functional Public Library — Single Uncorroborated Claim (T6-18)',
    expectedWorkflow:
      'Single Unverified Caller -> Layer 2 Anti-Spam HOLD_NEEDS_CORROBORATION -> Blocked from self-close until 2nd PCN or 48h SHG/BRP Photo Audit',
  },
];

export function TopBar({
  activeTab,
  onSelectTab,
  activeRole,
  onChangeRole,
  demoCredentials,
  onResetDemo,
  resetting,
  onLaunchScenario,
  activeScenarioId,
  pendingVerificationCount,
  panchayatSummary,
}: TopBarProps) {
  const { lang, setLang, t, rescanTranslations } = useV3Language();
  const { theme, setTheme } = useV3Theme();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleCopy = (key: string, text: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1500);
  };

  return (
    <div className="sticky top-0 z-30 gv-topbar-glass transition-colors">
      {/* Floating Frosted Glass Header */}
      <header className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => onSelectTab('telephony')}
          className="flex items-center gap-2.5 font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded transition-colors hover:text-emerald-700 dark:hover:text-emerald-300"
        >
          <GramaVaniLogo />
          <span>{t('GramaVani', 'கிராமவாணி')}</span>
        </button>

        <nav
          className="flex items-center gap-4 lg:gap-6 overflow-x-auto no-scrollbar"
          aria-label="Primary modules"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectTab(item.id);
                  window.requestAnimationFrame(() => rescanTranslations());
                }}
                className={`relative py-5 text-sm font-medium transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  isActive
                    ? 'text-blue-700 dark:text-cyan-300 font-semibold'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                {lang === 'ta' ? item.labelTa : item.labelEn}
                {item.id === 'telephony' && pendingVerificationCount > 0 && (
                  <span className="ml-1.5 inline-flex items-center gap-1.5 text-xs gv-tabular-num font-semibold text-amber-700 dark:text-amber-300">
                    <span className="gv-pulse-dot text-amber-500" aria-hidden="true" />
                    ({pendingVerificationCount})
                  </span>
                )}
                {isActive && (
                  <span
                    className="absolute inset-x-0 bottom-0 h-[3px] rounded-full bg-gradient-to-r from-emerald-500 via-blue-600 to-cyan-500 shadow-[0_0_12px_rgba(16,185,129,0.55)]"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          {/* App-Wide English | தமிழ் Language Toggle */}
          <div
            role="group"
            aria-label="App Language Toggle"
            data-no-translate="true"
            className="inline-flex items-center p-0.5 bg-slate-200/75 dark:bg-slate-800/80 border border-slate-300/80 dark:border-slate-700/80 rounded-lg h-9 shrink-0"
          >
            <Languages className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 ml-1.5 mr-1 hidden xl:block shrink-0" />
            <button
              type="button"
              onClick={() => setLang('en')}
              aria-pressed={lang === 'en'}
              className={`px-2 h-7 text-xs font-semibold rounded-md transition-all whitespace-nowrap cursor-pointer ${
                lang === 'en'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => setLang('ta')}
              aria-pressed={lang === 'ta'}
              className={`px-2 h-7 text-xs font-semibold rounded-md transition-all whitespace-nowrap cursor-pointer ${
                lang === 'ta'
                  ? 'gv-pill-active'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              தமிழ்
            </button>
          </div>

          {/* 1-Click Cinematic Theme Toggle: ☀️ Civic Glass | 🌙 Cinematic */}
          <div
            role="group"
            aria-label="Civic Glass or Cinematic Dark Theme Toggle"
            data-no-translate="true"
            className="inline-flex items-center p-0.5 bg-slate-200/75 dark:bg-slate-800/80 border border-slate-300/80 dark:border-slate-700/80 rounded-lg h-9 shrink-0"
          >
            <button
              type="button"
              onClick={() => setTheme('light-civic')}
              aria-pressed={theme === 'light-civic'}
              title="Vibrant Civic Glass (Light)"
              className={`inline-flex items-center gap-1 px-2 h-7 text-xs font-semibold rounded-md transition-all whitespace-nowrap cursor-pointer ${
                theme === 'light-civic'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Sun className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <span className="hidden md:inline">Civic Glass</span>
            </button>
            <button
              type="button"
              onClick={() => setTheme('dark-cinematic')}
              aria-pressed={theme === 'dark-cinematic'}
              title="Executive Command Center (Dark Cinematic)"
              className={`inline-flex items-center gap-1 px-2 h-7 text-xs font-semibold rounded-md transition-all whitespace-nowrap cursor-pointer ${
                theme === 'dark-cinematic'
                  ? 'bg-gradient-to-r from-slate-900 to-teal-950 text-cyan-300 ring-1 ring-cyan-400/40 shadow-[0_0_12px_rgba(6,182,212,0.3)]'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Moon className="w-3.5 h-3.5 text-cyan-500 dark:text-cyan-300 shrink-0" />
              <span className="hidden md:inline">Cinematic</span>
            </button>
          </div>

          {/* Active RBAC Role Selector (Backed by Server-Signed HMAC-SHA256 Bearer Session) */}
          <label
            title="Server-signed HMAC-SHA256 Bearer Session Token (/api/auth/role-session)"
            className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 bg-white/75 dark:bg-slate-800/80 border border-slate-300/80 dark:border-slate-700/80 rounded-lg px-2.5 h-9"
          >
            <Shield className="w-3.5 h-3.5 text-blue-700 dark:text-cyan-400 shrink-0" />
            <span className="hidden 2xl:inline font-medium text-slate-500 dark:text-slate-400">
              {t('Signed Role:', 'பொறுப்பு:')}
            </span>
            <select
              aria-label="Active RBAC Role"
              value={activeRole}
              onChange={(e) => onChangeRole(e.target.value as GramaVaniRole)}
              className="bg-transparent text-xs font-semibold text-slate-900 dark:text-slate-100 focus:outline-none cursor-pointer border-0"
            >
              {ROLE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {lang === 'ta' ? opt.labelTa : opt.label}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            onClick={onResetDemo}
            disabled={resetting}
            className="inline-flex items-center gap-1.5 px-3 h-9 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 disabled:opacity-50 rounded-lg transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer shadow-xs"
          >
            <RotateCcw className={`w-3.5 h-3.5 ${resetting ? 'animate-spin' : ''}`} />
            {resetting ? t('Resetting...', 'மீட்டமைக்கிறது...') : t('Reset Demo', 'மீட்டமை')}
          </button>
        </div>
      </header>

      {/* Luminous Gradient Accent Line */}
      <div className="gv-topbar-accent-line" aria-hidden="true" />

      {/* Workspace Toolbar: Panchayat Summary, Demo Credentials Toggle & 4 Live Scenarios */}
      <div className="gv-topbar-subbar">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
            <span className="font-semibold text-slate-900 dark:text-white">
              {t('Oor-Kural Civic Console', 'ஊர்-குரல் குடிமை கட்டுப்பாட்டு மையம்')}
            </span>
            <span aria-hidden="true">·</span>
            <span>{panchayatSummary}</span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => setDrawerOpen((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md border transition-all whitespace-nowrap cursor-pointer ${
                drawerOpen
                  ? 'bg-slate-900 dark:bg-cyan-500 text-white dark:text-slate-950 border-slate-900 dark:border-cyan-400'
                  : 'bg-white/80 dark:bg-slate-800/80 text-blue-700 dark:text-cyan-300 border-blue-200/80 dark:border-cyan-500/30 hover:border-blue-400 dark:hover:border-cyan-400'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              {t(
                `Demo Credentials (${demoCredentials.length} Unique PINs)`,
                `டெமோ சான்றுகள் (${demoCredentials.length} தனிப்பட்ட PIN)`
              )}
              {drawerOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 mr-0.5 whitespace-nowrap">
              {t('Live Scenarios:', 'நேரடி காட்சிகள்:')}
            </span>
            {DEMO_SCENARIOS.map((sc) => {
              const selected = activeScenarioId === sc.id;
              return (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => onLaunchScenario(sc.id)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md border transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer ${
                    selected
                      ? 'gv-pill-active border-transparent'
                      : 'bg-white/80 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 border-slate-300/80 dark:border-slate-700 hover:border-emerald-400 dark:hover:border-cyan-400/60 hover:-translate-y-0.5'
                  }`}
                >
                  {sc.shortTitle}
                </button>
              );
            })}
          </div>
        </div>

        {/* Collapsible Demo Credentials Helper Drawer */}
        {drawerOpen && (
          <div className="border-t border-slate-200/80 dark:border-slate-700/60 bg-white/85 dark:bg-slate-900/90 backdrop-blur-md gv-fade-slide-up">
            <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    Seeded Citizen Unique Credentials (Per-User Salted scrypt PINs — Zero Shared Defaults)
                  </span>
                  <span className="text-slate-500 dark:text-slate-400 ml-2">
                    Test valid unique PIN auth, wrong PIN rejection, or 3-attempt lockout live.
                  </span>
                </div>
                <span className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
                  Tip: Dial an unlisted 10-digit number (e.g. 9840911223) to test live Voice + OTP Registration
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                {demoCredentials.map((cred) => {
                  const pinCopied = copiedKey === cred.pcn;
                  return (
                    <div
                      key={cred.pcn}
                      className="gv-liquid-card gv-glass-card-hover rounded-lg p-2.5 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-semibold text-slate-900 dark:text-white truncate">
                          {cred.full_name}
                        </span>
                        <span className="gv-tabular-num text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                          W{cred.ward_number}
                        </span>
                      </div>
                      <div className="gv-tabular-num text-[11px] text-blue-700 dark:text-cyan-400 font-semibold">
                        {cred.pcn}
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300 gv-tabular-num">
                        <span>Tel: {cred.demo_phone}</span>
                        <button
                          type="button"
                          onClick={() => handleCopy(cred.pcn, cred.unique_pin)}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/90 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 hover:border-blue-500 text-slate-900 dark:text-white font-semibold cursor-pointer"
                          title="Copy unique 4-digit PIN"
                        >
                          PIN: {cred.unique_pin}
                          {pinCopied ? (
                            <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Copy className="w-3 h-3 text-slate-400" />
                          )}
                        </button>
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                        {cred.role_note}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
