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
  OFFICIAL_8_CATEGORIES,
  OFFICIAL_SOS_CATALOG,
  ROUTINE_CIVIC_DEFLECTION_EN,
  ROUTINE_CIVIC_DEFLECTION_TA,
  buildOfficialEmergencySummary,
  classifyEmergencyUtterance,
  formatIstClock,
  getCallerChannelType,
  getChannelLocationTag,
  isOfficialLifeSafetyEmergency,
  parseTamilYesNo,
  type CallerChannelType,
  type DispatchableSosType,
  type EmergencyCategory,
  type EmergencyClassificationResult,
  type OfficialSosCategory,
  type StructuredEmergencyComplaint,
} from '../utils/v3TamilVoiceNlu';

export {
  OFFICIAL_8_CATEGORIES,
  OFFICIAL_SOS_CATALOG,
  buildOfficialEmergencySummary,
  classifyEmergencyUtterance,
};
export type {
  CallerChannelType,
  DispatchableSosType,
  EmergencyCategory,
  OfficialSosCategory,
  StructuredEmergencyComplaint,
};

export type SosTriggerMode =
  | 'DTMF_9_1'
  | 'DTMF_9_2'
  | 'DTMF_9_9_SILENT'
  | 'DTMF_KEYPAD_SOS'
  | 'VOICE_KEYWORD';

export type SosBridgePhase =
  | 'IDLE'
  | 'CONFIRMING_EMERGENCY'
  | 'CAPTURING_DANGER_DETAILS'
  | 'KEYPAD_9_MENU'
  | 'FALSE_ALARM_CLEARED'
  | 'MISUSE_DEFLECTED'
  | 'MISUSE_DEFLECTED_TO_CIVIC'
  | 'DISPATCHED_LIVE_PROCESS';

export type GuardStatus =
  | 'STANDBY'
  | 'LISTENING_LIVE'
  | 'PAUSED_FOR_DEMO'
  | 'INTERCEPTED_ACTIVE';

export interface PendingEmergencyIntercept {
  rawTranscript: string;
  detectedCategory: EmergencyCategory;
  hasSpecificDangerDetails: boolean;
  matchedKeywords: string[];
  callerPhone: string;
  callerName: string;
  callerChannel: CallerChannelType;
  wardNumber: number;
  interceptedAt: string;
  interceptedAtIst: string;
}

export interface MisuseDeflectionNotice {
  rawTranscript: string;
  matchedUrgencyKeywords: string[];
  matchedCivicKeywords: string[];
  reasonTa: string;
  reasonEn: string;
  callerChannel: CallerChannelType;
  wardNumber: number;
  deflectedAtIst: string;
  forwardedToNormalIntake: boolean;
}

export interface TriggeredSosAlertPayload {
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
  action_duration_secs?: number | null;
  created_at: string;
}

export interface LiveSosDispatchedReceipt {
  alert: TriggeredSosAlertPayload;
  recognizedTranscript: string;
  structuredComplaint: StructuredEmergencyComplaint;
  confirmationMode: 'CALLER_CONFIRMED' | 'SILENT_99_OVERRIDE' | 'KEYPAD_DIRECT';
  callerChannel: CallerChannelType;
  isSilentMode: boolean;
  triggeredAt: string;
  t0InterceptedAtIst: string;
  t1ConfirmedAtIst: string;
  targetActionSlaMins: number;
  targetActionDeadlineIst: string;
  dispatchedEpochMs: number;
}

export interface UseV3CallSosBridgeParams {
  isCallActive: boolean;
  isDemoRunning: boolean;
  isPinLocked: boolean;
  isLandline?: boolean;
  isLandlinePreRegActive?: boolean;
  isCollectingDigits?: boolean;
  isDigitInputStage?: boolean;
  callStage?: string;
  callerPhone: string;
  callerName?: string;
  activeWard: number;
  language?: 'ta-IN' | 'en-IN';
  panchayatCode?: string;
  panchayatName?: string;
  dialogue?: DialogueEntry[];
  onStopNormalMic?: () => void;
  onAppendDialogue?: (speaker: DialogueEntry['speaker'], text: string) => void;
  onResumeNormalListening?: () => void;
  onForwardNormalSpeech: (text: string) => void;
}

export const SOS_CONFIRM_PROMPT_TA =
  "அவசர நிலை போல் தெரிகிறது. இது உயிர் அல்லது பாதுகாப்பு சார்ந்த அவசர நிலையா? ஆம் என்றால் 'ஆம்' எனக் கூறவும் அல்லது 1-ஐ அழுத்தவும். சாதாரண புகார் என்றால் 'இல்லை' அல்லது 0-ஐ அழுத்தவும்.";

export const SOS_CONFIRM_PROMPT_EN =
  "This sounds like an emergency. Is this a life or safety emergency? Say 'Yes' or press 1 to confirm. For a routine civic complaint, say 'No' or press 0.";

export const SOS_DETAILS_PROMPT_TA =
  'அவசர நிலை உறுதிப்படுத்தப்பட்டது. என்ன ஆபத்து நடக்கிறது? இப்போது சுருக்கமாகப் பேசுங்கள்.';

export const SOS_DETAILS_PROMPT_EN =
  'Emergency confirmed. What danger is happening right now? Please speak briefly.';

export const SOS_KEYPAD_9_PROMPT_TA =
  'அவசர SOS நிலை தொடங்கப்பட்டது. என்ன ஆபத்து நடக்கிறது என்று இப்போது சுருக்கமாகப் பேசுங்கள். ஒலியில்லா ரகசிய உதவிக்கு மீண்டும் 9, ரத்து செய்ய 0 அழுத்துங்கள்.';

export const SOS_KEYPAD_9_PROMPT_EN =
  'Emergency SOS activated. Please speak briefly what danger is happening right now. Press 9 again for silent distress, or 0 to cancel.';

const KEYPAD_DIGIT_TO_CATEGORY: Record<string, DispatchableSosType> = {
  '1': 'MEDICAL_AMBULANCE_108',
  '2': 'FIRE_GAS_LEAK_101',
  '3': 'ELECTRICAL_HAZARD_1912',
  '4': 'CHILD_SAFETY_1098',
  '5': 'WOMEN_SAFETY_181_112',
  '6': 'ELDER_DISTRESS_14567',
  '7': 'POLICE_CRIME_100',
  '8': 'DISASTER_FLOOD_1077',
  '9': 'SILENT_DISTRESS_99',
};

function hardCancelAllAudio(): void {
  stopSpeaking();
  try {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  } catch {
    // Ignore browser speechSynthesis restrictions
  }
}

export function useV3CallSosBridge({
  isCallActive,
  isDemoRunning,
  isPinLocked,
  isLandline = false,
  isLandlinePreRegActive = false,
  isCollectingDigits = false,
  isDigitInputStage = false,
  callStage = 'IDLE',
  callerPhone,
  callerName,
  activeWard,
  language = 'ta-IN',
  panchayatCode = 'TN-KANCH-KUND-SOMA',
  panchayatName = 'Somangalam GP',
  dialogue = [],
  onStopNormalMic,
  onAppendDialogue,
  onResumeNormalListening,
  onForwardNormalSpeech,
}: UseV3CallSosBridgeParams) {
  const [sosPhase, setSosPhase] = useState<SosBridgePhase>('IDLE');
  const [pendingIntercept, setPendingIntercept] = useState<PendingEmergencyIntercept | null>(null);
  const [latestSpokenDangerText, setLatestSpokenDangerText] = useState<string>('');
  const [misuseNotice, setMisuseNotice] = useState<MisuseDeflectionNotice | null>(null);
  const [pipelineStep, setPipelineStep] = useState<number>(0);
  const [isDispatching, setIsDispatching] = useState<boolean>(false);
  const [dispatchError, setDispatchError] = useState<string | null>(null);
  const [dispatchedReceipt, setDispatchedReceipt] = useState<LiveSosDispatchedReceipt | null>(null);
  const [bridgeAiSpeaking, setBridgeAiSpeaking] = useState<boolean>(false);
  const [bridgeMicListening, setBridgeMicListening] = useState<boolean>(false);
  const [bridgeInterimTranscript, setBridgeInterimTranscript] = useState<string>('');

  const callerChannel: CallerChannelType = getCallerChannelType(callerPhone, isLandline);
  const digitEntryBlocked = isCollectingDigits || isDigitInputStage;

  const phaseRef = useRef<SosBridgePhase>(sosPhase);
  phaseRef.current = sosPhase;

  const pendingRef = useRef<PendingEmergencyIntercept | null>(pendingIntercept);
  pendingRef.current = pendingIntercept;

  const guardsRef = useRef({
    isCallActive,
    isDemoRunning,
    isPinLocked,
    isLandline,
    isLandlinePreRegActive,
    digitEntryBlocked,
    callStage,
    callerPhone,
    callerName,
    callerChannel,
    activeWard,
    language,
  });
  guardsRef.current = {
    isCallActive,
    isDemoRunning,
    isPinLocked,
    isLandline,
    isLandlinePreRegActive,
    digitEntryBlocked,
    callStage,
    callerPhone,
    callerName,
    callerChannel,
    activeWard,
    language,
  };

  const recRef = useRef<SpeechRecognitionHandle | null>(null);
  const transientTimerRef = useRef<number | null>(null);
  const cooldownTimerRef = useRef<number | null>(null);
  const bridgeAiSpeakingRef = useRef<boolean>(false);
  const bridgeSpeakTokenRef = useRef<number>(0);
  const bridgeMicSessionRef = useRef<number>(0);
  const lastForwardedTranscriptRef = useRef<string | null>(null);
  const lastSelfLoggedCitizenRef = useRef<string | null>(null);
  const seenDialogueIdsRef = useRef<Set<string>>(new Set(dialogue.map((d) => d.id)));

  const onAppendDialogueRef = useRef(onAppendDialogue);
  onAppendDialogueRef.current = onAppendDialogue;
  const onResumeNormalListeningRef = useRef(onResumeNormalListening);
  onResumeNormalListeningRef.current = onResumeNormalListening;

  const handleBridgeSpeechRef = useRef<(text: string) => boolean>(() => false);

  const clearCooldownTimer = useCallback(() => {
    if (cooldownTimerRef.current !== null) {
      window.clearInterval(cooldownTimerRef.current);
      window.clearTimeout(cooldownTimerRef.current);
      cooldownTimerRef.current = null;
    }
  }, []);

  const isBridgeAudioBusy = useCallback((): boolean => {
    if (bridgeAiSpeakingRef.current) return true;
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

  const logCitizenVoice = useCallback((text: string) => {
    const clean = String(text || '').trim();
    if (!clean) return;
    lastSelfLoggedCitizenRef.current = clean;
    onAppendDialogueRef.current?.('CITIZEN', clean);
  }, []);

  const stopBridgeMic = useCallback(() => {
    clearCooldownTimer();
    bridgeMicSessionRef.current += 1;
    recRef.current?.stop();
    recRef.current = null;
    setBridgeMicListening(false);
    setBridgeInterimTranscript('');
  }, [clearCooldownTimer]);

  const stopBridgeAudioAndMic = useCallback(() => {
    clearCooldownTimer();
    bridgeSpeakTokenRef.current += 1;
    bridgeAiSpeakingRef.current = false;
    setBridgeAiSpeaking(false);
    bridgeMicSessionRef.current += 1;
    recRef.current?.stop();
    recRef.current = null;
    setBridgeMicListening(false);
    setBridgeInterimTranscript('');
  }, [clearCooldownTimer]);

  const clearTransientTimer = useCallback(() => {
    if (transientTimerRef.current !== null) {
      window.clearTimeout(transientTimerRef.current);
      transientTimerRef.current = null;
    }
  }, []);

  const startBridgeMic = useCallback(
    (forwardNormalIfNotEmergency = false) => {
      // Strict half-duplex TTS-to-mic lock: never open mic while AI is speaking
      if (isBridgeAudioBusy()) return;
      stopBridgeMic();
      onStopNormalMic?.();
      const sessionId = ++bridgeMicSessionRef.current;
      setBridgeMicListening(true);
      const activeLang = guardsRef.current.language || 'ta-IN';
      const handle = startLiveSpeechRecognition(
        activeLang,
        (transcript, isFinal) => {
          // Strict echo discard: ignore any transcript arriving while AI is speaking or from stale session
          if (sessionId !== bridgeMicSessionRef.current || isBridgeAudioBusy()) {
            return;
          }
          setBridgeInterimTranscript(transcript);
          if (isFinal && transcript.trim()) {
            const finalStr = transcript.trim();
            setBridgeInterimTranscript('');
            stopBridgeMic();
            const intercepted = handleBridgeSpeechRef.current(finalStr);
            if (!intercepted && forwardNormalIfNotEmergency) {
              lastForwardedTranscriptRef.current = finalStr;
              onForwardNormalSpeech(finalStr);
            }
          }
        },
        () => {
          if (sessionId !== bridgeMicSessionRef.current) return;
          setBridgeMicListening(false);
          setBridgeInterimTranscript('');
        },
        () => {
          if (sessionId !== bridgeMicSessionRef.current) return;
          setBridgeMicListening(false);
        }
      );
      recRef.current = handle;
    },
    [isBridgeAudioBusy, onForwardNormalSpeech, onStopNormalMic, stopBridgeMic]
  );

  const speakBridgePrompt = useCallback(
    (
      text: string,
      lang: 'ta-IN' | 'en-IN',
      autoListenAfter: boolean,
      options?: { logToChat?: boolean; onAfterCooldown?: () => void }
    ) => {
      clearCooldownTimer();
      hardCancelAllAudio();
      stopBridgeMic();
      onStopNormalMic?.();
      if (options?.logToChat !== false && guardsRef.current.isCallActive) {
        onAppendDialogueRef.current?.('AI', text);
      }
      bridgeAiSpeakingRef.current = true;
      setBridgeAiSpeaking(true);
      const token = ++bridgeSpeakTokenRef.current;
      speakVoiceResponse(text, lang, () => {
        if (token !== bridgeSpeakTokenRef.current) return;
        // True Speech-Completion Gate: poll speechSynthesis.speaking || pending every 150ms
        // and only proceed once BOTH are false continuously for 600ms.
        let quietMs = 0;
        cooldownTimerRef.current = window.setInterval(() => {
          if (token !== bridgeSpeakTokenRef.current) {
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
          if (token !== bridgeSpeakTokenRef.current) return;
          bridgeAiSpeakingRef.current = false;
          setBridgeAiSpeaking(false);
          if (options?.onAfterCooldown) {
            options.onAfterCooldown();
            return;
          }
          if (
            autoListenAfter &&
            guardsRef.current.isCallActive &&
            !guardsRef.current.isDemoRunning &&
            (phaseRef.current === 'CONFIRMING_EMERGENCY' ||
              phaseRef.current === 'CAPTURING_DANGER_DETAILS' ||
              phaseRef.current === 'KEYPAD_9_MENU')
          ) {
            startBridgeMic(false);
          }
        }, 150);
      });
    },
    [clearCooldownTimer, onStopNormalMic, startBridgeMic, stopBridgeMic]
  );

  const logMisuseDeflection = useCallback(
    async (
      rawTranscript: string,
      classification: EmergencyClassificationResult,
      forwardToCall: boolean
    ) => {
      const g = guardsRef.current;
      const ward = classification.detectedWard ?? g.activeWard ?? 4;
      const deflectedAtIst = formatIstClock();

      const notice: MisuseDeflectionNotice = {
        rawTranscript,
        matchedUrgencyKeywords: classification.matchedKeywords,
        matchedCivicKeywords: classification.matchedCivicKeywords,
        reasonTa: ROUTINE_CIVIC_DEFLECTION_TA,
        reasonEn: ROUTINE_CIVIC_DEFLECTION_EN,
        callerChannel: g.callerChannel,
        wardNumber: ward,
        deflectedAtIst,
        forwardedToNormalIntake: forwardToCall,
      };

      // Immediately exit EMERGENCY SOS MODE, clear crimson SOS diversion, and hide SOS process box
      setPendingIntercept(null);
      setLatestSpokenDangerText('');
      setPipelineStep(0);
      setDispatchError(null);
      setMisuseNotice(g.isCallActive ? null : notice);
      setSosPhase('MISUSE_DEFLECTED_TO_CIVIC');
      phaseRef.current = 'MISUSE_DEFLECTED_TO_CIVIC';
      clearTransientTimer();

      // Persist isolated anti-misuse metric on server (non-blocking)
      fetch('/api/v3/sos/log-misuse-deflected', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          caller_phone: g.callerPhone || '98401-XXXXX',
          caller_channel: g.callerChannel,
          ward_number: ward,
          utterance_sample: rawTranscript.slice(0, 220),
        }),
      })
        .then(() => {
          window.dispatchEvent(new CustomEvent('gv:sos-updated'));
        })
        .catch(() => {
          // Non-fatal metric error
        });

      const spokenNotice =
        g.language === 'ta-IN' ? ROUTINE_CIVIC_DEFLECTION_TA : ROUTINE_CIVIC_DEFLECTION_EN;

      if (forwardToCall) {
        let forwarded = false;
        const doForward = () => {
          if (forwarded) return;
          forwarded = true;
          lastForwardedTranscriptRef.current = rawTranscript;
          onForwardNormalSpeech(rawTranscript);
        };
        // Speak aloud & print ONLY the crisp 1-line explanation in normal chat, then forward exact utterance into normal civic filing
        speakBridgePrompt(spokenNotice, g.language, false, {
          logToChat: true,
          onAfterCooldown: doForward,
        });
      } else {
        speakBridgePrompt(spokenNotice, g.language, false, { logToChat: true });
      }

      transientTimerRef.current = window.setTimeout(() => {
        transientTimerRef.current = null;
        if (
          phaseRef.current === 'MISUSE_DEFLECTED_TO_CIVIC' ||
          phaseRef.current === 'MISUSE_DEFLECTED'
        ) {
          setSosPhase('IDLE');
          phaseRef.current = 'IDLE';
        }
      }, 6000);
    },
    [clearTransientTimer, onForwardNormalSpeech, speakBridgePrompt]
  );

  const dispatchConfirmedSos = useCallback(
    async (params: {
      sosType: DispatchableSosType;
      triggerMode: SosTriggerMode;
      rawTranscript: string;
      wardNumber: number;
      confirmationMode: 'CALLER_CONFIRMED' | 'SILENT_99_OVERRIDE' | 'KEYPAD_DIRECT';
      t0InterceptedAtIst?: string;
    }) => {
      const isSilent =
        params.sosType === 'SILENT_DISTRESS_99' ||
        params.triggerMode === 'DTMF_9_9_SILENT';

      // Strict Life-Safety Gate before ANY voice-triggered SOS dispatch:
      // NEVER dispatch POST /api/v3/sos/trigger unless description genuinely matches one of the 8 official categories!
      if (params.triggerMode === 'VOICE_KEYWORD' && !isSilent) {
        const recheck = classifyEmergencyUtterance(params.rawTranscript);
        if (
          !OFFICIAL_8_CATEGORIES.includes(params.sosType as OfficialSosCategory) ||
          !isOfficialLifeSafetyEmergency(recheck)
        ) {
          void logMisuseDeflection(params.rawTranscript, recheck, true);
          return;
        }
      }

      clearTransientTimer();
      stopBridgeMic();
      onStopNormalMic?.();
      hardCancelAllAudio();

      const g = guardsRef.current;
      const effectiveWard =
        Number.isInteger(params.wardNumber) && params.wardNumber >= 1 && params.wardNumber <= 99
          ? params.wardNumber
          : g.activeWard || 4;
      const effectiveChannel = g.callerChannel;

      const structured = buildOfficialEmergencySummary(
        params.rawTranscript,
        params.sosType,
        effectiveWard,
        effectiveChannel
      );

      const t0Ist = params.t0InterceptedAtIst || formatIstClock();

      setDispatchError(null);
      setMisuseNotice(null);
      setIsDispatching(true);
      setSosPhase('DISPATCHED_LIVE_PROCESS');
      setPipelineStep(3);

      const effectiveCallerPhone = (g.callerPhone || '98401-XXXXX').trim();
      const effectiveCallerName =
        (g.callerName || '').trim() ||
        (effectiveChannel === 'PANCHAYAT_LANDLINE_PSTN'
          ? `Panchayat Landline 044 Caller (Ward ${effectiveWard})`
          : `Live 2G Mobile Caller (Ward ${effectiveWard})`);

      try {
        setPipelineStep(4);
        const resp = await fetch('/api/v3/sos/trigger', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sos_type: params.sosType,
            trigger_mode: params.triggerMode,
            caller_phone: effectiveCallerPhone,
            caller_name: effectiveCallerName,
            caller_channel: effectiveChannel,
            cell_tower_id: getChannelLocationTag(effectiveChannel, effectiveWard),
            panchayat_code: panchayatCode,
            panchayat_name: panchayatName,
            ward_number: effectiveWard,
            voice_transcript: params.rawTranscript,
            triggered_at_ist: t0Ist,
          }),
        });

        const data = (await resp.json()) as {
          ok: boolean;
          error?: string;
          alert?: TriggeredSosAlertPayload;
          silent_audio_suppressed?: boolean;
          spoken_message_ta?: string;
          spoken_message_en?: string;
        };

        if (!resp.ok || !data.ok || !data.alert) {
          setDispatchError(
            data.error || 'Unable to reach Emergency SOS gateway. Please retry immediately.'
          );
          setIsDispatching(false);
          return;
        }

        const silentFinal = Boolean(
          isSilent || data.silent_audio_suppressed || data.alert.silent_mode === 1
        );

        const nowMs = Date.now();
        const slaMins = Number(data.alert.target_action_sla_mins || structured.slaMins || 10);
        const t1Ist = data.alert.confirmed_at_ist || formatIstClock(new Date(nowMs));
        const deadlineIst =
          data.alert.target_action_deadline_ist ||
          formatIstClock(new Date(nowMs + slaMins * 60_000));

        setPipelineStep(5);
        setDispatchedReceipt({
          alert: data.alert,
          recognizedTranscript: params.rawTranscript,
          structuredComplaint: structured,
          confirmationMode: params.confirmationMode,
          callerChannel: data.alert.caller_channel || effectiveChannel,
          isSilentMode: silentFinal,
          triggeredAt: t1Ist,
          t0InterceptedAtIst: data.alert.triggered_at_ist || t0Ist,
          t1ConfirmedAtIst: t1Ist,
          targetActionSlaMins: slaMins,
          targetActionDeadlineIst: deadlineIst,
          dispatchedEpochMs: nowMs,
        });
        setPendingIntercept(null);
        setIsDispatching(false);

        window.dispatchEvent(new CustomEvent('gv:sos-updated'));

        if (silentFinal) {
          hardCancelAllAudio();
          stopBridgeAudioAndMic();
          onAppendDialogueRef.current?.(
            'SYSTEM',
            `🔇 9-9 Silent Distress transmitted (${data.alert.sos_code}) · ${data.alert.bridged_helpline} · ${data.alert.shg_responder_name} · SLA ${slaMins} mins — ZERO loudspeaker audio`
          );
        } else {
          const isLandlineChannel =
            (data.alert.caller_channel || effectiveChannel) === 'PANCHAYAT_LANDLINE_PSTN';
          const singleHelplineTa = `அவசர உதவி அனுப்பப்பட்டது (${data.alert.sos_code}). இணைக்கப்பட்ட உதவி எண்: ${data.alert.bridged_helpline}. கள பொறுப்பாளர்: ${data.alert.shg_responder_name} (${data.alert.shg_responder_group}). இலக்கு நடவடிக்கை நேரம்: ${slaMins} நிமிடங்களுக்குள் (${deadlineIst} முன்). இடம்: ${
            isLandlineChannel
              ? 'ஊராட்சி தரைவழி 044 நிலையான PSTN இடம்'
              : `வார்டு ${effectiveWard} செல் டவர் இடம்`
          }.`;
          const singleHelplineEn = `Emergency dispatched (${data.alert.sos_code}). Matched helpline: ${data.alert.bridged_helpline}. Responder: ${data.alert.shg_responder_name} (${data.alert.shg_responder_group}). Target Action SLA: within ${slaMins} mins (before ${deadlineIst}). Location: ${
            isLandlineChannel
              ? 'Panchayat Landline 044 Fixed PSTN Location'
              : `Ward ${effectiveWard} Cell-Tower LAC`
          }.`;
          const spokenMsg = g.language === 'ta-IN' ? singleHelplineTa : singleHelplineEn;
          speakBridgePrompt(spokenMsg, g.language, false, { logToChat: true });
        }
      } catch {
        setDispatchError('Emergency SOS server temporarily unreachable. Please retry.');
        setIsDispatching(false);
      }
    },
    [
      clearTransientTimer,
      logMisuseDeflection,
      onStopNormalMic,
      panchayatCode,
      panchayatName,
      speakBridgePrompt,
      stopBridgeAudioAndMic,
      stopBridgeMic,
    ]
  );

  const beginConfirmationGate = useCallback(
    (
      rawTranscript: string,
      classification: EmergencyClassificationResult,
      skipCitizenChatLog = false
    ) => {
      if (!classification.isEmergency || !classification.detectedCategory) return;

      clearTransientTimer();
      hardCancelAllAudio();
      stopBridgeMic();
      onStopNormalMic?.();

      if (!skipCitizenChatLog) {
        logCitizenVoice(rawTranscript);
      }

      const g = guardsRef.current;
      const resolvedWard = classification.detectedWard ?? g.activeWard ?? 4;
      const nowIst = formatIstClock();

      const interceptObj: PendingEmergencyIntercept = {
        rawTranscript,
        detectedCategory: classification.detectedCategory,
        hasSpecificDangerDetails: classification.hasSpecificDangerDetails,
        matchedKeywords: classification.matchedKeywords,
        callerPhone: g.callerPhone || '98401-XXXXX',
        callerName:
          g.callerName ||
          (g.callerChannel === 'PANCHAYAT_LANDLINE_PSTN'
            ? `Panchayat Landline 044 Caller (Ward ${resolvedWard})`
            : `Live 2G Caller (Ward ${resolvedWard})`),
        callerChannel: g.callerChannel,
        wardNumber: resolvedWard,
        interceptedAt: nowIst,
        interceptedAtIst: nowIst,
      };

      setDispatchError(null);
      setMisuseNotice(null);
      setLatestSpokenDangerText('');
      setPendingIntercept(interceptObj);
      setPipelineStep(1);
      setSosPhase('CONFIRMING_EMERGENCY');
      phaseRef.current = 'CONFIRMING_EMERGENCY';

      const prompt = g.language === 'ta-IN' ? SOS_CONFIRM_PROMPT_TA : SOS_CONFIRM_PROMPT_EN;
      speakBridgePrompt(prompt, g.language, true, { logToChat: true });
    },
    [clearTransientTimer, logCitizenVoice, onStopNormalMic, speakBridgePrompt, stopBridgeMic]
  );

  const confirmEmergencyNo = useCallback(
    (spokenOrKeypadReply?: string) => {
      const pending = pendingRef.current;
      const g = guardsRef.current;
      hardCancelAllAudio();
      stopBridgeMic();
      clearTransientTimer();

      logCitizenVoice(
        spokenOrKeypadReply ||
          (g.language === 'ta-IN' ? 'இல்லை — வழக்கமான அழைப்பு (0)' : 'No — Routine Normal Call (0)')
      );

      const originalTranscript = pending?.rawTranscript || '';
      setPendingIntercept(null);
      setLatestSpokenDangerText('');
      setPipelineStep(0);
      setSosPhase('FALSE_ALARM_CLEARED');
      phaseRef.current = 'FALSE_ALARM_CLEARED';

      // Only forward original transcript if we were actively recording a civic complaint AND it contains non-trivial civic text.
      // NEVER forward a bare word like "Emergency" / "அவசரம்" into Pre-Reg Name/Age/Ward or Opening Menu!
      const isBareEmergencyWord =
        /^(emergency|urgent|sos|help|help me|danger|avasaram|aapathu|அவசரம்|ஆபத்து|உதவி|காப்பாத்துங்க)[.!?\s]*$/i.test(
          originalTranscript.trim()
        );
      const shouldForwardOriginal =
        Boolean(originalTranscript) &&
        !isBareEmergencyWord &&
        g.callStage === 'RECORD_COMPLAINT' &&
        !g.isLandlinePreRegActive &&
        !g.digitEntryBlocked;

      const returnPrompt =
        g.language === 'ta-IN'
          ? 'சரி, அவசர பிரிவு ரத்து செய்யப்பட்டது. உங்கள் வழக்கமான ஊராட்சி அழைப்பு தொடர்கிறது.'
          : 'Okay, returning cleanly to your normal Panchayat call step.';

      speakBridgePrompt(returnPrompt, g.language, false, {
        logToChat: true,
        onAfterCooldown: () => {
          if (shouldForwardOriginal) {
            lastForwardedTranscriptRef.current = originalTranscript;
            onForwardNormalSpeech(originalTranscript);
          } else {
            onResumeNormalListeningRef.current?.();
          }
        },
      });

      transientTimerRef.current = window.setTimeout(() => {
        transientTimerRef.current = null;
        if (phaseRef.current === 'FALSE_ALARM_CLEARED') {
          setSosPhase('IDLE');
        }
      }, 4500);
    },
    [clearTransientTimer, logCitizenVoice, onForwardNormalSpeech, speakBridgePrompt, stopBridgeMic]
  );

  const confirmEmergencyYes = useCallback(
    (spokenOrKeypadReply?: string) => {
      const pending = pendingRef.current;
      if (!pending) return;

      const g = guardsRef.current;
      hardCancelAllAudio();
      stopBridgeMic();
      setPipelineStep(2);

      logCitizenVoice(
        spokenOrKeypadReply ||
          (g.language === 'ta-IN' ? 'ஆம் — அவசர நிலை உறுதி (1)' : 'Yes — Real Emergency Confirmed (1)')
      );
      onAppendDialogueRef.current?.(
        'SYSTEM',
        g.callerChannel === 'PANCHAYAT_LANDLINE_PSTN'
          ? '🚨 EMERGENCY SOS MODE (PANCHAYAT LANDLINE PSTN) — Normal intake halted · Fixed PSTN Location locked'
          : '🚨 EMERGENCY SOS MODE (2G MOBILE · CELL-TOWER LAC) — Normal intake halted'
      );

      if (
        pending.hasSpecificDangerDetails &&
        pending.detectedCategory !== 'GENERIC_PENDING_DETAILS'
      ) {
        void dispatchConfirmedSos({
          sosType: pending.detectedCategory,
          triggerMode: 'VOICE_KEYWORD',
          rawTranscript: pending.rawTranscript,
          wardNumber: pending.wardNumber,
          confirmationMode: 'CALLER_CONFIRMED',
          t0InterceptedAtIst: pending.interceptedAtIst,
        });
        return;
      }

      setSosPhase('CAPTURING_DANGER_DETAILS');
      phaseRef.current = 'CAPTURING_DANGER_DETAILS';
      const lang = g.language || 'ta-IN';
      speakBridgePrompt(
        lang === 'ta-IN' ? SOS_DETAILS_PROMPT_TA : SOS_DETAILS_PROMPT_EN,
        lang,
        true,
        { logToChat: true }
      );
    },
    [dispatchConfirmedSos, logCitizenVoice, speakBridgePrompt, stopBridgeMic]
  );

  const submitDangerDetails = useCallback(
    (followUpText: string) => {
      const cleanFollowUp = String(followUpText || '').trim();
      if (!cleanFollowUp) return;

      // Display recognized user voice visibly in the Call Chat
      logCitizenVoice(cleanFollowUp);

      const pending = pendingRef.current;
      const combinedTranscript = pending?.rawTranscript
        ? `${pending.rawTranscript} — ${cleanFollowUp}`
        : cleanFollowUp;

      // Strict 8-Category Life-Safety & Disaster Gate inside CAPTURING_DANGER_DETAILS:
      const followUpClass = classifyEmergencyUtterance(cleanFollowUp);
      const combinedClass = classifyEmergencyUtterance(combinedTranscript);

      const matchedCategory: OfficialSosCategory | null = isOfficialLifeSafetyEmergency(
        followUpClass
      )
        ? followUpClass.detectedCategory
        : isOfficialLifeSafetyEmergency(combinedClass)
          ? combinedClass.detectedCategory
          : null;

      // CRITICAL CHECK: If description matches NONE of the 8 real life/safety/disaster categories
      // (e.g., "dry tap", "no water", "garbage", "streetlight", "pothole", "தண்ணி வரல", or any routine civic issue):
      // STOP! DO NOT CALL POST /api/v3/sos/trigger — exit SOS immediately & forward straight to normal civic pipeline!
      if (!matchedCategory) {
        void logMisuseDeflection(cleanFollowUp, followUpClass, true);
        return;
      }

      setLatestSpokenDangerText(cleanFollowUp);

      const ward =
        followUpClass.detectedWard ??
        combinedClass.detectedWard ??
        pending?.wardNumber ??
        guardsRef.current.activeWard ??
        4;

      void dispatchConfirmedSos({
        sosType: matchedCategory,
        triggerMode: 'VOICE_KEYWORD',
        rawTranscript: combinedTranscript,
        wardNumber: ward,
        confirmationMode: 'CALLER_CONFIRMED',
        t0InterceptedAtIst: pending?.interceptedAtIst,
      });
    },
    [dispatchConfirmedSos, logCitizenVoice, logMisuseDeflection]
  );

  const selectDangerCategory = useCallback(
    (category: DispatchableSosType, triggerMode?: SosTriggerMode) => {
      const pending = pendingRef.current;
      const ward = pending?.wardNumber ?? guardsRef.current.activeWard ?? 4;
      const isSilent = category === 'SILENT_DISTRESS_99';
      const meta = OFFICIAL_SOS_CATALOG[category];

      if (isSilent) {
        hardCancelAllAudio();
      }

      const categoryLabel = `${meta.labelEn} (${meta.helpline}) · Ward ${ward}`;
      const transcript = pending?.rawTranscript
        ? `${pending.rawTranscript} — ${categoryLabel}`
        : categoryLabel;

      const resolvedMode: SosTriggerMode =
        triggerMode ||
        (category === 'SILENT_DISTRESS_99'
          ? 'DTMF_9_9_SILENT'
          : category === 'WOMEN_SAFETY_181_112'
            ? 'DTMF_9_1'
            : category === 'DISASTER_FLOOD_1077' || category === 'ELECTRICAL_HAZARD_1912'
              ? 'DTMF_9_2'
              : 'DTMF_KEYPAD_SOS');

      if (!isSilent) {
        logCitizenVoice(`Selected ${meta.shortBadge} (Keypad ${meta.keypadDigit})`);
      }

      void dispatchConfirmedSos({
        sosType: category,
        triggerMode: resolvedMode,
        rawTranscript: transcript,
        wardNumber: ward,
        confirmationMode: isSilent
          ? 'SILENT_99_OVERRIDE'
          : phaseRef.current === 'KEYPAD_9_MENU'
            ? 'KEYPAD_DIRECT'
            : 'CALLER_CONFIRMED',
        t0InterceptedAtIst: pending?.interceptedAtIst,
      });
    },
    [dispatchConfirmedSos, logCitizenVoice]
  );

  const openKeypad9SosMenu = useCallback(() => {
    const g = guardsRef.current;
    if (
      !g.isCallActive ||
      g.callStage === 'RINGING' ||
      g.isDemoRunning ||
      g.isPinLocked ||
      g.digitEntryBlocked ||
      g.isLandlinePreRegActive
    ) {
      return false;
    }
    clearTransientTimer();
    hardCancelAllAudio();
    stopBridgeMic();
    onStopNormalMic?.();
    setDispatchError(null);
    setMisuseNotice(null);
    setLatestSpokenDangerText('');
    setPipelineStep(1);
    setSosPhase('KEYPAD_9_MENU');
    phaseRef.current = 'KEYPAD_9_MENU';

    logCitizenVoice(
      g.language === 'ta-IN'
        ? 'கீபேட் 9 அழுத்தப்பட்டது — அவசர SOS'
        : 'Pressed 9 — Priority Emergency SOS'
    );
    onAppendDialogueRef.current?.(
      'SYSTEM',
      g.callerChannel === 'PANCHAYAT_LANDLINE_PSTN'
        ? '🚨 EMERGENCY SOS MODE (PANCHAYAT LANDLINE PSTN) — Normal intake halted · Fixed PSTN Location locked'
        : '🚨 EMERGENCY SOS MODE (2G MOBILE · CELL-TOWER LAC) — Normal intake halted'
    );

    const prompt = g.language === 'ta-IN' ? SOS_KEYPAD_9_PROMPT_TA : SOS_KEYPAD_9_PROMPT_EN;
    speakBridgePrompt(prompt, g.language, true, { logToChat: true });
    return true;
  }, [clearTransientTimer, logCitizenVoice, onStopNormalMic, speakBridgePrompt, stopBridgeMic]);

  const cancelKeypadMenu = useCallback(() => {
    const g = guardsRef.current;
    hardCancelAllAudio();
    stopBridgeAudioAndMic();
    setPendingIntercept(null);
    setLatestSpokenDangerText('');
    setPipelineStep(0);
    setSosPhase('IDLE');
    phaseRef.current = 'IDLE';
    logCitizenVoice(g.language === 'ta-IN' ? '0 — வழக்கமான அழைப்புக்குத் திரும்பு' : '0 — Return to Normal Call');
    speakBridgePrompt(
      g.language === 'ta-IN'
        ? 'அவசர மெனு ரத்து செய்யப்பட்டது. வழக்கமான ஊராட்சி அழைப்பு தொடர்கிறது.'
        : 'Emergency menu cancelled. Continuing your normal Panchayat call.',
      g.language,
      false,
      {
        logToChat: true,
        onAfterCooldown: () => onResumeNormalListeningRef.current?.(),
      }
    );
  }, [logCitizenVoice, speakBridgePrompt, stopBridgeAudioAndMic]);

  const dismissMisuseNotice = useCallback(() => {
    clearTransientTimer();
    setMisuseNotice(null);
    if (
      phaseRef.current === 'MISUSE_DEFLECTED' ||
      phaseRef.current === 'MISUSE_DEFLECTED_TO_CIVIC'
    ) {
      setSosPhase('IDLE');
      phaseRef.current = 'IDLE';
    }
  }, [clearTransientTimer]);

  const clearAndResumeNormalCall = useCallback(() => {
    clearTransientTimer();
    stopBridgeAudioAndMic();
    setPendingIntercept(null);
    setLatestSpokenDangerText('');
    setDispatchedReceipt(null);
    setMisuseNotice(null);
    setDispatchError(null);
    setPipelineStep(0);
    setSosPhase('IDLE');
    phaseRef.current = 'IDLE';
  }, [clearTransientTimer, stopBridgeAudioAndMic]);

  const triggerManualMisuseTest = useCallback(
    (phrase = 'அவசரம், எங்க வார்டுல தண்ணி வரல') => {
      const classification = classifyEmergencyUtterance(phrase);
      void logMisuseDeflection(phrase, classification, guardsRef.current.isCallActive);
    },
    [logMisuseDeflection]
  );

  /**
   * Primary speech interception gate — runs BEFORE Info Desk, Menu Router, and Normal Civic Intake.
   * Respects Landline Pre-Reg & Digit collection boundaries (only explicit 8-category life-safety
   * emergencies may interrupt Name/Age/Ward/PCN/PIN collection).
   */
  const interceptSpeech = useCallback(
    (rawText: string): boolean => {
      const clean = String(rawText || '').trim();
      if (!clean) return false;

      const g = guardsRef.current;
      if (g.isDemoRunning || !g.isCallActive) {
        return false;
      }

      const currentPhase = phaseRef.current;

      if (currentPhase === 'CONFIRMING_EMERGENCY') {
        const decision = parseTamilYesNo(clean);
        if (decision === 'NO') {
          confirmEmergencyNo(clean);
          return true;
        }
        if (decision === 'YES') {
          confirmEmergencyYes(clean);
          return true;
        }
        // If caller speaks specific danger words or a routine civic complaint directly during confirmation:
        const followClass = classifyEmergencyUtterance(clean);
        if (
          followClass.decision === 'MISUSE_DEFLECTED_TO_CIVIC' ||
          (followClass.decision === 'NORMAL_CIVIC' && followClass.matchedCivicKeywords.length > 0)
        ) {
          logCitizenVoice(clean);
          void logMisuseDeflection(clean, followClass, true);
          return true;
        }
        if (isOfficialLifeSafetyEmergency(followClass)) {
          logCitizenVoice(clean);
          setLatestSpokenDangerText(clean);
          onAppendDialogueRef.current?.(
            'SYSTEM',
            g.callerChannel === 'PANCHAYAT_LANDLINE_PSTN'
              ? '🚨 EMERGENCY SOS MODE (PANCHAYAT LANDLINE PSTN) — Normal intake halted · Fixed PSTN Location locked'
              : '🚨 EMERGENCY SOS MODE (2G MOBILE · CELL-TOWER LAC) — Normal intake halted'
          );
          const pending = pendingRef.current;
          const combined = pending?.rawTranscript ? `${pending.rawTranscript} — ${clean}` : clean;
          void dispatchConfirmedSos({
            sosType: followClass.detectedCategory,
            triggerMode: 'VOICE_KEYWORD',
            rawTranscript: combined,
            wardNumber: followClass.detectedWard ?? pending?.wardNumber ?? g.activeWard ?? 4,
            confirmationMode: 'CALLER_CONFIRMED',
            t0InterceptedAtIst: pending?.interceptedAtIst,
          });
          return true;
        }
        logCitizenVoice(clean);
        const prompt = g.language === 'ta-IN' ? SOS_CONFIRM_PROMPT_TA : SOS_CONFIRM_PROMPT_EN;
        speakBridgePrompt(prompt, g.language, true, { logToChat: true });
        return true;
      }

      if (currentPhase === 'CAPTURING_DANGER_DETAILS') {
        const decision = parseTamilYesNo(clean);
        if (decision === 'NO') {
          confirmEmergencyNo(clean);
          return true;
        }
        submitDangerDetails(clean);
        return true;
      }

      if (currentPhase === 'KEYPAD_9_MENU') {
        if (parseTamilYesNo(clean) === 'NO') {
          cancelKeypadMenu();
          return true;
        }
        const classification = classifyEmergencyUtterance(clean);
        logCitizenVoice(clean);
        if (isOfficialLifeSafetyEmergency(classification)) {
          setLatestSpokenDangerText(clean);
          void dispatchConfirmedSos({
            sosType: classification.detectedCategory,
            triggerMode: 'VOICE_KEYWORD',
            rawTranscript: clean,
            wardNumber: classification.detectedWard ?? g.activeWard ?? 4,
            confirmationMode: 'CALLER_CONFIRMED',
          });
          return true;
        }
        if (classification.decision !== 'GENERIC_CONFIRM_NEEDED') {
          // Matches none of the 8 official life-safety categories (e.g., "dry tap", "garbage", "streetlight") -> deflect to normal civic pipeline!
          void logMisuseDeflection(clean, classification, true);
          return true;
        }
        // Prompt crisply if caller only repeated a generic word like "emergency"
        speakBridgePrompt(
          g.language === 'ta-IN' ? SOS_DETAILS_PROMPT_TA : SOS_DETAILS_PROMPT_EN,
          g.language,
          true,
          { logToChat: true }
        );
        return true;
      }

      // IDLE / FALSE_ALARM_CLEARED / MISUSE_DEFLECTED / DISPATCHED_LIVE_PROCESS:
      const classification = classifyEmergencyUtterance(clean);

      // Strict Landline Pre-Reg & Digit Entry Safety Boundary (Rule A):
      // During Name/Age/Ward/OTP/PCN/PIN collection, ONLY explicit 8-category life-safety emergencies may interrupt!
      if (g.isLandlinePreRegActive || g.digitEntryBlocked) {
        if (classification.decision === 'SPECIFIC_EMERGENCY') {
          beginConfirmationGate(clean, classification, false);
          return true;
        }
        return false;
      }

      if (classification.decision === 'MISUSE_DEFLECTED_TO_CIVIC') {
        logCitizenVoice(clean);
        void logMisuseDeflection(clean, classification, true);
        return true;
      }

      if (
        classification.decision === 'SPECIFIC_EMERGENCY' ||
        classification.decision === 'GENERIC_CONFIRM_NEEDED'
      ) {
        beginConfirmationGate(clean, classification, false);
        return true;
      }

      return false;
    },
    [
      beginConfirmationGate,
      cancelKeypadMenu,
      confirmEmergencyNo,
      confirmEmergencyYes,
      dispatchConfirmedSos,
      logCitizenVoice,
      logMisuseDeflection,
      speakBridgePrompt,
      submitDangerDetails,
    ]
  );

  handleBridgeSpeechRef.current = interceptSpeech;

  /**
   * Primary keypad interception gate for BOTH Mobile Button Phone AND Panchayat Landline.
   * Strictly preserves Landline Pre-Reg (Name/Age/Ward), PCN/PIN/OTP digit collection, and PIN-Lockout Press 9.
   */
  const interceptDigit = useCallback(
    (digit: string): boolean => {
      const g = guardsRef.current;
      if (g.isDemoRunning || !g.isCallActive) {
        return false;
      }

      const currentPhase = phaseRef.current;

      if (currentPhase === 'CONFIRMING_EMERGENCY') {
        if (digit === '1') {
          confirmEmergencyYes();
          return true;
        }
        if (digit === '0') {
          confirmEmergencyNo();
          return true;
        }
        if (digit === '9') {
          selectDangerCategory('SILENT_DISTRESS_99', 'DTMF_9_9_SILENT');
          return true;
        }
        return true;
      }

      if (currentPhase === 'CAPTURING_DANGER_DETAILS') {
        if (digit === '0') {
          confirmEmergencyNo();
          return true;
        }
        const mapped = KEYPAD_DIGIT_TO_CATEGORY[digit];
        if (mapped) {
          selectDangerCategory(mapped, digit === '9' ? 'DTMF_9_9_SILENT' : 'DTMF_KEYPAD_SOS');
          return true;
        }
        return true;
      }

      if (currentPhase === 'KEYPAD_9_MENU') {
        if (digit === '0') {
          cancelKeypadMenu();
          return true;
        }
        const mapped = KEYPAD_DIGIT_TO_CATEGORY[digit];
        if (mapped) {
          if (digit === '9') hardCancelAllAudio();
          selectDangerCategory(mapped, digit === '9' ? 'DTMF_9_9_SILENT' : 'DTMF_KEYPAD_SOS');
          return true;
        }
        return true;
      }

      // IDLE / DEFLECTED: NEVER hijack keypad during Landline Pre-Reg, PIN Lockout, Digit Collection, or Ringing!
      if (digit === '9') {
        if (
          g.callStage === 'RINGING' ||
          g.isPinLocked ||
          g.digitEntryBlocked ||
          g.isLandlinePreRegActive
        ) {
          return false;
        }
        return openKeypad9SosMenu();
      }

      return false;
    },
    [
      cancelKeypadMenu,
      confirmEmergencyNo,
      confirmEmergencyYes,
      openKeypad9SosMenu,
      selectDangerCategory,
    ]
  );

  // Passive observer for auto-started mic utterances inside useTelephonyCall (zero edits to useTelephonyCall.ts)
  useEffect(() => {
    const seen = seenDialogueIdsRef.current;
    if (dialogue.length === 0) {
      seen.clear();
      return;
    }

    const freshEntries = dialogue.filter((d) => !seen.has(d.id));
    for (const entry of freshEntries) {
      seen.add(entry.id);
    }

    if (
      !isCallActive ||
      isDemoRunning ||
      (sosPhase !== 'IDLE' &&
        sosPhase !== 'MISUSE_DEFLECTED_TO_CIVIC' &&
        sosPhase !== 'MISUSE_DEFLECTED' &&
        sosPhase !== 'FALSE_ALARM_CLEARED')
    ) {
      return;
    }

    for (const entry of freshEntries) {
      if (entry.speaker !== 'CITIZEN') continue;
      const text = entry.text.trim();
      if (!text) continue;
      if (/^(Voice \/ DTMF PIN entered|OTP entered|Unlock OTP entered)/i.test(text)) continue;

      if (lastForwardedTranscriptRef.current && lastForwardedTranscriptRef.current === text) {
        lastForwardedTranscriptRef.current = null;
        continue;
      }
      if (lastSelfLoggedCitizenRef.current && lastSelfLoggedCitizenRef.current === text) {
        lastSelfLoggedCitizenRef.current = null;
        continue;
      }

      const classification = classifyEmergencyUtterance(text);
      if (guardsRef.current.isLandlinePreRegActive || guardsRef.current.digitEntryBlocked) {
        if (classification.decision === 'SPECIFIC_EMERGENCY') {
          beginConfirmationGate(text, classification, true);
          break;
        }
        continue;
      }

      if (classification.decision === 'MISUSE_DEFLECTED_TO_CIVIC') {
        void logMisuseDeflection(text, classification, false);
        break;
      }

      if (
        classification.decision === 'SPECIFIC_EMERGENCY' ||
        classification.decision === 'GENERIC_CONFIRM_NEEDED'
      ) {
        beginConfirmationGate(text, classification, true);
        break;
      }
    }
  }, [beginConfirmationGate, dialogue, isCallActive, isDemoRunning, logMisuseDeflection, sosPhase]);

  useEffect(() => {
    if (isDemoRunning) {
      clearTransientTimer();
      stopBridgeAudioAndMic();
      if (phaseRef.current !== 'IDLE') {
        setSosPhase('IDLE');
        phaseRef.current = 'IDLE';
        setPendingIntercept(null);
        setLatestSpokenDangerText('');
        setPipelineStep(0);
      }
      return;
    }

    if (
      !isCallActive &&
      phaseRef.current !== 'IDLE' &&
      phaseRef.current !== 'MISUSE_DEFLECTED' &&
      phaseRef.current !== 'MISUSE_DEFLECTED_TO_CIVIC'
    ) {
      clearTransientTimer();
      stopBridgeAudioAndMic();
      setSosPhase('IDLE');
      phaseRef.current = 'IDLE';
      setPendingIntercept(null);
      setLatestSpokenDangerText('');
      if (!dispatchedReceipt) {
        setPipelineStep(0);
      }
    }
  }, [clearTransientTimer, dispatchedReceipt, isCallActive, isDemoRunning, stopBridgeAudioAndMic]);

  useEffect(() => {
    return () => {
      clearTransientTimer();
      clearCooldownTimer();
      recRef.current?.stop();
    };
  }, [clearCooldownTimer, clearTransientTimer]);

  const guardStatus: GuardStatus = isDemoRunning
    ? 'PAUSED_FOR_DEMO'
    : sosPhase === 'CONFIRMING_EMERGENCY' ||
        sosPhase === 'CAPTURING_DANGER_DETAILS' ||
        sosPhase === 'KEYPAD_9_MENU' ||
        sosPhase === 'DISPATCHED_LIVE_PROCESS'
      ? 'INTERCEPTED_ACTIVE'
      : isCallActive
        ? 'LISTENING_LIVE'
        : 'STANDBY';

  return {
    sosPhase,
    guardStatus,
    pendingIntercept,
    latestSpokenDangerText,
    misuseNotice,
    pipelineStep,
    isDispatching,
    dispatchError,
    dispatchedReceipt,
    bridgeAiSpeaking,
    bridgeMicListening,
    bridgeInterimTranscript,
    isCallActive,
    isDemoRunning,
    isPinLocked,
    isLandline,
    callerChannel,
    activeWard,
    callerPhone,
    language,
    interceptSpeech,
    interceptDigit,
    openKeypad9SosMenu,
    confirmEmergencyYes,
    confirmEmergencyNo,
    submitDangerDetails,
    selectDangerCategory,
    cancelKeypadMenu,
    startBridgeMic,
    stopBridgeMic,
    dismissMisuseNotice,
    triggerManualMisuseTest,
    clearAndResumeNormalCall,
  };
}

export type V3CallSosBridgeHandle = ReturnType<typeof useV3CallSosBridge>;
