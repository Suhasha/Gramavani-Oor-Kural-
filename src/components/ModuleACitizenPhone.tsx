import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  PhoneIncoming,
  Play,
  Scale,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type {
  CallLog,
  Citizen,
  DemoCredential,
  DemoScenarioPreset,
  GramaVaniRole,
  ResolvedLocation,
  SmsMessage,
  Ticket,
} from '../types/gramavani';
import { useTelephonyCall } from '../hooks/useTelephonyCall';
import { useV3CallSosBridge } from '../hooks/useV3CallSosBridge';
import { useV3CallInfoDeskBridge } from '../hooks/useV3CallInfoDeskBridge';
import { ESevaiLandlineDesk } from './telephony/ESevaiLandlineDesk';
import { FeaturePhonePanel, type CallStage } from './telephony/FeaturePhonePanel';
import { LiveLocationRouter } from './telephony/LiveLocationRouter';
import { LiveSmsInbox } from './telephony/LiveSmsInbox';
import { LiveWebhookBridge } from './telephony/LiveWebhookBridge';
import { VoiceDialoguePanel } from './telephony/VoiceDialoguePanel';
import { StaffMissedCallQuickBar } from './v3/StaffMissedCallQuickBar';
import { EmergencySosLifelineBar } from './v3/EmergencySosLifelineBar';
import { PanchayatInfoDeskPanel } from './v3/PanchayatInfoDeskPanel';
import {
  detectTamilNormalComplaintSummary,
  isLandlinePhoneNumber,
  parseTamilVoiceMenuIntent,
} from '../utils/v3TamilVoiceNlu';

interface ModuleACitizenPhoneProps {
  citizens: Citizen[];
  demoCredentials: DemoCredential[];
  callLogs: CallLog[];
  tickets: Ticket[];
  pendingVerificationTickets: Ticket[];
  activeRole: GramaVaniRole;
  onSwitchRole: (role: GramaVaniRole) => void;
  activeScenario: DemoScenarioPreset | null;
  dialNumberOverride: string | null;
  dialTicketContext: Ticket | null;
  onClearDialOverride: () => void;
  liveSmsMessages: SmsMessage[];
  onPushSms: (sms: SmsMessage) => void;
  onClearSms: () => void;
  resolvedLocation: ResolvedLocation | null;
  onLocationResolved: (loc: ResolvedLocation) => void;
  onTicketCreated: (ticket: Ticket) => Promise<void>;
  onNavigateToTriangulation: (ticketId: string) => void;
  onCitizenRegistered: () => Promise<void>;
  onCitizenVerified: (ticketId: string, confirmed: boolean) => Promise<void>;
  onCallLogged: () => Promise<void>;
}

export function ModuleACitizenPhone({
  citizens,
  demoCredentials,
  callLogs,
  tickets,
  pendingVerificationTickets,
  activeRole,
  onSwitchRole,
  activeScenario,
  dialNumberOverride,
  dialTicketContext,
  onClearDialOverride,
  liveSmsMessages,
  onPushSms,
  onClearSms,
  resolvedLocation,
  onLocationResolved,
  onTicketCreated,
  onNavigateToTriangulation,
  onCitizenRegistered,
  onCitizenVerified,
  onCallLogged,
}: ModuleACitizenPhoneProps) {
  const [subTab, setSubTab] = useState<'phone' | 'esevai'>('phone');
  // Strictly in-memory session PIN map (never persisted to SQLite or localStorage)
  const [sessionPins, setSessionPins] = useState<Record<string, string>>({});
  const [isDemoRunning, setIsDemoRunning] = useState<boolean>(false);
  const [pendingForwardSpeech, setPendingForwardSpeech] = useState<string | null>(null);
  const [recognizedTamilHint, setRecognizedTamilHint] = useState<{
    labelTa: string;
    labelEn: string;
  } | null>(null);
  const [postPinVoiceReady, setPostPinVoiceReady] = useState<boolean>(false);
  const [browserSynthBusy, setBrowserSynthBusy] = useState<boolean>(false);

  const deferredCivicComplaintRef = useRef<string | null>(null);
  const micGateIntervalRef = useRef<number | null>(null);
  const pendingAutoMicAfterSynthRef = useRef<boolean>(false);
  const userStoppedMicRef = useRef<boolean>(false);

  const handleSwitchToPhoneTab = useCallback(() => setSubTab('phone'), []);
  const handleRecordSessionPin = useCallback((pcn: string, pin: string) => {
    setSessionPins((prev) => ({ ...prev, [pcn]: pin }));
  }, []);

  const interceptTelephonySpeechRef = useRef<(text: string) => boolean>(() => false);
  const handleInterceptTelephonySpeech = useCallback((text: string) => {
    return interceptTelephonySpeechRef.current(text);
  }, []);

  const call = useTelephonyCall({
    citizens,
    demoCredentials,
    activeRole,
    activeScenario,
    dialNumberOverride,
    dialTicketContext,
    onClearDialOverride,
    onPushSms,
    resolvedLocation,
    onLocationResolved,
    onTicketCreated,
    onCitizenRegistered,
    onCitizenVerified,
    onCallLogged,
    onSwitchToPhoneTab: handleSwitchToPhoneTab,
    onRecordSessionPin: handleRecordSessionPin,
    onInterceptSpokenUtterance: handleInterceptTelephonySpeech,
  });

  const isCallActive = call.callStage !== 'IDLE';
  const isLandline = isLandlinePhoneNumber(call.callerPhone);
  const isPinLocked =
    call.callStage === 'PIN_LOCKED_RECOVERY' || call.callStage === 'UNLOCK_OTP_VERIFY';
  const isLandlinePreRegActive =
    call.callStage === 'LANDLINE_PREREG_NAME' ||
    call.callStage === 'LANDLINE_PREREG_CONFIRM_NAME' ||
    call.callStage === 'LANDLINE_PREREG_AGE' ||
    call.callStage === 'LANDLINE_PREREG_CONFIRM_AGE' ||
    call.callStage === 'LANDLINE_PREREG_WARD' ||
    call.callStage === 'LANDLINE_PREREG_CONFIRM_WARD';
  const isCollectingDigits =
    call.callStage === 'EXISTING_PIN' ||
    call.callStage === 'NEW_OTP' ||
    call.callStage === 'UNLOCK_OTP_VERIFY' ||
    call.callStage === 'EXISTING_PCN' ||
    call.callStage === 'LANDLINE_PREREG_AGE' ||
    call.callStage === 'LANDLINE_PREREG_WARD' ||
    call.callStage === 'NEW_WARD';

  const matchedCitizen =
    citizens.find((c) => c.pcn === (call.lastCreatedTicket?.pcn || call.activePcn)) || null;
  const matchedDemoCred =
    demoCredentials.find((c) => c.demo_phone === call.callerPhone) || null;
  const activeWard =
    matchedCitizen?.ward_number ||
    matchedDemoCred?.ward_number ||
    activeScenario?.wardNumber ||
    4;
  const callerDisplayName =
    matchedCitizen?.full_name || matchedDemoCred?.full_name || undefined;

  // Clear transient flags cleanly when call returns to IDLE or switches preset
  useEffect(() => {
    if (call.callStage === 'IDLE') {
      setIsDemoRunning(false);
      setPostPinVoiceReady(false);
      setRecognizedTamilHint(null);
      setBrowserSynthBusy(false);
      deferredCivicComplaintRef.current = null;
      pendingAutoMicAfterSynthRef.current = false;
      userStoppedMicRef.current = false;
      if (micGateIntervalRef.current !== null) {
        window.clearInterval(micGateIntervalRef.current);
        micGateIntervalRef.current = null;
      }
    }
  }, [call.callStage]);

  useEffect(() => {
    setIsDemoRunning(false);
    deferredCivicComplaintRef.current = null;
  }, [activeScenario?.id]);

  const clearMicGatePoll = useCallback(() => {
    if (micGateIntervalRef.current !== null) {
      window.clearInterval(micGateIntervalRef.current);
      micGateIntervalRef.current = null;
    }
  }, []);

  const lastSynthBusyAtRef = useRef<number>(0);

  /**
   * True Speech-Completion Mic Gate (Fix #2):
   * Polls window.speechSynthesis.speaking || window.speechSynthesis.pending every 150ms.
   * Only starts SpeechRecognition after BOTH are false continuously for 600ms.
   */
  const scheduleSpeechGatedMicStart = useCallback(
    (startFn: () => void) => {
      clearMicGatePoll();

      const isSynthBusyNow = (): boolean => {
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          try {
            return window.speechSynthesis.speaking || window.speechSynthesis.pending;
          } catch {
            return false;
          }
        }
        return false;
      };

      // If browser speechSynthesis has already been continuously quiet for >= 600ms, start immediately
      if (!isSynthBusyNow() && Date.now() - lastSynthBusyAtRef.current >= 600) {
        startFn();
        return;
      }

      let quietMs = 0;
      micGateIntervalRef.current = window.setInterval(() => {
        if (isSynthBusyNow()) {
          lastSynthBusyAtRef.current = Date.now();
          quietMs = 0;
          return;
        }
        quietMs += 150;
        if (quietMs >= 600) {
          clearMicGatePoll();
          startFn();
        }
      }, 150);
    },
    [clearMicGatePoll]
  );

  useEffect(() => {
    return () => {
      clearMicGatePoll();
    };
  }, [clearMicGatePoll]);

  const infoDeskSpeechInterceptorRef = useRef<(text: string) => boolean>(() => false);
  const activateInfoDeskRef = useRef<(speakPrompt?: boolean) => void>(() => {});
  const callStageRef = useRef<CallStage>(call.callStage);
  callStageRef.current = call.callStage;
  const isLandlineRef = useRef<boolean>(isLandline);
  isLandlineRef.current = isLandline;
  const isLandlinePreRegRef = useRef<boolean>(isLandlinePreRegActive);
  isLandlinePreRegRef.current = isLandlinePreRegActive;
  const isCollectingDigitsRef = useRef<boolean>(isCollectingDigits);
  isCollectingDigitsRef.current = isCollectingDigits;

  /**
   * Unified Safe Speech Pipeline (Steps 2 -> 3 -> 4; Step 1 SOS Guard runs before calling this):
   * 2. Option 5 Grounded Info Desk (Mobile + Landline)
   * 3. Spoken Tamil/Tanglish/English Menu Command Router (when in menu stages)
   * 4. Original Normal Civic Complaint Handler (with colloquial Tamil parity metadata)
   */
  const routeNonEmergencySpeech = useCallback(
    (rawText: string) => {
      const clean = String(rawText || '').trim();
      if (!clean) return;

      // Step 2: Option 5 Grounded Panchayat Info & Budget Desk
      if (infoDeskSpeechInterceptorRef.current(clean)) {
        return;
      }

      const stage = callStageRef.current;

      // Step 3: Spoken Tamil/Tanglish/English Menu Command Router (never during Pre-Reg or digit entry)
      if (
        !isLandlinePreRegRef.current &&
        !isCollectingDigitsRef.current &&
        (stage === 'AUTHENTICATED_MENU' ||
          stage === 'STATUS_READ_MENU' ||
          stage === 'CALL_GREETING')
      ) {
        const menuIntent = parseTamilVoiceMenuIntent(clean, { isLandline: isLandlineRef.current });
        if (menuIntent === '5') {
          call.appendDialogue('CITIZEN', clean);
          activateInfoDeskRef.current(true);
          return;
        }
        if (stage === 'AUTHENTICATED_MENU' && menuIntent && menuIntent !== '0') {
          call.handlePressDtmfKey(menuIntent);
          return;
        }
        if (stage === 'STATUS_READ_MENU' && menuIntent === '1') {
          call.handlePressDtmfKey('1');
          return;
        }
      }

      // Step 4: Original Normal Civic Complaint Handler (Tamil colloquial enrichment so Tamil never fails!)
      const tamilComplaint = detectTamilNormalComplaintSummary(clean);
      let textToForward = clean;
      if (tamilComplaint.matched) {
        setRecognizedTamilHint({
          labelTa: tamilComplaint.labelTa,
          labelEn: tamilComplaint.labelEn,
        });
        textToForward = tamilComplaint.enrichedForNlp;
      }

      // If a deflected routine complaint (e.g., "dry tap") arrives on AUTHENTICATED_MENU:
      if (stage === 'AUTHENTICATED_MENU') {
        if (isLandlineRef.current) {
          // On Landline post-PIN, ensure >= 8 chars so useTelephonyCall immediately enters RECORD_COMPLAINT & files it
          if (textToForward.trim().length < 8) {
            textToForward = tamilComplaint.matched
              ? `${clean} (${tamilComplaint.englishHint})`
              : `${clean} — civic complaint`;
          }
          setPendingForwardSpeech(textToForward);
          call.setManualInput(textToForward);
          return;
        }
        // On Mobile AUTHENTICATED_MENU, queue the complaint and press 1 to enter RECORD_COMPLAINT (or PIN -> RECORD_COMPLAINT)
        deferredCivicComplaintRef.current = textToForward;
        call.handlePressDtmfKey('1');
        return;
      }

      setPendingForwardSpeech(textToForward);
      call.setManualInput(textToForward);
    },
    [call.appendDialogue, call.handlePressDtmfKey, call.setManualInput]
  );

  useEffect(() => {
    if (pendingForwardSpeech !== null && call.manualInput === pendingForwardSpeech) {
      setPendingForwardSpeech(null);
      call.handleSubmitManualInput();
    }
  }, [pendingForwardSpeech, call.manualInput, call.handleSubmitManualInput]);

  // Auto-submit queued deflected routine complaint once Mobile call enters RECORD_COMPLAINT
  useEffect(() => {
    if (call.callStage === 'RECORD_COMPLAINT' && deferredCivicComplaintRef.current) {
      const queued = deferredCivicComplaintRef.current;
      deferredCivicComplaintRef.current = null;
      setPendingForwardSpeech(queued);
      call.setManualInput(queued);
    }
  }, [call.callStage, call.setManualInput]);

  const handleResumeNormalListening = useCallback(() => {
    const st = callStageRef.current;
    if (st !== 'IDLE' && st !== 'RINGING' && st !== 'COMPLETE') {
      userStoppedMicRef.current = false;
      scheduleSpeechGatedMicStart(() => {
        if (callStageRef.current !== 'IDLE' && callStageRef.current !== 'COMPLETE') {
          call.startMic();
        }
      });
    }
  }, [call.startMic, scheduleSpeechGatedMicStart]);

  const sosBridge = useV3CallSosBridge({
    isCallActive,
    isDemoRunning,
    isPinLocked,
    isLandline,
    isLandlinePreRegActive,
    isCollectingDigits,
    isDigitInputStage: isCollectingDigits,
    callStage: call.callStage,
    callerPhone: call.callerPhone,
    callerName: callerDisplayName,
    activeWard,
    language: call.language,
    panchayatCode: resolvedLocation?.nearest_gp?.gp_code || 'TN-KANCH-KUND-SOMA',
    panchayatName: resolvedLocation?.nearest_gp?.gp_name || 'Somangalam GP',
    dialogue: call.dialogue,
    onStopNormalMic: call.pauseNormalAudioAndMic,
    onAppendDialogue: call.appendDialogue,
    onResumeNormalListening: handleResumeNormalListening,
    onForwardNormalSpeech: routeNonEmergencySpeech,
  });

  const isSosBlockingInfoDesk =
    sosBridge.sosPhase === 'CONFIRMING_EMERGENCY' ||
    sosBridge.sosPhase === 'CAPTURING_DANGER_DETAILS' ||
    sosBridge.sosPhase === 'KEYPAD_9_MENU' ||
    sosBridge.sosPhase === 'DISPATCHED_LIVE_PROCESS' ||
    sosBridge.isDispatching;

  const infoDeskBridge = useV3CallInfoDeskBridge({
    isCallActive,
    isDemoRunning,
    isPinLocked,
    isLandline,
    isLandlinePreRegActive,
    isCollectingDigits,
    isDigitInputStage: isCollectingDigits,
    sosActive: isSosBlockingInfoDesk,
    callStage: call.callStage,
    callerPhone: call.callerPhone,
    activeWard,
    language: call.language,
    onStopNormalMic: call.pauseNormalAudioAndMic,
    onAppendDialogue: call.appendDialogue,
    onInterceptEmergency: sosBridge.interceptSpeech,
  });
  infoDeskSpeechInterceptorRef.current = infoDeskBridge.interceptSpeech;
  activateInfoDeskRef.current = infoDeskBridge.activateInfoDeskMode;

  // Wire unified speech interception into useTelephonyCall's auto-started & manual live mic
  // so SOS, Option 5 Info Desk, and Tamil menu commands intercept cleanly BEFORE normal fallback.
  interceptTelephonySpeechRef.current = (rawText: string): boolean => {
    const clean = String(rawText || '').trim();
    if (!clean) return false;

    // 1. Emergency SOS Track (highest priority)
    if (sosBridge.interceptSpeech(clean)) {
      return true;
    }

    // 2. Option 5 Public Panchayat Info & Budget Desk
    if (infoDeskBridge.interceptSpeech(clean)) {
      return true;
    }

    const stage = callStageRef.current;

    // 3. Spoken Menu Intent Router (Option 5 / Post-PIN shortcuts; NEVER during Pre-Reg or digit entry)
    if (
      !isLandlinePreRegRef.current &&
      !isCollectingDigitsRef.current &&
      (stage === 'AUTHENTICATED_MENU' ||
        stage === 'STATUS_READ_MENU' ||
        stage === 'CALL_GREETING')
    ) {
      const menuIntent = parseTamilVoiceMenuIntent(clean, { isLandline: isLandlineRef.current });
      if (menuIntent === '5') {
        call.appendDialogue('CITIZEN', clean);
        infoDeskBridge.activateInfoDeskMode(true);
        return true;
      }
      if (stage === 'AUTHENTICATED_MENU' && menuIntent && menuIntent !== '0') {
        call.handlePressDtmfKey(menuIntent);
        return true;
      }
      if (stage === 'STATUS_READ_MENU' && menuIntent === '1') {
        call.handlePressDtmfKey('1');
        return true;
      }
    }

    // 4. Colloquial Tamil normal complaint parity metadata
    if (stage === 'RECORD_COMPLAINT') {
      const tamilComplaint = detectTamilNormalComplaintSummary(clean);
      if (tamilComplaint.matched) {
        setRecognizedTamilHint({
          labelTa: tamilComplaint.labelTa,
          labelEn: tamilComplaint.labelEn,
        });
        if (tamilComplaint.enrichedForNlp !== clean) {
          setPendingForwardSpeech(tamilComplaint.enrichedForNlp);
          call.setManualInput(tamilComplaint.enrichedForNlp);
          return true;
        }
      }
    }

    return false;
  };

  // Track post-PIN voice readiness badge cleanly (no duplicate unlogged TTS prompt —
  // useTelephonyCall speaks & prints the exact Post-PIN menu with Option 5 & 9 and auto-starts mic after 500ms)
  const prevCallStageRef = useRef<CallStage>(call.callStage);
  useEffect(() => {
    const prev = prevCallStageRef.current;
    prevCallStageRef.current = call.callStage;

    if (
      !isDemoRunning &&
      prev === 'EXISTING_PIN' &&
      (call.callStage === 'AUTHENTICATED_MENU' || call.callStage === 'RECORD_COMPLAINT')
    ) {
      setPostPinVoiceReady(true);
    }
  }, [call.callStage, isDemoRunning]);

  // Passive Browser Keep-Alive Heartbeat (Fix #2):
  // Every 3000ms checks if Chromium paused speechSynthesis mid-utterance and resumes it cleanly.
  useEffect(() => {
    if (!isCallActive) return;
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
  }, [isCallActive]);

  // Reset manual stop flag whenever AI starts speaking a fresh prompt
  useEffect(() => {
    if (call.aiSpeaking || sosBridge.bridgeAiSpeaking || infoDeskBridge.infoDeskAiSpeaking) {
      userStoppedMicRef.current = false;
    }
  }, [call.aiSpeaking, sosBridge.bridgeAiSpeaking, infoDeskBridge.infoDeskAiSpeaking]);

  // Non-Invasive True Speech-Completion Mic Guard (Fix #2):
  // Polls window.speechSynthesis.speaking || pending every 150ms during active calls.
  // Never lets SpeechRecognition cut off the tail end of the Landline greeting, and auto-opens
  // the mic only after BOTH speaking and pending are false continuously for 600ms.
  const callMicListeningRef = useRef<boolean>(call.micListening);
  callMicListeningRef.current = call.micListening;
  const callAiSpeakingRef = useRef<boolean>(call.aiSpeaking);
  callAiSpeakingRef.current = call.aiSpeaking;
  const sosPhaseRef = useRef(sosBridge.sosPhase);
  sosPhaseRef.current = sosBridge.sosPhase;
  const sosSilentRef = useRef<boolean>(Boolean(sosBridge.dispatchedReceipt?.isSilentMode));
  sosSilentRef.current = Boolean(sosBridge.dispatchedReceipt?.isSilentMode);
  const infoDeskActiveRef = useRef<boolean>(
    infoDeskBridge.infoDeskModeActive || infoDeskBridge.awaitingDisclosureConfirm
  );
  infoDeskActiveRef.current =
    infoDeskBridge.infoDeskModeActive || infoDeskBridge.awaitingDisclosureConfirm;

  useEffect(() => {
    if (!isCallActive || isDemoRunning) {
      setBrowserSynthBusy(false);
      pendingAutoMicAfterSynthRef.current = false;
      return;
    }

    let quietStreakMs = 0;
    const watcher = window.setInterval(() => {
      let synthBusy = false;
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          synthBusy = window.speechSynthesis.speaking || window.speechSynthesis.pending;
        } catch {
          synthBusy = false;
        }
      }

      if (synthBusy) {
        lastSynthBusyAtRef.current = Date.now();
        quietStreakMs = 0;
        setBrowserSynthBusy(true);

        // If mic started while browser speechSynthesis was still finishing an utterance,
        // stop it immediately so audio output is NEVER clipped, and resume after true speech end.
        if (callMicListeningRef.current) {
          call.stopMic();
          pendingAutoMicAfterSynthRef.current = true;
        } else if (!callAiSpeakingRef.current) {
          // Core safety timeout finished early while browser speechSynthesis is still speaking
          // the final words of a long greeting — queue auto-mic for true speech completion!
          pendingAutoMicAfterSynthRef.current = true;
        }
        return;
      }

      quietStreakMs += 150;
      if (quietStreakMs >= 600) {
        setBrowserSynthBusy(false);
        if (
          pendingAutoMicAfterSynthRef.current &&
          !userStoppedMicRef.current &&
          !sosSilentRef.current &&
          !callAiSpeakingRef.current &&
          !callMicListeningRef.current
        ) {
          pendingAutoMicAfterSynthRef.current = false;
          const st = callStageRef.current;
          const phase = sosPhaseRef.current;
          if (
            phase === 'CONFIRMING_EMERGENCY' ||
            phase === 'CAPTURING_DANGER_DETAILS' ||
            phase === 'KEYPAD_9_MENU'
          ) {
            sosBridge.startBridgeMic(false);
          } else if (infoDeskActiveRef.current) {
            infoDeskBridge.startInfoDeskMic();
          } else if (
            st !== 'IDLE' &&
            st !== 'RINGING' &&
            st !== 'COMPLETE' &&
            st !== 'HUMAN_ESCALATED' &&
            st !== 'NALSA_15100'
          ) {
            call.startMic();
          }
        }
      }
    }, 150);

    return () => window.clearInterval(watcher);
  }, [
    call.startMic,
    call.stopMic,
    infoDeskBridge.startInfoDeskMic,
    isCallActive,
    isDemoRunning,
    sosBridge.startBridgeMic,
  ]);

  // Unified half-duplex speaking & listening state across normal telephony, Option 5, and SOS
  const combinedAiSpeaking =
    call.aiSpeaking ||
    sosBridge.bridgeAiSpeaking ||
    infoDeskBridge.infoDeskAiSpeaking ||
    browserSynthBusy;
  const combinedMicListening =
    !combinedAiSpeaking &&
    (sosBridge.bridgeMicListening || infoDeskBridge.infoDeskMicListening || call.micListening);

  // If caller toggles ta-IN <-> en-IN while live mic is actively listening (and AI is not speaking),
  // restart the active mic immediately in the newly selected language!
  const prevLangRef = useRef<'ta-IN' | 'en-IN'>(call.language);
  useEffect(() => {
    if (prevLangRef.current === call.language) return;
    prevLangRef.current = call.language;
    if (!isCallActive || isDemoRunning || combinedAiSpeaking) return;

    if (sosBridge.bridgeMicListening) {
      scheduleSpeechGatedMicStart(() => sosBridge.startBridgeMic(false));
    } else if (infoDeskBridge.infoDeskMicListening) {
      scheduleSpeechGatedMicStart(() => infoDeskBridge.startInfoDeskMic());
    } else if (call.micListening) {
      scheduleSpeechGatedMicStart(() => call.startMic());
    }
  }, [
    call.language,
    call.micListening,
    call.startMic,
    combinedAiSpeaking,
    infoDeskBridge.infoDeskMicListening,
    infoDeskBridge.startInfoDeskMic,
    isCallActive,
    isDemoRunning,
    scheduleSpeechGatedMicStart,
    sosBridge.bridgeMicListening,
    sosBridge.startBridgeMic,
  ]);

  const handleWrappedRunScenarioWalkthrough = () => {
    setIsDemoRunning(true);
    setPostPinVoiceReady(false);
    sosBridge.stopBridgeMic();
    infoDeskBridge.stopInfoDeskMic();
    void call.handleRunScenarioWalkthrough();
  };

  const handleWrappedDialTollFree = () => {
    setIsDemoRunning(false);
    setPostPinVoiceReady(false);
    setRecognizedTamilHint(null);
    void call.handleDialTollFree();
  };

  const handleWrappedMissedCallCallback = () => {
    if (isLandline) return; // Strict Landline zero-regression guard
    setIsDemoRunning(false);
    setPostPinVoiceReady(false);
    setRecognizedTamilHint(null);
    call.handleMissedCallCallback();
  };

  const handleWrappedHangUp = () => {
    setIsDemoRunning(false);
    setPostPinVoiceReady(false);
    setRecognizedTamilHint(null);
    deferredCivicComplaintRef.current = null;
    pendingAutoMicAfterSynthRef.current = false;
    clearMicGatePoll();
    sosBridge.stopBridgeMic();
    infoDeskBridge.stopInfoDeskMic();
    call.handleHangUp();
  };

  const handleWrappedPressDtmfKey = (digit: string) => {
    if (sosBridge.interceptDigit(digit)) return;
    if (infoDeskBridge.interceptDigit(digit)) return;
    call.handlePressDtmfKey(digit);
  };

  const handleWrappedSubmitManualInput = () => {
    const text = call.manualInput.trim();
    if (!text) return;

    // Unified Safe Pipeline: 1. SOS Guard -> 2. Info Desk -> 3. Tamil Menu Router -> 4. Normal Complaint
    if (sosBridge.interceptSpeech(text)) {
      call.setManualInput('');
      return;
    }
    if (infoDeskBridge.interceptSpeech(text)) {
      call.setManualInput('');
      return;
    }

    const stage = call.callStage;
    if (
      !isLandlinePreRegActive &&
      !isCollectingDigits &&
      (stage === 'AUTHENTICATED_MENU' || stage === 'STATUS_READ_MENU' || stage === 'CALL_GREETING')
    ) {
      const menuIntent = parseTamilVoiceMenuIntent(text, { isLandline });
      if (menuIntent === '5') {
        call.setManualInput('');
        call.appendDialogue('CITIZEN', text);
        infoDeskBridge.activateInfoDeskMode(true);
        return;
      }
      if (stage === 'AUTHENTICATED_MENU' && menuIntent && menuIntent !== '0') {
        call.setManualInput('');
        call.handlePressDtmfKey(menuIntent);
        return;
      }
      if (stage === 'STATUS_READ_MENU' && menuIntent === '1') {
        call.setManualInput('');
        call.handlePressDtmfKey('1');
        return;
      }
    }

    if (stage === 'RECORD_COMPLAINT') {
      const tamilComplaint = detectTamilNormalComplaintSummary(text);
      if (tamilComplaint.matched) {
        setRecognizedTamilHint({
          labelTa: tamilComplaint.labelTa,
          labelEn: tamilComplaint.labelEn,
        });
        if (tamilComplaint.enrichedForNlp !== text) {
          setPendingForwardSpeech(tamilComplaint.enrichedForNlp);
          call.setManualInput(tamilComplaint.enrichedForNlp);
          return;
        }
      }
    }

    call.handleSubmitManualInput();
  };

  const handleWrappedStartListening = () => {
    // Strict half-duplex lock + True Speech-Completion Gate (150ms poll, 600ms continuous quiet)
    if (combinedAiSpeaking) return;
    userStoppedMicRef.current = false;
    scheduleSpeechGatedMicStart(() => {
      if (!isDemoRunning && isCallActive) {
        if (
          sosBridge.sosPhase === 'CONFIRMING_EMERGENCY' ||
          sosBridge.sosPhase === 'CAPTURING_DANGER_DETAILS' ||
          sosBridge.sosPhase === 'KEYPAD_9_MENU'
        ) {
          infoDeskBridge.stopInfoDeskMic();
          call.stopMic();
          sosBridge.startBridgeMic(false);
          return;
        }
        if (infoDeskBridge.infoDeskModeActive || infoDeskBridge.awaitingDisclosureConfirm) {
          sosBridge.stopBridgeMic();
          call.stopMic();
          infoDeskBridge.startInfoDeskMic();
          return;
        }
        sosBridge.stopBridgeMic();
        infoDeskBridge.stopInfoDeskMic();
        call.startMic();
        return;
      }
      call.startMic();
    });
  };

  const handleWrappedStopListening = () => {
    userStoppedMicRef.current = true;
    pendingAutoMicAfterSynthRef.current = false;
    clearMicGatePoll();
    sosBridge.stopBridgeMic();
    infoDeskBridge.stopInfoDeskMic();
    call.stopMic();
  };

  return (
    <div className="space-y-5">
      {/* Module A Sub-Switcher + Scenario Walkthrough Trigger */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="gv-glass-panel inline-flex items-center gap-1 p-1 rounded-lg">
          <button
            type="button"
            onClick={() => setSubTab('phone')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-all whitespace-nowrap cursor-pointer ${
              subTab === 'phone'
                ? 'gv-pill-active'
                : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Button-Phone, Landline &amp; Live SMS Simulator
          </button>
          <button
            type="button"
            onClick={() => setSubTab('esevai')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-all whitespace-nowrap cursor-pointer ${
              subTab === 'esevai'
                ? 'gv-pill-active'
                : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            e-Sevai Offline KYC &amp; Landline PCN Desk ({citizens.length})
          </button>
        </div>

        {activeScenario && subTab === 'phone' && (
          <button
            type="button"
            onClick={handleWrappedRunScenarioWalkthrough}
            className="gv-pill-active inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg transition-all hover:brightness-105 whitespace-nowrap cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            Run Spoken Scenario: {activeScenario.shortTitle}
          </button>
        )}
      </div>

      {/* Pending Outbound Verification Call Banner (Zero Silent Calls) */}
      {pendingVerificationTickets.length > 0 && subTab === 'phone' && (
        <div className="gv-glass-card bg-amber-50/85 dark:bg-amber-950/35 border-amber-300/80 dark:border-amber-500/40 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-amber-950 dark:text-amber-100">
            <span className="relative flex h-3 w-3 mt-1 shrink-0" aria-hidden="true">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-500 opacity-75" />
              <span className="relative inline-flex rounded-full h-3 w-3 bg-amber-500" />
            </span>
            <PhoneIncoming className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">
                Incoming Outbound AI Closure Verification Call ({pendingVerificationTickets.length} pending)
              </div>
              <p className="text-amber-900 dark:text-amber-200/90 mt-0.5">
                Officials marked{' '}
                <strong className="font-mono-tabular">
                  {pendingVerificationTickets[0].ticket_id}
                </strong>{' '}
                ({pendingVerificationTickets[0].category}) resolved. Officials cannot self-close
                until the citizen answers and confirms on their phone.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {call.callStage === 'OUTBOUND_VERIFY' && call.activeVerifyTicket ? (
              <>
                <button
                  type="button"
                  onClick={() => call.handleOutboundVerificationDecision(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 text-white rounded-md cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Confirm Fixed (Press 1 · 14d Warranty)
                </button>
                <button
                  type="button"
                  onClick={() => call.handleOutboundVerificationDecision(false)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-red-700 hover:bg-red-800 text-white rounded-md cursor-pointer"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  Dispute &amp; Reopen (Press 2)
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => call.answerOutboundVerificationCall(pendingVerificationTickets[0])}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-amber-700 hover:bg-amber-800 text-white rounded-md whitespace-nowrap cursor-pointer"
              >
                <PhoneIncoming className="w-3.5 h-3.5" />
                Answer Outbound Verification Call
              </button>
            )}
          </div>
        </div>
      )}

      {/* NALSA 15100 Active Banner */}
      {call.callStage === 'NALSA_15100' && (
        <div className="gv-glass-card bg-emerald-50/85 dark:bg-emerald-950/35 border-emerald-300/80 dark:border-emerald-500/40 rounded-xl p-3.5 flex items-center justify-between gap-3 text-xs text-emerald-950 dark:text-emerald-100">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden="true">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
            </span>
            <Scale className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
            <span>
              <strong>NALSA Toll-Free Helpline 15100 Active:</strong> Speaking Permanent Lok Adalat
              free legal aid handoff with attached Grievance Ticket &amp; PCN.
            </span>
          </div>
          <button
            type="button"
            onClick={call.handleHangUp}
            className="px-3 py-1 text-xs font-semibold bg-slate-900 text-white rounded-md cursor-pointer"
          >
            End 15100 Call
          </button>
        </div>
      )}

      {subTab === 'esevai' ? (
        <ESevaiLandlineDesk
          citizens={citizens}
          activeRole={activeRole}
          resolvedLocation={resolvedLocation}
          sessionPins={sessionPins}
          onRecordSessionPin={handleRecordSessionPin}
          onSwitchRole={onSwitchRole}
          onCitizenRegistered={onCitizenRegistered}
        />
      ) : (
        <div className="space-y-5">
          {/* v3.0A Field Worker 1-Ring ₹0 Missed-Call Check-In Sidecar */}
          <StaffMissedCallQuickBar />

          {/* v3.0G Unified Mobile & Landline 8-Helpline Emergency SOS + Anti-Misuse + Time of Action */}
          <EmergencySosLifelineBar
            liveBridge={sosBridge}
            language={call.language}
            onChangeLanguage={call.setLanguage}
          />

          {/* v3.0G Unified Mobile & Landline Option 5 Grounded Panchayat Info & Budget Desk */}
          <PanchayatInfoDeskPanel
            liveBridge={infoDeskBridge}
            language={call.language}
            onChangeLanguage={call.setLanguage}
          />

          {/* Live PSTN Webhook Bridge Drawer (Twilio TwiML & Exotel India) */}
          <LiveWebhookBridge
            pstnTickets={tickets.filter((t) => t.channel === 'REAL_PSTN_WEBHOOK')}
            onRefresh={onCallLogged}
            onInspectTicket={onNavigateToTriangulation}
          />

          {/* Live Device GPS / Cell-Tower Nearest GP & BDO Router */}
          <LiveLocationRouter
            activeRole={activeRole}
            resolvedLocation={resolvedLocation}
            onLocationResolved={onLocationResolved}
          />

          {/* Core Unified Side-by-Side Workspace: Feature Phone + Live SMS Inbox + Speaking Dialogue */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <div className="lg:col-span-4">
              <FeaturePhonePanel
                callerPhone={call.callerPhone}
                onChangeCallerPhone={call.setCallerPhone}
                demoCredentials={demoCredentials}
                callStage={call.callStage}
                callSeconds={call.callSeconds}
                language={call.language}
                onChangeLanguage={call.setLanguage}
                networkMode={call.networkMode}
                onChangeNetworkMode={call.setNetworkMode}
                aiSpeaking={combinedAiSpeaking}
                micListening={combinedMicListening}
                lcdLine1={call.lcdLine1}
                lcdLine2={call.lcdLine2}
                dtmfDisplayMasked={call.maskedDtmfDisplay}
                activePcn={call.activePcn}
                onDialTollFree={handleWrappedDialTollFree}
                onHangUp={handleWrappedHangUp}
                onPressDtmfKey={handleWrappedPressDtmfKey}
                onEscalateHuman={call.handleEscalateHuman}
                onMissedCallCallback={handleWrappedMissedCallCallback}
              />
            </div>

            <div className="lg:col-span-3">
              <LiveSmsInbox
                messages={liveSmsMessages}
                onApplyOtp={
                  call.callStage === 'NEW_OTP'
                    ? (otp) => {
                        call.verifyRegistrationOtp(otp);
                      }
                    : call.callStage === 'UNLOCK_OTP_VERIFY'
                      ? (otp) => {
                          call.verifyPinUnlockOtp(otp);
                        }
                      : undefined
                }
                onClearMessages={onClearSms}
              />
            </div>

            <div className="lg:col-span-5">
              <VoiceDialoguePanel
                callStage={call.callStage}
                dialogue={call.dialogue}
                aiSpeaking={combinedAiSpeaking}
                micListening={combinedMicListening}
                interimTranscript={
                  combinedAiSpeaking
                    ? ''
                    : sosBridge.bridgeMicListening
                      ? sosBridge.bridgeInterimTranscript
                      : infoDeskBridge.infoDeskMicListening
                        ? infoDeskBridge.infoDeskInterimTranscript
                        : call.interimTranscript
                }
                language={call.language}
                onChangeLanguage={call.setLanguage}
                isLandline={isLandline}
                postPinVoiceReady={postPinVoiceReady}
                sosPhase={sosBridge.sosPhase}
                infoDeskModeActive={infoDeskBridge.infoDeskModeActive}
                canUseOption5={
                  isCallActive &&
                  call.callStage !== 'RINGING' &&
                  call.callStage !== 'COMPLETE' &&
                  !isDemoRunning &&
                  !isPinLocked &&
                  !isCollectingDigits &&
                  !isLandlinePreRegActive &&
                  !isSosBlockingInfoDesk
                }
                canUseSos9={
                  isCallActive &&
                  call.callStage !== 'RINGING' &&
                  call.callStage !== 'COMPLETE' &&
                  !isDemoRunning &&
                  !isPinLocked &&
                  !isCollectingDigits &&
                  !isLandlinePreRegActive
                }
                onTriggerOption5={() => {
                  call.appendDialogue(
                    'CITIZEN',
                    'Pressed 5 — Public Panchayat Info & Budget Desk (Zero-PIN)'
                  );
                  infoDeskBridge.activateInfoDeskMode(true);
                }}
                onTriggerSos9={() => {
                  sosBridge.openKeypad9SosMenu();
                }}
                recognizedTamilHint={recognizedTamilHint}
                denoisedAudio={call.denoisedAudio}
                onToggleDenoise={call.handleToggleDenoise}
                audioMetrics={call.audioMetrics}
                onPlaySampleAudio={call.handlePlaySampleAudio}
                manualInput={call.manualInput}
                onChangeManualInput={call.setManualInput}
                onSubmitManualInput={handleWrappedSubmitManualInput}
                onStartListening={handleWrappedStartListening}
                onStopListening={handleWrappedStopListening}
                pendingExtraction={call.pendingExtraction}
                onConfirmComplaint={call.submitConfirmedTicket}
                onRetryComplaint={call.handleRetryComplaint}
                submittingTicket={call.submittingTicket}
                lastCreatedTicket={call.lastCreatedTicket}
                lastTicketNotificationChannel={call.lastTicketNotificationChannel}
                newlyIssuedCard={call.newlyIssuedCard}
                landlinePreregResult={call.landlinePreregResult}
                onOpenESevaiDesk={() => setSubTab('esevai')}
                activeCitizen={
                  citizens.find(
                    (c) => c.pcn === (call.lastCreatedTicket?.pcn || call.activePcn)
                  ) || null
                }
                resolvedLocation={resolvedLocation}
                onOpenTriangulation={onNavigateToTriangulation}
              />
            </div>
          </div>

          {/* Masked Telephony Audit Log */}
          <div className="gv-glass-card rounded-xl p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200/80 dark:border-slate-700/70 text-xs">
              <span className="font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                Masked Telephony Audit Trail (All 4-Digit PINs Redacted as ****)
              </span>
              <span className="font-mono-tabular text-slate-500 dark:text-slate-400">{callLogs.length} recent calls</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="text-slate-500 dark:text-slate-400 border-b border-slate-200/70 dark:border-slate-700/60">
                    <th className="py-1.5 pr-3 font-medium">Call ID</th>
                    <th className="py-1.5 pr-3 font-medium">PCN / CLI</th>
                    <th className="py-1.5 pr-3 font-medium">Channel &amp; DTMF (Masked)</th>
                    <th className="py-1.5 pr-3 font-medium">Summary</th>
                    <th className="py-1.5 text-right font-medium">Duration</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {callLogs.slice(0, 6).map((cl) => (
                    <tr key={cl.call_id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="py-2 pr-3 font-mono-tabular text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        {cl.call_id}
                      </td>
                      <td className="py-2 pr-3 font-mono-tabular text-blue-700 dark:text-sky-400 whitespace-nowrap">
                        {cl.pcn || cl.caller_masked}
                      </td>
                      <td className="py-2 pr-3 font-mono-tabular text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {cl.channel} · {cl.dtmf_sequence_masked}
                      </td>
                      <td className="py-2 pr-3 text-slate-700 dark:text-slate-200">{cl.summary}</td>
                      <td className="py-2 text-right font-mono-tabular text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {cl.duration_sec}s
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
