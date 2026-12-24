import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FilePlus2,
  Landmark,
  Languages,
  Mic,
  MicOff,
  Phone,
  PhoneCall,
  Send,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  FiledDisclosureReceipt,
  InfoDeskQueryResult,
  InfoDeskTopicType,
  V3CallInfoDeskBridgeHandle,
} from '../../hooks/useV3CallInfoDeskBridge';
import {
  startLiveSpeechRecognition,
  type SpeechRecognitionHandle,
} from '../../utils/audioEngine';

interface InfoDeskSummaryStats {
  total_queries: number;
  grounded_verified_count: number;
  refusal_protected_count: number;
  disclosure_demands_open: number;
  disclosure_demands_resolved: number;
  published_wards_count: number;
}

interface PanchayatInfoDeskPanelProps {
  liveBridge?: V3CallInfoDeskBridgeHandle;
  language?: 'ta-IN' | 'en-IN';
  onChangeLanguage?: (lang: 'ta-IN' | 'en-IN') => void;
}

function speakTamilReadout(textTa: string, textEn: string): void {
  try {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const content = textTa || textEn;
    if (!content) return;
    const utter = new SpeechSynthesisUtterance(content);
    utter.lang = textTa ? 'ta-IN' : 'en-IN';
    utter.rate = 0.98;
    utter.volume = 0.92;
    window.speechSynthesis.speak(utter);
  } catch {
    // Non-fatal fallback if browser blocks speechSynthesis
  }
}

function stopBrowserSpeech(): void {
  try {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  } catch {
    // Ignore speechSynthesis errors
  }
}

export function PanchayatInfoDeskPanel({
  liveBridge,
  language = 'ta-IN',
  onChangeLanguage,
}: PanchayatInfoDeskPanelProps) {
  const [expanded, setExpanded] = useState(false);
  const [questionInput, setQuestionInput] = useState('');
  const [speakTamilEnabled, setSpeakTamilEnabled] = useState(true);
  const [stats, setStats] = useState<InfoDeskSummaryStats | null>(null);
  const [localResult, setLocalResult] = useState<InfoDeskQueryResult | null>(null);
  const [localReceipt, setLocalReceipt] = useState<FiledDisclosureReceipt | null>(null);
  const [localBusy, setLocalBusy] = useState(false);
  const [localFiling, setLocalFiling] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [localLang, setLocalLang] = useState<'ta-IN' | 'en-IN'>(language);
  const [localMicListening, setLocalMicListening] = useState(false);
  const [localInterim, setLocalInterim] = useState('');
  const localRecRef = useRef<SpeechRecognitionHandle | null>(null);

  const effectiveLang = onChangeLanguage ? language : localLang;
  const handleSetLang = (next: 'ta-IN' | 'en-IN') => {
    setLocalLang(next);
    onChangeLanguage?.(next);
  };

  useEffect(() => {
    setLocalLang(language);
  }, [language]);

  useEffect(() => {
    return () => {
      localRecRef.current?.stop();
    };
  }, []);

  const loadStats = useCallback(async () => {
    try {
      const resp = await fetch('/api/v3/infodesk/summary');
      if (resp.ok) {
        const data = (await resp.json()) as { stats?: InfoDeskSummaryStats };
        if (data.stats) setStats(data.stats);
      }
    } catch {
      // Non-fatal telemetry load failure
    }
  }, []);

  useEffect(() => {
    void loadStats();
    const onUpdated = () => {
      void loadStats();
    };
    window.addEventListener('gv:infodesk-updated', onUpdated);
    return () => {
      window.removeEventListener('gv:infodesk-updated', onUpdated);
    };
  }, [loadStats]);

  // Auto-expand automatically whenever a live call triggers a Press-5 / voice transparency query
  useEffect(() => {
    if (liveBridge && liveBridge.autoExpandCounter > 0) {
      setExpanded(true);
    }
  }, [liveBridge?.autoExpandCounter]);

  const activeResult = liveBridge?.lastResult ?? localResult;
  const activeReceipt = liveBridge?.lastFiledReceipt ?? localReceipt;
  const busyQuery = Boolean(liveBridge?.isQuerying || localBusy);
  const busyFiling = Boolean(liveBridge?.isFilingDemand || localFiling);
  const errorMsg = liveBridge?.bridgeError ?? localError;

  const executeQuery = async (params: {
    query_text: string;
    topic_type?: InfoDeskTopicType;
    ward_number?: number;
  }) => {
    setLocalError(null);
    setLocalReceipt(null);
    setExpanded(true);

    if (liveBridge) {
      const res = await liveBridge.runGroundedQuery({
        query_text: params.query_text,
        topic_type: params.topic_type,
        ward_number: params.ward_number,
        speakReadout: false,
        triggered_via: 'PANEL_BUTTON',
      });
      if (res && speakTamilEnabled) {
        speakTamilReadout(res.answer_ta, res.answer_en);
      }
      return;
    }

    setLocalBusy(true);
    try {
      const resp = await fetch('/api/v3/infodesk/query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      const data = (await resp.json()) as InfoDeskQueryResult & { error?: string };
      if (!resp.ok || !data.ok) {
        setLocalError(data.error || 'Unable to query grounded Panchayat Info Desk.');
        return;
      }
      setLocalResult(data);
      window.dispatchEvent(new CustomEvent('gv:infodesk-updated'));
      if (speakTamilEnabled) {
        speakTamilReadout(data.answer_ta, data.answer_en);
      }
    } catch {
      setLocalError('Panchayat Info Desk server temporarily unreachable.');
    } finally {
      setLocalBusy(false);
    }
  };

  const handleSubmitQuestion = () => {
    const clean = questionInput.trim();
    if (!clean) return;
    void executeQuery({ query_text: clean });
  };

  const micListening = Boolean(liveBridge?.infoDeskMicListening || localMicListening);
  const interimTranscript = liveBridge?.infoDeskInterimTranscript || localInterim;

  const handleToggleVoiceMic = () => {
    if (liveBridge && liveBridge.isCallActive && liveBridge.infoDeskModeActive) {
      if (liveBridge.infoDeskMicListening) {
        liveBridge.stopInfoDeskMic();
      } else {
        liveBridge.startInfoDeskMic();
      }
      return;
    }

    if (localMicListening) {
      localRecRef.current?.stop();
      localRecRef.current = null;
      setLocalMicListening(false);
      setLocalInterim('');
      return;
    }

    setLocalError(null);
    setLocalMicListening(true);
    localRecRef.current = startLiveSpeechRecognition(
      effectiveLang,
      (transcript, isFinal) => {
        setLocalInterim(transcript);
        if (!isFinal) return;
        setLocalMicListening(false);
        setLocalInterim('');
        const clean = transcript.trim();
        if (!clean) return;
        setQuestionInput(clean);
        void executeQuery({ query_text: clean });
      },
      (err) => {
        setLocalMicListening(false);
        setLocalInterim('');
        setLocalError(err);
      },
      () => {
        setLocalMicListening(false);
        setLocalInterim('');
      }
    );
  };

  const handleFileDemand = async () => {
    if (!activeResult || activeResult.grounding_status !== 'UNPUBLISHED_REFUSAL') return;
    setLocalError(null);

    if (liveBridge) {
      await liveBridge.fileDisclosureDemand(speakTamilEnabled);
      return;
    }

    setLocalFiling(true);
    try {
      const resp = await fetch('/api/v3/infodesk/disclosure-demand', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ward_number: activeResult.ward_number,
          requested_topic: activeResult.requested_topic,
          caller_query_text: activeResult.query_text,
          linked_record_id: activeResult.linked_record_id,
        }),
      });
      const data = (await resp.json()) as {
        ok: boolean;
        error?: string;
        co_signed?: boolean;
        demand?: {
          demand_code: string;
          ward_number: number;
          requested_topic: string;
          co_sign_count: number;
          status: string;
          created_at: string;
        };
      };
      if (!resp.ok || !data.ok || !data.demand) {
        setLocalError(data.error || 'Unable to file Gram Sabha Public Disclosure Demand.');
        return;
      }
      setLocalReceipt({
        demand_code: data.demand.demand_code,
        ward_number: data.demand.ward_number,
        requested_topic: data.demand.requested_topic,
        co_sign_count: data.demand.co_sign_count,
        co_signed: Boolean(data.co_signed),
        status: data.demand.status,
        created_at: data.demand.created_at,
      });
      window.dispatchEvent(new CustomEvent('gv:infodesk-updated'));
    } catch {
      setLocalError('Unable to reach server to file Gram Sabha disclosure demand.');
    } finally {
      setLocalFiling(false);
    }
  };

  const isRefusal = activeResult?.grounding_status === 'UNPUBLISHED_REFUSAL';
  const isVerified = activeResult?.grounding_status === 'GROUNDED_VERIFIED';

  return (
    <section
      aria-label="Grounded Voice Panchayat Info and Budget Desk"
      className={`bg-white rounded-lg overflow-hidden shadow-xs transition-colors ${
        liveBridge?.infoDeskModeActive || liveBridge?.awaitingDisclosureConfirm
          ? 'border-2 border-emerald-600 ring-2 ring-emerald-100'
          : 'border border-emerald-300'
      }`}
    >
      {/* Compact Default Header */}
      <div className="px-4 py-3 bg-emerald-950 text-white flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-md bg-emerald-600/30 border border-emerald-400/50 flex items-center justify-center shrink-0">
            <BookOpen className="w-4 h-4 text-emerald-100" />
          </div>
          <div className="min-w-0">
            <h3 className="text-xs sm:text-sm font-bold tracking-tight truncate">
              Grounded Voice Panchayat Info &amp; Budget Desk (Press 5 · Mobile &amp; Landline Zero-PIN · v3.0G)
            </h3>
            <p className="text-[11px] text-emerald-200/90 truncate">
              {stats
                ? `${stats.grounded_verified_count} Verified Answers · ${stats.refusal_protected_count} Refusals Protected · ${stats.disclosure_demands_open} Gram Sabha Demands`
                : 'Live e-GramSwaraj snapshot verification & Gram Sabha Public Disclosure Loop'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 text-[11px]">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 font-bold bg-emerald-700/90 border border-emerald-400/70 text-emerald-50 rounded">
            <ShieldCheck className="w-3.5 h-3.5" />
            100% e-GramSwaraj Grounded · 0 Hallucinations
          </span>

          {liveBridge?.isCallActive &&
            !liveBridge.isDemoRunning &&
            !liveBridge.sosActive &&
            !liveBridge.isLandlinePreRegActive &&
            !liveBridge.isCollectingDigits && (
            <button
              type="button"
              onClick={() =>
                liveBridge.infoDeskModeActive
                  ? liveBridge.exitInfoDeskMode()
                  : liveBridge.activateInfoDeskMode(speakTamilEnabled)
              }
              className={`inline-flex items-center gap-1 px-2.5 py-1 font-bold rounded border transition-colors cursor-pointer ${
                liveBridge.infoDeskModeActive
                  ? 'bg-amber-400 text-slate-950 border-amber-300'
                  : 'bg-emerald-800 hover:bg-emerald-700 text-emerald-50 border-emerald-400/60'
              }`}
            >
              <PhoneCall className="w-3 h-3" />
              {liveBridge.infoDeskModeActive ? 'Press 5 · Active on Call' : 'Press 5 · Info Desk'}
            </button>
          )}

          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="inline-flex items-center gap-1 px-2.5 py-1 font-semibold bg-white/10 hover:bg-white/20 border border-emerald-300/40 text-emerald-50 rounded transition-colors cursor-pointer"
          >
            <span>{expanded ? 'Hide Press-5 Info Desk' : 'Open Press-5 Info Desk'}</span>
            {expanded ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Expandable Grounded Info Desk Workspace */}
      {expanded && (
        <div className="p-4 space-y-4 bg-white">
          {/* Live-Call Bridge Mode Banner (when active on call) */}
          {liveBridge?.infoDeskModeActive && (
            <div className="rounded-md bg-emerald-50 border border-emerald-300 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-950">
              <div className="flex flex-wrap items-center gap-2 font-semibold">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-emerald-300 text-emerald-900 text-[10px] font-bold">
                  {liveBridge.isLandline ? (
                    <>
                      <Phone className="w-3 h-3 text-teal-700" />
                      Panchayat Landline 044 (Zero-PIN)
                    </>
                  ) : (
                    <>
                      <Smartphone className="w-3 h-3 text-blue-700" />
                      2G Mobile
                    </>
                  )}
                </span>
                <PhoneCall className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>
                  Live Call <strong>Press 5 · Info Desk</strong> Active — Press keypad{' '}
                  <code className="font-mono-tabular font-bold">1–4</code> or speak any Ward budget /
                  Gram Sabha question in Tamil or English. Press{' '}
                  <code className="font-mono-tabular font-bold">0</code> to return to normal call.
                </span>
              </div>
              <button
                type="button"
                onClick={liveBridge.exitInfoDeskMode}
                className="px-2.5 py-1 text-[11px] font-semibold bg-white border border-emerald-300 hover:bg-emerald-100 text-emerald-900 rounded cursor-pointer"
              >
                Exit Press-5 Mode
              </button>
            </div>
          )}

          {/* 1. 1-Click Voice/Keypad Quick Queries */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wide text-slate-600">
                1-Click Voice / Keypad Quick Queries (Somangalam GP · e-GramSwaraj Grounded)
              </span>
              <button
                type="button"
                onClick={() => {
                  if (speakTamilEnabled) stopBrowserSpeech();
                  setSpeakTamilEnabled((v) => !v);
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold rounded border transition-colors cursor-pointer ${
                  speakTamilEnabled
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                    : 'bg-slate-50 border-slate-300 text-slate-600'
                }`}
              >
                {speakTamilEnabled ? (
                  <>
                    <Volume2 className="w-3.5 h-3.5 text-emerald-700" />
                    🔊 Speak Tamil Readout: ON
                  </>
                ) : (
                  <>
                    <VolumeX className="w-3.5 h-3.5 text-slate-500" />
                    Speak Tamil Readout: OFF
                  </>
                )}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              <button
                type="button"
                disabled={busyQuery}
                onClick={() =>
                  void executeQuery({
                    topic_type: 'WARD_BUDGET_WORKS',
                    ward_number: 4,
                    query_text: 'Ward 4 OHT motor budget & contractor details',
                  })
                }
                className="flex flex-col items-start gap-1 p-3 rounded-md border border-emerald-200 bg-emerald-50/60 hover:bg-emerald-100/70 text-left transition-colors disabled:opacity-50 cursor-pointer"
              >
                <span className="text-[10px] font-mono-tabular font-bold uppercase text-emerald-800">
                  Press 5 → 1 · Published ✓
                </span>
                <span className="text-xs font-bold text-slate-900">
                  Ward 4 Budget &amp; Contractor
                </span>
                <span className="text-[11px] text-slate-600">
                  ₹42,000 OHT Motor · Warranty Breach Lock
                </span>
              </button>

              <button
                type="button"
                disabled={busyQuery}
                onClick={() =>
                  void executeQuery({
                    topic_type: 'WARD_BUDGET_WORKS',
                    ward_number: 2,
                    query_text: 'Ward 2 storm-water drain works budget & retention status',
                  })
                }
                className="flex flex-col items-start gap-1 p-3 rounded-md border border-emerald-200 bg-emerald-50/60 hover:bg-emerald-100/70 text-left transition-colors disabled:opacity-50 cursor-pointer"
              >
                <span className="text-[10px] font-mono-tabular font-bold uppercase text-emerald-800">
                  Press 5 → 2 · Published ✓
                </span>
                <span className="text-xs font-bold text-slate-900">
                  Ward 2 Drain Works Budget
                </span>
                <span className="text-[11px] text-slate-600">
                  ₹36,000 Sanitation · 10% Retention Held
                </span>
              </button>

              <button
                type="button"
                disabled={busyQuery}
                onClick={() =>
                  void executeQuery({
                    topic_type: 'GRAM_SABHA_SCHEDULE',
                    ward_number: 0,
                    query_text: 'Next statutory Gram Sabha date and venue',
                  })
                }
                className="flex flex-col items-start gap-1 p-3 rounded-md border border-blue-200 bg-blue-50/60 hover:bg-blue-100/70 text-left transition-colors disabled:opacity-50 cursor-pointer"
              >
                <span className="text-[10px] font-mono-tabular font-bold uppercase text-blue-800">
                  Press 5 → 3 · Statutory ✓
                </span>
                <span className="text-xs font-bold text-slate-900">
                  Next Gram Sabha Date &amp; Venue
                </span>
                <span className="text-[11px] text-slate-600">
                  Jan 26, 2027 · 11:00 AM · PUPS Ground
                </span>
              </button>

              <button
                type="button"
                disabled={busyQuery}
                onClick={() =>
                  void executeQuery({
                    topic_type: 'WARD_BUDGET_WORKS',
                    ward_number: 3,
                    query_text: 'வார்டு 3 பட்ஜெட் மற்றும் ஒப்பந்ததாரர் விவரம் எவ்வளவு?',
                  })
                }
                className="flex flex-col items-start gap-1 p-3 rounded-md border-2 border-amber-400 bg-amber-50 hover:bg-amber-100/80 text-left transition-colors disabled:opacity-50 cursor-pointer"
              >
                <span className="text-[10px] font-mono-tabular font-bold uppercase text-amber-900">
                  Press 5 → 4 · Unpublished Trap! ⚠️
                </span>
                <span className="text-xs font-bold text-amber-950">
                  Ward 3 Budget (Zero-Hallucination Test)
                </span>
                <span className="text-[11px] text-amber-900">
                  Refuses to guess &rarr; Offers Disclosure Demand
                </span>
              </button>
            </div>

            {/* Secondary quick chips for Official Contacts & Water Schedule */}
            <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px]">
              <span className="text-slate-500 font-medium">More grounded lookups:</span>
              <button
                type="button"
                disabled={busyQuery}
                onClick={() =>
                  void executeQuery({
                    topic_type: 'OFFICIAL_CONTACTS',
                    ward_number: 0,
                    query_text: 'Somangalam GP Secretary, President & BDO official contacts',
                  })
                }
                className="px-2.5 py-1 rounded border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-medium cursor-pointer"
              >
                Official Contacts (GP Secretary / President / PLF)
              </button>
              <button
                type="button"
                disabled={busyQuery}
                onClick={() =>
                  void executeQuery({
                    topic_type: 'WATER_SCHEDULE',
                    ward_number: 0,
                    query_text: 'Morning OHT drinking water release schedule Wards 1-6',
                  })
                }
                className="px-2.5 py-1 rounded border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-medium cursor-pointer"
              >
                Daily OHT Water Schedule (06:00–07:30 AM)
              </button>
              <button
                type="button"
                disabled={busyQuery}
                onClick={() =>
                  void executeQuery({
                    topic_type: 'WARD_BUDGET_WORKS',
                    ward_number: 1,
                    query_text: 'Who is Ward 1 contractor and sanctioned budget?',
                  })
                }
                className="px-2.5 py-1 rounded border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-medium cursor-pointer"
              >
                Ward 1 Budget (₹24,000 · CAG Shielded)
              </button>
            </div>
          </div>

          {/* 2. Live Tamil/English Voice Mic + Spoken/Typed Question Box */}
          <div className="space-y-1.5 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busyQuery}
                onClick={handleToggleVoiceMic}
                className={`inline-flex items-center gap-1.5 px-3 h-9 text-xs font-bold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  micListening
                    ? 'bg-red-700 hover:bg-red-800 text-white ring-2 ring-red-200'
                    : 'bg-slate-900 hover:bg-slate-800 text-white'
                }`}
              >
                {micListening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                {micListening
                  ? 'Stop Mic'
                  : effectiveLang === 'ta-IN'
                    ? 'Speak Question (தமிழ்)'
                    : 'Speak Question (EN)'}
              </button>

              {/* Instant ta-IN / en-IN Toggle right next to Mic */}
              <div
                role="group"
                aria-label="Info Desk Speech Language"
                className="inline-flex items-center rounded-md border border-slate-300 bg-slate-100 p-0.5 h-9 text-[11px] font-semibold shrink-0"
              >
                <span className="px-1.5 text-slate-500 inline-flex items-center">
                  <Languages className="w-3.5 h-3.5" />
                </span>
                <button
                  type="button"
                  onClick={() => handleSetLang('ta-IN')}
                  className={`px-2 h-7 rounded transition-colors cursor-pointer ${
                    effectiveLang === 'ta-IN'
                      ? 'bg-emerald-700 text-white shadow-2xs'
                      : 'text-slate-700 hover:text-slate-900'
                  }`}
                >
                  தமிழ் (ta-IN)
                </button>
                <button
                  type="button"
                  onClick={() => handleSetLang('en-IN')}
                  className={`px-2 h-7 rounded transition-colors cursor-pointer ${
                    effectiveLang === 'en-IN'
                      ? 'bg-emerald-700 text-white shadow-2xs'
                      : 'text-slate-700 hover:text-slate-900'
                  }`}
                >
                  EN (en-IN)
                </button>
              </div>

              <input
                type="text"
                value={questionInput}
                onChange={(e) => setQuestionInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && questionInput.trim()) {
                    e.preventDefault();
                    handleSubmitQuestion();
                  }
                }}
                placeholder='Ask any ward question in Tamil or English (e.g., "வார்டு 3 பட்ஜெட் எவ்வளவு?" or "Who is Ward 1 contractor?")...'
                className="flex-1 min-w-[220px] h-9 px-3 text-xs bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:border-emerald-600"
              />
              <button
                type="button"
                disabled={busyQuery || !questionInput.trim()}
                onClick={handleSubmitQuestion}
                className="inline-flex items-center gap-1.5 px-4 h-9 text-xs font-bold bg-emerald-700 hover:bg-emerald-800 disabled:opacity-45 text-white rounded-md transition-colors cursor-pointer whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5" />
                {busyQuery ? 'Verifying e-GramSwaraj...' : 'Ask Grounded Desk'}
              </button>
            </div>

            {interimTranscript && (
              <div className="px-3 py-1.5 rounded bg-emerald-50 border border-emerald-300 text-xs text-emerald-900 italic">
                🎙️ Hearing ({effectiveLang}): &ldquo;{interimTranscript}&rdquo;
              </div>
            )}
          </div>

          {errorMsg && (
            <div className="rounded-md bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-800">
              {errorMsg}
            </div>
          )}

          {/* 3. Grounded Answer Receipt Card */}
          {activeResult && isVerified && (
            <div className="rounded-lg border-2 border-emerald-500 bg-emerald-50/40 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-emerald-200">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span className="text-xs sm:text-sm font-bold text-emerald-950">
                    {activeResult.record?.record_title_en || 'Verified Panchayat Record'}
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-bold bg-emerald-700 text-white rounded">
                  ✓ Source Verified: e-GramSwaraj Snapshot
                </span>
              </div>

              {/* Structured Data Chips */}
              {activeResult.record && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
                  {activeResult.record.sanctioned_amount_inr !== null && (
                    <div className="bg-white border border-emerald-200 rounded-md p-2.5">
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                        Sanctioned Amount
                      </div>
                      <div className="text-sm font-bold font-mono-tabular text-emerald-800 mt-0.5">
                        ₹{activeResult.record.sanctioned_amount_inr.toLocaleString('en-IN')}
                      </div>
                    </div>
                  )}
                  {activeResult.record.scheme_source && (
                    <div className="bg-white border border-emerald-200 rounded-md p-2.5">
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                        Scheme Head / Source
                      </div>
                      <div className="font-semibold text-slate-900 mt-0.5">
                        {activeResult.record.scheme_source}
                      </div>
                    </div>
                  )}
                  {activeResult.record.contractor_name && (
                    <div className="bg-white border border-emerald-200 rounded-md p-2.5">
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                        {activeResult.topic_type === 'GRAM_SABHA_SCHEDULE'
                          ? 'Venue'
                          : activeResult.topic_type === 'OFFICIAL_CONTACTS'
                            ? 'Key Officials'
                            : 'Contractor / Custodian'}
                      </div>
                      <div className="font-semibold text-slate-900 mt-0.5">
                        {activeResult.record.contractor_name}
                      </div>
                    </div>
                  )}
                  {activeResult.record.work_status && (
                    <div className="bg-white border border-emerald-200 rounded-md p-2.5">
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                        Verified Status
                      </div>
                      <div className="font-semibold text-slate-900 mt-0.5">
                        {activeResult.record.work_status}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Bilingual Grounded Spoken Answers */}
              <div className="bg-white border border-emerald-200 rounded-md p-3 space-y-2 text-xs">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wide text-emerald-800">
                    Tamil Grounded Voice Readout (தமிழ்)
                  </div>
                  <p className="text-slate-900 font-medium leading-relaxed mt-0.5">
                    {activeResult.answer_ta}
                  </p>
                </div>
                <div className="pt-2 border-t border-slate-100">
                  <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                    English Verified Summary
                  </div>
                  <p className="text-slate-700 leading-relaxed mt-0.5">{activeResult.answer_en}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-emerald-900">
                <span className="inline-flex items-center gap-1.5 font-mono-tabular">
                  <Landmark className="w-3.5 h-3.5 text-emerald-700" />
                  {activeResult.source_citation}
                </span>
                <button
                  type="button"
                  onClick={() => speakTamilReadout(activeResult.answer_ta, activeResult.answer_en)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 font-semibold bg-white border border-emerald-300 hover:bg-emerald-100 text-emerald-900 rounded cursor-pointer"
                >
                  <Volume2 className="w-3 h-3" />
                  Replay Tamil Readout
                </button>
              </div>
            </div>
          )}

          {/* ZERO-HALLUCINATION REFUSAL RECEIPT CARD */}
          {activeResult && isRefusal && (
            <div className="rounded-lg border-2 border-amber-500 bg-amber-50/70 p-4 space-y-3">
              {/* Prominent Zero-Hallucination Guard Banner */}
              <div className="rounded-md bg-red-900 text-amber-50 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                <span className="inline-flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-amber-300 shrink-0" />
                  🛡️ ZERO-HALLUCINATION GUARD TRIGGERED · NO DATA FABRICATED
                </span>
                <span className="font-mono-tabular text-[11px] px-2 py-0.5 rounded bg-red-950 border border-amber-400/50 text-amber-200">
                  Ward {activeResult.ward_number} · UNPUBLISHED
                </span>
              </div>

              <div className="bg-white border border-amber-300 rounded-md p-3 space-y-2 text-xs">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wide text-amber-900">
                    Tamil Zero-Hallucination Refusal Script (தமிழ்)
                  </div>
                  <p className="text-slate-950 font-semibold leading-relaxed mt-0.5">
                    {activeResult.answer_ta}
                  </p>
                </div>
                <div className="pt-2 border-t border-amber-100">
                  <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                    English Zero-Hallucination Refusal Script
                  </div>
                  <p className="text-slate-800 leading-relaxed mt-0.5">{activeResult.answer_en}</p>
                </div>
              </div>

              {/* Action Row: Press 1 File Disclosure Demand OR Generated Receipt */}
              {activeReceipt ? (
                <div className="rounded-md border-2 border-emerald-500 bg-emerald-50 p-3.5 space-y-1.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-bold text-emerald-950">
                      <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                      {activeReceipt.co_signed
                        ? 'Citizen Co-Sign Recorded on Existing Gram Sabha Disclosure Demand ✓'
                        : 'Gram Sabha Public Disclosure Demand Filed & Synced to Module D ✓'}
                    </span>
                    <span className="font-mono-tabular font-bold px-2 py-0.5 rounded bg-emerald-700 text-white">
                      {activeReceipt.demand_code}
                    </span>
                  </div>
                  <p className="text-emerald-900">
                    Ward {activeReceipt.ward_number} ·{' '}
                    <strong>{activeReceipt.requested_topic}</strong> · Co-Signs:{' '}
                    <strong className="font-mono-tabular">{activeReceipt.co_sign_count}</strong> ·
                    Queued on Module D&rsquo;s Gram Sabha Disclosure Agenda. Once GP Secretary
                    publishes Ward {activeReceipt.ward_number}&rsquo;s budget in Module D,
                    re-querying here returns the verified grounded record immediately!
                  </p>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex items-center gap-1.5 text-[11px] text-amber-950">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                    <span>{activeResult.source_citation}</span>
                  </div>
                  <button
                    type="button"
                    disabled={busyFiling}
                    onClick={() => void handleFileDemand()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-amber-700 hover:bg-amber-800 disabled:opacity-50 text-white rounded-md shadow-xs transition-colors cursor-pointer"
                  >
                    <FilePlus2 className="w-4 h-4" />
                    {busyFiling
                      ? 'Queueing on Gram Sabha Agenda...'
                      : 'Press 1 · File Gram Sabha Public Disclosure Demand'}
                  </button>
                </div>
              )}

              {liveBridge?.awaitingDisclosureConfirm && !activeReceipt && (
                <div className="text-[11px] text-amber-900 font-medium flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                  Live call active: caller can press keypad{' '}
                  <code className="font-mono-tabular font-bold">1</code> or say{' '}
                  <strong>&ldquo;ஆம் / Yes&rdquo;</strong> to file automatically, or press{' '}
                  <code className="font-mono-tabular font-bold">0</code> / say{' '}
                  <strong>&ldquo;இல்லை / No&rdquo;</strong> to return to normal call.
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
