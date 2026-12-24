import { useEffect, useState } from 'react';
import {
  AlertOctagon,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Languages,
  Mic,
  MicOff,
  Phone,
  PhoneCall,
  Radio,
  Send,
  ShieldCheck,
  Siren,
  Smartphone,
  Volume2,
  VolumeX,
  XCircle,
  Zap,
} from 'lucide-react';
import {
  SOS_CONFIRM_PROMPT_EN,
  SOS_CONFIRM_PROMPT_TA,
  SOS_DETAILS_PROMPT_EN,
  SOS_DETAILS_PROMPT_TA,
  type CallerChannelType,
  type DispatchableSosType,
  type EmergencyCategory,
  type MisuseDeflectionNotice,
  type SosTriggerMode,
  type V3CallSosBridgeHandle,
} from '../../hooks/useV3CallSosBridge';
import {
  OFFICIAL_8_CATEGORIES,
  OFFICIAL_SOS_CATALOG,
  classifyEmergencyUtterance,
  formatDurationMmSs,
  formatIstClock,
  getCallerChannelType,
} from '../../utils/v3TamilVoiceNlu';

interface TriggeredSosAlert {
  id: string;
  sos_code: string;
  sos_type: DispatchableSosType | 'MEDICAL_FIRE_108_101';
  trigger_mode: SosTriggerMode;
  caller_phone: string;
  caller_name: string;
  caller_channel?: CallerChannelType;
  panchayat_code: string;
  panchayat_name: string;
  ward_number: number;
  cell_tower_id: string;
  geo_coords_label: string;
  bridged_helpline: string;
  shg_responder_name: string;
  shg_responder_group: string;
  shg_responder_phone: string;
  silent_mode: number;
  bypass_latency_ms: number;
  voice_transcript: string | null;
  status: string;
  triggered_at_ist?: string | null;
  confirmed_at_ist?: string | null;
  target_action_sla_mins?: number;
  target_action_deadline_ist?: string | null;
  created_at: string;
}

interface TriggerSosResponse {
  ok: boolean;
  error?: string;
  alert?: TriggeredSosAlert;
  silent_audio_suppressed?: boolean;
  spoken_message_ta?: string;
  spoken_message_en?: string;
}

interface EmergencySosLifelineBarProps {
  liveBridge?: V3CallSosBridgeHandle;
  language?: 'ta-IN' | 'en-IN';
  onChangeLanguage?: (lang: 'ta-IN' | 'en-IN') => void;
}

const VOICE_PHRASE_CHIPS: { label: string; phrase: string; isMisuseTest?: boolean }[] = [
  { label: '108 Medical (தமிழ்)', phrase: 'அவசரம்! வார்டு 4-ல மாரடைப்பு நெஞ்சு வலி, ஆம்புலன்ஸ் வேணும்' },
  { label: '101 Fire / LPG (தமிழ்)', phrase: 'தீ பிடிச்சிருச்சு! வார்டு 3 வீட்டுல கேஸ் சிலிண்டர் லீக் ஆகுது' },
  { label: '1912 Live Wire (தமிழ்)', phrase: 'வார்டு 2 பள்ளிக்கூடம் பக்கத்துல கரண்ட் கம்பி அறுந்து விழுந்துருச்சு' },
  { label: '1098 Childline (தமிழ்)', phrase: 'வார்டு 5-ல குழந்தை காணவில்லை, உடனே உதவி வேணும்' },
  { label: '181 Women Safety (தமிழ்)', phrase: 'அவசரம்! பெண்கள் பாதுகாப்பு உதவி — வீட்டு வன்முறை நடக்குது' },
  { label: '14567 Elder Line (தமிழ்)', phrase: 'வார்டு 1-ல பாட்டி விழுந்துட்டாங்க, முதியோர் உதவி வேணும்' },
  { label: '100 Police (தமிழ்)', phrase: 'திருடன் வீட்டுக்குள்ள புகுந்துட்டான், கத்தி வச்சிருக்கான், போலீஸ் அனுப்புங்க' },
  { label: '1077 Flood / Collapse (EN)', phrase: 'Ward 6 severe flood water entered house and wall collapsed' },
  { label: '🛡️ Misuse Guard Test', phrase: 'அவசரம்! வார்டு 4-ல தண்ணி வரல, குப்பை அள்ளல', isMisuseTest: true },
];

function parseCallerInput(
  raw: string,
  ward: number
): {
  caller_name: string;
  caller_phone: string;
} {
  const clean = raw.trim();
  if (!clean) {
    return {
      caller_name: `2G Feature-Phone Caller (Ward ${ward})`,
      caller_phone: '98401-XXXXX',
    };
  }
  const parts = clean
    .split('·')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length >= 2) {
    return {
      caller_name: parts[0],
      caller_phone: parts.slice(1).join(' · '),
    };
  }
  if (/^[\d\s+\-X]{6,}$/i.test(clean)) {
    return {
      caller_name: clean.startsWith('044')
        ? `Panchayat Landline Caller (Ward ${ward})`
        : `2G Feature-Phone Caller (Ward ${ward})`,
      caller_phone: clean,
    };
  }
  return {
    caller_name: clean,
    caller_phone: '98401-XXXXX',
  };
}

function stopAllSpeechImmediately(): void {
  try {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  } catch {
    // Ignore browser speechSynthesis restrictions
  }
}

function speakBriefConfirmation(textEn: string, textTa: string, lang: 'ta-IN' | 'en-IN'): void {
  try {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const text = lang === 'ta-IN' ? textTa || textEn : textEn || textTa;
    if (!text) return;
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = lang === 'ta-IN' && textTa ? 'ta-IN' : 'en-IN';
    utter.rate = 1.0;
    utter.volume = 0.88;
    window.speechSynthesis.speak(utter);
  } catch {
    // Safe non-fatal fallback if speechSynthesis is blocked
  }
}

function getCategoryDisplayMeta(category: EmergencyCategory | 'MEDICAL_FIRE_108_101'): {
  label: string;
  badgeClass: string;
  slaMins: number;
} {
  if (category === 'GENERIC_PENDING_DETAILS') {
    return {
      label: 'POTENTIAL EMERGENCY · AWAITING DETAILS',
      badgeClass: 'bg-red-700 text-white border-red-800',
      slaMins: 10,
    };
  }
  if (category === 'MEDICAL_FIRE_108_101') {
    return {
      label: 'MEDICAL / FIRE · 108/101',
      badgeClass: 'bg-orange-700 text-white border-orange-800',
      slaMins: 8,
    };
  }
  const meta = OFFICIAL_SOS_CATALOG[category] || OFFICIAL_SOS_CATALOG.WOMEN_SAFETY_181_112;
  return {
    label: meta.shortBadge,
    badgeClass: meta.badgeClass,
    slaMins: meta.slaMins,
  };
}

function renderChannelPill(channel: CallerChannelType, dark = false) {
  const isLandline = channel === 'PANCHAYAT_LANDLINE_PSTN';
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold rounded border ${
        isLandline
          ? dark
            ? 'bg-teal-950 text-teal-200 border-teal-500'
            : 'bg-teal-50 text-teal-900 border-teal-300'
          : dark
            ? 'bg-blue-950 text-blue-200 border-blue-500'
            : 'bg-blue-50 text-blue-900 border-blue-300'
      }`}
    >
      {isLandline ? (
        <>
          <Phone className="w-3 h-3 shrink-0" />
          ☎️ Panchayat Landline 044 · Fixed PSTN Location
        </>
      ) : (
        <>
          <Smartphone className="w-3 h-3 shrink-0" />
          📱 2G Mobile · Cell-Tower LAC
        </>
      )}
    </span>
  );
}

export function EmergencySosLifelineBar({
  liveBridge,
  language = 'ta-IN',
  onChangeLanguage,
}: EmergencySosLifelineBarProps) {
  const [manualDrawerOpen, setManualDrawerOpen] = useState<boolean>(false);
  const [detailsInput, setDetailsInput] = useState<string>('');

  // Manual Simulator state (supports Mobile + Landline + all 8 official helplines + Anti-Misuse)
  const [wardNumber, setWardNumber] = useState<number>(4);
  const [callerLabel, setCallerLabel] = useState<string>(
    '2G Feature-Phone Caller · 98401-XXXXX'
  );
  const [voiceInput, setVoiceInput] = useState<string>('');
  const [busyMode, setBusyMode] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<TriggerSosResponse | null>(null);
  const [manualDispatchedEpochMs, setManualDispatchedEpochMs] = useState<number | null>(null);
  const [manualMisuseNotice, setManualMisuseNotice] = useState<MisuseDeflectionNotice | null>(
    null
  );
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const activeAlert = receipt?.alert ?? null;
  const liveReceipt = liveBridge?.dispatchedReceipt ?? null;

  // Live 1-second ticking clock for Time-of-Action SLA elapsed timers
  useEffect(() => {
    if (!liveReceipt && !activeAlert) return;
    setNowMs(Date.now());
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(interval);
  }, [liveReceipt, activeAlert]);

  const triggerSos = async (params: {
    sos_type: DispatchableSosType;
    trigger_mode: SosTriggerMode;
    ward_override?: number | null;
    voice_transcript?: string;
    busyKey: string;
  }) => {
    setErrorMsg(null);
    setManualMisuseNotice(null);
    setBusyMode(params.busyKey);

    const isSilent =
      params.sos_type === 'SILENT_DISTRESS_99' ||
      params.trigger_mode === 'DTMF_9_9_SILENT';

    if (isSilent) {
      stopAllSpeechImmediately();
    }

    const effectiveWard = params.ward_override ?? wardNumber;
    if (params.ward_override && params.ward_override !== wardNumber) {
      setWardNumber(params.ward_override);
    }

    const { caller_name, caller_phone } = parseCallerInput(callerLabel, effectiveWard);
    const channel = getCallerChannelType(caller_phone);
    const t0Ist = formatIstClock(new Date());

    try {
      const resp = await fetch('/api/v3/sos/trigger', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sos_type: params.sos_type,
          trigger_mode: params.trigger_mode,
          caller_phone,
          caller_name,
          caller_channel: channel,
          panchayat_code: 'TN-KANCH-KUND-SOMA',
          panchayat_name: 'Somangalam GP',
          ward_number: effectiveWard,
          voice_transcript: params.voice_transcript,
          triggered_at_ist: t0Ist,
          confirmed_at_ist: formatIstClock(new Date()),
        }),
      });
      const data = (await resp.json()) as TriggerSosResponse;
      if (!resp.ok || !data.ok || !data.alert) {
        setErrorMsg(data.error || 'Unable to dispatch Emergency SOS. Please retry.');
        return;
      }

      setReceipt(data);
      setManualDispatchedEpochMs(Date.now());

      if (isSilent || data.silent_audio_suppressed || data.alert.silent_mode === 1) {
        stopAllSpeechImmediately();
      } else {
        speakBriefConfirmation(
          data.spoken_message_en || '',
          data.spoken_message_ta || '',
          language
        );
      }

      window.dispatchEvent(new CustomEvent('gv:sos-updated'));
    } catch {
      setErrorMsg('Emergency SOS server temporarily unreachable. Please retry.');
    } finally {
      setBusyMode(null);
    }
  };

  const runManualMisuseDeflection = async (
    rawText: string,
    matchedUrgency: string[],
    matchedCivic: string[],
    detectedWard: number | null
  ) => {
    const effectiveWard = detectedWard ?? wardNumber;
    const { caller_phone } = parseCallerInput(callerLabel, effectiveWard);
    const channel = getCallerChannelType(caller_phone);

    const notice: MisuseDeflectionNotice = {
      rawTranscript: rawText,
      matchedUrgencyKeywords: matchedUrgency,
      matchedCivicKeywords: matchedCivic,
      reasonTa:
        'இது குடிநீர்/குப்பை/சாலை போன்ற வழக்கமான பஞ்சாயத்து புகார் என அடையாளம் காணப்பட்டது. 108/100/181 அவசர சேவைகள் தடுக்கப்பட்டு சாதாரண கிராம-வாணி புகாருக்கு மாற்றப்பட்டது.',
      reasonEn:
        'Routine civic grievance detected alongside urgency word. Emergency helplines (108/100/181) protected from misuse; safely routed to standard GramaVani civic intake.',
      callerChannel: channel,
      wardNumber: effectiveWard,
      deflectedAtIst: formatIstClock(new Date()),
      forwardedToNormalIntake: Boolean(liveBridge?.isCallActive),
    };

    if (liveBridge) {
      liveBridge.triggerManualMisuseTest(rawText);
    }
    setManualMisuseNotice(notice);
    setReceipt(null);

    try {
      await fetch('/api/v3/sos/log-misuse-deflected', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          raw_transcript: rawText,
          caller_phone,
          caller_channel: channel,
          ward_number: effectiveWard,
          matched_civic_keywords: matchedCivic,
        }),
      });
      window.dispatchEvent(new CustomEvent('gv:sos-updated'));
    } catch {
      // Non-fatal metrics telemetry
    }
  };

  const handleVoiceKeywordTrigger = (phraseOverride?: string) => {
    const rawText = (phraseOverride ?? voiceInput).trim();
    if (!rawText) {
      setErrorMsg('Enter or select a Tamil/English emergency phrase to test Voice SOS.');
      return;
    }
    if (phraseOverride) {
      setVoiceInput(phraseOverride);
    }
    setErrorMsg(null);

    const result = classifyEmergencyUtterance(rawText);
    if (result.decision === 'MISUSE_DEFLECTED_TO_CIVIC') {
      void runManualMisuseDeflection(
        rawText,
        result.matchedKeywords,
        result.matchedCivicKeywords,
        result.detectedWard
      );
      return;
    }

    if (result.decision === 'NORMAL_CIVIC') {
      setErrorMsg(
        'No life/safety emergency detected in that phrase. Use normal GramaVani civic intake or speak an emergency phrase (e.g., Heart attack, Fire, Live wire, Missing child, Women safety).'
      );
      return;
    }

    const sosType: DispatchableSosType =
      result.detectedCategory && result.detectedCategory !== 'GENERIC_PENDING_DETAILS'
        ? result.detectedCategory
        : 'WOMEN_SAFETY_181_112';

    void triggerSos({
      sos_type: sosType,
      trigger_mode: 'VOICE_KEYWORD',
      ward_override: result.detectedWard,
      voice_transcript: rawText,
      busyKey: 'VOICE_KEYWORD',
    });
  };

  const handleSubmitDetailsForm = () => {
    if (!liveBridge) return;
    const clean = detailsInput.trim();
    if (!clean) return;
    setDetailsInput('');
    liveBridge.submitDangerDetails(clean);
  };

  const isSilentReceipt = Boolean(
    activeAlert && (activeAlert.silent_mode === 1 || receipt?.silent_audio_suppressed)
  );

  const sosPhase = liveBridge?.sosPhase ?? 'IDLE';
  const guardStatus = liveBridge?.guardStatus ?? 'STANDBY';
  const liveMisuse = liveBridge?.misuseNotice ?? null;
  const hasLiveProcessOpen =
    (sosPhase !== 'IDLE' && sosPhase !== 'MISUSE_DEFLECTED_TO_CIVIC') ||
    liveReceipt !== null ||
    (liveMisuse !== null && sosPhase !== 'MISUSE_DEFLECTED_TO_CIVIC') ||
    Boolean(liveBridge?.isDispatching);

  const isInterceptedVisual =
    guardStatus === 'INTERCEPTED_ACTIVE' ||
    sosPhase === 'DISPATCHED_LIVE_PROCESS' ||
    liveReceipt !== null;

  const pipelineSteps = [
    { num: 1, label: '1. Live Audio Intercepted' },
    {
      num: 2,
      label:
        liveReceipt?.confirmationMode === 'SILENT_99_OVERRIDE'
          ? '2. 9-9 Silent Override'
          : liveReceipt?.confirmationMode === 'KEYPAD_DIRECT'
            ? '2. Keypad Bypass'
            : '2. Caller Confirmed',
    },
    { num: 3, label: '3. 1-of-8 TN Helpline' },
    {
      num: 4,
      label:
        liveReceipt?.callerChannel === 'PANCHAYAT_LANDLINE_PSTN'
          ? '4. Fixed PSTN Locked'
          : '4. Cell-Tower LAC Locked',
    },
    { num: 5, label: '5. Dual-Dispatch + SLA' },
  ];

  const effectivePipelineStep = liveReceipt ? 5 : liveBridge?.pipelineStep ?? 0;

  const liveElapsedSecs = liveReceipt
    ? Math.max(0, Math.floor((nowMs - liveReceipt.dispatchedEpochMs) / 1000))
    : 0;
  const liveSlaBreached = Boolean(
    liveReceipt && liveElapsedSecs > liveReceipt.targetActionSlaMins * 60
  );

  const manualElapsedSecs = manualDispatchedEpochMs
    ? Math.max(0, Math.floor((nowMs - manualDispatchedEpochMs) / 1000))
    : 0;
  const manualSlaMins =
    activeAlert?.target_action_sla_mins ||
    (activeAlert ? getCategoryDisplayMeta(activeAlert.sos_type).slaMins : 10);
  const manualSlaBreached = Boolean(activeAlert && manualElapsedSecs > manualSlaMins * 60);

  const renderInlineLangToggle = () => {
    if (!onChangeLanguage) return null;
    return (
      <div
        role="group"
        aria-label="SOS Speech Language"
        className="inline-flex items-center rounded-md border border-slate-300 bg-slate-100 p-0.5 h-8 text-[11px] font-semibold"
      >
        <span className="px-1 text-slate-500 inline-flex items-center">
          <Languages className="w-3 h-3" />
        </span>
        <button
          type="button"
          onClick={() => onChangeLanguage('ta-IN')}
          className={`px-2 h-6 rounded transition-colors cursor-pointer ${
            language === 'ta-IN'
              ? 'bg-red-700 text-white'
              : 'text-slate-700 hover:text-slate-900'
          }`}
        >
          தமிழ் (ta-IN)
        </button>
        <button
          type="button"
          onClick={() => onChangeLanguage('en-IN')}
          className={`px-2 h-6 rounded transition-colors cursor-pointer ${
            language === 'en-IN'
              ? 'bg-red-700 text-white'
              : 'text-slate-700 hover:text-slate-900'
          }`}
        >
          EN (en-IN)
        </button>
      </div>
    );
  };

  return (
    <section
      aria-label="Dual-Dispatch Emergency SOS Lifeline"
      className={`bg-white rounded-lg overflow-hidden shadow-xs transition-colors ${
        isInterceptedVisual
          ? 'border-2 border-red-600 ring-2 ring-red-200'
          : 'border-2 border-red-300'
      }`}
    >
      {/* Always-Visible Header Bar */}
      <div className="px-4 py-3 bg-red-950 text-white flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-7 h-7 rounded-md border flex items-center justify-center shrink-0 ${
              isInterceptedVisual
                ? 'bg-red-600 border-red-300 animate-pulse'
                : 'bg-red-600/30 border-red-400/50'
            }`}
          >
            <Siren className="w-4 h-4 text-red-100" />
          </div>
          <div className="min-w-0">
            <h3 className="text-xs sm:text-sm font-bold tracking-tight truncate">
              Unified Mobile &amp; Landline Emergency SOS Lifeline (8 TN Helplines · Anti-Misuse · &lt; 2s)
            </h3>
            <p className="text-[11px] text-red-200/90 truncate">
              108 Medical · 101 Fire/LPG · 1912 Live Wire · 1098 Child · 181 Women · 14567 Elder · 100 Police · 1077 Flood · 9-9 Silent
            </p>
          </div>
        </div>

        {/* Right Live Guard Status + Collapsible Manual Simulator Toggle */}
        <div className="flex flex-wrap items-center gap-2 shrink-0 text-[11px]">
          {isInterceptedVisual ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 font-bold bg-red-600 border border-red-300 text-white rounded animate-pulse">
              🚨 LIVE CALL INTERCEPTED — SOS PIPELINE ACTIVE
            </span>
          ) : guardStatus === 'PAUSED_FOR_DEMO' ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 font-semibold bg-slate-800 border border-slate-600 text-slate-200 rounded">
              Guard Paused (Demo Scenario Active)
            </span>
          ) : guardStatus === 'LISTENING_LIVE' ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 font-bold bg-emerald-700/90 border border-emerald-400/70 text-emerald-50 rounded">
              <span className="w-2 h-2 rounded-full bg-emerald-300 animate-ping" />
              🎙️ {liveBridge?.isLandline ? 'Landline 044' : '2G Mobile'} Emergency Guard: LISTENING
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 font-semibold bg-slate-900/80 border border-slate-600 text-slate-200 rounded">
              <Radio className="w-3 h-3 text-emerald-400" />
              8-Helpline Guard Armed · Ready on Call
            </span>
          )}

          <button
            type="button"
            onClick={() => setManualDrawerOpen((prev) => !prev)}
            className="inline-flex items-center gap-1 px-2.5 py-1 font-semibold bg-white/10 hover:bg-white/20 border border-red-300/40 text-red-50 rounded transition-colors cursor-pointer"
          >
            <span>Manual SOS Simulator</span>
            {manualDrawerOpen ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Dedicated Isolated Live Mid-Call Emergency Recognition, Anti-Misuse & Dispatch Process Box */}
      {liveBridge && hasLiveProcessOpen && (
        <div className="p-4 border-b border-red-200 bg-gradient-to-b from-red-50/80 to-white space-y-3">
          {/* Anti-Misuse Routine Civic Deflection Banner */}
          {liveMisuse && (
            <div className="rounded-lg border-2 border-amber-500 bg-amber-50 p-3.5 space-y-2 text-xs text-amber-950 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-amber-200">
                <div className="flex flex-wrap items-center gap-1.5 font-extrabold text-amber-950">
                  <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0" />
                  <span>🛡️ SOS MISUSE GUARD — ROUTINE CIVIC GRIEVANCE DEFLECTED</span>
                  {renderChannelPill(liveMisuse.callerChannel)}
                </div>
                <button
                  type="button"
                  onClick={liveBridge.dismissMisuseNotice}
                  className="px-2 py-0.5 text-[11px] font-semibold bg-white border border-amber-300 hover:bg-amber-100 text-amber-900 rounded cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
              <div className="bg-white border border-amber-200 rounded p-2.5 space-y-1">
                <div className="text-[11px] font-semibold text-slate-900">
                  Transcript: &ldquo;{liveMisuse.rawTranscript}&rdquo;
                </div>
                <p className="text-amber-950 font-medium">{liveMisuse.reasonTa}</p>
                <p className="text-slate-700 text-[11px]">{liveMisuse.reasonEn}</p>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="font-mono-tabular text-amber-900">
                  Civic match: <strong>{liveMisuse.matchedCivicKeywords.join(', ') || 'routine complaint'}</strong> ·{' '}
                  Ward {liveMisuse.wardNumber} · {liveMisuse.deflectedAtIst}
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 border border-emerald-300 text-emerald-900 font-bold">
                  <CheckCircle2 className="w-3 h-3" />
                  108/100/181 Protected · Forwarded to Normal GramaVani Intake
                </span>
              </div>
            </div>
          )}

          {/* Phase 1: CONFIRMING_EMERGENCY */}
          {sosPhase === 'CONFIRMING_EMERGENCY' && liveBridge.pendingIntercept && (
            <div className="rounded-lg border-2 border-red-500 bg-white p-4 space-y-3 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-red-100">
                <div className="flex flex-wrap items-center gap-2">
                  <AlertOctagon className="w-4 h-4 text-red-600 shrink-0 animate-pulse" />
                  <span className="text-xs sm:text-sm font-bold text-red-950">
                    Mid-Call Emergency Keyword Detected — Confirm Before Dispatch
                  </span>
                  {renderChannelPill(liveBridge.pendingIntercept.callerChannel)}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`px-2 py-0.5 text-[10px] font-bold rounded border ${
                      getCategoryDisplayMeta(liveBridge.pendingIntercept.detectedCategory)
                        .badgeClass
                    }`}
                  >
                    {
                      getCategoryDisplayMeta(liveBridge.pendingIntercept.detectedCategory)
                        .label
                    }
                  </span>
                  <span className="px-2 py-0.5 text-[10px] font-mono-tabular font-semibold rounded bg-slate-100 text-slate-700 border border-slate-200">
                    Ward {liveBridge.pendingIntercept.wardNumber} · T0:{' '}
                    {liveBridge.pendingIntercept.interceptedAtIst}
                  </span>
                </div>
              </div>

              {/* Recognized Audio Transcript */}
              <div className="bg-red-50/70 border border-red-200 rounded-md p-3 space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-wide text-red-800">
                  Recognized Live Audio Transcript
                </div>
                <div className="text-sm font-semibold text-slate-950">
                  &ldquo;{liveBridge.pendingIntercept.rawTranscript}&rdquo;
                </div>
                {liveBridge.pendingIntercept.matchedKeywords.length > 0 && (
                  <div className="text-[11px] text-red-800">
                    Trigger match:{' '}
                    <span className="font-mono-tabular font-semibold">
                      {liveBridge.pendingIntercept.matchedKeywords.join(', ')}
                    </span>
                    {liveBridge.pendingIntercept.hasSpecificDangerDetails
                      ? ` · Target SLA: ${getCategoryDisplayMeta(liveBridge.pendingIntercept.detectedCategory).slaMins} mins (instant dispatch on YES)`
                      : ' · Generic distress word (will ask 1 quick follow-up on YES)'}
                  </div>
                )}
              </div>

              {/* Bilingual AI Confirmation Question */}
              <div className="bg-slate-50 border border-slate-200 rounded-md p-3 space-y-1 text-xs">
                <div className="flex items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                  <span className="inline-flex items-center gap-1 text-blue-800">
                    <Volume2 className="w-3.5 h-3.5" />
                    Oor-Kural Bilingual Confirmation Prompt
                  </span>
                  {liveBridge.bridgeAiSpeaking ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-100 text-blue-900 font-bold">
                      <Volume2 className="w-3 h-3" />
                      🔊 AI Speaking (Mic Paused)
                    </span>
                  ) : liveBridge.bridgeMicListening ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold">
                      <Mic className="w-3 h-3 animate-pulse" />
                      🎙️ Listening Now — Speak in Tamil / English
                    </span>
                  ) : null}
                </div>
                <p className="font-semibold text-slate-900 leading-relaxed">
                  {SOS_CONFIRM_PROMPT_TA}
                </p>
                <p className="text-slate-600 leading-relaxed">{SOS_CONFIRM_PROMPT_EN}</p>
                {liveBridge.bridgeInterimTranscript && !liveBridge.bridgeAiSpeaking && (
                  <div className="text-[11px] italic text-emerald-800 pt-1">
                    Hearing: &ldquo;{liveBridge.bridgeInterimTranscript}&rdquo;
                  </div>
                )}
              </div>

              {/* Crisp YES / NO Confirmation Buttons + Mic + ta-IN/en-IN Toggle */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => liveBridge.confirmEmergencyYes()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-red-700 hover:bg-red-800 text-white rounded-md shadow-xs transition-colors cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  ✓ YES — Real Emergency (Press 1 / Say ஆம்)
                </button>
                <button
                  type="button"
                  onClick={() => liveBridge.confirmEmergencyNo()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-slate-700 hover:bg-slate-800 text-white rounded-md transition-colors cursor-pointer"
                >
                  <XCircle className="w-4 h-4" />
                  ✕ NO — Routine Civic Call (Press 0 / Say இல்லை)
                </button>
                <div className="ml-auto flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={liveBridge.bridgeAiSpeaking}
                    onClick={() =>
                      liveBridge.bridgeMicListening
                        ? liveBridge.stopBridgeMic()
                        : liveBridge.startBridgeMic(false)
                    }
                    className="inline-flex items-center gap-1 px-3 h-8 text-xs font-semibold bg-white hover:bg-slate-50 disabled:opacity-45 border border-slate-300 text-slate-800 rounded-md cursor-pointer"
                  >
                    {liveBridge.bridgeAiSpeaking ? (
                      <>
                        <Volume2 className="w-3.5 h-3.5 text-blue-700" />
                        Mic Paused
                      </>
                    ) : liveBridge.bridgeMicListening ? (
                      <>
                        <MicOff className="w-3.5 h-3.5 text-red-600" />
                        Stop Mic
                      </>
                    ) : (
                      <>
                        <Mic className="w-3.5 h-3.5 text-emerald-700" />
                        Speak Reply
                      </>
                    )}
                  </button>
                  {renderInlineLangToggle()}
                </div>
              </div>
            </div>
          )}

          {/* Phase 2: CAPTURING_DANGER_DETAILS (after YES on generic distress word) */}
          {sosPhase === 'CAPTURING_DANGER_DETAILS' && (
            <div className="rounded-lg border-2 border-red-600 bg-white p-4 space-y-3 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-red-100">
                <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-bold text-red-900">
                  <CheckCircle2 className="w-4 h-4 text-red-600 shrink-0" />
                  🚨 EMERGENCY SOS MODE — Speak Danger Details Now
                  {renderChannelPill(liveBridge.callerChannel)}
                </div>
                {liveBridge.bridgeAiSpeaking ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-100 text-blue-900 text-[11px] font-bold">
                    <Volume2 className="w-3 h-3" />
                    🔊 AI Speaking (Mic Paused)
                  </span>
                ) : liveBridge.bridgeMicListening ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                    <Mic className="w-3 h-3 animate-pulse" />
                    🎙️ Listening Now — Speak in Tamil / English
                  </span>
                ) : null}
              </div>

              <div className="bg-red-50/70 border border-red-200 rounded-md p-3 space-y-1.5 text-xs">
                <p className="font-semibold text-red-950">{SOS_DETAILS_PROMPT_TA}</p>
                <p className="text-red-900/80">{SOS_DETAILS_PROMPT_EN}</p>
                {liveBridge.pendingIntercept?.rawTranscript && (
                  <div className="text-[11px] text-slate-700 bg-white border border-red-100 rounded px-2 py-1">
                    <strong>Recognized Trigger Voice:</strong> &ldquo;
                    {liveBridge.pendingIntercept.rawTranscript}&rdquo;
                  </div>
                )}
                {liveBridge.latestSpokenDangerText && (
                  <div className="text-[11px] text-red-950 font-semibold bg-white border border-red-300 rounded px-2 py-1">
                    <strong>Recognized Danger Voice:</strong> &ldquo;
                    {liveBridge.latestSpokenDangerText}&rdquo;
                  </div>
                )}
                {liveBridge.bridgeInterimTranscript && !liveBridge.bridgeAiSpeaking && (
                  <p className="text-[11px] italic text-emerald-800 pt-0.5">
                    Hearing: &ldquo;{liveBridge.bridgeInterimTranscript}&rdquo;
                  </p>
                )}
              </div>

              {/* All 8 Official TN Helpline Category Chips */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                {OFFICIAL_8_CATEGORIES.map((cat) => {
                  const meta = OFFICIAL_SOS_CATALOG[cat];
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => liveBridge.selectDangerCategory(cat, 'DTMF_KEYPAD_SOS')}
                      className={`flex flex-col items-start gap-0.5 px-3 py-2 rounded-md border text-left transition-colors cursor-pointer ${meta.buttonClass}`}
                    >
                      <span className="text-[11px] font-extrabold">
                        Press {meta.keypadDigit} · {meta.shortBadge}
                      </span>
                      <span className="text-[10px] opacity-90 truncate w-full">
                        {meta.labelTa} · SLA {meta.slaMins}m
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Inline Voice / Text Capture Bar with ta-IN/en-IN Toggle */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={liveBridge.bridgeAiSpeaking}
                  onClick={() =>
                    liveBridge.bridgeMicListening
                      ? liveBridge.stopBridgeMic()
                      : liveBridge.startBridgeMic(false)
                  }
                  className={`inline-flex items-center gap-1.5 px-3 h-9 text-xs font-semibold rounded-md disabled:opacity-45 cursor-pointer ${
                    liveBridge.bridgeAiSpeaking
                      ? 'bg-blue-700 text-white'
                      : liveBridge.bridgeMicListening
                        ? 'bg-red-700 text-white'
                        : 'bg-slate-900 text-white hover:bg-slate-800'
                  }`}
                >
                  {liveBridge.bridgeAiSpeaking ? (
                    <Volume2 className="w-3.5 h-3.5" />
                  ) : liveBridge.bridgeMicListening ? (
                    <MicOff className="w-3.5 h-3.5" />
                  ) : (
                    <Mic className="w-3.5 h-3.5" />
                  )}
                  {liveBridge.bridgeAiSpeaking
                    ? 'Mic Paused'
                    : liveBridge.bridgeMicListening
                      ? 'Stop Mic'
                      : 'Speak Danger'}
                </button>
                {renderInlineLangToggle()}
                <input
                  type="text"
                  value={detailsInput}
                  onChange={(e) => setDetailsInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && detailsInput.trim()) {
                      e.preventDefault();
                      handleSubmitDetailsForm();
                    }
                  }}
                  placeholder="Describe danger in Tamil or English (e.g., மாரடைப்பு, கரண்ட் கம்பி, குழந்தை காணவில்லை)..."
                  className="flex-1 min-w-[200px] h-9 px-3 text-xs border border-slate-300 rounded-md bg-white text-slate-900 focus:outline-none focus:border-red-600"
                />
                <button
                  type="button"
                  disabled={!detailsInput.trim()}
                  onClick={handleSubmitDetailsForm}
                  className="inline-flex items-center gap-1.5 px-3.5 h-9 text-xs font-bold bg-red-700 hover:bg-red-800 disabled:opacity-40 text-white rounded-md cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  Dispatch Now
                </button>
              </div>
            </div>
          )}

          {/* Phase 3: KEYPAD_9_MENU (Mid-Call Keypad 9 Pressed — All 8 Official Helplines + 9-9 Silent) */}
          {sosPhase === 'KEYPAD_9_MENU' && (
            <div className="rounded-lg border-2 border-red-600 bg-white p-4 space-y-3 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-red-100">
                <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-bold text-red-950">
                  <Zap className="w-4 h-4 text-red-600 shrink-0" />
                  Keypad 9 Instant Zero-PIN SOS Menu (Ward {liveBridge.activeWard})
                  {renderChannelPill(liveBridge.callerChannel)}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {liveBridge.bridgeAiSpeaking ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-100 text-blue-900 text-[11px] font-bold">
                      <Volume2 className="w-3 h-3" />
                      🔊 AI Speaking (Mic Paused)
                    </span>
                  ) : liveBridge.bridgeMicListening ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                      <Mic className="w-3 h-3 animate-pulse" />
                      🎙️ Listening Now — Speak in Tamil / English
                    </span>
                  ) : null}
                  <button
                    type="button"
                    onClick={liveBridge.cancelKeypadMenu}
                    className="px-2.5 py-1 text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded cursor-pointer"
                  >
                    Press 0 · Cancel back to Normal Call
                  </button>
                </div>
              </div>
              {(liveBridge.latestSpokenDangerText ||
                (liveBridge.bridgeInterimTranscript && !liveBridge.bridgeAiSpeaking)) && (
                <div className="bg-red-50/70 border border-red-200 rounded-md px-3 py-2 text-xs space-y-1">
                  {liveBridge.latestSpokenDangerText && (
                    <div className="font-semibold text-red-950">
                      Recognized Voice: &ldquo;{liveBridge.latestSpokenDangerText}&rdquo;
                    </div>
                  )}
                  {liveBridge.bridgeInterimTranscript && !liveBridge.bridgeAiSpeaking && (
                    <div className="text-[11px] italic text-emerald-800">
                      Hearing: &ldquo;{liveBridge.bridgeInterimTranscript}&rdquo;
                    </div>
                  )}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {OFFICIAL_8_CATEGORIES.map((cat) => {
                  const meta = OFFICIAL_SOS_CATALOG[cat];
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => liveBridge.selectDangerCategory(cat, 'DTMF_KEYPAD_SOS')}
                      className={`px-3 py-2 rounded-md border text-left transition-colors cursor-pointer ${meta.buttonClass}`}
                    >
                      <div className="text-xs font-extrabold">
                        Press {meta.keypadDigit} · {meta.shortBadge}
                      </div>
                      <div className="text-[10px] opacity-90 mt-0.5">
                        {meta.labelTa} · Target SLA {meta.slaMins} mins
                      </div>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() =>
                    liveBridge.selectDangerCategory('SILENT_DISTRESS_99', 'DTMF_9_9_SILENT')
                  }
                  className="px-3 py-2 rounded-md bg-slate-950 hover:bg-red-950 border-2 border-red-600 text-red-100 text-left cursor-pointer"
                >
                  <div className="text-xs font-extrabold">
                    Press 9 again · 9-9 Silent Distress (🔇 ZERO AUDIO)
                  </div>
                  <div className="text-[10px] text-red-200/90 mt-0.5">
                    181/112 + SHG Covert Check · Target SLA 10 mins
                  </div>
                </button>
              </div>
            </div>
          )}

          {/* Phase 4: FALSE_ALARM_CLEARED */}
          {sosPhase === 'FALSE_ALARM_CLEARED' && (
            <div className="rounded-md border border-emerald-300 bg-emerald-50 px-4 py-3 flex items-center justify-between gap-3 text-xs text-emerald-950">
              <div className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>
                  ✓ Non-Emergency Confirmed — Handed Back Seamlessly to Normal Civic Call
                </span>
              </div>
              <span className="text-[11px] font-mono-tabular text-emerald-800">
                Original speech forwarded automatically
              </span>
            </div>
          )}

          {/* Phase 5: DISPATCHED_LIVE_PROCESS (or retained live receipt after call ends) */}
          {(sosPhase === 'DISPATCHED_LIVE_PROCESS' || liveReceipt) && (
            <div
              className={`rounded-lg border-2 p-4 space-y-3.5 ${
                liveReceipt?.isSilentMode
                  ? 'bg-slate-950 border-red-600 text-slate-100'
                  : 'bg-white border-red-500 text-slate-900'
              }`}
            >
              {/* Silent Mode Zero-Audio Header Banner */}
              {liveReceipt?.isSilentMode && (
                <div className="rounded-md bg-red-950/90 border border-red-500 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-red-100">
                  <span className="inline-flex items-center gap-2">
                    <VolumeX className="w-4 h-4 text-red-400 shrink-0" />
                    🔇 SPEAKER MUTED · ZERO AUDIO — DISCREET 9-9 SILENT DISTRESS BEACON TRANSMITTED
                  </span>
                  <span className="font-mono-tabular text-[11px] px-2 py-0.5 rounded bg-red-700 text-white">
                    {liveReceipt.alert.sos_code}
                  </span>
                </div>
              )}

              {/* 5-Step Live Visual Pipeline Tracker */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 text-[11px]">
                {pipelineSteps.map((st) => {
                  const isDone = effectivePipelineStep >= st.num;
                  const isActive =
                    liveBridge.isDispatching && effectivePipelineStep === st.num;
                  return (
                    <div
                      key={st.num}
                      className={`px-2.5 py-1.5 rounded border font-semibold text-center truncate ${
                        isDone
                          ? liveReceipt?.isSilentMode
                            ? 'bg-emerald-950/80 border-emerald-600 text-emerald-200'
                            : 'bg-emerald-50 border-emerald-300 text-emerald-900'
                          : isActive
                            ? 'bg-red-100 border-red-400 text-red-900 animate-pulse'
                            : liveReceipt?.isSilentMode
                              ? 'bg-slate-900 border-slate-800 text-slate-400'
                              : 'bg-slate-50 border-slate-200 text-slate-500'
                      }`}
                    >
                      {st.label} {isDone ? '✓' : ''}
                    </div>
                  );
                })}
              </div>

              {liveBridge.dispatchError && (
                <div className="px-3 py-2 rounded bg-red-50 border border-red-300 text-xs text-red-900 flex items-center gap-2">
                  <AlertOctagon className="w-4 h-4 text-red-700 shrink-0" />
                  <span>{liveBridge.dispatchError}</span>
                </div>
              )}

              {liveBridge.isDispatching && !liveReceipt && (
                <div className="p-3 rounded-md bg-red-50 border border-red-200 text-xs font-semibold text-red-900 flex items-center gap-2">
                  <Zap className="w-4 h-4 text-red-600 animate-pulse" />
                  Locking {liveBridge.isLandline ? 'Fixed PSTN Landline Location' : 'Cell-Tower LAC'} &amp; bridging TN helpline + Local Responder...
                </div>
              )}

              {/* Structured Emergency Processing Card */}
              {liveReceipt && (
                <div className="space-y-3">
                  {/* Mandatory Time of Action & Safety SLA Strip (Live Ticking) */}
                  <div
                    className={`rounded-md border px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-tabular ${
                      liveSlaBreached
                        ? 'bg-red-700 border-red-900 text-white animate-pulse'
                        : liveReceipt.isSilentMode
                          ? 'bg-slate-900 border-red-700/70 text-red-100'
                          : 'bg-amber-50 border-amber-300 text-amber-950'
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="inline-flex items-center gap-1 font-bold">
                        <Clock className="w-3.5 h-3.5 shrink-0" />
                        TIME OF ACTION &amp; SLA:
                      </span>
                      <span>
                        <strong>T0 Intercepted:</strong> {liveReceipt.t0InterceptedAtIst}
                      </span>
                      <span>
                        <strong>T1 Confirmed:</strong> {liveReceipt.t1ConfirmedAtIst}
                      </span>
                      <span>
                        <strong>Target Action Within {liveReceipt.targetActionSlaMins} mins</strong>{' '}
                        (Before {liveReceipt.targetActionDeadlineIst})
                      </span>
                    </div>
                    <div className="flex items-center gap-2 font-extrabold">
                      <span
                        className={`px-2 py-0.5 rounded ${
                          liveSlaBreached
                            ? 'bg-white text-red-800'
                            : liveReceipt.isSilentMode
                              ? 'bg-red-800 text-white'
                              : 'bg-red-700 text-white'
                        }`}
                      >
                        {liveSlaBreached
                          ? '⚠️ SLA BREACH — ESCALATE TO COLLECTOR / SP'
                          : `⏱ Elapsed: ${formatDurationMmSs(liveElapsedSecs)}`}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
                    {/* Left: Recognized Audio Transcript + Extracted Complaint */}
                    <div
                      className={`lg:col-span-7 rounded-md border p-3.5 space-y-2.5 ${
                        liveReceipt.isSilentMode
                          ? 'bg-slate-900 border-slate-800'
                          : 'bg-red-50/60 border-red-200'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] font-bold rounded border ${
                              getCategoryDisplayMeta(liveReceipt.structuredComplaint.category)
                                .badgeClass
                            }`}
                          >
                            {liveReceipt.structuredComplaint.categoryBadge}
                          </span>
                          {renderChannelPill(liveReceipt.callerChannel, liveReceipt.isSilentMode)}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider rounded bg-red-700 text-white">
                            {liveReceipt.structuredComplaint.severity}
                          </span>
                          <span
                            className={`text-[11px] font-mono-tabular font-bold ${
                              liveReceipt.isSilentMode ? 'text-red-300' : 'text-red-800'
                            }`}
                          >
                            {liveReceipt.alert.sos_code}
                          </span>
                        </div>
                      </div>

                      <div>
                        <div
                          className={`text-[10px] font-bold uppercase tracking-wide ${
                            liveReceipt.isSilentMode ? 'text-slate-400' : 'text-slate-500'
                          }`}
                        >
                          Recognized Audio Transcript
                        </div>
                        <div
                          className={`text-xs font-semibold mt-0.5 ${
                            liveReceipt.isSilentMode ? 'text-white' : 'text-slate-950'
                          }`}
                        >
                          &ldquo;{liveReceipt.recognizedTranscript}&rdquo;
                        </div>
                      </div>

                      <div
                        className={`pt-2 border-t ${
                          liveReceipt.isSilentMode ? 'border-slate-800' : 'border-red-200/80'
                        }`}
                      >
                        <div
                          className={`text-[10px] font-bold uppercase tracking-wide ${
                            liveReceipt.isSilentMode ? 'text-red-300' : 'text-red-800'
                          }`}
                        >
                          Extracted Official Emergency Complaint
                        </div>
                        <div
                          className={`text-xs font-bold leading-relaxed mt-0.5 ${
                            liveReceipt.isSilentMode ? 'text-red-100' : 'text-red-950'
                          }`}
                        >
                          {liveReceipt.structuredComplaint.summaryLine}
                        </div>
                      </div>
                    </div>

                    {/* Right: Live Dual-Dispatch Telemetry */}
                    <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      <div
                        className={`p-2.5 rounded border ${
                          liveReceipt.isSilentMode
                            ? 'bg-slate-900 border-slate-800'
                            : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                          Bridged Official Helpline
                        </div>
                        <div className="font-bold mt-0.5">
                          {liveReceipt.alert.bridged_helpline}
                        </div>
                        <div className="inline-flex items-center gap-1 mt-1 px-1.5 py-0.5 rounded bg-red-700 text-white font-mono-tabular text-[10px] font-bold">
                          <Zap className="w-2.5 h-2.5" />
                          {(liveReceipt.alert.bypass_latency_ms / 1000).toFixed(2)}s Zero-PIN Bypass
                        </div>
                      </div>

                      <div
                        className={`p-2.5 rounded border ${
                          liveReceipt.isSilentMode
                            ? 'bg-slate-900 border-slate-800'
                            : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                          Local Ward Rapid Responder
                        </div>
                        <div className="font-bold mt-0.5">
                          {liveReceipt.alert.shg_responder_name}
                        </div>
                        <div
                          className={`text-[11px] mt-0.5 ${
                            liveReceipt.isSilentMode ? 'text-slate-300' : 'text-slate-600'
                          }`}
                        >
                          {liveReceipt.alert.shg_responder_group} ·{' '}
                          <span className="font-mono-tabular">
                            {liveReceipt.alert.shg_responder_phone}
                          </span>
                        </div>
                      </div>

                      <div
                        className={`p-2.5 rounded border ${
                          liveReceipt.isSilentMode
                            ? 'bg-slate-900 border-slate-800'
                            : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                          {liveReceipt.callerChannel === 'PANCHAYAT_LANDLINE_PSTN'
                            ? 'Fixed PSTN Landline Location'
                            : 'Cell-Tower LAC & Ward Coords'}
                        </div>
                        <div className="font-semibold mt-0.5">
                          {liveReceipt.alert.geo_coords_label}
                        </div>
                        <div className="text-[11px] font-mono-tabular text-slate-500 mt-0.5">
                          {liveReceipt.alert.cell_tower_id}
                        </div>
                      </div>

                      <div
                        className={`p-2.5 rounded border ${
                          liveReceipt.isSilentMode
                            ? 'bg-red-950/80 border-red-700 text-red-100'
                            : 'bg-red-700 border-red-800 text-white'
                        }`}
                      >
                        <div
                          className={`text-[10px] font-semibold uppercase tracking-wide ${
                            liveReceipt.isSilentMode ? 'text-red-300' : 'text-red-100'
                          }`}
                        >
                          Command Escalation
                        </div>
                        <div className="font-bold mt-0.5">
                          BDO Un-Suppressible Red Banner: ARMED
                        </div>
                        <div
                          className={`text-[11px] mt-0.5 ${
                            liveReceipt.isSilentMode ? 'text-red-200' : 'text-red-100'
                          }`}
                        >
                          {liveReceipt.isSilentMode
                            ? '🔇 SPEAKER MUTED · ZERO AUDIO'
                            : 'Synced to BDO & Module C live'}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Footer Action */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/30">
                    <span
                      className={`text-[11px] font-mono-tabular ${
                        liveReceipt.isSilentMode ? 'text-slate-400' : 'text-slate-500'
                      }`}
                    >
                      Dispatched at {liveReceipt.t1ConfirmedAtIst} · Caller{' '}
                      {liveReceipt.alert.caller_phone}
                    </span>
                    <button
                      type="button"
                      onClick={liveBridge.clearAndResumeNormalCall}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                        liveReceipt.isSilentMode
                          ? 'bg-slate-800 hover:bg-slate-700 text-white border border-slate-600'
                          : 'bg-slate-900 hover:bg-slate-800 text-white'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Close SOS Receipt &amp; Resume Normal Call
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Collapsible Manual SOS Simulator Drawer (All 8 Official TN Helplines + 9-9 Silent + Anti-Misuse Test) */}
      {manualDrawerOpen && (
        <div className="p-4 space-y-3.5 bg-white">
          {/* Quick Selector Strip: Ward + Caller Channel Preset / CLI */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-4">
              <label
                htmlFor="v3-sos-ward"
                className="block text-[11px] font-semibold uppercase tracking-wide text-slate-600 mb-1"
              >
                Ward (Somangalam GP)
              </label>
              <select
                id="v3-sos-ward"
                value={wardNumber}
                onChange={(e) => setWardNumber(Number(e.target.value))}
                className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:border-red-600"
              >
                {[1, 2, 3, 4, 5, 6].map((w) => (
                  <option key={w} value={w}>
                    Ward {w} · Somangalam GP
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-5">
              <label
                htmlFor="v3-sos-caller"
                className="block text-[11px] font-semibold uppercase tracking-wide text-slate-600 mb-1"
              >
                Caller Label / Mobile or 044 Landline CLI
              </label>
              <input
                id="v3-sos-caller"
                type="text"
                value={callerLabel}
                onChange={(e) => setCallerLabel(e.target.value)}
                placeholder="2G Feature-Phone Caller · 98401-XXXXX"
                maxLength={80}
                className="w-full h-9 px-3 text-xs font-mono-tabular bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:border-red-600"
              />
            </div>

            <div className="md:col-span-3 flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCallerLabel('2G Feature-Phone Caller · 98401-XXXXX')}
                className="flex-1 h-9 px-2 text-[11px] font-semibold rounded border border-blue-300 bg-blue-50 hover:bg-blue-100 text-blue-900 cursor-pointer"
              >
                📱 2G Mobile
              </button>
              <button
                type="button"
                onClick={() => setCallerLabel('Panchayat Office Landline · 044-2478110')}
                className="flex-1 h-9 px-2 text-[11px] font-semibold rounded border border-teal-300 bg-teal-50 hover:bg-teal-100 text-teal-900 cursor-pointer"
              >
                ☎️ 044 Landline
              </button>
            </div>
          </div>

          {/* All 8 Official TN Helpline SOS Buttons + 9-9 Silent Distress + Anti-Misuse Guard Test */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
            {OFFICIAL_8_CATEGORIES.map((cat) => {
              const meta = OFFICIAL_SOS_CATALOG[cat];
              return (
                <button
                  key={cat}
                  type="button"
                  disabled={busyMode !== null}
                  onClick={() =>
                    void triggerSos({
                      sos_type: cat,
                      trigger_mode: 'DTMF_KEYPAD_SOS',
                      busyKey: cat,
                    })
                  }
                  className={`flex flex-col items-start justify-between gap-1 px-3 py-2 rounded-md border text-left transition-colors disabled:opacity-60 shadow-2xs cursor-pointer ${meta.buttonClass}`}
                >
                  <span className="text-[11px] font-extrabold">
                    {busyMode === cat ? 'Bridging...' : `Press 9 → ${meta.keypadDigit} · ${meta.shortBadge}`}
                  </span>
                  <span className="text-[10px] opacity-90 leading-snug">
                    {meta.labelTa} · SLA {meta.slaMins}m
                  </span>
                </button>
              );
            })}

            <button
              type="button"
              disabled={busyMode !== null}
              title="Dispatches 181/112 + SHG + BDO with ZERO loudspeaker sound"
              onClick={() =>
                void triggerSos({
                  sos_type: 'SILENT_DISTRESS_99',
                  trigger_mode: 'DTMF_9_9_SILENT',
                  busyKey: 'DTMF_9_9_SILENT',
                })
              }
              className="flex flex-col items-start justify-between gap-1 px-3 py-2 rounded-md bg-slate-950 hover:bg-red-950 disabled:opacity-60 text-white text-left transition-colors border-2 border-red-600 shadow-2xs cursor-pointer"
            >
              <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-red-100">
                <VolumeX className="w-3.5 h-3.5 shrink-0 text-red-400" />
                {busyMode === 'DTMF_9_9_SILENT' ? 'Dispatching...' : 'Press 9 → 9 · Silent (🔇)'}
              </span>
              <span className="text-[10px] text-slate-300 leading-snug">
                Zero audio · 181/112 + SHG · SLA 10m
              </span>
            </button>

            <button
              type="button"
              disabled={busyMode !== null}
              onClick={() =>
                void handleVoiceKeywordTrigger('அவசரம்! வார்டு 4-ல தண்ணி வரல, குப்பை அள்ளல')
              }
              className="flex flex-col items-start justify-between gap-1 px-3 py-2 rounded-md bg-amber-50 hover:bg-amber-100 disabled:opacity-60 text-amber-950 text-left transition-colors border-2 border-amber-400 shadow-2xs cursor-pointer"
            >
              <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-amber-950">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-amber-700" />
                🛡️ Test Misuse Guard
              </span>
              <span className="text-[10px] text-amber-900 leading-snug">
                &ldquo;அவசரம், தண்ணி வரல&rdquo; → Blocked
              </span>
            </button>
          </div>

          {/* Spoken Tamil / English Emergency Keyword Trigger */}
          <div className="bg-slate-50 border border-slate-200 rounded-md p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="font-semibold text-slate-800 inline-flex items-center gap-1.5">
                <Mic className="w-3.5 h-3.5 text-red-700" />
                Spoken Tamil / Tanglish / English 8-Helpline &amp; Anti-Misuse Classifier
              </span>
              <span className="text-slate-500">1-click Tamil/English phrases or type custom utterance</span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {VOICE_PHRASE_CHIPS.map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  disabled={busyMode !== null}
                  onClick={() => handleVoiceKeywordTrigger(chip.phrase)}
                  className={`px-2.5 py-1 text-[11px] font-medium border rounded transition-colors cursor-pointer ${
                    chip.isMisuseTest
                      ? 'bg-amber-50 hover:bg-amber-100 text-amber-950 border-amber-400 font-semibold'
                      : 'bg-white hover:bg-red-50 text-slate-800 hover:text-red-900 border-slate-300 hover:border-red-300'
                  }`}
                >
                  {chip.label}
                </button>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={voiceInput}
                onChange={(e) => setVoiceInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleVoiceKeywordTrigger();
                  }
                }}
                placeholder="Type Tamil, Tanglish, or English emergency phrase (e.g., 'மாரடைப்பு நெஞ்சு வலி' or 'அவசரம் தண்ணி வரல')..."
                maxLength={240}
                className="flex-1 h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:border-red-600"
              />
              <button
                type="button"
                disabled={busyMode !== null}
                onClick={() => handleVoiceKeywordTrigger()}
                className="h-8 px-3 text-xs font-semibold bg-red-700 hover:bg-red-800 disabled:opacity-50 text-white rounded-md inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <PhoneCall className="w-3.5 h-3.5" />
                {busyMode === 'VOICE_KEYWORD' ? 'Classifying...' : 'Classify & Trigger SOS'}
              </button>
            </div>
          </div>

          {/* Manual Simulator Misuse Guard Banner (when triggered standalone outside liveBridge) */}
          {manualMisuseNotice && !liveMisuse && (
            <div className="rounded-md border-2 border-amber-500 bg-amber-50 p-3 space-y-1.5 text-xs text-amber-950">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-extrabold inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-amber-700" />
                  🛡️ SOS MISUSE GUARD — ROUTINE CIVIC GRIEVANCE BLOCKED FROM 108/100/181
                </span>
                {renderChannelPill(manualMisuseNotice.callerChannel)}
              </div>
              <p className="font-medium text-amber-950">{manualMisuseNotice.reasonTa}</p>
              <p className="text-[11px] text-slate-700">{manualMisuseNotice.reasonEn}</p>
              <div className="text-[11px] font-mono-tabular text-amber-900">
                Deflected at {manualMisuseNotice.deflectedAtIst} · Matched civic keywords:{' '}
                <strong>{manualMisuseNotice.matchedCivicKeywords.join(', ')}</strong> · Logged to BDO
                Anti-Misuse Counter
              </div>
            </div>
          )}

          {/* Error Message */}
          {errorMsg && (
            <div className="px-3.5 py-2.5 rounded-md bg-red-50 border border-red-200 text-xs text-red-900 flex items-start gap-2">
              <AlertOctagon className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Manual Simulator Live Dual-Dispatch Status Receipt */}
          {activeAlert && (
            <div
              className={`rounded-md border-2 p-3.5 space-y-2.5 text-xs ${
                isSilentReceipt
                  ? 'bg-slate-950 border-red-600 text-slate-100'
                  : 'bg-red-50 border-red-300 text-red-950'
              }`}
            >
              {isSilentReceipt ? (
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-red-700/60">
                  <div className="flex flex-wrap items-center gap-2 font-bold text-red-200">
                    <VolumeX className="w-4 h-4 text-red-400 shrink-0" />
                    <span>
                      🔇 SILENT MODE ACTIVE — ZERO LOUDSPEAKER AUDIO · 181/112, SHG &amp; BDO DISPATCHED
                    </span>
                    {renderChannelPill(
                      activeAlert.caller_channel || getCallerChannelType(activeAlert.caller_phone),
                      true
                    )}
                  </div>
                  <span className="font-mono-tabular px-2 py-0.5 rounded bg-red-700 text-white text-[11px] font-bold">
                    {(activeAlert.bypass_latency_ms / 1000).toFixed(2)}s PIN-Bypass
                  </span>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-red-200">
                  <div className="flex flex-wrap items-center gap-2 font-bold text-red-900">
                    <CheckCircle2 className="w-4 h-4 text-red-700 shrink-0" />
                    <span>
                      Dual-Dispatch SOS Live Receipt ·{' '}
                      <span className="font-mono-tabular">{activeAlert.sos_code}</span>
                    </span>
                    <span
                      className={`px-2 py-0.5 text-[10px] font-bold rounded border ${
                        getCategoryDisplayMeta(activeAlert.sos_type).badgeClass
                      }`}
                    >
                      {getCategoryDisplayMeta(activeAlert.sos_type).label}
                    </span>
                    {renderChannelPill(
                      activeAlert.caller_channel || getCallerChannelType(activeAlert.caller_phone)
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 font-mono-tabular px-2 py-0.5 rounded bg-red-700 text-white text-[11px] font-bold">
                      <Zap className="w-3 h-3" />
                      {(activeAlert.bypass_latency_ms / 1000).toFixed(2)}s PIN-Bypass
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-red-300 text-red-800 text-[11px] font-semibold">
                      <Volume2 className="w-3 h-3" />
                      Voice Reassurance Played
                    </span>
                  </div>
                </div>
              )}

              {/* Time of Action & SLA Strip on Manual Receipt */}
              <div
                className={`rounded border px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-tabular ${
                  manualSlaBreached
                    ? 'bg-red-700 border-red-900 text-white animate-pulse'
                    : isSilentReceipt
                      ? 'bg-slate-900 border-red-700/70 text-red-100'
                      : 'bg-amber-50 border-amber-300 text-amber-950'
                }`}
              >
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="inline-flex items-center gap-1 font-bold">
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    TIME OF ACTION:
                  </span>
                  <span>
                    <strong>T0:</strong> {activeAlert.triggered_at_ist || formatIstClock()}
                  </span>
                  <span>
                    <strong>Target Action Within {manualSlaMins} mins</strong>
                    {activeAlert.target_action_deadline_ist
                      ? ` (Before ${activeAlert.target_action_deadline_ist})`
                      : ''}
                  </span>
                </div>
                <span className="px-2 py-0.5 rounded bg-red-700 text-white font-bold">
                  {manualSlaBreached
                    ? '⚠️ SLA BREACH — ESCALATE TO COLLECTOR / SP'
                    : `⏱ Elapsed: ${formatDurationMmSs(manualElapsedSecs)}`}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                <div
                  className={`p-2.5 rounded border ${
                    isSilentReceipt
                      ? 'bg-slate-900 border-slate-800'
                      : 'bg-white border-red-200'
                  }`}
                >
                  <div
                    className={`text-[10px] font-semibold uppercase tracking-wide ${
                      isSilentReceipt ? 'text-slate-400' : 'text-slate-500'
                    }`}
                  >
                    External Helpline Bridged
                  </div>
                  <div className="font-bold mt-0.5">{activeAlert.bridged_helpline}</div>
                  <div
                    className={`text-[11px] font-mono-tabular mt-0.5 ${
                      isSilentReceipt ? 'text-red-300' : 'text-red-700'
                    }`}
                  >
                    {activeAlert.sos_code} · {activeAlert.trigger_mode}
                  </div>
                </div>

                <div
                  className={`p-2.5 rounded border ${
                    isSilentReceipt
                      ? 'bg-slate-900 border-slate-800'
                      : 'bg-white border-red-200'
                  }`}
                >
                  <div
                    className={`text-[10px] font-semibold uppercase tracking-wide ${
                      isSilentReceipt ? 'text-slate-400' : 'text-slate-500'
                    }`}
                  >
                    Local Rapid Responder
                  </div>
                  <div className="font-bold mt-0.5">{activeAlert.shg_responder_name}</div>
                  <div
                    className={`text-[11px] mt-0.5 ${
                      isSilentReceipt ? 'text-slate-300' : 'text-slate-600'
                    }`}
                  >
                    {activeAlert.shg_responder_group} ·{' '}
                    <span className="font-mono-tabular">{activeAlert.shg_responder_phone}</span>
                  </div>
                </div>

                <div
                  className={`p-2.5 rounded border ${
                    isSilentReceipt
                      ? 'bg-slate-900 border-slate-800'
                      : 'bg-white border-red-200'
                  }`}
                >
                  <div
                    className={`text-[10px] font-semibold uppercase tracking-wide ${
                      isSilentReceipt ? 'text-slate-400' : 'text-slate-500'
                    }`}
                  >
                    {(activeAlert.caller_channel || getCallerChannelType(activeAlert.caller_phone)) ===
                    'PANCHAYAT_LANDLINE_PSTN'
                      ? 'Fixed PSTN Landline Location'
                      : 'Cell-Tower Ward Coordinates'}
                  </div>
                  <div className="font-semibold mt-0.5">{activeAlert.geo_coords_label}</div>
                  <div
                    className={`text-[11px] font-mono-tabular mt-0.5 ${
                      isSilentReceipt ? 'text-slate-400' : 'text-slate-600'
                    }`}
                  >
                    {activeAlert.cell_tower_id}
                  </div>
                </div>

                <div
                  className={`p-2.5 rounded border ${
                    isSilentReceipt
                      ? 'bg-red-950/70 border-red-700'
                      : 'bg-red-700 border-red-800 text-white'
                  }`}
                >
                  <div
                    className={`text-[10px] font-semibold uppercase tracking-wide ${
                      isSilentReceipt ? 'text-red-300' : 'text-red-100'
                    }`}
                  >
                    Command Escalation Status
                  </div>
                  <div className="font-bold mt-0.5">
                    BDO Un-suppressible Red Banner Armed
                  </div>
                  <div
                    className={`text-[11px] mt-0.5 ${
                      isSilentReceipt ? 'text-red-200' : 'text-red-100'
                    }`}
                  >
                    Live across BDO Block &amp; GP Secretary desks
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
