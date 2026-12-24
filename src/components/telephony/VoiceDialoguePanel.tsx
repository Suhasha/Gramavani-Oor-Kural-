import { useEffect, useRef } from 'react';
import {
  AudioWaveform,
  BookOpen,
  CheckCircle2,
  Download,
  FileText,
  Languages,
  Mic,
  MicOff,
  Phone,
  RotateCcw,
  Send,
  Siren,
  Smartphone,
  Volume2,
  ArrowRight,
} from 'lucide-react';
import type {
  Citizen,
  LandlinePreregistration,
  NlpExtractionResult,
  ResolvedLocation,
  Ticket,
} from '../../types/gramavani';
import type { PcmAudioMetrics } from '../../utils/audioEngine';
import {
  downloadLandlineAcknowledgementPdf,
  downloadPcnCardPdf,
} from '../../utils/pdfGenerator';
import { useV3Theme } from '../../context/V3ThemeContext';
import type { CallStage } from './FeaturePhonePanel';

export interface DialogueEntry {
  id: string;
  speaker: 'AI' | 'CITIZEN' | 'SYSTEM';
  text: string;
  timestamp: string;
}

interface VoiceDialoguePanelProps {
  callStage: CallStage;
  dialogue: DialogueEntry[];
  aiSpeaking: boolean;
  micListening: boolean;
  interimTranscript: string;
  denoisedAudio: boolean;
  onToggleDenoise: () => void;
  audioMetrics: PcmAudioMetrics;
  onPlaySampleAudio: () => void;
  manualInput: string;
  onChangeManualInput: (val: string) => void;
  onSubmitManualInput: () => void;
  onStartListening: () => void;
  onStopListening: () => void;
  pendingExtraction: NlpExtractionResult | null;
  onConfirmComplaint: () => void;
  onRetryComplaint: () => void;
  submittingTicket: boolean;
  lastCreatedTicket: Ticket | null;
  lastTicketNotificationChannel?: 'MOBILE_SMS' | 'LANDLINE_VOICE_AND_SLIP' | null;
  newlyIssuedCard?: {
    citizen: Citizen;
    issuedPin: string;
    reason: 'REGISTRATION' | 'PIN_RESET';
  } | null;
  landlinePreregResult?: LandlinePreregistration | null;
  onOpenESevaiDesk?: () => void;
  activeCitizen?: Citizen | null;
  resolvedLocation?: ResolvedLocation | null;
  onOpenTriangulation: (ticketId: string) => void;
  language?: 'ta-IN' | 'en-IN';
  onChangeLanguage?: (lang: 'ta-IN' | 'en-IN') => void;
  isLandline?: boolean;
  postPinVoiceReady?: boolean;
  sosPhase?: string;
  infoDeskModeActive?: boolean;
  canUseOption5?: boolean;
  canUseSos9?: boolean;
  onTriggerOption5?: () => void;
  onTriggerSos9?: () => void;
  recognizedTamilHint?: { labelTa: string; labelEn: string } | null;
}

const STAGE_STEPS: { id: string; label: string; stages: CallStage[] }[] = [
  { id: 'greet', label: '1. AI Greeting', stages: ['RINGING', 'CALL_GREETING'] },
  {
    id: 'auth',
    label: '2. Voice / PIN Auth',
    stages: [
      'NEW_CONSENT',
      'NEW_OTP',
      'NEW_NAME',
      'NEW_WARD',
      'LANDLINE_PREREG_NAME',
      'LANDLINE_PREREG_CONFIRM_NAME',
      'LANDLINE_PREREG_AGE',
      'LANDLINE_PREREG_CONFIRM_AGE',
      'LANDLINE_PREREG_WARD',
      'LANDLINE_PREREG_CONFIRM_WARD',
      'EXISTING_PCN',
      'EXISTING_PIN',
      'PIN_LOCKED_RECOVERY',
      'UNLOCK_OTP_VERIFY',
      'AUTHENTICATED_MENU',
    ],
  },
  { id: 'record', label: '3. Speak Grievance', stages: ['RECORD_COMPLAINT'] },
  { id: 'confirm', label: '4. Read-Back Confirm', stages: ['CONFIRM_COMPLAINT'] },
  { id: 'done', label: '5. Ticket Issued', stages: ['COMPLETE'] },
];

export function VoiceDialoguePanel({
  callStage,
  dialogue,
  aiSpeaking,
  micListening,
  interimTranscript,
  denoisedAudio,
  onToggleDenoise,
  audioMetrics,
  onPlaySampleAudio,
  manualInput,
  onChangeManualInput,
  onSubmitManualInput,
  onStartListening,
  onStopListening,
  pendingExtraction,
  onConfirmComplaint,
  onRetryComplaint,
  submittingTicket,
  lastCreatedTicket,
  lastTicketNotificationChannel,
  newlyIssuedCard,
  landlinePreregResult,
  onOpenESevaiDesk,
  activeCitizen,
  resolvedLocation,
  onOpenTriangulation,
  language = 'ta-IN',
  onChangeLanguage,
  isLandline = false,
  postPinVoiceReady = false,
  sosPhase = 'IDLE',
  infoDeskModeActive = false,
  canUseOption5 = false,
  canUseSos9 = false,
  onTriggerOption5,
  onTriggerSos9,
  recognizedTamilHint = null,
}: VoiceDialoguePanelProps) {
  const { isDark } = useV3Theme();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const feedEndRef = useRef<HTMLDivElement | null>(null);
  const micGatePollRef = useRef<number | null>(null);

  // Passive Browser Keep-Alive Heartbeat (Fix #2):
  // Checks every 3000ms if Chromium paused speechSynthesis mid-utterance and resumes it cleanly.
  useEffect(() => {
    if (callStage === 'IDLE') return;
    const heartbeat = window.setInterval(() => {
      try {
        if (
          typeof window !== 'undefined' &&
          'speechSynthesis' in window &&
          window.speechSynthesis.paused
        ) {
          window.speechSynthesis.resume();
        }
      } catch {
        // Ignore browser speechSynthesis restrictions
      }
    }, 3000);
    return () => window.clearInterval(heartbeat);
  }, [callStage]);

  useEffect(() => {
    return () => {
      if (micGatePollRef.current !== null) {
        window.clearInterval(micGatePollRef.current);
        micGatePollRef.current = null;
      }
    };
  }, []);

  // True Speech-Completion Mic Gate (Fix #2):
  // Polls window.speechSynthesis.speaking || pending every 150ms and only starts mic
  // after BOTH are false continuously for 600ms.
  const handleSpeechGatedStartListening = () => {
    if (micGatePollRef.current !== null) {
      window.clearInterval(micGatePollRef.current);
      micGatePollRef.current = null;
    }
    let quietMs = 0;
    micGatePollRef.current = window.setInterval(() => {
      let synthBusy = false;
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          synthBusy = window.speechSynthesis.speaking || window.speechSynthesis.pending;
        } catch {
          synthBusy = false;
        }
      }
      if (synthBusy) {
        quietMs = 0;
        return;
      }
      quietMs += 150;
      if (quietMs >= 600) {
        if (micGatePollRef.current !== null) {
          window.clearInterval(micGatePollRef.current);
          micGatePollRef.current = null;
        }
        onStartListening();
      }
    }, 150);
  };

  const handleStopListeningClean = () => {
    if (micGatePollRef.current !== null) {
      window.clearInterval(micGatePollRef.current);
      micGatePollRef.current = null;
    }
    onStopListening();
  };

  // Draw genuine measured PCM waveform preview onto Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = isDark ? '#0b1424' : '#F8FAFC';
    ctx.fillRect(0, 0, w, h);

    // Center axis hairline
    ctx.strokeStyle = isDark ? '#1e293b' : '#E2E8F0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();

    const pts = audioMetrics.waveformPreview;
    if (!pts.length) return;

    ctx.strokeStyle = denoisedAudio
      ? isDark
        ? '#38bdf8'
        : '#1D4ED8'
      : isDark
        ? '#fbbf24'
        : '#B45309';
    ctx.lineWidth = 1.75;
    ctx.beginPath();
    const stepX = w / Math.max(pts.length - 1, 1);
    for (let i = 0; i < pts.length; i++) {
      const x = i * stepX;
      const y = h / 2 - pts[i] * (h * 0.95);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }, [audioMetrics, denoisedAudio, isDark]);

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [dialogue.length]);

  const activeStageIndex = STAGE_STEPS.findIndex((s) => s.stages.includes(callStage));
  const isSosDiverted =
    sosPhase === 'CAPTURING_DANGER_DETAILS' ||
    sosPhase === 'KEYPAD_9_MENU' ||
    sosPhase === 'DISPATCHED_LIVE_PROCESS';
  const isSosInteractive = sosPhase === 'CONFIRMING_EMERGENCY' || isSosDiverted;

  return (
    <div
      className={`gv-glass-hero rounded-xl p-5 flex flex-col justify-between space-y-4 h-full transition-shadow duration-300 ${
        isSosInteractive ? 'gv-sos-beacon' : ''
      }`}
    >
      {/* Header + Explicit AI Disclosure + Live Reactive Voice-AI Presence */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200/80 dark:border-slate-700/70">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Hands-Free Speaking-First Voice Dialogue & 8 kHz PCM DSP
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              AI disclosure active: Half-duplex mic pauses during AI speech and listens automatically 500ms after
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs font-semibold">
            {aiSpeaking && (
              <span className="gv-ai-aura-badge inline-flex items-center gap-2.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-cyan-50 via-emerald-50 to-sky-50 dark:from-cyan-950/90 dark:via-emerald-950/90 dark:to-sky-950/90 text-teal-950 dark:text-cyan-100 border border-cyan-300/90 dark:border-cyan-400/60">
                <span className="gv-eq-wave" aria-hidden="true">
                  <span className="gv-eq-bar" />
                  <span className="gv-eq-bar" />
                  <span className="gv-eq-bar" />
                  <span className="gv-eq-bar" />
                  <span className="gv-eq-bar" />
                  <span className="gv-eq-bar" />
                  <span className="gv-eq-bar" />
                </span>
                <span>🔊 AI Speaking (Mic Paused)</span>
              </span>
            )}
            {!aiSpeaking && micListening && (
              <span className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-lg bg-emerald-50/95 dark:bg-emerald-950/85 text-emerald-900 dark:text-emerald-100 border border-emerald-400/80 dark:border-emerald-400/60 shadow-xs">
                <span className="gv-mic-sonar-wrap" aria-hidden="true">
                  <span className="gv-mic-sonar-ring" />
                  <span className="gv-mic-sonar-ring gv-mic-sonar-ring-2" />
                  <span className="gv-mic-sonar-ring gv-mic-sonar-ring-3" />
                  <Mic className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-300 relative z-10" />
                </span>
                <span>🎙️ Listening Now — Speak in Tamil / English</span>
              </span>
            )}
            {!aiSpeaking && !micListening && callStage !== 'IDLE' && (
              <span className="gv-glass-panel inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-slate-800 dark:text-slate-100 gv-tabular-num">
                <span className="gv-pulse-dot text-sky-500" aria-hidden="true" />
                {callStage}
              </span>
            )}
          </div>
        </div>

        {/* Call Progress Strip */}
        <div className="grid grid-cols-5 gap-1.5 text-[11px]">
          {STAGE_STEPS.map((st, idx) => {
            const isCurrent = idx === activeStageIndex;
            const isDone = activeStageIndex > idx || callStage === 'COMPLETE';
            return (
              <div
                key={st.id}
                className={`px-2 py-1.5 rounded-md border text-center font-medium truncate transition-all ${
                  isCurrent
                    ? 'gv-pill-active border-transparent font-semibold'
                    : isDone
                      ? 'bg-emerald-50/90 dark:bg-emerald-950/45 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-700/60'
                      : 'gv-glass-panel text-slate-500 dark:text-slate-400'
                }`}
              >
                {st.label}
              </div>
            );
          })}
        </div>

        {/* Diverted Emergency SOS Track Banner (ONLY shown when SOS is confirmed/active; ZERO clutter in normal Landline flow) */}
        {isSosDiverted && (
          <div className="rounded-md border-2 border-red-600 bg-red-950 text-white px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 font-extrabold">
              <Siren className="w-4 h-4 text-red-300 shrink-0 animate-pulse" />
              <span>
                🚨 EMERGENCY SOS MODE (
                {isLandline ? 'PANCHAYAT LANDLINE PSTN' : '2G MOBILE · CELL-TOWER LAC'})
              </span>
            </div>
            <span className="text-[11px] text-red-200 font-medium">
              Normal complaint prompts halted · Live voice mirrored to SOS Lifeline Box
            </span>
          </div>
        )}

        {/* Voice-First Active Call & Post-PIN Unified Menu Bar (Hidden when SOS has diverted the chat) */}
        {!isSosDiverted &&
          (callStage === 'AUTHENTICATED_MENU' ||
            callStage === 'RECORD_COMPLAINT' ||
            callStage === 'STATUS_READ_MENU' ||
            callStage === 'CALL_GREETING' ||
            callStage === 'PENDING_VERIFICATION_PROMPT' ||
            callStage === 'WARD_ALERT_BROADCAST') && (
          <div
            className={`rounded-md border p-2.5 space-y-2 text-[11px] ${
              postPinVoiceReady ||
              callStage === 'AUTHENTICATED_MENU' ||
              callStage === 'RECORD_COMPLAINT'
                ? 'bg-emerald-50/80 border-emerald-300 text-emerald-950'
                : 'bg-blue-50/70 border-blue-200 text-blue-950'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5 font-semibold">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-slate-300 text-slate-800 text-[10px] font-bold">
                  {isLandline ? (
                    <>
                      <Phone className="w-3 h-3 text-teal-700" />
                      Panchayat Landline 044
                    </>
                  ) : (
                    <>
                      <Smartphone className="w-3 h-3 text-blue-700" />
                      2G Mobile
                    </>
                  )}
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-bold text-[10px] ${
                    postPinVoiceReady ||
                    callStage === 'AUTHENTICATED_MENU' ||
                    callStage === 'RECORD_COMPLAINT'
                      ? 'bg-emerald-700 text-white'
                      : 'bg-blue-700 text-white'
                  }`}
                >
                  <Mic className="w-3 h-3" />
                  Voice Speaking + Typing BOTH Active ({language === 'ta-IN' ? 'தமிழ் ta-IN' : 'English en-IN'})
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {canUseOption5 && onTriggerOption5 && (
                  <button
                    type="button"
                    onClick={onTriggerOption5}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-bold rounded bg-emerald-700 hover:bg-emerald-800 text-white transition-colors cursor-pointer"
                  >
                    <BookOpen className="w-3 h-3" />
                    Press 5 · Info Desk
                  </button>
                )}
                {canUseSos9 && onTriggerSos9 && (
                  <button
                    type="button"
                    onClick={onTriggerSos9}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-bold rounded bg-red-700 hover:bg-red-800 text-white transition-colors cursor-pointer"
                  >
                    <Siren className="w-3 h-3" />
                    Press 9 · SOS
                  </button>
                )}
              </div>
            </div>

            <div className="text-[11px] leading-snug">
              {callStage === 'CALL_GREETING' ? (
                isLandline ? (
                  <span>
                    <strong>Landline Menu:</strong> <strong>1</strong> New User Pre-Reg (e-Sevai OTP) ·{' '}
                    <strong>2</strong> Existing PCN+PIN · <strong>5</strong> Public Info &amp; Budget Desk (Zero-PIN) ·{' '}
                    <strong>9</strong> Emergency SOS
                  </span>
                ) : (
                  <span>
                    <strong>Opening Menu:</strong> <strong>1</strong> New Citizen Registration ·{' '}
                    <strong>2</strong> Existing PCN+PIN · <strong>5</strong> Public Info &amp; Budget Desk (Zero-PIN) ·{' '}
                    <strong>9</strong> Emergency SOS
                  </span>
                )
              ) : isLandline ? (
                <span>
                  <strong>Post-PIN Voice/DTMF Menu:</strong> <strong>1</strong> New Complaint ·{' '}
                  <strong>2</strong> Status · <strong>4</strong> Co-Sign · <strong>5</strong> Info &amp; Budget Desk ·{' '}
                  <strong>9</strong> Emergency SOS — or speak directly in Tamil/English!
                </span>
              ) : (
                <span>
                  <strong>Post-PIN Voice/DTMF Menu:</strong> <strong>1</strong> New Complaint ·{' '}
                  <strong>2</strong> Status · <strong>3</strong> Family · <strong>4</strong> Co-Sign ·{' '}
                  <strong>5</strong> Info &amp; Budget Desk · <strong>9</strong> SOS — or speak directly in Tamil/English!
                </span>
              )}
            </div>
          </div>
        )}

        {/* Real Float32 PCM Band-Pass & Spectral Noise Reduction Telemetry */}
        <div className="gv-glass-panel rounded-lg p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100">
              <AudioWaveform className="w-4 h-4 text-blue-700 dark:text-sky-400" />
              Interactive 300–3400 Hz Telephony Band-Pass Filter Demo (Synthetic Signal)
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onPlaySampleAudio}
                className="px-2.5 py-1 text-[11px] font-semibold bg-white/90 dark:bg-slate-800/90 border border-slate-300 dark:border-slate-600 hover:border-slate-400 dark:hover:border-slate-500 text-slate-800 dark:text-slate-100 rounded-md cursor-pointer transition-colors"
              >
                Play 8 kHz PCM Sample
              </button>
              <button
                type="button"
                onClick={onToggleDenoise}
                className={`px-2.5 py-1 text-[11px] font-semibold rounded-md border transition-colors cursor-pointer ${
                  denoisedAudio
                    ? 'bg-blue-700 dark:bg-sky-500 text-white dark:text-slate-950 border-blue-700 dark:border-sky-400'
                    : 'bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 border-amber-300 dark:border-amber-600/60'
                }`}
              >
                Denoising: {denoisedAudio ? 'ON' : 'OFF'}
              </button>
            </div>
          </div>

          <canvas
            ref={canvasRef}
            width={520}
            height={52}
            className="w-full h-[52px] rounded-md border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-950"
          />

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono-tabular text-slate-700 dark:text-slate-300">
            <div>
              <span className="text-slate-500 dark:text-slate-400">Speech RMS:</span> {audioMetrics.rmsSignal}
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400">Noise RMS:</span>{' '}
              {denoisedAudio ? audioMetrics.rmsNoiseAfter : audioMetrics.rmsNoiseBefore}
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400">SNR:</span> {audioMetrics.snrBeforeDb} →{' '}
              <strong className={denoisedAudio ? 'text-blue-700 dark:text-sky-400' : 'text-amber-700 dark:text-amber-400'}>
                {audioMetrics.snrAfterDb} dB
              </strong>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400">Measured Gain:</span>{' '}
              <strong className="text-emerald-700 dark:text-emerald-400">+{audioMetrics.snrGainDb} dB</strong>
            </div>
          </div>
        </div>
      </div>

      {/* Live Spoken Conversation Transcript Feed */}
      <div
        className={`flex-1 overflow-y-auto space-y-2 max-h-[230px] min-h-[160px] pr-1 border rounded-lg p-3 ${
          isSosDiverted
            ? 'border-red-400 dark:border-red-500/70 bg-red-50/45 dark:bg-red-950/35'
            : 'gv-glass-panel'
        }`}
      >
        {dialogue.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center text-xs text-slate-500 dark:text-slate-400 py-8">
            <p className="font-semibold text-slate-700 dark:text-slate-200">
              Press “Dial 1800” on the feature phone or choose a Live Scenario above.
            </p>
            <p className="mt-1 max-w-md">
              Oor-Kural will ring, speak the Tamil/English AI greeting aloud, verify your unique PCN &amp;
              PIN (or register a new caller via SMS OTP), capture your grievance, and read it back before filing.
            </p>
          </div>
        ) : (
          dialogue.map((item) => (
            <div
              key={item.id}
              className={`p-2.5 rounded-lg text-xs leading-relaxed border ${
                item.speaker === 'AI'
                  ? 'bg-white/90 dark:bg-slate-900/80 border-blue-200/90 dark:border-sky-500/35 text-slate-900 dark:text-slate-100'
                  : item.speaker === 'CITIZEN'
                    ? 'bg-emerald-50/80 dark:bg-emerald-950/45 border-emerald-200 dark:border-emerald-500/35 text-slate-900 dark:text-emerald-50 ml-6'
                    : 'bg-slate-100/80 dark:bg-slate-800/65 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              <div className="flex items-center justify-between text-[10px] font-semibold mb-0.5">
                <span
                  className={
                    item.speaker === 'AI'
                      ? 'text-blue-700 dark:text-sky-300'
                      : item.speaker === 'CITIZEN'
                        ? 'text-emerald-800 dark:text-emerald-300'
                        : 'text-slate-600 dark:text-slate-300'
                  }
                >
                  {item.speaker === 'AI'
                    ? 'Oor-Kural AI Assistant'
                    : item.speaker === 'CITIZEN'
                      ? 'Citizen Voice / DTMF'
                      : 'Telephony Engine'}
                </span>
                <span className="gv-tabular-num text-slate-500 dark:text-slate-400">{item.timestamp}</span>
              </div>
              <div>{item.text}</div>
            </div>
          ))
        )}

        {interimTranscript && (
          <div className="p-2 rounded bg-emerald-50 dark:bg-emerald-950/65 border border-emerald-300 dark:border-emerald-500/50 text-xs text-emerald-950 dark:text-emerald-100 italic">
            Hearing: “{interimTranscript}”
          </div>
        )}
        <div ref={feedEndRef} />
      </div>

      {/* Compact In-Conversation Download PCN & PIN Card (.pdf) right after Registration or OTP Unlock */}
      {newlyIssuedCard && (
        <div className="rounded-md border border-blue-300 bg-blue-50/80 p-3 flex flex-wrap items-center justify-between gap-2.5 text-xs">
          <div className="space-y-0.5">
            <div className="font-semibold text-blue-950 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-blue-700 shrink-0" />
              {newlyIssuedCard.reason === 'PIN_RESET'
                ? 'Account Unlocked & Fresh 4-Digit Voice PIN Issued'
                : 'New Permanent Citizen Number (PCN) & 4-Digit Voice PIN Ready'}
            </div>
            <div className="text-[11px] text-blue-900 font-mono-tabular">
              {newlyIssuedCard.citizen.full_name} · <strong>{newlyIssuedCard.citizen.pcn}</strong> ·
              Ward {newlyIssuedCard.citizen.ward_number} · PIN:{' '}
              <strong className="text-blue-800">{newlyIssuedCard.issuedPin}</strong>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              downloadPcnCardPdf(newlyIssuedCard.citizen, newlyIssuedCard.issuedPin)
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-blue-700 hover:bg-blue-800 text-white rounded-md whitespace-nowrap transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Download PCN &amp; PIN Card (.pdf)
          </button>
        </div>
      )}

      {/* Compact Landline Pre-Registration 4-Digit e-Sevai OTP Summary Card (Zero SMS) */}
      {landlinePreregResult && (
        <div className="rounded-md border border-emerald-300 bg-emerald-50/90 p-3.5 space-y-2.5 text-xs text-emerald-950">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-semibold text-emerald-950 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              4-Digit e-Sevai Pre-Registration OTP Ready (Zero SMS)
            </div>
            <div className="px-2.5 py-1 rounded bg-white border border-emerald-400 font-mono-tabular text-base font-bold tracking-widest text-emerald-900">
              {landlinePreregResult.otp_code}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-white border border-emerald-200 rounded p-2 text-[11px]">
            <div>
              <div className="text-slate-500">Full Name</div>
              <div className="font-semibold text-slate-900 truncate">
                {landlinePreregResult.full_name}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Age</div>
              <div className="font-semibold font-mono-tabular text-slate-900">
                {landlinePreregResult.age} yrs
              </div>
            </div>
            <div>
              <div className="text-slate-500">Ward</div>
              <div className="font-semibold font-mono-tabular text-slate-900">
                Ward {landlinePreregResult.ward_number}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Panchayat</div>
              <div className="font-semibold text-slate-900 truncate">
                {landlinePreregResult.panchayat_name}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-emerald-900">
            <span>
              Give OTP <strong className="font-mono-tabular">{landlinePreregResult.otp_code}</strong>{' '}
              at the <strong>e-Sevai Maiyam</strong> to auto-fill details and receive your PCN &amp;
              PIN card.
            </span>
            {onOpenESevaiDesk && (
              <button
                type="button"
                onClick={onOpenESevaiDesk}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-emerald-800 hover:bg-emerald-900 text-white rounded whitespace-nowrap transition-colors"
              >
                Open e-Sevai Desk
                <ArrowRight className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Mandatory Read-Back Confirmation Box (CONFIRM_COMPLAINT — suppressed when SOS diverted) */}
      {!isSosDiverted && callStage === 'CONFIRM_COMPLAINT' && pendingExtraction && (
        <div className="bg-blue-50 border border-blue-300 rounded-md p-3.5 space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-blue-900">
              Mandatory Spoken Read-Back Confirmation ({pendingExtraction.engine})
            </span>
            <span className="font-mono-tabular font-semibold text-blue-700">
              {pendingExtraction.pai_indicator_code} · Ward {pendingExtraction.ward_number}
            </span>
          </div>
          <p className="text-slate-800 leading-relaxed">
            <strong>Extracted Summary:</strong> {pendingExtraction.summary_en}
          </p>
          <p className="text-slate-600 text-[11px]">
            Matched GIS Asset: <strong>{pendingExtraction.matched_asset_name}</strong> · Speak “Yes / ஆமாம்”
            or press 1 to submit; speak “No / இல்லை” or press 2 to re-record.
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              disabled={submittingTicket}
              onClick={onConfirmComplaint}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white rounded-md"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {submittingTicket ? 'Submitting & Triangulating...' : 'Confirm & File Ticket (Press 1)'}
            </button>
            <button
              type="button"
              disabled={submittingTicket}
              onClick={onRetryComplaint}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white border border-slate-300 hover:border-slate-400 text-slate-800 rounded-md"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Re-Record Complaint (Press 2)
            </button>
          </div>
        </div>
      )}

      {/* Newly Created Ticket Jump Banner + Landline Acknowledgement Slip PDF Card */}
      {lastCreatedTicket && callStage === 'COMPLETE' && (
        <div className="space-y-2.5">
          {lastTicketNotificationChannel === 'LANDLINE_VOICE_AND_SLIP' && (
            <div className="rounded-md border border-teal-300 bg-teal-50/80 p-3.5 space-y-2 text-xs text-teal-950">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1.5 font-semibold text-teal-900">
                  <FileText className="w-4 h-4 text-teal-700 shrink-0" />
                  Panchayat Landline Voice-Callback &amp; Acknowledgement Slip
                </div>
                <span className="font-mono-tabular text-[11px] font-semibold text-teal-800">
                  {lastCreatedTicket.ticket_id}
                </span>
              </div>
              <p className="text-[11px] text-teal-900 leading-relaxed">
                <strong>Landline Channel:</strong> Automated Tamil Voice Callback + e-Sevai / Gramin
                Dak Sevak Slip Queued (no mobile SMS required). Status check: Dial{' '}
                <span className="font-mono-tabular font-semibold">1800-425-6000</span> → Press{' '}
                <strong>2</strong> (Existing PCN) → Press <strong>2</strong> (Check Status).
              </p>
              <button
                type="button"
                onClick={() =>
                  downloadLandlineAcknowledgementPdf(
                    lastCreatedTicket,
                    activeCitizen,
                    resolvedLocation
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-teal-800 hover:bg-teal-900 text-white rounded-md transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                Download Landline Acknowledgement Slip (.pdf)
              </button>
            </div>
          )}

          <div
            className={`rounded-md border p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs ${
              lastCreatedTicket.status === 'HOLD_NEEDS_CORROBORATION'
                ? 'bg-amber-50 border-amber-300 text-amber-950'
                : 'bg-emerald-50 border-emerald-300 text-emerald-950'
            }`}
          >
            <div>
              <div className="font-semibold">
                Ticket {lastCreatedTicket.ticket_id} Filed ({lastCreatedTicket.status})
              </div>
              <div className="text-[11px] opacity-90 mt-0.5">
                {lastCreatedTicket.pai_indicator_code} · Routed to{' '}
                {lastCreatedTicket.nearest_gp_name} ·{' '}
                {lastTicketNotificationChannel === 'LANDLINE_VOICE_AND_SLIP'
                  ? 'Landline Voice Callback & Printable Slip Ready'
                  : 'Receipt SMS delivered to Live Inbox'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onOpenTriangulation(lastCreatedTicket.ticket_id)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-md whitespace-nowrap"
            >
              Inspect Truth Triangulation Map
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Recognized Colloquial Tamil Normal Complaint Hint */}
      {recognizedTamilHint && (
        <div className="rounded-md border border-emerald-300 bg-emerald-50 px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-emerald-950">
          <span className="font-semibold inline-flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
            தமிழ் புகார் அடையாளம்: <strong>{recognizedTamilHint.labelTa}</strong> ·{' '}
            <span className="text-emerald-800">{recognizedTamilHint.labelEn}</span>
          </span>
          <span className="font-mono-tabular text-[10px] text-emerald-700">
            Tamil NLU Parity Active
          </span>
        </div>
      )}

      {/* Live Mic Trigger + Instant Tamil/English Speech Toggle + Always-Active Typing Box */}
      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/80 dark:border-slate-700/70">
        <button
          type="button"
          disabled={
            aiSpeaking ||
            ((callStage === 'IDLE' || callStage === 'COMPLETE') &&
              !isSosInteractive &&
              !infoDeskModeActive)
          }
          onClick={micListening ? handleStopListeningClean : handleSpeechGatedStartListening}
          className={`inline-flex items-center gap-1.5 px-3.5 h-9 text-xs font-bold rounded-md transition-all whitespace-nowrap disabled:opacity-45 cursor-pointer ${
            aiSpeaking
              ? 'bg-blue-700 text-white'
              : micListening
                ? 'bg-red-700 hover:bg-red-800 text-white ring-2 ring-red-300 dark:ring-red-500/50'
                : 'bg-emerald-700 hover:bg-emerald-800 text-white'
          }`}
        >
          {aiSpeaking ? (
            <>
              <Volume2 className="w-3.5 h-3.5" />
              Mic Paused (AI Speaking)
            </>
          ) : micListening ? (
            <>
              <MicOff className="w-3.5 h-3.5" />
              Stop Mic
            </>
          ) : (
            <>
              <Mic className="w-3.5 h-3.5" />
              {language === 'ta-IN' ? 'Speak Now (தமிழ்)' : 'Speak Now (EN)'}
            </>
          )}
        </button>

        {/* Instant 1-Click Speech Recognition Language Toggle (ta-IN / en-IN) */}
        {onChangeLanguage && (
          <div
            role="group"
            aria-label="Speech Recognition Language"
            className="inline-flex items-center rounded-md border border-slate-300 dark:border-slate-700 bg-slate-100/90 dark:bg-slate-800/85 p-0.5 h-9 text-[11px] font-semibold shrink-0"
          >
            <span className="px-1.5 text-slate-500 dark:text-slate-400 inline-flex items-center" title="Voice Recognition Language">
              <Languages className="w-3.5 h-3.5" />
            </span>
            <button
              type="button"
              onClick={() => onChangeLanguage('ta-IN')}
              className={`px-2 h-7 rounded transition-all cursor-pointer ${
                language === 'ta-IN'
                  ? 'gv-pill-active shadow-2xs'
                  : 'text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              தமிழ் (ta-IN)
            </button>
            <button
              type="button"
              onClick={() => onChangeLanguage('en-IN')}
              className={`px-2 h-7 rounded transition-all cursor-pointer ${
                language === 'en-IN'
                  ? 'gv-pill-active shadow-2xs'
                  : 'text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              EN (en-IN)
            </button>
          </div>
        )}

        <input
          type="text"
          value={manualInput}
          disabled={callStage === 'IDLE'}
          onChange={(e) => onChangeManualInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && manualInput.trim()) onSubmitManualInput();
          }}
          placeholder={
            callStage === 'IDLE'
              ? 'Dial 1800-425-6000 to start speaking...'
              : language === 'ta-IN'
                ? 'தமிழ் / Tanglish / English-இல் பேசவும் அல்லது தட்டச்சு செய்யவும் (புகார், பட்ஜெட், SOS)...'
                : 'Speak aloud or type complaint, budget question, or SOS in Tamil / English...'
          }
          className="flex-1 min-w-[200px] h-9 px-3 text-xs border border-slate-300 dark:border-slate-700 rounded-md bg-white/95 dark:bg-slate-900/90 text-slate-900 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 disabled:bg-slate-100 dark:disabled:bg-slate-800/70"
        />

        <button
          type="button"
          disabled={callStage === 'IDLE' || !manualInput.trim()}
          onClick={onSubmitManualInput}
          className="inline-flex items-center gap-1.5 px-3.5 h-9 text-xs font-semibold bg-blue-700 hover:bg-blue-800 disabled:opacity-40 text-white rounded-md whitespace-nowrap cursor-pointer transition-colors"
        >
          <Send className="w-3.5 h-3.5" />
          Send Speech
        </button>
      </div>
    </div>
  );
}
