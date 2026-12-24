import { PhoneCall, PhoneOff, Signal, UserCheck, Volume2, Mic } from 'lucide-react';
import type { DemoCredential } from '../../types/gramavani';
import { playDtmfTone } from '../../utils/audioEngine';

export type CallStage =
  | 'IDLE'
  | 'RINGING'
  | 'CALL_GREETING'
  | 'NEW_CONSENT'
  | 'NEW_OTP'
  | 'NEW_NAME'
  | 'NEW_WARD'
  | 'LANDLINE_PREREG_NAME'
  | 'LANDLINE_PREREG_CONFIRM_NAME'
  | 'LANDLINE_PREREG_AGE'
  | 'LANDLINE_PREREG_CONFIRM_AGE'
  | 'LANDLINE_PREREG_WARD'
  | 'LANDLINE_PREREG_CONFIRM_WARD'
  | 'EXISTING_PCN'
  | 'EXISTING_PIN'
  | 'PIN_LOCKED_RECOVERY'
  | 'UNLOCK_OTP_VERIFY'
  | 'AUTHENTICATED_MENU'
  | 'RECORD_COMPLAINT'
  | 'CONFIRM_COMPLAINT'
  | 'OUTBOUND_VERIFY'
  | 'NALSA_15100'
  | 'HUMAN_ESCALATED'
  | 'COMPLETE'
  | 'PENDING_VERIFICATION_PROMPT'
  | 'STATUS_READ_MENU'
  | 'WARD_ALERT_BROADCAST';

interface FeaturePhonePanelProps {
  callerPhone: string;
  onChangeCallerPhone: (phone: string) => void;
  demoCredentials: DemoCredential[];
  callStage: CallStage;
  callSeconds: number;
  language: 'ta-IN' | 'en-IN';
  onChangeLanguage: (lang: 'ta-IN' | 'en-IN') => void;
  networkMode: 'NORMAL_GSM' | 'POOR_RURAL_2G';
  onChangeNetworkMode: (mode: 'NORMAL_GSM' | 'POOR_RURAL_2G') => void;
  aiSpeaking: boolean;
  micListening: boolean;
  lcdLine1: string;
  lcdLine2: string;
  dtmfDisplayMasked: string;
  activePcn: string | null;
  onDialTollFree: () => void;
  onHangUp: () => void;
  onPressDtmfKey: (key: string) => void;
  onEscalateHuman: () => void;
  onMissedCallCallback: () => void;
}

const KEYPAD_ROWS: { key: string; sub: string }[][] = [
  [
    { key: '1', sub: 'YES/NEW' },
    { key: '2', sub: 'EXST/NO' },
    { key: '3', sub: 'DEF' },
  ],
  [
    { key: '4', sub: 'GHI' },
    { key: '5', sub: 'JKL' },
    { key: '6', sub: 'MNO' },
  ],
  [
    { key: '7', sub: 'PQRS' },
    { key: '8', sub: 'TUV' },
    { key: '9', sub: 'WXYZ' },
  ],
  [
    { key: '*', sub: 'CLR' },
    { key: '0', sub: 'HUMAN' },
    { key: '#', sub: 'SEND' },
  ],
];

function formatTimer(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function FeaturePhonePanel({
  callerPhone,
  onChangeCallerPhone,
  demoCredentials,
  callStage,
  callSeconds,
  language,
  onChangeLanguage,
  networkMode,
  onChangeNetworkMode,
  aiSpeaking,
  micListening,
  lcdLine1,
  lcdLine2,
  dtmfDisplayMasked,
  activePcn,
  onDialTollFree,
  onHangUp,
  onPressDtmfKey,
  onEscalateHuman,
  onMissedCallCallback,
}: FeaturePhonePanelProps) {
  const isCallActive = callStage !== 'IDLE';

  const handleKeyPress = (key: string) => {
    playDtmfTone(key);
    onPressDtmfKey(key);
  };

  const isLandlineCli = callerPhone.startsWith('044');

  return (
    <div className="gv-liquid-card rounded-xl p-4 flex flex-col justify-between space-y-3.5 h-full">
      {/* Caller Number & Channel Controls */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
              Unified Button-Phone & Landline
            </h3>
            {isCallActive && (
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border border-emerald-300/80 dark:border-emerald-500/50 shrink-0">
                <span className="gv-pulse-dot text-emerald-500" aria-hidden="true" />
                Live Call
              </span>
            )}
          </div>
          <div className="inline-flex items-center rounded-md border border-slate-300 dark:border-slate-700 overflow-hidden text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => onChangeLanguage('ta-IN')}
              className={`px-2 py-1 transition-all cursor-pointer ${
                language === 'ta-IN'
                  ? 'gv-pill-active'
                  : 'bg-white/75 dark:bg-slate-800/75 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              தமிழ்
            </button>
            <button
              type="button"
              onClick={() => onChangeLanguage('en-IN')}
              className={`px-2 py-1 transition-all cursor-pointer ${
                language === 'en-IN'
                  ? 'gv-pill-active'
                  : 'bg-white/75 dark:bg-slate-800/75 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              EN
            </button>
          </div>
        </div>

        {/* Phone Number Input / Preset Selector */}
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-slate-500 dark:text-slate-400">
            <label htmlFor="caller-phone-input" className="font-medium text-slate-700 dark:text-slate-200">
              Caller CLI / Mobile / Landline
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isCallActive}
                onClick={() => onChangeCallerPhone('0442478110')}
                title="Shared Panchayat Landline (dial with e-Sevai PCN + PIN)"
                className="text-emerald-700 dark:text-emerald-400 hover:underline font-medium disabled:opacity-40 cursor-pointer"
              >
                Panchayat Landline
              </button>
              <span className="text-slate-300 dark:text-slate-600">|</span>
              <button
                type="button"
                disabled={isCallActive}
                onClick={() => onChangeCallerPhone('9840911223')}
                className="text-blue-700 dark:text-sky-400 hover:underline font-medium disabled:opacity-40 cursor-pointer"
              >
                Fresh Unlisted
              </button>
            </div>
          </div>
          <div className="grid grid-cols-12 gap-1.5">
            <input
              id="caller-phone-input"
              type="tel"
              value={callerPhone}
              disabled={isCallActive}
              onChange={(e) => onChangeCallerPhone(e.target.value)}
              placeholder="10-digit mobile / landline"
              className="col-span-6 h-8 px-2.5 text-xs font-mono-tabular border border-slate-300 dark:border-slate-700 rounded-md bg-white/90 dark:bg-slate-900/85 text-slate-900 dark:text-slate-100 disabled:opacity-60"
            />
            <select
              aria-label="Pick seeded citizen phone"
              disabled={isCallActive}
              value={demoCredentials.some((c) => c.demo_phone === callerPhone) ? callerPhone : ''}
              onChange={(e) => {
                if (e.target.value) onChangeCallerPhone(e.target.value);
              }}
              className="col-span-6 h-8 px-2 text-[11px] border border-slate-300 dark:border-slate-700 rounded-md bg-white/80 dark:bg-slate-900/85 text-slate-700 dark:text-slate-200 disabled:opacity-50"
            >
              <option value="">Seeded Citizen CLI...</option>
              {demoCredentials.map((c) => (
                <option key={c.pcn} value={c.demo_phone}>
                  {c.full_name.split(' ')[0]} · W{c.ward_number} ({c.pcn.slice(-4)})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Network Mode Switch */}
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400 font-medium">
            <Signal className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400" />
            Channel:
          </span>
          <div className="inline-flex items-center rounded-md border border-slate-300 dark:border-slate-700 overflow-hidden font-medium">
            <button
              type="button"
              onClick={() => onChangeNetworkMode('NORMAL_GSM')}
              className={`px-2 py-1 transition-colors cursor-pointer ${
                networkMode === 'NORMAL_GSM'
                  ? 'bg-slate-900 dark:bg-sky-500 text-white dark:text-slate-950 font-semibold'
                  : 'bg-white/75 dark:bg-slate-800/75 text-slate-600 dark:text-slate-300'
              }`}
            >
              8 kHz GSM Voice
            </button>
            <button
              type="button"
              onClick={() => onChangeNetworkMode('POOR_RURAL_2G')}
              className={`px-2 py-1 transition-colors cursor-pointer ${
                networkMode === 'POOR_RURAL_2G'
                  ? 'bg-amber-700 dark:bg-amber-500 text-white dark:text-slate-950 font-semibold'
                  : 'bg-white/75 dark:bg-slate-800/75 text-slate-600 dark:text-slate-300'
              }`}
            >
              Poor Rural 2G (DTMF)
            </button>
          </div>
        </div>
      </div>

      {/* Physical Nokia-Style Feature Phone / Panchayat Landline Chassis */}
      <div className="gv-phone-chassis mx-auto w-full max-w-[278px] rounded-[28px] p-4 space-y-3">
        {/* Earpiece Speaker Grille Perforations & Signal Indicator */}
        <div className="flex items-center justify-between px-1.5 relative z-10">
          <span className="inline-flex items-center gap-1.5 text-[10px] font-bold tracking-widest uppercase text-slate-200">
            {isCallActive && (
              <span className="gv-pulse-dot text-emerald-400" aria-hidden="true" />
            )}
            {isLandlineCli ? 'PANCHAYAT PSTN' : 'OOR-KURAL 105'}
          </span>
          <div className="gv-speaker-grille" aria-hidden="true" />
          <span className="text-[10px] gv-tabular-num font-semibold text-slate-200">
            {isLandlineCli ? '044' : networkMode === 'POOR_RURAL_2G' ? '2G E' : 'GSM'}
          </span>
        </div>

        {/* Backlit Retro-Modern Monochrome LCD Screen with Glass Reflection Sheen */}
        <div className="gv-lcd-bezel relative z-10">
          <div
            className={`nokia-lcd gv-lcd-screen rounded-lg p-2.5 gv-tabular-num min-h-[124px] flex flex-col justify-between ${
              networkMode === 'POOR_RURAL_2G' || callStage === 'RINGING' ? 'gv-lcd-amber' : ''
            }`}
          >
            <div className="flex items-center justify-between text-[10px] border-b border-slate-900/20 pb-1 relative z-10">
              <span className="font-bold">
                {isCallActive ? '1800-425-6000' : 'READY · TOLL-FREE'}
              </span>
              <span className="gv-tabular-num font-bold">
                {isCallActive ? formatTimer(callSeconds) : '100%'}
              </span>
            </div>

            <div className="py-1.5 space-y-1 relative z-10">
              <div className="text-[11px] font-bold leading-snug line-clamp-2">{lcdLine1}</div>
              <div className="text-[10px] leading-snug opacity-85 line-clamp-2">{lcdLine2}</div>
              {dtmfDisplayMasked && (
                <div className="text-[11px] font-bold tracking-wider bg-slate-900/12 px-1.5 py-0.5 rounded gv-tabular-num">
                  INPUT: {dtmfDisplayMasked}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between text-[10px] pt-1 border-t border-slate-900/20 relative z-10">
              <span className="truncate max-w-[125px] gv-tabular-num">{activePcn || 'NO PCN LOCKED'}</span>
              <span className="inline-flex items-center gap-1 font-bold">
                {aiSpeaking ? (
                  <>
                    <Volume2 className="w-3 h-3" />
                    AI SPEAK
                  </>
                ) : micListening ? (
                  <>
                    <Mic className="w-3 h-3" />
                    LISTENING
                  </>
                ) : (
                  <span>0=HUMAN</span>
                )}
              </span>
            </div>
          </div>
        </div>

        {/* Tactile Call / Hangup Soft Keys */}
        <div className="grid grid-cols-2 gap-2 relative z-10">
          <button
            type="button"
            disabled={isCallActive}
            onClick={onDialTollFree}
            className="gv-softkey-emerald h-9 rounded-lg disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <PhoneCall className="w-3.5 h-3.5" />
            Dial 1800
          </button>
          <button
            type="button"
            disabled={!isCallActive}
            onClick={onHangUp}
            className="gv-softkey-crimson h-9 rounded-lg disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <PhoneOff className="w-3.5 h-3.5" />
            End Call
          </button>
        </div>

        {!callerPhone.startsWith('044') && (
          <button
            type="button"
            disabled={isCallActive}
            onClick={onMissedCallCallback}
            title="Missed Call (₹0 Callback)"
            className="gv-softkey-amber relative z-10 w-full h-8 rounded-lg disabled:opacity-40 text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
          >
            Missed Call (₹0 Callback)
          </button>
        )}

        {/* 3D Sculpted Beveled Web Audio DTMF 12-Key Pad */}
        <div className="grid grid-cols-3 gap-2 relative z-10 pt-0.5">
          {KEYPAD_ROWS.flat().map((btn) => (
            <button
              key={btn.key}
              type="button"
              onClick={() => handleKeyPress(btn.key)}
              className="gv-keypad-btn h-10 rounded-lg text-white flex flex-col items-center justify-center leading-none active:translate-y-0.5 active:scale-95 cursor-pointer"
            >
              <span className="text-sm font-bold gv-tabular-num">{btn.key}</span>
              <span className="text-[8px] text-slate-300/85 tracking-wider mt-0.5">{btn.sub}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Explicit Press-0 Human Escalation Action */}
      <button
        type="button"
        onClick={() => {
          playDtmfTone('0');
          onEscalateHuman();
        }}
        className="gv-glass-panel w-full py-2 px-3 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-blue-400 dark:hover:border-sky-400 rounded-lg inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer"
      >
        <UserCheck className="w-3.5 h-3.5 text-blue-700 dark:text-sky-400" />
        Press 0 · Escalate Immediately to Human Operator
      </button>
    </div>
  );
}
