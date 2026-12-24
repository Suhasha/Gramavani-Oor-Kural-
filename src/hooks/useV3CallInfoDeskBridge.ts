import { useCallback, useEffect, useRef, useState } from 'react';
import type { DialogueEntry } from '../components/telephony/VoiceDialoguePanel';
import {
  isSpeechOutputActive,
  speakVoiceResponse,
  startLiveSpeechRecognition,
  stopSpeaking,
  type SpeechRecognitionHandle,
} from '../utils/audioEngine';
import {
  isExplicitInfoDeskQuery,
  parseTamilWardNumber,
  parseTamilYesNo,
} from '../utils/v3TamilVoiceNlu';

export type InfoDeskTopicType =
  | 'WARD_BUDGET_WORKS'
  | 'GRAM_SABHA_SCHEDULE'
  | 'OFFICIAL_CONTACTS'
  | 'WATER_SCHEDULE';

export interface InfoDeskRecord {
  id: string;
  panchayat_code: string;
  panchayat_name: string;
  ward_number: number;
  topic_type: InfoDeskTopicType;
  record_title_en: string;
  record_title_ta: string;
  sanctioned_amount_inr: number | null;
  scheme_source: string | null;
  contractor_name: string | null;
  work_status: string | null;
  details_en: string;
  details_ta: string;
  source_portal: string;
  publish_status: 'PUBLISHED' | 'UNPUBLISHED_ON_EGRAMSWARAJ';
  published_at: string | null;
}

export interface LiveVoucherSummary {
  voucher_no: string;
  asset_code: string;
  work_description_en: string;
  contractor_name: string;
  gross_amount_inr: number;
  retention_pct: number;
  retention_held_inr: number;
  retention_status: string;
  completion_date: string;
}

export interface InfoDeskQueryResult {
  ok: boolean;
  grounding_status: 'GROUNDED_VERIFIED' | 'UNPUBLISHED_REFUSAL';
  topic_type: InfoDeskTopicType;
  ward_number: number;
  query_text: string;
  answer_ta: string;
  answer_en: string;
  source_citation: string;
  record: InfoDeskRecord | null;
  live_vouchers?: LiveVoucherSummary[];
  can_file_disclosure_demand: boolean;
  linked_record_id: string | null;
  requested_topic: string;
  triggered_via?: 'LIVE_CALL' | 'PANEL_BUTTON';
  queried_at?: string;
}

export interface FiledDisclosureReceipt {
  demand_code: string;
  ward_number: number;
  requested_topic: string;
  co_sign_count: number;
  co_signed: boolean;
  status: string;
  created_at: string;
}

export interface UseV3CallInfoDeskBridgeParams {
  isCallActive: boolean;
  isDemoRunning: boolean;
  isPinLocked: boolean;
  isLandline?: boolean;
  isLandlinePreRegActive?: boolean;
  isCollectingDigits?: boolean;
  isDigitInputStage?: boolean;
  sosActive: boolean;
  callStage?: string;
  callerPhone: string;
  activeWard: number;
  language?: 'ta-IN' | 'en-IN';
  onStopNormalMic?: () => void;
  onAppendDialogue?: (speaker: DialogueEntry['speaker'], text: string) => void;
  onInterceptEmergency?: (text: string) => boolean;
}

const INFO_DESK_MENU_PROMPT_TA =
  'பஞ்சாயத்து தகவல் மற்றும் பட்ஜெட் மையம் (Option 5 · Zero-PIN): வார்டு 4 பட்ஜெட் அறிய 1, வார்டு 2 வடிகால் பணிக்கு 2, அடுத்த கிராம சபை தேதிக்கு 3, வார்டு 3 வெளியிடப்படாத பட்ஜெட் சோதனைக்கு 4 அழுத்தவும் — அல்லது தமிழில் நேரடியாகக் கேளுங்கள். திரும்ப 0 அழுத்தவும்.';

const INFO_DESK_MENU_PROMPT_EN =
  'Panchayat Info and Budget Desk (Option 5, Zero-PIN): Press 1 for Ward 4 budget, 2 for Ward 2 drain works, 3 for next Gram Sabha date, 4 for Ward 3 unpublished budget check — or ask your question aloud in Tamil or English. Press 0 to return.';

// Works uniformly on BOTH Mobile Button Phone (opening tiered menus + post-PIN) AND Landline (044...)
const SAFE_PRESS5_STAGES = new Set<string>([
  'CALL_GREETING',
  'PENDING_VERIFICATION_PROMPT',
  'WARD_ALERT_BROADCAST',
  'AUTHENTICATED_MENU',
  'STATUS_READ_MENU',
  'RECORD_COMPLAINT',
  'CONFIRM_COMPLAINT',
  'NEW_CONSENT',
  'OUTBOUND_VERIFY',
]);

export function useV3CallInfoDeskBridge({
  isCallActive,
  isDemoRunning,
  isPinLocked,
  isLandline = false,
  isLandlinePreRegActive = false,
  isCollectingDigits = false,
  isDigitInputStage = false,
  sosActive,
  callStage = 'IDLE',
  callerPhone,
  activeWard,
  language = 'ta-IN',
  onStopNormalMic,
  onAppendDialogue,
  onInterceptEmergency,
}: UseV3CallInfoDeskBridgeParams) {
  const [infoDeskModeActive, setInfoDeskModeActive] = useState(false);
  const [awaitingDisclosureConfirm, setAwaitingDisclosureConfirm] = useState(false);
  const [isQuerying, setIsQuerying] = useState(false);
  const [isFilingDemand, setIsFilingDemand] = useState(false);
  const [lastResult, setLastResult] = useState<InfoDeskQueryResult | null>(null);
  const [lastFiledReceipt, setLastFiledReceipt] = useState<FiledDisclosureReceipt | null>(null);
  const [bridgeError, setBridgeError] = useState<string | null>(null);
  const [autoExpandCounter, setAutoExpandCounter] = useState(0);
  const [infoDeskAiSpeaking, setInfoDeskAiSpeaking] = useState(false);
  const [infoDeskMicListening, setInfoDeskMicListening] = useState(false);
  const [infoDeskInterimTranscript, setInfoDeskInterimTranscript] = useState('');

  const digitBlocked = isCollectingDigits || isDigitInputStage;

  const guardsRef = useRef({
    isCallActive,
    isDemoRunning,
    isPinLocked,
    isLandline,
    isLandlinePreRegActive,
    digitBlocked,
    sosActive,
    callStage,
    callerPhone,
    activeWard,
    language,
  });
  guardsRef.current = {
    isCallActive,
    isDemoRunning,
    isPinLocked,
    isLandline,
    isLandlinePreRegActive,
    digitBlocked,
    sosActive,
    callStage,
    callerPhone,
    activeWard,
    language,
  };

  const stateRef = useRef({
    infoDeskModeActive,
    awaitingDisclosureConfirm,
    lastResult,
  });
  stateRef.current = {
    infoDeskModeActive,
    awaitingDisclosureConfirm,
    lastResult,
  };

  const recRef = useRef<SpeechRecognitionHandle | null>(null);
  const infoDeskAiSpeakingRef = useRef<boolean>(false);
  const cooldownTimerRef = useRef<number | null>(null);
  const speakTokenRef = useRef<number>(0);
  const micSessionRef = useRef<number>(0);
  const onVoiceQueryRef = useRef<(spokenText: string) => void>(() => {});
  const onAppendDialogueRef = useRef(onAppendDialogue);
  onAppendDialogueRef.current = onAppendDialogue;
  const onInterceptEmergencyRef = useRef(onInterceptEmergency);
  onInterceptEmergencyRef.current = onInterceptEmergency;

  const clearCooldownTimer = useCallback(() => {
    if (cooldownTimerRef.current !== null) {
      window.clearInterval(cooldownTimerRef.current);
      window.clearTimeout(cooldownTimerRef.current);
      cooldownTimerRef.current = null;
    }
  }, []);

  const isInfoDeskAudioBusy = useCallback((): boolean => {
    if (infoDeskAiSpeakingRef.current) return true;
    if (isSpeechOutputActive()) return true;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        if (window.speechSynthesis.speaking || window.speechSynthesis.pending) return true;
      } catch {
        // ignore
      }
    }
    return false;
  }, []);

  const stopInfoDeskMic = useCallback(() => {
    clearCooldownTimer();
    micSessionRef.current += 1;
    recRef.current?.stop();
    recRef.current = null;
    setInfoDeskMicListening(false);
    setInfoDeskInterimTranscript('');
  }, [clearCooldownTimer]);

  const stopInfoDeskAll = useCallback(() => {
    clearCooldownTimer();
    speakTokenRef.current += 1;
    infoDeskAiSpeakingRef.current = false;
    setInfoDeskAiSpeaking(false);
    micSessionRef.current += 1;
    recRef.current?.stop();
    recRef.current = null;
    setInfoDeskMicListening(false);
    setInfoDeskInterimTranscript('');
  }, [clearCooldownTimer]);

  const startInfoDeskMic = useCallback(() => {
    // Half-duplex mic lock: never listen while AI TTS is speaking
    if (isInfoDeskAudioBusy()) return;
    stopInfoDeskMic();
    onStopNormalMic?.();
    const sessionId = ++micSessionRef.current;
    setInfoDeskMicListening(true);
    const activeLang = guardsRef.current.language || 'ta-IN';
    const handle = startLiveSpeechRecognition(
      activeLang,
      (transcript, isFinal) => {
        // Strict echo discard: ignore any transcript arriving while AI is speaking or from stale session
        if (sessionId !== micSessionRef.current || isInfoDeskAudioBusy()) {
          return;
        }
        setInfoDeskInterimTranscript(transcript);
        if (isFinal && transcript.trim()) {
          const finalStr = transcript.trim();
          setInfoDeskInterimTranscript('');
          stopInfoDeskMic();
          if (guardsRef.current.isCallActive && onInterceptEmergencyRef.current?.(finalStr)) {
            return;
          }
          onVoiceQueryRef.current(finalStr);
        }
      },
      () => {
        if (sessionId !== micSessionRef.current) return;
        setInfoDeskMicListening(false);
        setInfoDeskInterimTranscript('');
      },
      () => {
        if (sessionId !== micSessionRef.current) return;
        setInfoDeskMicListening(false);
      }
    );
    recRef.current = handle;
  }, [isInfoDeskAudioBusy, onStopNormalMic, stopInfoDeskMic]);

  const speakInfoDeskAndThen = useCallback(
    (text: string, lang: 'ta-IN' | 'en-IN', autoListenAfter: boolean, logToChat = true) => {
      clearCooldownTimer();
      stopInfoDeskMic();
      onStopNormalMic?.();
      stopSpeaking();
      if (logToChat && guardsRef.current.isCallActive) {
        onAppendDialogueRef.current?.('AI', text);
      }
      infoDeskAiSpeakingRef.current = true;
      setInfoDeskAiSpeaking(true);
      const token = ++speakTokenRef.current;
      speakVoiceResponse(text, lang, () => {
        if (token !== speakTokenRef.current) return;
        // True Speech-Completion Gate: poll speechSynthesis.speaking || pending every 150ms
        // and only start microphone once BOTH are false continuously for 600ms.
        let quietMs = 0;
        cooldownTimerRef.current = window.setInterval(() => {
          if (token !== speakTokenRef.current) {
            clearCooldownTimer();
            return;
          }
          let synthBusy = false;
          if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
            try {
              synthBusy = window.speechSynthesis.speaking || window.speechSynthesis.pending;
            } catch {
              synthBusy = false;
            }
          }
          if (synthBusy || isSpeechOutputActive()) {
            quietMs = 0;
            return;
          }
          quietMs += 150;
          if (quietMs < 600) return;

          clearCooldownTimer();
          if (token !== speakTokenRef.current) return;
          infoDeskAiSpeakingRef.current = false;
          setInfoDeskAiSpeaking(false);
          if (
            autoListenAfter &&
            guardsRef.current.isCallActive &&
            !guardsRef.current.sosActive &&
            !guardsRef.current.isDemoRunning &&
            (stateRef.current.infoDeskModeActive || stateRef.current.awaitingDisclosureConfirm)
          ) {
            startInfoDeskMic();
          }
        }, 150);
      });
    },
    [clearCooldownTimer, onStopNormalMic, startInfoDeskMic, stopInfoDeskMic]
  );

  // Strict Landline Pre-Reg & Digit Entry Safety Guard (Rule A)
  const isBlockedBySafetyGuard = useCallback((): boolean => {
    const g = guardsRef.current;
    return (
      !g.isCallActive ||
      g.isDemoRunning ||
      g.sosActive ||
      g.isPinLocked ||
      g.digitBlocked ||
      g.isLandlinePreRegActive
    );
  }, []);

  const runGroundedQuery = useCallback(
    async (params: {
      query_text?: string;
      topic_type?: InfoDeskTopicType;
      ward_number?: number;
      speakReadout?: boolean;
      triggered_via?: 'LIVE_CALL' | 'PANEL_BUTTON';
    }) => {
      setBridgeError(null);
      setIsQuerying(true);
      setLastFiledReceipt(null);

      const spokenWard = params.query_text ? parseTamilWardNumber(params.query_text) : null;
      const resolvedWard = spokenWard ?? params.ward_number;

      try {
        const resp = await fetch('/api/v3/infodesk/query', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            query_text: params.query_text || '',
            topic_type: params.topic_type,
            ward_number: resolvedWard,
            caller_phone: guardsRef.current.callerPhone || '98401-XXXXX',
          }),
        });

        const data = (await resp.json()) as InfoDeskQueryResult & { error?: string };
        if (!resp.ok || !data.ok) {
          setBridgeError(data.error || 'Unable to query Panchayat Info Desk.');
          return null;
        }

        const enriched: InfoDeskQueryResult = {
          ...data,
          triggered_via: params.triggered_via || 'PANEL_BUTTON',
          queried_at: new Date().toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          }),
        };

        const needsDisclosureConfirm =
          enriched.grounding_status === 'UNPUBLISHED_REFUSAL' &&
          enriched.can_file_disclosure_demand;

        setLastResult(enriched);
        setAwaitingDisclosureConfirm(needsDisclosureConfirm);

        if (params.triggered_via === 'LIVE_CALL') {
          setAutoExpandCounter((c) => c + 1);
        }

        window.dispatchEvent(new CustomEvent('gv:infodesk-updated'));

        if (params.speakReadout) {
          const lang = guardsRef.current.language || 'ta-IN';
          const textToSpeak = lang === 'ta-IN' ? enriched.answer_ta : enriched.answer_en;
          const shouldAutoListen =
            params.triggered_via === 'LIVE_CALL' &&
            (needsDisclosureConfirm || stateRef.current.infoDeskModeActive);
          speakInfoDeskAndThen(textToSpeak, lang, shouldAutoListen, params.triggered_via === 'LIVE_CALL');
        }

        return enriched;
      } catch {
        setBridgeError('Info Desk server temporarily unreachable. Please retry.');
        return null;
      } finally {
        setIsQuerying(false);
      }
    },
    [speakInfoDeskAndThen]
  );

  const fileDisclosureDemand = useCallback(async (speakConfirmation = true) => {
    const currentResult = stateRef.current.lastResult;
    if (!currentResult || currentResult.grounding_status !== 'UNPUBLISHED_REFUSAL') {
      return null;
    }

    setBridgeError(null);
    setIsFilingDemand(true);
    stopInfoDeskMic();

    try {
      const resp = await fetch('/api/v3/infodesk/disclosure-demand', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ward_number: currentResult.ward_number,
          requested_topic: currentResult.requested_topic,
          caller_phone: guardsRef.current.callerPhone || '98401-XXXXX',
          caller_query_text: currentResult.query_text,
          linked_record_id: currentResult.linked_record_id,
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
        setBridgeError(data.error || 'Could not log Gram Sabha disclosure demand.');
        return null;
      }

      const receipt: FiledDisclosureReceipt = {
        demand_code: data.demand.demand_code,
        ward_number: data.demand.ward_number,
        requested_topic: data.demand.requested_topic,
        co_sign_count: data.demand.co_sign_count,
        co_signed: Boolean(data.co_signed),
        status: data.demand.status,
        created_at: data.demand.created_at,
      };

      setLastFiledReceipt(receipt);
      setAwaitingDisclosureConfirm(false);
      window.dispatchEvent(new CustomEvent('gv:infodesk-updated'));

      if (speakConfirmation) {
        const lang = guardsRef.current.language || 'ta-IN';
        const confirmTa = data.co_signed
          ? `உங்கள் ஆதரவு பதிவு செய்யப்பட்டது. கிராம சபை வெளிப்படைத்தன்மை கோரிக்கை எண் ${receipt.demand_code} (வார்டு ${receipt.ward_number}) — மொத்த குடிமக்கள் ஆதரவு ${receipt.co_sign_count}.`
          : `நன்றி. கிராம சபை வெளிப்படைத்தன்மை கோரிக்கை பதிவு செய்யப்பட்டது. கோரிக்கை எண் ${receipt.demand_code}. அடுத்த கிராம சபை நிகழ்ச்சி நிரலில் சேர்க்கப்பட்டது.`;
        const confirmEn = data.co_signed
          ? `Co-signature recorded on Gram Sabha Public Disclosure Demand ${receipt.demand_code} for Ward ${receipt.ward_number} (total ${receipt.co_sign_count} citizen co-signs).`
          : `Gram Sabha Public Disclosure Demand ${receipt.demand_code} has been filed for Ward ${receipt.ward_number} and queued on the next Gram Sabha agenda.`;

        speakInfoDeskAndThen(lang === 'ta-IN' ? confirmTa : confirmEn, lang, true, true);
      }

      return receipt;
    } catch {
      setBridgeError('Unable to reach server to file disclosure demand.');
      return null;
    } finally {
      setIsFilingDemand(false);
    }
  }, [speakInfoDeskAndThen, stopInfoDeskMic]);

  const activateInfoDeskMode = useCallback(
    (speakPrompt = true) => {
      const g = guardsRef.current;
      if (g.isDemoRunning || g.sosActive || g.isPinLocked || g.digitBlocked || g.isLandlinePreRegActive) {
        return;
      }
      onStopNormalMic?.();
      setInfoDeskModeActive(true);
      stateRef.current.infoDeskModeActive = true;
      setAutoExpandCounter((c) => c + 1);
      if (speakPrompt) {
        const lang = g.language || 'ta-IN';
        speakInfoDeskAndThen(
          lang === 'ta-IN' ? INFO_DESK_MENU_PROMPT_TA : INFO_DESK_MENU_PROMPT_EN,
          lang,
          true,
          true
        );
      }
    },
    [onStopNormalMic, speakInfoDeskAndThen]
  );

  const exitInfoDeskMode = useCallback(() => {
    stopInfoDeskAll();
    setInfoDeskModeActive(false);
    stateRef.current.infoDeskModeActive = false;
    setAwaitingDisclosureConfirm(false);
    stateRef.current.awaitingDisclosureConfirm = false;
  }, [stopInfoDeskAll]);

  // Voice mic handler for Info Desk (works both during live call AND standalone in panel!)
  onVoiceQueryRef.current = (spokenText: string) => {
    const clean = spokenText.trim();
    if (!clean) return;

    if (guardsRef.current.isCallActive) {
      onAppendDialogueRef.current?.('CITIZEN', clean);
    }

    if (stateRef.current.awaitingDisclosureConfirm) {
      const decision = parseTamilYesNo(clean);
      if (decision === 'YES') {
        void fileDisclosureDemand(true);
        return;
      }
      if (decision === 'NO') {
        const lang = guardsRef.current.language || 'ta-IN';
        exitInfoDeskMode();
        if (guardsRef.current.isCallActive) {
          speakInfoDeskAndThen(
            lang === 'ta-IN'
              ? 'சரி, வழக்கமான ஊராட்சி அழைப்பு மெனுவிற்குத் திரும்புகிறோம்.'
              : 'Okay, returning to the normal Panchayat call menu.',
            lang,
            false,
            true
          );
        }
        return;
      }
    }

    if (stateRef.current.infoDeskModeActive && parseTamilYesNo(clean) === 'NO') {
      const lang = guardsRef.current.language || 'ta-IN';
      exitInfoDeskMode();
      if (guardsRef.current.isCallActive) {
        speakInfoDeskAndThen(
          lang === 'ta-IN'
            ? 'சரி, பஞ்சாயத்து தகவல் மையத்திலிருந்து வழக்கமான அழைப்பிற்குத் திரும்புகிறோம்.'
            : 'Okay, exiting the Panchayat Info Desk back to your normal call.',
          lang,
          false,
          true
        );
      }
      return;
    }

    void runGroundedQuery({
      query_text: clean,
      ward_number: parseTamilWardNumber(clean) ?? guardsRef.current.activeWard,
      speakReadout: true,
      triggered_via: guardsRef.current.isCallActive ? 'LIVE_CALL' : 'PANEL_BUTTON',
    });
  };

  /**
   * Intercepts keypad digits strictly AFTER SOS check and NEVER during Landline Pre-Reg / PIN / PCN / OTP / Demo.
   * Works identically on Mobile AND Panchayat Landline (044...) opening + post-PIN menus!
   */
  const interceptDigit = useCallback(
    (digit: string): boolean => {
      if (isBlockedBySafetyGuard()) return false;

      if (stateRef.current.awaitingDisclosureConfirm) {
        if (digit === '1') {
          onAppendDialogueRef.current?.('CITIZEN', 'Pressed 1 — Confirm Gram Sabha Disclosure Demand');
          void fileDisclosureDemand(true);
          return true;
        }
        if (digit === '0') {
          onAppendDialogueRef.current?.('CITIZEN', 'Pressed 0 — Exit Info Desk');
          exitInfoDeskMode();
          return true;
        }
        return false;
      }

      if (stateRef.current.infoDeskModeActive) {
        if (digit === '1') {
          onAppendDialogueRef.current?.('CITIZEN', 'Option 5 → 1: Ward 4 Budget & Contractor');
          void runGroundedQuery({
            topic_type: 'WARD_BUDGET_WORKS',
            ward_number: 4,
            query_text: 'Press 5->1: Ward 4 Budget & Contractor',
            speakReadout: true,
            triggered_via: 'LIVE_CALL',
          });
          return true;
        }
        if (digit === '2') {
          onAppendDialogueRef.current?.('CITIZEN', 'Option 5 → 2: Ward 2 Drain Works Budget');
          void runGroundedQuery({
            topic_type: 'WARD_BUDGET_WORKS',
            ward_number: 2,
            query_text: 'Press 5->2: Ward 2 Drain Works Budget',
            speakReadout: true,
            triggered_via: 'LIVE_CALL',
          });
          return true;
        }
        if (digit === '3') {
          onAppendDialogueRef.current?.('CITIZEN', 'Option 5 → 3: Next Gram Sabha Date & Venue');
          void runGroundedQuery({
            topic_type: 'GRAM_SABHA_SCHEDULE',
            ward_number: 0,
            query_text: 'Press 5->3: Next Gram Sabha Date & Venue',
            speakReadout: true,
            triggered_via: 'LIVE_CALL',
          });
          return true;
        }
        if (digit === '4') {
          onAppendDialogueRef.current?.('CITIZEN', 'Option 5 → 4: Ward 3 Budget (Unpublished Check)');
          void runGroundedQuery({
            topic_type: 'WARD_BUDGET_WORKS',
            ward_number: 3,
            query_text: 'Press 5->4: Ward 3 Budget (Unpublished Check)',
            speakReadout: true,
            triggered_via: 'LIVE_CALL',
          });
          return true;
        }
        if (digit === '0') {
          onAppendDialogueRef.current?.('CITIZEN', 'Pressed 0 — Return from Option 5 Info Desk');
          exitInfoDeskMode();
          return true;
        }
        return false;
      }

      // Pressing 5 during safe call stages opens Option 5 Grounded Info Desk on BOTH Mobile Button Phone & Landline!
      if (
        digit === '5' &&
        guardsRef.current.callStage !== 'RINGING' &&
        SAFE_PRESS5_STAGES.has(guardsRef.current.callStage)
      ) {
        onAppendDialogueRef.current?.('CITIZEN', 'Pressed 5 — Public Panchayat Info & Budget Desk (Zero-PIN)');
        activateInfoDeskMode(true);
        return true;
      }

      return false;
    },
    [
      activateInfoDeskMode,
      exitInfoDeskMode,
      fileDisclosureDemand,
      isBlockedBySafetyGuard,
      runGroundedQuery,
    ]
  );

  /**
   * Intercepts spoken Tamil/Tanglish/English budget/Gram Sabha/contractor questions strictly AFTER SOS check.
   */
  const interceptSpeech = useCallback(
    (rawText: string): boolean => {
      if (isBlockedBySafetyGuard()) return false;
      const clean = String(rawText || '').trim();
      if (!clean) return false;

      if (stateRef.current.awaitingDisclosureConfirm) {
        const decision = parseTamilYesNo(clean);
        if (decision === 'YES') {
          onAppendDialogueRef.current?.('CITIZEN', clean);
          void fileDisclosureDemand(true);
          return true;
        }
        if (decision === 'NO') {
          onAppendDialogueRef.current?.('CITIZEN', clean);
          exitInfoDeskMode();
          return true;
        }
      }

      if (stateRef.current.infoDeskModeActive || isExplicitInfoDeskQuery(clean)) {
        onAppendDialogueRef.current?.('CITIZEN', clean);
        if (stateRef.current.infoDeskModeActive && parseTamilYesNo(clean) === 'NO') {
          exitInfoDeskMode();
          return true;
        }
        // If caller specifically asked to open the Info Desk menu without a specific question yet
        const isGenericDeskOpen =
          !stateRef.current.infoDeskModeActive &&
          /^(info\s*desk|panchayat\s*info|option\s*5|பஞ்சாயத்து\s*தகவல்|தகவல்\s*மையம்)$/i.test(clean);
        if (isGenericDeskOpen) {
          activateInfoDeskMode(true);
          return true;
        }
        setInfoDeskModeActive(true);
        stateRef.current.infoDeskModeActive = true;
        void runGroundedQuery({
          query_text: clean,
          ward_number: parseTamilWardNumber(clean) ?? guardsRef.current.activeWard,
          speakReadout: true,
          triggered_via: 'LIVE_CALL',
        });
        return true;
      }

      return false;
    },
    [activateInfoDeskMode, exitInfoDeskMode, fileDisclosureDemand, isBlockedBySafetyGuard, runGroundedQuery]
  );

  useEffect(() => {
    if (isDemoRunning || sosActive || !isCallActive) {
      stopInfoDeskAll();
      setInfoDeskModeActive(false);
      setAwaitingDisclosureConfirm(false);
    }
  }, [isCallActive, isDemoRunning, sosActive, stopInfoDeskAll]);

  useEffect(() => {
    return () => {
      clearCooldownTimer();
      recRef.current?.stop();
    };
  }, [clearCooldownTimer]);

  return {
    infoDeskModeActive,
    awaitingDisclosureConfirm,
    isQuerying,
    isFilingDemand,
    lastResult,
    lastFiledReceipt,
    bridgeError,
    autoExpandCounter,
    infoDeskAiSpeaking,
    infoDeskMicListening,
    infoDeskInterimTranscript,
    isCallActive,
    isDemoRunning,
    sosActive,
    isLandline,
    isLandlinePreRegActive,
    isCollectingDigits: digitBlocked,
    language,
    activateInfoDeskMode,
    exitInfoDeskMode,
    startInfoDeskMic,
    stopInfoDeskMic,
    runGroundedQuery,
    fileDisclosureDemand,
    interceptDigit,
    interceptSpeech,
  };
}

export type V3CallInfoDeskBridgeHandle = ReturnType<typeof useV3CallInfoDeskBridge>;
