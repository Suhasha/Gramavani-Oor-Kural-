import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  Citizen,
  DemoCredential,
  DemoScenarioPreset,
  GramaVaniRole,
  LandlinePreregistration,
  NlpExtractionResult,
  ResolvedLocation,
  SmsMessage,
  Ticket,
  WardAlert,
} from '../types/gramavani';
import { apiFetch } from '../utils/api';
import {
  isSpeechOutputActive,
  parseAuthenticatedMenuChoice,
  parseNewOrExisting,
  parseSpokenConfirmation,
  parseSpokenDigits,
  parseSpokenNumber,
  playRecordBeep,
  playRingbackTone,
  playSmsNotificationTone,
  playTelephonyAudioSample,
  speakVoiceResponse,
  startLiveSpeechRecognition,
  stopSpeaking,
  type PcmAudioMetrics,
  type SpeechRecognitionHandle,
} from '../utils/audioEngine';
import type { CallStage } from '../components/telephony/FeaturePhonePanel';
import type { DialogueEntry } from '../components/telephony/VoiceDialoguePanel';

export interface UseTelephonyCallParams {
  citizens: Citizen[];
  demoCredentials: DemoCredential[];
  activeRole: GramaVaniRole;
  activeScenario: DemoScenarioPreset | null;
  dialNumberOverride: string | null;
  dialTicketContext: Ticket | null;
  onClearDialOverride: () => void;
  onPushSms: (sms: SmsMessage) => void;
  resolvedLocation: ResolvedLocation | null;
  onLocationResolved: (loc: ResolvedLocation) => void;
  onTicketCreated: (ticket: Ticket) => Promise<void>;
  onCitizenRegistered: () => Promise<void>;
  onCitizenVerified: (ticketId: string, confirmed: boolean) => Promise<void>;
  onCallLogged: () => Promise<void>;
  onSwitchToPhoneTab: () => void;
  onRecordSessionPin: (pcn: string, pin: string) => void;
  onInterceptSpokenUtterance?: (text: string) => boolean;
}

function nowTimeLabel(): string {
  return new Date().toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function isSharedLandlinePhone(phone: string): boolean {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return false;
  return (
    digits === '0442478110' ||
    digits.startsWith('044') ||
    digits === '91442478110' ||
    digits.startsWith('91044')
  );
}

function spellDigitsSlowly(digits: string): string {
  return String(digits || '')
    .replace(/\D/g, '')
    .split('')
    .join(', ');
}

export function useTelephonyCall({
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
  onSwitchToPhoneTab,
  onRecordSessionPin,
  onInterceptSpokenUtterance,
}: UseTelephonyCallParams) {
  const [callerPhone, setCallerPhone] = useState<string>(
    demoCredentials[0]?.demo_phone || '9840100482'
  );
  const [language, setLanguage] = useState<'ta-IN' | 'en-IN'>('ta-IN');
  const [networkMode, setNetworkMode] = useState<'NORMAL_GSM' | 'POOR_RURAL_2G'>('NORMAL_GSM');
  const [denoisedAudio, setDenoisedAudio] = useState<boolean>(true);
  const [filterDemoRan, setFilterDemoRan] = useState<boolean>(false);
  const [audioMetrics, setAudioMetrics] = useState<PcmAudioMetrics>(() =>
    playTelephonyAudioSample(true, false)
  );

  // Voice-First Call State Machine
  const [callStage, setCallStage] = useState<CallStage>('IDLE');
  const [callSeconds, setCallSeconds] = useState(0);
  const [aiSpeaking, setAiSpeaking] = useState(false);
  const [micListening, setMicListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [lcdLine1, setLcdLine1] = useState('OOR-KURAL READY');
  const [lcdLine2, setLcdLine2] = useState('Dial 1800-425-6000');
  const [dtmfBuffer, setDtmfBuffer] = useState('');
  const [dtmfLogTrail, setDtmfLogTrail] = useState<string[]>([]);
  const [activePcn, setActivePcn] = useState<string | null>(null);
  const [activeWard, setActiveWard] = useState<number>(3);
  const [dialogue, setDialogue] = useState<DialogueEntry[]>([]);
  const [manualInput, setManualInput] = useState('');

  // Pending Extraction & Tickets
  const [pendingExtraction, setPendingExtraction] = useState<NlpExtractionResult | null>(null);
  const [pendingOriginalTranscript, setPendingOriginalTranscript] = useState<string>('');
  const [submittingTicket, setSubmittingTicket] = useState(false);
  const [lastCreatedTicket, setLastCreatedTicket] = useState<Ticket | null>(null);
  const [lastTicketNotificationChannel, setLastTicketNotificationChannel] = useState<
    'MOBILE_SMS' | 'LANDLINE_VOICE_AND_SLIP' | null
  >(null);
  const [newlyIssuedCard, setNewlyIssuedCard] = useState<{
    citizen: Citizen;
    issuedPin: string;
    reason: 'REGISTRATION' | 'PIN_RESET';
  } | null>(null);
  const [pendingNewCallerName, setPendingNewCallerName] = useState<string>('');
  const [preregName, setPreregName] = useState<string>('');
  const [preregAge, setPreregAge] = useState<number | null>(null);
  const [preregWard, setPreregWard] = useState<number | null>(null);
  const [landlinePreregResult, setLandlinePreregResult] =
    useState<LandlinePreregistration | null>(null);
  const [activeVerifyTicket, setActiveVerifyTicket] = useState<Ticket | null>(null);

  const pendingNewCallerNameRef = useRef<string>(pendingNewCallerName);
  pendingNewCallerNameRef.current = pendingNewCallerName;

  const preregNameRef = useRef<string>(preregName);
  preregNameRef.current = preregName;

  const preregAgeRef = useRef<number | null>(preregAge);
  preregAgeRef.current = preregAge;

  const preregWardRef = useRef<number | null>(preregWard);
  preregWardRef.current = preregWard;

  const wardDtmfTimerRef = useRef<number | null>(null);

  const recRef = useRef<SpeechRecognitionHandle | null>(null);
  const stageRef = useRef<CallStage>(callStage);
  stageRef.current = callStage;

  const activePcnRef = useRef<string | null>(activePcn);
  activePcnRef.current = activePcn;

  const activeWardRef = useRef<number>(activeWard);
  activeWardRef.current = activeWard;

  const callerPhoneRef = useRef<string>(callerPhone);
  callerPhoneRef.current = callerPhone;

  const languageRef = useRef<'ta-IN' | 'en-IN'>(language);
  languageRef.current = language;

  const pendingExtractionRef = useRef<NlpExtractionResult | null>(pendingExtraction);
  pendingExtractionRef.current = pendingExtraction;

  const activeVerifyTicketRef = useRef<Ticket | null>(activeVerifyTicket);
  activeVerifyTicketRef.current = activeVerifyTicket;

  const postPinActionRef = useRef<'RECORD_COMPLAINT' | 'OUTBOUND_VERIFY' | null>(null);
  const activeWardAlertRef = useRef<WardAlert | null>(null);
  const returningCallerNameRef = useRef<string>('Citizen');
  const pinVerifiedThisCallRef = useRef<boolean>(false);

  // Strict Half-Duplex TTS-to-Mic Lock + 500ms Acoustic Cooldown refs
  const aiSpeakingRef = useRef<boolean>(false);
  const micCooldownTimerRef = useRef<number | null>(null);
  const micSessionIdRef = useRef<number>(0);
  const speakTokenRef = useRef<number>(0);
  const onInterceptSpokenUtteranceRef = useRef<((text: string) => boolean) | undefined>(
    onInterceptSpokenUtterance
  );
  onInterceptSpokenUtteranceRef.current = onInterceptSpokenUtterance;

  const clearMicCooldown = useCallback(() => {
    if (micCooldownTimerRef.current !== null) {
      window.clearTimeout(micCooldownTimerRef.current);
      micCooldownTimerRef.current = null;
    }
  }, []);

  const isAudioOutputBusy = useCallback((): boolean => {
    if (aiSpeakingRef.current) return true;
    if (isSpeechOutputActive()) return true;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        if (window.speechSynthesis.speaking) return true;
      } catch {
        // ignore
      }
    }
    return false;
  }, []);

  // Call timer
  useEffect(() => {
    if (callStage === 'IDLE' || callStage === 'COMPLETE') return;
    const interval = window.setInterval(() => {
      setCallSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [callStage]);

  // Cleanup speech/mic/timers on unmount
  useEffect(() => {
    return () => {
      if (wardDtmfTimerRef.current !== null) {
        window.clearTimeout(wardDtmfTimerRef.current);
        wardDtmfTimerRef.current = null;
      }
      clearMicCooldown();
      speakTokenRef.current += 1;
      aiSpeakingRef.current = false;
      stopSpeaking();
      recRef.current?.stop();
    };
  }, [clearMicCooldown]);

  const appendDialogue = useCallback((speaker: DialogueEntry['speaker'], text: string) => {
    setDialogue((prev) => [
      ...prev,
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        speaker,
        text,
        timestamp: nowTimeLabel(),
      },
    ]);
  }, []);

  const stopMic = useCallback(() => {
    clearMicCooldown();
    micSessionIdRef.current += 1;
    recRef.current?.stop();
    recRef.current = null;
    setMicListening(false);
    setInterimTranscript('');
  }, [clearMicCooldown]);

  const pauseNormalAudioAndMic = useCallback(() => {
    clearMicCooldown();
    speakTokenRef.current += 1;
    aiSpeakingRef.current = false;
    setAiSpeaking(false);
    micSessionIdRef.current += 1;
    recRef.current?.stop();
    recRef.current = null;
    setMicListening(false);
    setInterimTranscript('');
  }, [clearMicCooldown]);

  // Forward ref for mutual recursion between speakAndThen and handleSpokenUtterance
  const utteranceHandlerRef = useRef<(text: string) => void>(() => {});

  const startMic = useCallback(() => {
    // Half-duplex mic lock: never start mic while AI TTS is speaking
    if (isAudioOutputBusy()) {
      return;
    }
    stopMic();
    const sessionId = ++micSessionIdRef.current;
    setMicListening(true);
    const handle = startLiveSpeechRecognition(
      languageRef.current,
      (transcript, isFinal) => {
        // Strict echo discard: ignore any transcript arriving while AI is speaking or from stale sessions
        if (sessionId !== micSessionIdRef.current || isAudioOutputBusy()) {
          return;
        }
        setInterimTranscript(transcript);
        if (isFinal && transcript.trim()) {
          const finalStr = transcript.trim();
          setInterimTranscript('');
          stopMic();
          if (onInterceptSpokenUtteranceRef.current?.(finalStr)) {
            return;
          }
          utteranceHandlerRef.current(finalStr);
        }
      },
      (errMsg) => {
        if (sessionId !== micSessionIdRef.current) return;
        setMicListening(false);
        setInterimTranscript('');
        appendDialogue('SYSTEM', errMsg);
      },
      () => {
        if (sessionId !== micSessionIdRef.current) return;
        setMicListening(false);
      }
    );
    recRef.current = handle;
  }, [appendDialogue, isAudioOutputBusy, stopMic]);

  const speakAndThen = useCallback(
    (text: string, autoListenAfter = false, overrideLang?: 'ta-IN' | 'en-IN') => {
      clearMicCooldown();
      stopMic();
      appendDialogue('AI', text);
      aiSpeakingRef.current = true;
      setAiSpeaking(true);
      const token = ++speakTokenRef.current;
      speakVoiceResponse(text, overrideLang || languageRef.current, () => {
        if (token !== speakTokenRef.current) return;
        // Strict 500ms acoustic cooldown after TTS onend/onerror before opening microphone
        micCooldownTimerRef.current = window.setTimeout(() => {
          micCooldownTimerRef.current = null;
          if (token !== speakTokenRef.current) return;
          aiSpeakingRef.current = false;
          setAiSpeaking(false);
          if (autoListenAfter && stageRef.current !== 'IDLE' && stageRef.current !== 'COMPLETE') {
            startMic();
          }
        }, 500);
      });
    },
    [appendDialogue, clearMicCooldown, startMic, stopMic]
  );

  // Sync preset when demo scenario changes
  useEffect(() => {
    if (!activeScenario) return;
    const matchCred = demoCredentials.find((c) => c.pcn === activeScenario.citizenPcn);
    if (matchCred) {
      setCallerPhone(matchCred.demo_phone);
      setActivePcn(matchCred.pcn);
      setActiveWard(activeScenario.wardNumber);
    }
    setLanguage(activeScenario.language);
  }, [activeScenario, demoCredentials]);

  // Submit final confirmed grievance to backend
  const submitConfirmedTicket = useCallback(async () => {
    const ext = pendingExtractionRef.current;
    if (!ext || submittingTicket) return;
    setSubmittingTicket(true);
    setLcdLine1('FILING TICKET...');
    setLcdLine2('Triangulating 3 layers');

    const cliDigits = callerPhoneRef.current.replace(/\D/g, '');
    const isPanchayatLandline = cliDigits === '0442478110' || cliDigits.startsWith('044');

    const res = await apiFetch<{
      ticket: Ticket;
      call_id: string;
      sms: SmsMessage | null;
      notification_channel?: 'MOBILE_SMS' | 'LANDLINE_VOICE_AND_SLIP';
      landline_log?: string | null;
      resolved_location: ResolvedLocation;
    }>('/api/tickets', {
      method: 'POST',
      role: activeRole,
      body: {
        pcn: activePcnRef.current || 'PCN-TN-KPM-0482',
        transcript_original: pendingOriginalTranscript || ext.transcript_original,
        transcript_english: ext.summary_en,
        language: languageRef.current,
        lang: languageRef.current,
        caller_phone: callerPhoneRef.current,
        channel: isPanchayatLandline
          ? 'LANDLINE_VOICE'
          : networkMode === 'POOR_RURAL_2G'
            ? 'DTMF_2G_FALLBACK'
            : 'FEATURE_PHONE_VOICE',
        ward_number: ext.ward_number || activeWardRef.current,
        denoised_audio: denoisedAudio,
        snr_gain_db: filterDemoRan ? audioMetrics.snrGainDb : null,
        dtmf_sequence_masked: dtmfLogTrail.length
          ? dtmfLogTrail.join(' -> ')
          : 'PIN(****) -> Voice Confirm',
        network_mode: networkMode,
        caller_lat: resolvedLocation?.caller_lat ?? null,
        caller_lng: resolvedLocation?.caller_lng ?? null,
        location_mode: resolvedLocation?.location_mode ?? 'SEEDED_DEMO',
      },
    });

    setSubmittingTicket(false);
    if (!res.ok || !res.data) {
      speakAndThen(res.error || 'Could not submit ticket. Please try again.', false, 'en-IN');
      return;
    }

    const { ticket, sms, notification_channel, landline_log, resolved_location } = res.data;
    const isLandlineReceipt =
      notification_channel === 'LANDLINE_VOICE_AND_SLIP' || isPanchayatLandline;

    setLastTicketNotificationChannel(
      isLandlineReceipt ? 'LANDLINE_VOICE_AND_SLIP' : 'MOBILE_SMS'
    );

    if (isLandlineReceipt) {
      appendDialogue(
        'SYSTEM',
        landline_log ||
          'Landline Channel: Automated Tamil Voice Callback + e-Sevai / Gramin Dak Sevak Slip Queued'
      );
    } else if (sms) {
      onPushSms(sms);
      playSmsNotificationTone();
    }
    if (resolved_location) {
      onLocationResolved(resolved_location);
    }

    setLastCreatedTicket(ticket);
    setCallStage('COMPLETE');
    setLcdLine1(`FILED: ${ticket.ticket_id}`);
    setLcdLine2(
      ticket.status === 'HOLD_NEEDS_CORROBORATION'
        ? 'HOLD: NEEDS 2ND PCN/PHOTO'
        : isLandlineReceipt
          ? 'VOICE CALLBACK + SLIP PDF'
          : `ROUTED: ${ticket.nearest_gp_name}`
    );

    const doneSpeech = isLandlineReceipt
      ? languageRef.current === 'ta-IN'
        ? `நன்றி! உங்கள் புகார் எண் ${ticket.ticket_id} பதிவு செய்யப்பட்டது. ஊராட்சி தரைவழி அழைப்பு என்பதால் தானியங்கி தமிழ் குரல் அழைப்பு மற்றும் இ-சேவை ஒப்புகைச் சீட்டு தயாராக உள்ளது. எப்போது வேண்டுமானாலும் 1800-425-6000 அழைத்து உங்கள் புகார் நிலையை அறியலாம்.`
        : `Thank you. Ticket ${ticket.ticket_id} is registered via the Panchayat Landline. Automated Tamil voice callback and your printable e-Sevai acknowledgement slip are queued. You can dial 1800-425-6000 anytime to check status.`
      : ticket.status === 'HOLD_NEEDS_CORROBORATION'
        ? languageRef.current === 'ta-IN'
          ? `உங்கள் புகார் எண் ${ticket.ticket_id} பதிவு செய்யப்பட்டது. இது தனி நபர் புகார் என்பதால், போலிப் புகார் தடுப்புக்காக இரண்டாவது குடும்ப உறுதிப்படுத்தல் அல்லது 48 மணி நேர கள புகைப்பட சரிபார்ப்புக்காக நிறுத்தி வைக்கப்பட்டுள்ளது. உங்கள் SMS இன்பாக்ஸில் தகவல் அனுப்பப்பட்டுள்ளது.`
          : `Ticket ${ticket.ticket_id} is registered and held pending corroboration under anti-spam protection. A second independent household or 48-hour field photo audit will release it. Confirmation SMS sent.`
        : languageRef.current === 'ta-IN'
          ? `நன்றி! உங்கள் புகார் எண் ${ticket.ticket_id} உறுதி செய்யப்பட்டு, ${ticket.nearest_gp_name} மற்றும் சம்பந்தப்பட்ட துறைக்கு அனுப்பப்பட்டுள்ளது. SMS ரசீது உங்கள் இன்பாக்ஸில் வந்துவிட்டது.`
          : `Thank you. Ticket ${ticket.ticket_id} is validated and routed to ${ticket.nearest_gp_name} and ${ticket.line_department}. An SMS receipt has been sent to your phone.`;

    speakAndThen(doneSpeech, false);
    await onTicketCreated(ticket);
  }, [
    activeRole,
    appendDialogue,
    audioMetrics.snrGainDb,
    denoisedAudio,
    dtmfLogTrail,
    filterDemoRan,
    networkMode,
    onLocationResolved,
    onPushSms,
    onTicketCreated,
    pendingOriginalTranscript,
    resolvedLocation,
    speakAndThen,
    submittingTicket,
  ]);

  // Run NLP Extraction on spoken grievance and trigger MANDATORY read-back confirmation
  const processGrievanceSpeech = useCallback(
    async (spokenText: string) => {
      setPendingOriginalTranscript(spokenText);
      setLcdLine1('ANALYZING VOICE...');
      setLcdLine2('Matching 18 PAI codes');
      appendDialogue('SYSTEM', 'Running PAI 2.0 Theme 6 Voice-of-Customer extraction...');

      const res = await apiFetch<NlpExtractionResult>('/api/nlp/extract', {
        method: 'POST',
        role: activeRole,
        body: {
          transcript: spokenText,
          ward_number: activeWardRef.current,
        },
      });

      if (!res.ok || !res.data) {
        speakAndThen(
          languageRef.current === 'ta-IN'
            ? 'மன்னிக்கவும், உங்கள் புகார் தெளிவாகப் புரியவில்லை. தயவுசெய்து மீண்டும் தெளிவாகக் கூறுங்கள்.'
            : 'Sorry, I could not understand your complaint clearly. Please speak again.',
          true
        );
        return;
      }

      const ext = res.data;
      setPendingExtraction(ext);
      setCallStage('CONFIRM_COMPLAINT');
      setLcdLine1(`CONFIRM ${ext.pai_indicator_code}`);
      setLcdLine2('1/YES=FILE  2/NO=RETRY');

      const gpName = resolvedLocation?.nearest_gp.gp_name || 'Somangalam Gram Panchayat';
      const readback =
        languageRef.current === 'ta-IN'
          ? `${ext.spoken_reconfirmation_ta} இது ${gpName} மற்றும் பஞ்சாயத்து வளர்ச்சி குறியீடு ${ext.pai_indicator_code}-க்கு அனுப்பப்படும். உறுதிப்படுத்த ஆமாம் என்று சொல்லுங்கள் அல்லது 1 அழுத்துங்கள். மாற்ற வேண்டும் என்றால் இல்லை என்று சொல்லுங்கள் அல்லது 2 அழுத்துங்கள்.`
          : `${ext.spoken_reconfirmation_en} Routed to ${gpName} under PAI ${ext.pai_indicator_code}. Say Yes or press 1 to submit, or say No or press 2 to re-record.`;

      speakAndThen(readback, true);
    },
    [activeRole, appendDialogue, resolvedLocation, speakAndThen]
  );

  // Verify 4-digit PIN via cryptographic scrypt endpoint
  const verifyExistingPin = useCallback(
    async (pinDigits: string) => {
      const pcn = activePcnRef.current;
      if (!pcn) return;
      setDtmfBuffer('');
      setDtmfLogTrail((prev) => [...prev, 'PIN(****)']);
      appendDialogue('CITIZEN', 'Voice / DTMF PIN entered: **** (masked)');

      const res = await apiFetch<{
        verified: boolean;
        locked: boolean;
        attempts_left: number;
        citizen_name?: string;
        ward_number?: number;
        error?: string;
      }>('/api/auth/verify', {
        method: 'POST',
        role: activeRole,
        body: {
          pcn,
          pin_or_otp: pinDigits,
          mode: networkMode === 'POOR_RURAL_2G' ? 'DTMF_PIN' : 'VOICE_PIN',
        },
      });

      if (!res.ok || !res.data?.verified) {
        const locked = res.status === 423 || res.data?.locked;
        const errText = res.error || res.data?.error || 'Incorrect PIN.';

        if (locked) {
          const landline = isSharedLandlinePhone(callerPhoneRef.current);
          setCallStage('PIN_LOCKED_RECOVERY');
          setLcdLine1('PIN LOCKED');
          setLcdLine2(landline ? '0=HUMAN / e-SEVAI' : '9=OTP UNLOCK  0=HUMAN');

          if (landline) {
            speakAndThen(
              languageRef.current === 'ta-IN'
                ? 'பாதுகாப்பு காரணமாக உங்கள் PIN தற்காலிகமாக பூட்டப்பட்டுள்ளது. மனித உதவியாளருடன் பேச 0 அழுத்துங்கள், அல்லது உடனடி PIN திறப்பு மற்றும் புதிய PIN பெற இ-சேவை மையத்தை அணுகுங்கள்.'
                : 'For your security, your PIN is temporarily locked. Press 0 for a human operator, or visit the e-Sevai Maiyam desk for an instant PIN unlock and reissue.',
              false
            );
          } else {
            speakAndThen(
              languageRef.current === 'ta-IN'
                ? 'பாதுகாப்பு காரணமாக உங்கள் PIN தற்காலிகமாக பூட்டப்பட்டுள்ளது. உங்கள் மொபைல் OTP மூலம் கணக்கைத் திறந்து புதிய PIN பெற 9 அழுத்துங்கள், அல்லது மனித உதவியாளருக்கு 0 அழுத்துங்கள்.'
                : 'For your security, your PIN is temporarily locked. Press 9 to unlock your account and receive a fresh 4-digit PIN via mobile OTP, or press 0 for a human operator.',
              true
            );
          }
          return;
        }

        setLcdLine1('WRONG PIN');
        setLcdLine2(`Retries left: ${res.data?.attempts_left ?? 0}`);
        speakAndThen(
          languageRef.current === 'ta-IN'
            ? `தவறான PIN எண். இன்னும் ${res.data?.attempts_left ?? 0} வாய்ப்புகள் உள்ளன. தயவுசெய்து உங்கள் 4 இலக்க PIN எண்ணை மீண்டும் சொல்லுங்கள் அல்லது அழுத்துங்கள்.`
            : `${errText} Please speak or enter your 4-digit PIN again.`,
          true
        );
        return;
      }

      if (res.data.ward_number) setActiveWard(res.data.ward_number);
      const verifiedName = res.data.citizen_name || 'Citizen';
      pinVerifiedThisCallRef.current = true;

      if (postPinActionRef.current === 'RECORD_COMPLAINT') {
        postPinActionRef.current = null;
        setCallStage('RECORD_COMPLAINT');
        setLcdLine1('RECORD COMPLAINT');
        setLcdLine2('Speak clearly after beep');
        playRecordBeep();
        speakAndThen(
          languageRef.current === 'ta-IN'
            ? `வணக்கம் ${verifiedName}, PIN சரிபார்க்கப்பட்டது. ஒலிச் சைகைக்குப் பிறகு உங்கள் ஊராட்சி புகாரை தெளிவாகக் கூறுங்கள்.`
            : `Welcome ${verifiedName}, PIN verified. After the beep, please describe your village infrastructure complaint clearly.`,
          true
        );
        return;
      }

      if (postPinActionRef.current === 'OUTBOUND_VERIFY' && activeVerifyTicketRef.current) {
        postPinActionRef.current = null;
        const ticket = activeVerifyTicketRef.current;
        setCallStage('OUTBOUND_VERIFY');
        setLcdLine1(`VERIFY ${ticket.ticket_id}`);
        setLcdLine2('1/YES=FIXED  2/NO=DISPUTE');
        speakAndThen(
          languageRef.current === 'ta-IN'
            ? `வணக்கம் ${verifiedName}, PIN சரிபார்க்கப்பட்டது. உங்கள் புகார் ${ticket.ticket_id} சரிசெய்யப்பட்டதாக அதிகாரிகள் குறித்துள்ளனர். உண்மையில் களத்தில் சரிசெய்யப்பட்டுவிட்டதா? ஆமாம் என்றால் 1 அழுத்துங்கள், இல்லை என்றால் 2 அழுத்துங்கள்.`
            : `Welcome ${verifiedName}, PIN verified. Officials marked ticket ${ticket.ticket_id} resolved. Is it genuinely restored? Press 1 if fixed or press 2 to dispute.`,
          true
        );
        return;
      }

      const landline = isSharedLandlinePhone(callerPhoneRef.current);
      setCallStage('AUTHENTICATED_MENU');
      setLcdLine1('1=NEW  2=STATUS');
      setLcdLine2(landline ? '4=VOTE 5=INFO 9=SOS' : '3=FAM  4=VOTE  5=INFO');

      const menuPrompt = landline
        ? languageRef.current === 'ta-IN'
          ? `வணக்கம் ${verifiedName}, PIN சரிபார்க்கப்பட்டது. புதிய புகார் அளிக்க 1 அழுத்துங்கள் அல்லது தமிழில் நேரடியாகப் பேசுங்கள். புகார் நிலையை அறிய 2, வார்டு புகாரை ஆதரிக்க 4, பஞ்சாயத்து தகவல் மற்றும் பட்ஜெட் மையத்திற்கு 5, அவசர SOS உதவிக்கு 9, மனித உதவியாளருக்கு 0 அழுத்துங்கள்.`
          : `Welcome ${verifiedName}, PIN verified. Press 1 or speak your complaint directly in Tamil or English, press 2 for status, press 4 to co-sign a ward complaint, press 5 for the Panchayat Info and Budget Desk, press 9 for Priority Emergency SOS, or press 0 for a human operator.`
        : languageRef.current === 'ta-IN'
          ? `வணக்கம் ${verifiedName}, PIN சரிபார்க்கப்பட்டது. புதிய புகார் அளிக்க 1 அழுத்துங்கள், நிலையை அறிய 2 அழுத்துங்கள், குடும்ப உறுப்பினருக்கு 3 அழுத்துங்கள், வார்டு புகாரை ஆதரிக்க 4 அழுத்துங்கள், பஞ்சாயத்து தகவல் மற்றும் பட்ஜெட் மையத்திற்கு 5 அழுத்துங்கள், மனித உதவியாளருக்கு 0 அழுத்துங்கள்.`
          : `Welcome ${verifiedName}, PIN verified. Press 1 for new complaint, press 2 for status, press 3 for family member, press 4 to upvote ward complaint, press 5 for Panchayat Info and Budget Desk, or press 0 for human operator.`;
      speakAndThen(menuPrompt, true);
    },
    [activeRole, appendDialogue, networkMode, speakAndThen]
  );

  // Path A Lockout Recovery: Request 4-digit Mobile Unlock OTP
  const triggerPinUnlockOtp = useCallback(async () => {
    const pcn = activePcnRef.current;
    if (!pcn) return;

    if (isSharedLandlinePhone(callerPhoneRef.current)) {
      setLcdLine1('PIN LOCKED');
      setLcdLine2('0=HUMAN / e-SEVAI');
      speakAndThen(
        languageRef.current === 'ta-IN'
          ? 'ஊராட்சி தரைவழி தொலைபேசியில் மொபைல் OTP அனுப்ப முடியாது. மனித உதவியாளருக்கு 0 அழுத்துங்கள் அல்லது இ-சேவை மையத்தை அணுகுங்கள்.'
          : 'Mobile Unlock OTP cannot be sent to a shared Panchayat landline. Press 0 for a human operator or visit the e-Sevai Maiyam desk.',
        false
      );
      return;
    }

    setLcdLine1('SENDING UNLOCK OTP');
    setLcdLine2('Check Live SMS Inbox');
    const res = await apiFetch<{ sent: boolean; sms?: SmsMessage; error?: string }>(
      '/api/auth/unlock-request-otp',
      {
        method: 'POST',
        role: activeRole,
        body: {
          pcn,
          phone: callerPhoneRef.current,
          lang: languageRef.current,
        },
      }
    );

    if (!res.ok || !res.data?.sms) {
      setLcdLine1('UNLOCK FAILED');
      setLcdLine2('0=HUMAN / e-SEVAI');
      speakAndThen(
        languageRef.current === 'ta-IN'
          ? 'இந்த மொபைல் எண் உங்கள் PCN உடன் பொருந்தவில்லை. மனித உதவியாளருக்கு 0 அழுத்துங்கள் அல்லது இ-சேவை மையத்தில் கணக்கைத் திறக்கவும்.'
          : res.error ||
            'Unable to send Unlock OTP to this mobile number. Press 0 for a human operator or visit the e-Sevai Maiyam desk.',
        false
      );
      return;
    }

    onPushSms(res.data.sms);
    playSmsNotificationTone();
    setCallStage('UNLOCK_OTP_VERIFY');
    setDtmfBuffer('');
    setLcdLine1('ENTER UNLOCK OTP');
    setLcdLine2('Speak or enter 4 digits');

    speakAndThen(
      languageRef.current === 'ta-IN'
        ? 'உங்கள் கணக்கைத் திறக்க 4 இலக்க Unlock OTP உங்கள் SMS இன்பாக்ஸில் அனுப்பப்பட்டுள்ளது. அந்த 4 எண்களைச் சொல்லுங்கள் அல்லது கீபேடில் அழுத்துங்கள்.'
        : 'A 4-digit Unlock OTP has been sent to your SMS inbox. Please speak or press the 4 digits to unlock your account and receive a fresh PIN.',
      true
    );
  }, [activeRole, onPushSms, speakAndThen]);

  // Path A Lockout Recovery: Verify 4-digit Unlock OTP & Issue Fresh scrypt PIN
  const verifyPinUnlockOtp = useCallback(
    async (otpDigits: string) => {
      const pcn = activePcnRef.current;
      if (!pcn) return;
      setDtmfBuffer('');
      appendDialogue('CITIZEN', `Unlock OTP entered: ${otpDigits}`);

      const res = await apiFetch<{
        unlocked: boolean;
        citizen?: Citizen;
        issued_pin?: string;
        sms?: SmsMessage | null;
        error?: string;
      }>('/api/auth/unlock-verify-otp', {
        method: 'POST',
        role: activeRole,
        body: {
          pcn,
          phone: callerPhoneRef.current,
          otp: otpDigits,
          lang: languageRef.current,
        },
      });

      if (!res.ok || !res.data?.unlocked || !res.data.citizen || !res.data.issued_pin) {
        setLcdLine1('INVALID UNLOCK OTP');
        setLcdLine2('Speak or enter 4 digits');
        speakAndThen(
          languageRef.current === 'ta-IN'
            ? 'Unlock OTP பொருந்தவில்லை. உங்கள் SMS இன்பாக்ஸில் உள்ள 4 இலக்க Unlock OTP எண்ணை மீண்டும் சொல்லுங்கள் அல்லது கீபேடில் அழுத்துங்கள்.'
            : res.error || 'That Unlock OTP did not match. Please enter the 4 digits from your SMS inbox.',
          true
        );
        return;
      }

      const { citizen, issued_pin, sms } = res.data;
      onRecordSessionPin(citizen.pcn, issued_pin);
      setNewlyIssuedCard({ citizen, issuedPin: issued_pin, reason: 'PIN_RESET' });
      if (sms) {
        onPushSms(sms);
        playSmsNotificationTone();
      }
      setActivePcn(citizen.pcn);
      setActiveWard(citizen.ward_number);
      pinVerifiedThisCallRef.current = true;
      await onCitizenRegistered();

      setCallStage('AUTHENTICATED_MENU');
      setLcdLine1('UNLOCKED · 1=NEW 2=ST');
      setLcdLine2('Fresh PIN sent via SMS');

      const spokenPin = spellDigitsSlowly(issued_pin);
      const unlockedMsg =
        languageRef.current === 'ta-IN'
          ? `உங்கள் கணக்கு திறக்கப்பட்டது ${citizen.full_name}. உங்கள் புதிய 4 இலக்க PIN ${spokenPin} உங்கள் SMS இன்பாக்ஸில் அனுப்பப்பட்டுள்ளது. புதிய புகார் அளிக்க 1 அழுத்துங்கள், முந்தைய புகாரின் நிலையை அறிய 2 அழுத்துங்கள்.`
          : `Your account is unlocked, ${citizen.full_name}. Your fresh 4-digit PIN ${spokenPin} has been sent via SMS and is ready to download as a PCN card. Press 1 to report a new issue, or press 2 to check your latest complaint status.`;
      speakAndThen(unlockedMsg, true);
    },
    [activeRole, appendDialogue, onCitizenRegistered, onPushSms, onRecordSessionPin, speakAndThen]
  );

  // Query citizen's latest grievance status from SQLite and announce it aloud
  const checkLatestTicketStatus = useCallback(async () => {
    const pcn = activePcnRef.current;
    if (!pcn) return;
    setLcdLine1('CHECKING STATUS...');
    setLcdLine2(`PCN ${pcn.slice(-4)}`);

    const res = await apiFetch<{
      found: boolean;
      ticket_id?: string;
      category?: string;
      ward_number?: number;
      status?: string;
      sla_days_elapsed?: number;
      sla_limit_days?: number;
      escalation_tier?: number;
      warranty_active?: boolean;
      created_at?: string;
      pai_indicator_code?: string;
    }>(`/api/citizens/${encodeURIComponent(pcn)}/latest-ticket`, {
      method: 'GET',
      role: activeRole,
    });

    if (!res.ok || !res.data || !res.data.found || !res.data.ticket_id) {
      setLcdLine1('NO PRIOR TICKETS');
      setLcdLine2('1=NEW ISSUE  0=HUMAN');
      appendDialogue(
        'SYSTEM',
        `Status Check (${pcn}): No prior grievance tickets found in SQLite registry.`
      );
      speakAndThen(
        languageRef.current === 'ta-IN'
          ? 'உங்கள் PCN எண்ணில் இதுவரை பதிவு செய்யப்பட்ட புகார்கள் இல்லை. புதிய புகார் அளிக்க 1 அழுத்துங்கள் அல்லது புதிய புகார் என்று சொல்லுங்கள். மனித உதவியாளருக்கு 0 அழுத்துங்கள்.'
          : 'There are no previous complaints linked to your PCN yet. Press 1 or say New Complaint to file one now, or press 0 for a human operator.',
        true
      );
      return;
    }

    const t = res.data;
    const statusReadable = String(t.status || 'VALIDATED_ROUTED').replace(/_/g, ' ');
    const slaRemaining = Math.max(0, Number(t.sla_limit_days || 5) - Number(t.sla_days_elapsed || 0));
    setLcdLine1(`${t.ticket_id}`);
    setLcdLine2(statusReadable.slice(0, 24));
    appendDialogue(
      'SYSTEM',
      `Live Status (${t.ticket_id} · Ward ${t.ward_number}): ${statusReadable} | ${t.category} | SLA ${t.sla_days_elapsed}/${t.sla_limit_days} days${t.warranty_active ? ' | 14-Day Warranty Active' : ''}`
    );

    const statusMapTa: Record<string, string> = {
      VALIDATED_ROUTED: 'உறுதி செய்யப்பட்டு துறைக்கு அனுப்பப்பட்டுள்ளது',
      IN_PROGRESS: 'பணி நடைபெற்றுக் கொண்டிருக்கிறது',
      HOLD_NEEDS_CORROBORATION: 'இரண்டாவது குடும்ப உறுதிப்படுத்தல் அல்லது கள புகைப்பட சரிபார்ப்புக்காக நிறுத்தி வைக்கப்பட்டுள்ளது',
      PENDING_CITIZEN_VERIFICATION: 'அதிகாரிகள் முடித்ததாகக் குறித்துள்ளனர்; உங்கள் உறுதிப்படுத்தலுக்காக காத்திருக்கிறது',
      CLOSED_VERIFIED: 'உங்கள் உறுதிப்படுத்தலுடன் மூடப்பட்டது',
      REOPENED_DISPUTED: 'மறுப்பு பதிவு செய்யப்பட்டு மீண்டும் திறக்கப்பட்டுள்ளது',
      SLA_BREACHED: 'காலக்கெடு மீறப்பட்டு மேல் அதிகாரிக்கு அனுப்பப்பட்டுள்ளது',
    };
    const statusTa = statusMapTa[String(t.status)] || statusReadable;

    const spokenStatus =
      languageRef.current === 'ta-IN'
        ? `உங்கள் சமீபத்திய புகார் எண் ${t.ticket_id}, வார்டு ${t.ward_number}, நிலை: ${statusTa}. காலக்கெடு ${t.sla_limit_days} நாட்களில் ${t.sla_days_elapsed} நாட்கள் கடந்துள்ளன. புதிய புகார் அளிக்க 1 அழுத்துங்கள், மனித உதவியாளருக்கு 0 அழுத்துங்கள்.`
        : `Your latest grievance ticket ${t.ticket_id} for ${t.category} in Ward ${t.ward_number} is currently ${statusReadable}. ${t.sla_days_elapsed} of ${t.sla_limit_days} SLA days elapsed (${slaRemaining} days remaining). Press 1 or say New Complaint to file another issue, or press 0 for a human operator.`;

    speakAndThen(spokenStatus, true);
  }, [activeRole, appendDialogue, speakAndThen]);

  // Verify 4-digit OTP during new caller voice registration
  const verifyRegistrationOtp = useCallback(
    async (otpDigits: string) => {
      setDtmfBuffer('');
      appendDialogue('CITIZEN', `OTP entered: ${otpDigits}`);

      const res = await apiFetch<{ verified: boolean; error?: string }>('/api/auth/verify-otp', {
        method: 'POST',
        role: activeRole,
        body: { phone: callerPhoneRef.current, otp: otpDigits },
      });

      if (!res.ok || !res.data?.verified) {
        setLcdLine1('INVALID OTP');
        setLcdLine2('Speak or enter 4 digits');
        speakAndThen(
          languageRef.current === 'ta-IN'
            ? 'நீங்கள் சொன்ன OTP பொருந்தவில்லை. உங்கள் SMS இன்பாக்ஸில் வந்த 4 இலக்க OTP எண்ணை மீண்டும் சொல்லுங்கள் அல்லது கீபேடில் அழுத்துங்கள்.'
            : res.error || 'That OTP did not match. Please check your SMS inbox and speak the 4-digit OTP.',
          true
        );
        return;
      }

      setCallStage('NEW_NAME');
      setLcdLine1('OTP VERIFIED');
      setLcdLine2('Speak your full name');
      const prompt =
        languageRef.current === 'ta-IN'
          ? 'OTP உறுதி செய்யப்பட்டது. இப்போது உங்கள் முழுப் பெயரைத் தெளிவாகக் கூறுங்கள்.'
          : 'OTP verified. Now please speak your full name clearly to generate your Permanent Citizen Number.';
      speakAndThen(prompt, true);
    },
    [activeRole, appendDialogue, speakAndThen]
  );

  // Dispatch 4-digit OTP SMS for new caller
  const triggerNewCallerOtp = useCallback(async () => {
    setCallStage('NEW_OTP');
    setLcdLine1('SENDING OTP SMS...');
    setLcdLine2('Check Live SMS Inbox');

    const res = await apiFetch<{ sent: boolean; sms: SmsMessage }>('/api/auth/send-otp', {
      method: 'POST',
      role: activeRole,
      body: { phone: callerPhoneRef.current, lang: languageRef.current },
    });

    if (!res.ok || !res.data?.sms) {
      speakAndThen(
        languageRef.current === 'ta-IN'
          ? 'இந்த எண்ணிற்கு OTP அனுப்ப முடியவில்லை. சரியான 10 இலக்க கைபேசி எண்ணைச் சரிபார்க்கவும்.'
          : res.error || 'Unable to send OTP to this number.',
        false
      );
      return;
    }

    onPushSms(res.data.sms);
    playSmsNotificationTone();
    setLcdLine1('ENTER 4-DIGIT OTP');
    setLcdLine2('Speak or press keypad');

    const prompt =
      languageRef.current === 'ta-IN'
        ? 'உங்கள் சம்மதம் பதிவு செய்யப்பட்டது. 4 இலக்க OTP உங்கள் SMS இன்பாக்ஸில் அனுப்பப்பட்டுள்ளது. அந்த 4 எண்களைச் சொல்லுங்கள் அல்லது கீபேடில் அழுத்துங்கள்.'
        : 'Your DPDP consent is recorded. A 4-digit OTP has been delivered to your SMS inbox. Please speak or type the 4 digits.';
    speakAndThen(prompt, true);
  }, [activeRole, onPushSms, speakAndThen]);

  // Complete new caller registration (supports both Mobile OTP and Zero-SMS Shared Panchayat Landline)
  const completeVoiceRegistration = useCallback(
    async (spokenName: string, overrideWard?: number) => {
      const landlineFlow = isSharedLandlinePhone(callerPhoneRef.current);
      const wardToUse = overrideWard ?? activeWardRef.current;
      setLcdLine1('ISSUING PCN...');
      setLcdLine2(landlineFlow ? 'Landline · Zero SMS' : 'Zero Aadhaar · scrypt');

      const res = await apiFetch<{
        citizen: Citizen;
        issued_pin: string;
        notification_channel?: 'MOBILE_SMS' | 'LANDLINE_VOICE_AND_SLIP';
        sms: SmsMessage | null;
      }>('/api/auth/register-voice', {
        method: 'POST',
        role: activeRole,
        body: {
          phone: callerPhoneRef.current,
          full_name: spokenName,
          ward_number: wardToUse,
          panchayat_name: resolvedLocation
            ? `${resolvedLocation.nearest_gp.gp_name}, ${resolvedLocation.nearest_gp.block_name} Block, ${resolvedLocation.nearest_gp.district}`
            : 'Somangalam Gram Panchayat',
          dpdp_consented: true,
          is_landline: landlineFlow,
          lang: languageRef.current,
        },
      });

      if (!res.ok || !res.data) {
        speakAndThen(
          res.error || 'Could not register this number. Please try another name or phone.',
          true,
          'en-IN'
        );
        return;
      }

      const { citizen, issued_pin, sms } = res.data;
      setActivePcn(citizen.pcn);
      setActiveWard(citizen.ward_number);
      setPendingNewCallerName('');

      if (issued_pin) {
        onRecordSessionPin(citizen.pcn, issued_pin);
        setNewlyIssuedCard({ citizen, issuedPin: issued_pin, reason: 'REGISTRATION' });
      }

      if (!landlineFlow && sms) {
        onPushSms(sms);
        playSmsNotificationTone();
      } else if (landlineFlow) {
        appendDialogue(
          'SYSTEM',
          `Shared Panchayat Landline Registration Complete (${citizen.pcn} · Ward ${citizen.ward_number}) — Zero SMS sent. Printable PCN & PIN Card PDF ready below.`
        );
      }

      await onCitizenRegistered();

      setCallStage('RECORD_COMPLAINT');
      setLcdLine1(`NEW: ${citizen.pcn}`);
      setLcdLine2('Speak complaint now');
      playRecordBeep();

      const pcnSuffixSlow = spellDigitsSlowly(citizen.pcn.slice(-4));
      const pinSlow = spellDigitsSlowly(issued_pin || '');

      const prompt = landlineFlow
        ? languageRef.current === 'ta-IN'
          ? `வணக்கம் ${citizen.full_name}, வார்டு ${citizen.ward_number}. உங்கள் புதிய நிரந்தர குடிமகன் எண் PCN கடைசி நான்கு இலக்கங்கள் ${pcnSuffixSlow}, மீண்டும் சொல்கிறேன் ${pcnSuffixSlow}. உங்கள் 4 இலக்க குரல் PIN ${pinSlow}, மீண்டும் சொல்கிறேன் ${pinSlow}. இதை பாதுகாப்பாக குறித்துக் கொள்ளுங்கள் அல்லது கீழே உள்ள PCN அட்டையை பதிவிறக்கவும். விருப்பப்பட்டால் எப்போது வேண்டுமானாலும் இ-சேவை மையத்தில் அடையாள அட்டையை இணைக்கலாம். இப்போது உங்கள் ஊராட்சி புகாரை தெளிவாகக் கூறுங்கள்.`
          : `Welcome ${citizen.full_name}, Ward ${citizen.ward_number}. Your new Permanent Citizen Number ends in ${pcnSuffixSlow}, repeating ${pcnSuffixSlow}. Your unique 4-digit Voice PIN is ${pinSlow}, repeating ${pinSlow}. Please note this down or download your PCN and PIN card PDF. Optional formal ID linkage is available anytime at the e-Sevai Maiyam. Now please describe your village infrastructure issue clearly.`
        : languageRef.current === 'ta-IN'
          ? `வணக்கம் ${citizen.full_name}. உங்கள் நிரந்தர குடிமகன் எண் PCN ${citizen.pcn} மற்றும் தனித்துவமான 4 இலக்க PIN உங்கள் SMS இன்பாக்ஸில் அனுப்பப்பட்டுள்ளது. இப்போது உங்கள் ஊராட்சி புகாரை தெளிவாகக் கூறுங்கள்.`
          : `Welcome ${citizen.full_name}. Your unique PCN ${citizen.pcn} and unique 4-digit PIN have been sent to your SMS inbox. Please describe your village infrastructure issue now.`;
      speakAndThen(prompt, true);
    },
    [
      activeRole,
      appendDialogue,
      onCitizenRegistered,
      onPushSms,
      onRecordSessionPin,
      resolvedLocation,
      speakAndThen,
    ]
  );

  // Step 5 (Landline New User): Generate 4-digit e-Sevai Pre-Registration OTP (Zero SMS)
  const completeLandlinePreregistration = useCallback(async () => {
    const cleanName = preregNameRef.current.trim();
    const ageVal = preregAgeRef.current;
    const wardVal = preregWardRef.current;
    if (!cleanName || ageVal === null || wardVal === null) return;

    setLcdLine1('GENERATING OTP...');
    setLcdLine2('Zero SMS · e-Sevai Sync');

    const panchayatName = resolvedLocation?.nearest_gp.gp_name || 'Somangalam';
    const res = await apiFetch<{
      otp_code: string;
      preregistration: LandlinePreregistration;
      sms: null;
      error?: string;
    }>('/api/landline/preregister', {
      method: 'POST',
      role: activeRole,
      body: {
        full_name: cleanName,
        age: ageVal,
        ward_number: wardVal,
        panchayat_name: panchayatName,
        dpdp_consented: true,
      },
    });

    if (!res.ok || !res.data?.otp_code || !res.data.preregistration) {
      setCallStage('LANDLINE_PREREG_WARD');
      setLcdLine1('RETRY PRE-REG');
      setLcdLine2('Please confirm ward');
      speakAndThen(
        languageRef.current === 'ta-IN'
          ? 'முன்பதிவு OTP உருவாக்க முடியவில்லை. தயவுசெய்து மீண்டும் முயற்சிக்கவும் அல்லது மனித உதவியாளருக்கு 0 அழுத்துங்கள்.'
          : res.error ||
            'Could not generate your e-Sevai Pre-Registration OTP. Please retry or press 0 for a human operator.',
        true
      );
      return;
    }

    const { otp_code, preregistration } = res.data;
    setLandlinePreregResult(preregistration);
    setCallStage('COMPLETE');
    setLcdLine1(`e-SEVAI OTP: ${otp_code}`);
    setLcdLine2('Visit e-Sevai Desk');

    appendDialogue(
      'SYSTEM',
      `Landline Pre-Registration OTP Generated: ${otp_code} (${preregistration.full_name}, Age ${preregistration.age}, Ward ${preregistration.ward_number}, ${preregistration.panchayat_name}) — Zero SMS sent. Give this 4-digit OTP at the e-Sevai Maiyam desk to auto-fill and issue PCN & PIN.`
    );

    const otpSlow = spellDigitsSlowly(otp_code);
    const donePrompt =
      languageRef.current === 'ta-IN'
        ? `நன்றி ${preregistration.full_name}. உங்கள் இ-சேவை முன்பதிவு வெற்றிகரமாக முடிந்தது. உங்கள் 4 இலக்க இ-சேவை OTP எண்: ${otpSlow}. மீண்டும் ஒருமுறை சொல்கிறேன்: ${otpSlow}. தயவுசெய்து இந்த 4 இலக்க OTP எண்ணை அருகிலுள்ள இ-சேவை மையத்தில் கொடுத்து, உங்கள் விவரங்களைச் சரிபார்த்து, உங்கள் நிரந்தர குடிமகன் எண் PCN மற்றும் PIN அட்டையைப் பெற்றுக் கொள்ளுங்கள்.`
        : `Thank you ${preregistration.full_name}. Your e-Sevai pre-registration is complete. Your 4-digit e-Sevai OTP is ${otpSlow}. Repeating once more: ${otpSlow}. Please give this 4-digit OTP at the e-Sevai Maiyam to verify your details and receive your Permanent Citizen Number and PIN card.`;

    speakAndThen(donePrompt, false);
  }, [activeRole, appendDialogue, resolvedLocation, speakAndThen]);

  // Answer Outbound Citizen Verification Call (Zero Silent Calls)
  const answerOutboundVerificationCall = useCallback(
    (ticket: Ticket) => {
      stopSpeaking();
      stopMic();
      onSwitchToPhoneTab();
      setActiveVerifyTicket(ticket);
      setActivePcn(ticket.pcn);
      setCallSeconds(0);
      setCallStage('OUTBOUND_VERIFY');
      setLcdLine1(`VERIFY ${ticket.ticket_id}`);
      setLcdLine2('1/YES=FIXED  2/NO=BROKEN');
      playRingbackTone();

      onPushSms({
        sms_id: `SMS-VER-${Date.now()}`,
        to: ticket.pcn,
        sender: '1600-GRAMAVANI',
        body: `Oor-Kural Verification Call: Officials marked ${ticket.ticket_id} (${ticket.pai_indicator_code}) resolved. Answer call & press 1 if fixed (14-day warranty) or 2 to dispute.`,
        timestamp: new Date().toISOString(),
        type: 'VERIFICATION',
      });
      playSmsNotificationTone();

      window.setTimeout(() => {
        const prompt =
          languageRef.current === 'ta-IN'
            ? `வணக்கம் ${ticket.citizen_name}, நான் ஊர்-குரல் உதவியாளர். உங்கள் புகார் ${ticket.ticket_id} சரிசெய்யப்பட்டதாக அதிகாரிகள் குறித்துள்ளனர். உண்மையில் களத்தில் சரிசெய்யப்பட்டுவிட்டதா? ஆமாம் என்றால் 1 அழுத்துங்கள், இல்லை என்றால் 2 அழுத்துங்கள்.`
            : `Vanakkam ${ticket.citizen_name}, this is Oor-Kural AI verification call for ticket ${ticket.ticket_id}. Officials marked ${ticket.category} resolved. Is it genuinely restored on the ground? Say Yes or press 1 to close with a 14-day warranty, or say No or press 2 to dispute and reopen.`;
        speakAndThen(prompt, true);
      }, 950);
    },
    [onPushSms, onSwitchToPhoneTab, speakAndThen, stopMic]
  );

  const handleOutboundVerificationDecision = useCallback(
    async (confirmed: boolean) => {
      const ticket = activeVerifyTicketRef.current;
      if (!ticket) return;
      stopMic();
      appendDialogue(
        'CITIZEN',
        confirmed
          ? 'Confirmed restored (Yes / DTMF 1) — Activate 14-day warranty'
          : 'Disputed fix (No / DTMF 2) — Reopen & Escalate to BDO'
      );

      setCallStage('COMPLETE');
      setLcdLine1(confirmed ? 'CLOSED VERIFIED' : 'REOPENED DISPUTED');
      setLcdLine2(confirmed ? '14-Day Warranty Active' : 'Escalated to BDO');

      const closingMsg = confirmed
        ? languageRef.current === 'ta-IN'
          ? `நன்றி. புகார் ${ticket.ticket_id} மூடப்பட்டது. 14 நாட்கள் உத்தரவாதம் உள்ளது. மீண்டும் பழுதானால் உடனே திறக்கலாம்.`
          : `Thank you. Ticket ${ticket.ticket_id} is now verified closed with a 14-day reopening warranty.`
        : languageRef.current === 'ta-IN'
          ? `உங்கள் மறுப்பு பதிவு செய்யப்பட்டது. புகார் ${ticket.ticket_id} மீண்டும் திறக்கப்பட்டு வட்டார வளர்ச்சி அலுவலருக்கு அனுப்பப்பட்டது.`
          : `Your dispute is recorded. Ticket ${ticket.ticket_id} has been reopened and escalated to the Block Development Officer.`;

      speakAndThen(closingMsg, false);
      await onCitizenVerified(ticket.ticket_id, confirmed);
      setActiveVerifyTicket(null);
    },
    [appendDialogue, onCitizenVerified, speakAndThen, stopMic]
  );

  // Handle NALSA 15100 or Outbound Trigger Override from App.tsx
  useEffect(() => {
    if (!dialNumberOverride) return;

    if (dialNumberOverride === '15100') {
      stopSpeaking();
      stopMic();
      onSwitchToPhoneTab();
      setCallStage('NALSA_15100');
      setCallSeconds(0);
      setLcdLine1('NALSA HELPLINE 15100');
      setLcdLine2('Free Legal Aid Connected');
      playRingbackTone();

      const t = dialTicketContext;
      const speech = t
        ? `Connecting you to NALSA Toll-Free Legal Aid Helpline 15100. Your Permanent Lok Adalat referral for grievance ticket ${t.ticket_id}, Permanent Citizen Number ${t.pcn}, regarding ${t.category} in ${t.panchayat_name} has been attached with zero court fee. A District Legal Services Authority paralegal volunteer will speak with you now.`
        : 'Connecting to NALSA Toll-Free Legal Aid Helpline 15100 for Permanent Lok Adalat public utility conciliation with zero court fee.';

      window.setTimeout(() => {
        speakAndThen(speech, false, 'en-IN');
      }, 950);

      apiFetch('/api/calls/log', {
        method: 'POST',
        role: activeRole,
        body: {
          pcn: t?.pcn || activePcnRef.current,
          channel: 'FEATURE_PHONE_VOICE',
          dtmf_sequence_masked: '15100 (NALSA Free Legal Aid)',
          denoising_enabled: denoisedAudio,
          network_mode: networkMode,
          escalated_to_human: true,
          duration_sec: 42,
          summary: `NALSA 15100 interactive handoff for ${t?.ticket_id || 'Public Utility Claim'}`,
        },
      }).then(() => onCallLogged());

      onClearDialOverride();
    } else if (dialNumberOverride === 'OUTBOUND_VERIFY' && dialTicketContext) {
      answerOutboundVerificationCall(dialTicketContext);
      onClearDialOverride();
    }
  }, [
    activeRole,
    answerOutboundVerificationCall,
    denoisedAudio,
    dialNumberOverride,
    dialTicketContext,
    networkMode,
    onCallLogged,
    onClearDialOverride,
    onSwitchToPhoneTab,
    speakAndThen,
    stopMic,
  ]);

  // Central spoken utterance dispatcher (handles both Web Speech API & manual fallback)
  const handleSpokenUtterance = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text) return;
      const stage = stageRef.current;

      if (stage !== 'EXISTING_PIN') {
        appendDialogue('CITIZEN', text);
      }

      if (stage === 'CALL_GREETING') {
        const choice = parseNewOrExisting(text);
        if (choice === 'NEW') {
          const landline = isSharedLandlinePhone(callerPhoneRef.current);
          setCallStage('NEW_CONSENT');
          setLcdLine1('DPDP 2023 CONSENT');
          setLcdLine2(landline ? '1=YES  0=HUMAN' : 'Say YES or Press 1');
          speakAndThen(
            landline
              ? languageRef.current === 'ta-IN'
                ? 'இ-சேவை PCN முன்பதிவுக்கு, ஆதார் எண் இல்லாமல் தனியுரிமை சட்டப்படி உங்கள் பெயர், வயது மற்றும் வார்டு விவரங்களைச் சேகரிக்க சம்மதமா? சம்மதம் என்றால் 1 அழுத்துங்கள் அல்லது ஆமாம் என்று சொல்லுங்கள். மனித உதவியாளருக்கு 0 அழுத்துங்கள்.'
                : 'For e-Sevai PCN pre-registration under the DPDP Act 2023, do you consent to collecting your name, age, and ward number with zero Aadhaar storage? Press 1 or say Yes to consent, or press 0 for a human operator.'
              : languageRef.current === 'ta-IN'
                ? 'புதிய பதிவுக்கு, ஆதார் எண் இல்லாமல் தனியுரிமை சட்டப்படி உங்கள் குரல் மற்றும் பெயரை புகார் தீர்வுக்கு மட்டுமே பயன்படுத்த சம்மதமா? ஆமாம் என்று சொல்லுங்கள் அல்லது 1 அழுத்துங்கள்.'
                : 'For new registration under the DPDP Act 2023, do you consent to using your voice and name strictly for civic grievance resolution with zero Aadhaar storage? Say Yes or press 1.',
            true
          );
        } else if (choice === 'EXISTING') {
          if (activePcnRef.current) {
            setCallStage('EXISTING_PIN');
            setLcdLine1(`PCN ${activePcnRef.current.slice(-4)}`);
            setLcdLine2('Speak/Enter 4-digit PIN');
            speakAndThen(
              languageRef.current === 'ta-IN'
                ? `உங்கள் PCN எண் ${activePcnRef.current} கண்டறியப்பட்டது. உங்கள் தனித்துவமான 4 இலக்க PIN எண்ணைச் சொல்லுங்கள் அல்லது கீபேடில் அழுத்துங்கள்.`
                : `Your PCN ${activePcnRef.current} is matched. Please speak or press your unique 4-digit Voice PIN.`,
              true
            );
          } else {
            setCallStage('EXISTING_PCN');
            setLcdLine1('ENTER PCN SUFFIX');
            setLcdLine2('Speak/Enter last 4 digits');
            speakAndThen(
              languageRef.current === 'ta-IN'
                ? 'உங்கள் இ-சேவை PCN எண்ணின் கடைசி 4 இலக்கங்களைச் சொல்லுங்கள் அல்லது கீபேடில் அழுத்துங்கள்.'
                : 'Please speak or press the last 4 digits of your e-Sevai Permanent Citizen Number.',
              true
            );
          }
        } else {
          const landline = isSharedLandlinePhone(callerPhoneRef.current);
          speakAndThen(
            landline
              ? languageRef.current === 'ta-IN'
                ? "புதிய பதிவுக்கு 'புதிய பதிவு' என்று சொல்லுங்கள் அல்லது 1 அழுத்துங்கள். ஏற்கனவே PCN இருந்தால் 'பழைய பயனர்' அல்லது 2 அழுத்துங்கள். பஞ்சாயத்து தகவல் மற்றும் பட்ஜெட் மையத்திற்கு 'பட்ஜெட்' அல்லது 5 அழுத்துங்கள். அவசர SOS உதவிக்கு 9 அழுத்துங்கள்."
                : 'Please say New user or press 1 to pre-register, say Existing or press 2 for PCN and PIN, say Budget or press 5 for Public Panchayat Info Desk, or press 9 for Priority Emergency SOS.'
              : languageRef.current === 'ta-IN'
                ? 'புதிய பதிவுக்கு புதிய பயனர் என்று சொல்லுங்கள் அல்லது 1 அழுத்துங்கள். ஏற்கனவே PCN இருந்தால் பழைய பயனர் என்று சொல்லுங்கள் அல்லது 2 அழுத்துங்கள்.'
                : 'Please say New or press 1 to register, or say Existing or press 2 to verify your PCN.',
            true
          );
        }
        return;
      }

      if (stage === 'NEW_CONSENT') {
        const conf = parseSpokenConfirmation(text);
        if (conf === 'YES') {
          if (isSharedLandlinePhone(callerPhoneRef.current)) {
            // Shared Panchayat Landline New User: Step-by-step Name -> Age -> Ward voice pre-registration (Zero SMS)
            setPreregName('');
            preregNameRef.current = '';
            setPreregAge(null);
            preregAgeRef.current = null;
            setPreregWard(null);
            preregWardRef.current = null;
            setDtmfBuffer('');
            setCallStage('LANDLINE_PREREG_NAME');
            setLcdLine1('STEP 1/3: FULL NAME');
            setLcdLine2('Speak your full name');
            speakAndThen(
              languageRef.current === 'ta-IN'
                ? 'உங்கள் சம்மதம் பதிவு செய்யப்பட்டது. ஊராட்சி தரைவழி அழைப்பு என்பதால் மொபைல் SMS தேவையில்லை. முதலில் உங்கள் முழுப் பெயரைத் தெளிவாகக் கூறுங்கள்.'
                : 'Your DPDP voice consent is recorded. No mobile SMS is needed on the Panchayat landline. Step 1: Please speak your full name clearly.',
              true
            );
          } else {
            await triggerNewCallerOtp();
          }
        } else {
          speakAndThen(
            languageRef.current === 'ta-IN'
              ? 'பதிவு செய்ய உங்கள் சம்மதம் அவசியம். தொடர ஆமாம் என்று சொல்லுங்கள் அல்லது 1 அழுத்துங்கள். மனித உதவியாளருக்கு 0 அழுத்துங்கள்.'
              : 'Consent is required to proceed. Say Yes or press 1 to continue, or press 0 for a human operator.',
            true
          );
        }
        return;
      }

      if (stage === 'LANDLINE_PREREG_NAME') {
        const cleaned = text
          .replace(/^(my name is|i am|this is|என் பெயர்|என்னுடைய பெயர்)\s*/i, '')
          .trim();
        if (cleaned.length < 2 || cleaned.length > 80) {
          speakAndThen(
            languageRef.current === 'ta-IN'
              ? 'தயவுசெய்து உங்கள் முழுப் பெயரைத் தெளிவாகக் கூறுங்கள்.'
              : 'Please speak your full name clearly.',
            true
          );
          return;
        }
        setPreregName(cleaned);
        preregNameRef.current = cleaned;
        setCallStage('LANDLINE_PREREG_CONFIRM_NAME');
        setLcdLine1(`NAME: ${cleaned.slice(0, 16)}`);
        setLcdLine2('1/YES=OK  2/NO=RETRY');
        speakAndThen(
          languageRef.current === 'ta-IN'
            ? `நீங்கள் சொன்ன பெயர் ${cleaned}, இது சரியா? சரி என்றால் 1 அழுத்துங்கள் அல்லது 'சரி' என்று சொல்லுங்கள். மாற்ற 2 அழுத்துங்கள்.`
            : `You said your name is ${cleaned}. Is that correct? Press 1 or say Yes to confirm, or press 2 to say it again.`,
          true
        );
        return;
      }

      if (stage === 'LANDLINE_PREREG_CONFIRM_NAME') {
        const conf = parseSpokenConfirmation(text);
        if (conf === 'YES') {
          setDtmfBuffer('');
          setCallStage('LANDLINE_PREREG_AGE');
          setLcdLine1('STEP 2/3: AGE (18-110)');
          setLcdLine2('Speak or keypad + #');
          speakAndThen(
            languageRef.current === 'ta-IN'
              ? `நன்றி ${preregNameRef.current}. இப்போது உங்கள் வயதைச் சொல்லுங்கள் அல்லது கீபேடில் அழுத்தி # அழுத்துங்கள்.`
              : `Thank you ${preregNameRef.current}. Step 2: Please speak your age, or enter it on the keypad and press #.`,
            true
          );
        } else if (conf === 'NO') {
          setPreregName('');
          preregNameRef.current = '';
          setCallStage('LANDLINE_PREREG_NAME');
          setLcdLine1('STEP 1/3: FULL NAME');
          setLcdLine2('Speak your full name');
          speakAndThen(
            languageRef.current === 'ta-IN'
              ? 'சரி, உங்கள் முழுப் பெயரை மீண்டும் தெளிவாகக் கூறுங்கள்.'
              : 'Okay, please speak your full name again clearly.',
            true
          );
        } else {
          speakAndThen(
            languageRef.current === 'ta-IN'
              ? `நீங்கள் சொன்ன பெயர் ${preregNameRef.current}, இது சரியா? சரி என்றால் 1 அழுத்துங்கள் அல்லது 'சரி' என்று சொல்லுங்கள். மாற்ற 2 அழுத்துங்கள்.`
              : `You said your name is ${preregNameRef.current}. Press 1 or say Yes to confirm, or press 2 to say it again.`,
            true
          );
        }
        return;
      }

      if (stage === 'LANDLINE_PREREG_AGE') {
        const ageNum = parseSpokenNumber(text);
        if (ageNum === null || !Number.isInteger(ageNum) || ageNum < 18 || ageNum > 110) {
          setDtmfBuffer('');
          speakAndThen(
            languageRef.current === 'ta-IN'
              ? 'சரியான வயது புரியவில்லை. 18 முதல் 110 வயதுக்குள் உங்கள் வயதைத் தெளிவாகச் சொல்லுங்கள் அல்லது கீபேடில் அழுத்தி # அழுத்துங்கள்.'
              : 'I could not understand a valid age. Please speak an age between 18 and 110, or enter it on the keypad and press #.',
            true
          );
          return;
        }
        setDtmfBuffer('');
        setPreregAge(ageNum);
        preregAgeRef.current = ageNum;
        setCallStage('LANDLINE_PREREG_CONFIRM_AGE');
        setLcdLine1(`AGE: ${ageNum} YEARS`);
        setLcdLine2('1/YES=OK  2/NO=RETRY');
        speakAndThen(
          languageRef.current === 'ta-IN'
            ? `நீங்கள் சொன்ன வயது ${ageNum}, இது சரியா? சரி என்றால் 1 அழுத்துங்கள் அல்லது 'சரி' என்று சொல்லுங்கள். மாற்ற 2 அழுத்துங்கள்.`
            : `You said your age is ${ageNum}. Is that correct? Press 1 or say Yes to confirm, or press 2 to re-enter.`,
          true
        );
        return;
      }

      if (stage === 'LANDLINE_PREREG_CONFIRM_AGE') {
        const conf = parseSpokenConfirmation(text);
        if (conf === 'YES') {
          setDtmfBuffer('');
          setCallStage('LANDLINE_PREREG_WARD');
          setLcdLine1('STEP 3/3: WARD (1-99)');
          setLcdLine2('Speak or press keypad');
          speakAndThen(
            languageRef.current === 'ta-IN'
              ? 'இப்போது உங்கள் வார்டு எண்ணைச் சொல்லுங்கள் அல்லது கீபேடில் அழுத்துங்கள்.'
              : 'Step 3: Please speak your Ward number, or enter it on the keypad.',
            true
          );
        } else if (conf === 'NO') {
          setPreregAge(null);
          preregAgeRef.current = null;
          setDtmfBuffer('');
          setCallStage('LANDLINE_PREREG_AGE');
          setLcdLine1('STEP 2/3: AGE (18-110)');
          setLcdLine2('Speak or keypad + #');
          speakAndThen(
            languageRef.current === 'ta-IN'
              ? 'சரி, உங்கள் வயதை மீண்டும் சொல்லுங்கள் அல்லது கீபேடில் அழுத்தி # அழுத்துங்கள்.'
              : 'Okay, please speak your age again, or enter it on the keypad and press #.',
            true
          );
        } else {
          speakAndThen(
            languageRef.current === 'ta-IN'
              ? `நீங்கள் சொன்ன வயது ${preregAgeRef.current}, இது சரியா? சரி என்றால் 1 அழுத்துங்கள் அல்லது 'சரி' என்று சொல்லுங்கள். மாற்ற 2 அழுத்துங்கள்.`
              : `You said your age is ${preregAgeRef.current}. Press 1 or say Yes to confirm, or press 2 to re-enter.`,
            true
          );
        }
        return;
      }

      if (stage === 'LANDLINE_PREREG_WARD') {
        const wardNum = parseSpokenNumber(text);
        if (wardNum === null || !Number.isInteger(wardNum) || wardNum < 1 || wardNum > 99) {
          setDtmfBuffer('');
          speakAndThen(
            languageRef.current === 'ta-IN'
              ? 'சரியான வார்டு எண் புரியவில்லை. 1 முதல் 99 வரை உங்கள் வார்டு எண்ணைச் சொல்லுங்கள் அல்லது கீபேடில் அழுத்துங்கள்.'
              : 'I could not understand a valid Ward number. Please speak or press a Ward number between 1 and 99.',
            true
          );
          return;
        }
        setDtmfBuffer('');
        setPreregWard(wardNum);
        preregWardRef.current = wardNum;
        setActiveWard(wardNum);
        setCallStage('LANDLINE_PREREG_CONFIRM_WARD');
        setLcdLine1(`WARD NUMBER: ${wardNum}`);
        setLcdLine2('1/YES=OK  2/NO=RETRY');
        speakAndThen(
          languageRef.current === 'ta-IN'
            ? `நீங்கள் சொன்ன வார்டு எண் ${wardNum}, இது சரியா? சரி என்றால் 1 அழுத்துங்கள் அல்லது 'சரி' என்று சொல்லுங்கள். மாற்ற 2 அழுத்துங்கள்.`
            : `You said Ward number ${wardNum}. Is that correct? Press 1 or say Yes to confirm, or press 2 to re-enter.`,
          true
        );
        return;
      }

      if (stage === 'LANDLINE_PREREG_CONFIRM_WARD') {
        const conf = parseSpokenConfirmation(text);
        if (conf === 'YES') {
          await completeLandlinePreregistration();
        } else if (conf === 'NO') {
          setPreregWard(null);
          preregWardRef.current = null;
          setDtmfBuffer('');
          setCallStage('LANDLINE_PREREG_WARD');
          setLcdLine1('STEP 3/3: WARD (1-99)');
          setLcdLine2('Speak or press keypad');
          speakAndThen(
            languageRef.current === 'ta-IN'
              ? 'சரி, உங்கள் வார்டு எண்ணை மீண்டும் சொல்லுங்கள் அல்லது கீபேடில் அழுத்துங்கள்.'
              : 'Okay, please speak or enter your Ward number again.',
            true
          );
        } else {
          speakAndThen(
            languageRef.current === 'ta-IN'
              ? `நீங்கள் சொன்ன வார்டு எண் ${preregWardRef.current}, இது சரியா? சரி என்றால் 1 அழுத்துங்கள் அல்லது 'சரி' என்று சொல்லுங்கள். மாற்ற 2 அழுத்துங்கள்.`
              : `You said Ward number ${preregWardRef.current}. Press 1 or say Yes to confirm, or press 2 to re-enter.`,
            true
          );
        }
        return;
      }

      if (stage === 'NEW_OTP') {
        const digits = parseSpokenDigits(text);
        if (digits.length >= 4) {
          await verifyRegistrationOtp(digits.slice(0, 4));
        } else {
          speakAndThen(
            languageRef.current === 'ta-IN'
              ? 'நான்கு இலக்கங்களுக்கும் குறைவாகக் கேட்டது. உங்கள் SMS இன்பாக்ஸில் வந்த 4 இலக்க OTP எண்ணைச் சொல்லுங்கள் அல்லது கீபேடில் அழுத்துங்கள்.'
              : 'I heard fewer than 4 digits. Please speak or enter the 4-digit OTP from your SMS inbox.',
            true
          );
        }
        return;
      }

      if (stage === 'NEW_NAME') {
        const cleaned = text.replace(/^(my name is|i am|என் பெயர்)\s*/i, '').trim();
        if (cleaned.length < 2) {
          speakAndThen(
            languageRef.current === 'ta-IN'
              ? 'தயவுசெய்து உங்கள் முழுப் பெயரைத் தெளிவாகக் கூறுங்கள்.'
              : 'Please speak your full name clearly.',
            true
          );
          return;
        }
        await completeVoiceRegistration(cleaned);
        return;
      }

      if (stage === 'NEW_WARD') {
        const digits = parseSpokenDigits(text);
        const wardNum = digits ? Number(digits.slice(0, 2)) : NaN;
        if (!Number.isFinite(wardNum) || wardNum < 1 || wardNum > 99) {
          speakAndThen(
            languageRef.current === 'ta-IN'
              ? 'தயவுசெய்து உங்கள் வார்டு எண்ணை (1 முதல் 9 வரை) தெளிவாகச் சொல்லுங்கள் அல்லது கீபேடில் அழுத்துங்கள்.'
              : 'Please speak or press a valid Ward number from 1 to 9.',
            true
          );
          return;
        }
        setActiveWard(wardNum);
        await completeVoiceRegistration(pendingNewCallerNameRef.current || 'Gram Panchayat Citizen', wardNum);
        return;
      }

      if (stage === 'EXISTING_PCN') {
        const digits = parseSpokenDigits(text);
        const suffix = digits.slice(-4);
        if (suffix.length < 4) {
          speakAndThen(
            languageRef.current === 'ta-IN'
              ? 'தயவுசெய்து உங்கள் PCN எண்ணின் கடைசி 4 இலக்கங்களைத் தெளிவாகச் சொல்லுங்கள் அல்லது கீபேடில் அழுத்துங்கள்.'
              : 'Please speak or press all 4 last digits of your PCN.',
            true
          );
          return;
        }

        // Live server lookup first so freshly issued e-Sevai PCNs work immediately without page refresh
        let matchedCitizen: {
          pcn: string;
          full_name: string;
          ward_number: number;
          panchayat_name?: string;
        } | null = null;

        const lookupRes = await apiFetch<{
          found: boolean;
          pcn: string;
          full_name: string;
          ward_number: number;
          panchayat_name: string;
          auth_channel: string;
        }>(`/api/auth/lookup-pcn/${encodeURIComponent(suffix)}`, {
          method: 'GET',
          role: activeRole,
        });

        if (lookupRes.ok && lookupRes.data?.found) {
          matchedCitizen = lookupRes.data;
        } else {
          const localMatch = citizens.find((c) => c.pcn.endsWith(suffix));
          if (localMatch) {
            matchedCitizen = localMatch;
          }
        }

        if (!matchedCitizen) {
          speakAndThen(
            languageRef.current === 'ta-IN'
              ? `கடைசி 4 இலக்கங்கள் ${suffix} கொண்ட PCN பதிவு கிடைக்கவில்லை. தயவுசெய்து மீண்டும் சொல்லுங்கள் அல்லது கீபேடில் அழுத்துங்கள்.`
              : `I could not find a matching PCN ending in ${suffix}. Please speak or press the last 4 digits again.`,
            true
          );
          return;
        }

        setActivePcn(matchedCitizen.pcn);
        setActiveWard(matchedCitizen.ward_number);
        setCallStage('EXISTING_PIN');
        setLcdLine1(`PCN ${matchedCitizen.pcn.slice(-4)}`);
        setLcdLine2('Speak/Enter 4-digit PIN');
        speakAndThen(
          languageRef.current === 'ta-IN'
            ? `வணக்கம் ${matchedCitizen.full_name}, வார்டு ${matchedCitizen.ward_number}. உங்கள் PCN ${matchedCitizen.pcn} கண்டறியப்பட்டது. இப்போது உங்கள் 4 இலக்க PIN எண்ணைச் சொல்லுங்கள் அல்லது கீபேடில் அழுத்துங்கள்.`
            : `Found ${matchedCitizen.full_name} in Ward ${matchedCitizen.ward_number}, ${matchedCitizen.pcn}. Now speak or enter your unique 4-digit Voice PIN.`,
          true
        );
        return;
      }

      if (stage === 'EXISTING_PIN') {
        const digits = parseSpokenDigits(text);
        if (digits.length >= 4) {
          await verifyExistingPin(digits.slice(0, 4));
        } else {
          speakAndThen(
            languageRef.current === 'ta-IN'
              ? 'தயவுசெய்து உங்கள் 4 இலக்க PIN எண்கள் அனைத்தையும் சொல்லுங்கள் அல்லது கீபேடில் அழுத்துங்கள்.'
              : 'Please speak or enter all 4 digits of your unique Voice PIN.',
            true
          );
        }
        return;
      }

      if (stage === 'PIN_LOCKED_RECOVERY') {
        const lower = text.toLowerCase();
        const digits = parseSpokenDigits(text);
        if (digits.includes('9') || lower.includes('unlock') || lower.includes('otp') || lower.includes('திற')) {
          await triggerPinUnlockOtp();
        } else {
          speakAndThen(
            languageRef.current === 'ta-IN'
              ? 'மொபைல் OTP மூலம் கணக்கைத் திறக்க 9 அழுத்துங்கள், அல்லது மனித உதவியாளருக்கு 0 அழுத்துங்கள்.'
              : 'Press 9 or say Unlock to receive a 4-digit Unlock OTP via SMS, or press 0 for a human operator.',
            true
          );
        }
        return;
      }

      if (stage === 'UNLOCK_OTP_VERIFY') {
        const digits = parseSpokenDigits(text);
        if (digits.length >= 4) {
          await verifyPinUnlockOtp(digits.slice(0, 4));
        } else {
          speakAndThen(
            languageRef.current === 'ta-IN'
              ? 'உங்கள் SMS இன்பாக்ஸில் வந்த 4 இலக்க Unlock OTP எண்ணைச் சொல்லுங்கள் அல்லது கீபேடில் அழுத்துங்கள்.'
              : 'Please speak or press all 4 digits of the Unlock OTP from your SMS inbox.',
            true
          );
        }
        return;
      }

      if (stage === 'WARD_ALERT_BROADCAST') {
        const alert = activeWardAlertRef.current;
        const num = text.replace(/\D/g, '');
        const lower = text.toLowerCase();
        if (
          num === '1' ||
          lower.includes('same') ||
          lower.includes('yes') ||
          lower.includes('ஆமாம்') ||
          lower.includes('இதே')
        ) {
          activeWardAlertRef.current = null;
          if (alert) {
            await apiFetch(`/api/ward-alerts/${encodeURIComponent(alert.id)}/deflect`, {
              method: 'POST',
              role: activeRole,
            });
          }
          appendDialogue(
            'SYSTEM',
            'Oor-Arivippu: Duplicate call deflected (known ward maintenance)'
          );
          stopMic();
          setCallStage('COMPLETE');
          setLcdLine1('CALL DEFLECTED');
          setLcdLine2('Maintenance Active · Done');
          speakAndThen(
            languageRef.current === 'ta-IN'
              ? 'நன்றி. உங்கள் வார்டு பராமரிப்பு அறிவிப்பு உறுதி செய்யப்பட்டது. நகல் புகார் தவிர்க்கப்பட்டது. அழைப்பு முடிகிறது.'
              : 'Thank you. Duplicate call logged and deflected for the ongoing ward maintenance. Ending call now.',
            false
          );
        } else if (
          num === '2' ||
          lower.includes('new') ||
          lower.includes('different') ||
          lower.includes('வேறு') ||
          lower.includes('புதிய')
        ) {
          activeWardAlertRef.current = null;
          const callerName = returningCallerNameRef.current || 'Citizen';
          setCallStage('AUTHENTICATED_MENU');
          setLcdLine1('1=NEW  2=STATUS');
          setLcdLine2('3=FAMILY  0=HUMAN');
          const menuPrompt =
            languageRef.current === 'ta-IN'
              ? `வணக்கம் ${callerName}. புதிய புகார் அளிக்க 1 அழுத்துங்கள், முந்தைய புகாரின் நிலையை அறிய 2 அழுத்துங்கள், குடும்ப உறுப்பினர் கணக்கிற்கு 3 அழுத்துங்கள், மனித உதவியாளருக்கு 0 அழுத்துங்கள்.`
              : `Vanakkam ${callerName}. Press 1 for a new complaint, press 2 to check your complaint status, press 3 for another family member, or press 0 for a human operator.`;
          speakAndThen(menuPrompt, true);
        } else {
          speakAndThen(
            languageRef.current === 'ta-IN'
              ? 'இதே பராமரிப்பு புகாரைத் தெரிவிக்க அழைத்திருந்தால் 1 அழுத்துங்கள்; வேறு புதிய புகார் அளிக்க 2 அழுத்துங்கள்; மனித உதவியாளருக்கு 0 அழுத்துங்கள்.'
              : 'Press 1 if you called about this known maintenance issue to end the call, press 2 to continue with a different issue, or press 0 for a human operator.',
            true
          );
        }
        return;
      }

      if (stage === 'PENDING_VERIFICATION_PROMPT') {
        const choice = text.replace(/\D/g, '') || text.toLowerCase();
        if (choice.includes('1') || choice.includes('confirm') || choice.includes('yes') || choice.includes('சரி')) {
          setCallStage('EXISTING_PIN');
          postPinActionRef.current = 'OUTBOUND_VERIFY';
          setLcdLine1('VERIFY RESOLUTION');
          setLcdLine2('Enter PIN to confirm');
          speakAndThen(
            languageRef.current === 'ta-IN'
              ? 'புகார் தீர்வை உறுதி செய்ய உங்கள் 4 இலக்க PIN எண்ணைச் சொல்லுங்கள் அல்லது கீபேடில் அழுத்துங்கள்.'
              : 'Please speak or enter your 4-digit PIN to confirm ticket resolution.',
            true
          );
        } else if (choice.includes('2') || choice.includes('new') || choice.includes('புதிய')) {
          setCallStage('EXISTING_PIN');
          postPinActionRef.current = 'RECORD_COMPLAINT';
          setLcdLine1('NEW COMPLAINT PIN');
          setLcdLine2('Enter 4-digit PIN');
          speakAndThen(
            languageRef.current === 'ta-IN'
              ? 'புதிய புகார் பதிவு செய்ய உங்கள் 4 இலக்க PIN எண்ணைச் சொல்லுங்கள் அல்லது கீபேடில் அழுத்துங்கள்.'
              : 'Please speak or enter your 4-digit PIN to file a new complaint.',
            true
          );
        } else {
          speakAndThen(
            languageRef.current === 'ta-IN'
              ? 'வேலை முடிந்துவிட்டது என உறுதி செய்ய 1 அழுத்துங்கள், புதிய புகார் அளிக்க 2 அழுத்துங்கள், மனித உதவியாளருக்கு 0 அழுத்துங்கள்.'
              : 'Press 1 to confirm resolution, press 2 for a new issue, or press 0 for a human operator.',
            true
          );
        }
        return;
      }

      if (stage === 'AUTHENTICATED_MENU') {
        const t = text.toLowerCase();
        const num = text.replace(/\D/g, '');
        const landline = isSharedLandlinePhone(callerPhoneRef.current);
        if (num === '1' || t.includes('1') || t.includes('new') || t.includes('புதிய')) {
          if (pinVerifiedThisCallRef.current) {
            setCallStage('RECORD_COMPLAINT');
            setLcdLine1('RECORD COMPLAINT');
            setLcdLine2('Speak clearly after beep');
            playRecordBeep();
            speakAndThen(
              languageRef.current === 'ta-IN'
                ? 'ஒலிச் சைகைக்குப் பிறகு உங்கள் ஊராட்சி புகாரை தமிழில் அல்லது ஆங்கிலத்தில் தெளிவாகக் கூறுங்கள்.'
                : 'After the beep, please speak your village civic complaint clearly in Tamil or English.',
              true
            );
          } else {
            setCallStage('EXISTING_PIN');
            postPinActionRef.current = 'RECORD_COMPLAINT';
            setLcdLine1('ENTER PIN FOR NEW');
            setLcdLine2('Speak/Enter 4-digit PIN');
            speakAndThen(
              languageRef.current === 'ta-IN'
                ? 'புதிய புகார் அளிக்க உங்கள் 4 இலக்க PIN எண்ணைச் சொல்லுங்கள் அல்லது கீபேடில் அழுத்துங்கள்.'
                : 'Please speak or enter your 4-digit PIN to report a new complaint.',
              true
            );
          }
        } else if (num === '2' || t.includes('2') || t.includes('status') || t.includes('நிலை')) {
          await checkLatestTicketStatus();
          setCallStage('STATUS_READ_MENU');
        } else if (num === '3' || t.includes('3') || t.includes('family') || t.includes('குடும்ப')) {
          pinVerifiedThisCallRef.current = false;
          setActivePcn(null);
          setCallStage('EXISTING_PCN');
          setLcdLine1('FAMILY SWITCH');
          setLcdLine2('Enter Member PCN');
          speakAndThen(
            languageRef.current === 'ta-IN'
              ? 'குடும்ப உறுப்பினர் கணக்கிற்கு மாற்றப்படுகிறது. தயவுசெய்து உங்கள் நிரந்தர குடிமகன் எண் (PCN) சொல்லுங்கள் அல்லது கீபேடில் உள்ளிடுங்கள்.'
              : 'Switching to another family member. Please speak or enter their Permanent Citizen Number (PCN).',
            true
          );
        } else if (num === '4' || t.includes('4') || t.includes('vote') || t.includes('upvote') || t.includes('support') || t.includes('ஆதரி') || t.includes('வாக்களி')) {
          setLcdLine1('UPVOTING WARD TICKET...');
          setLcdLine2(`Ward ${activeWardRef.current} Co-Sign`);
          const bootRes = await apiFetch<{ tickets: Ticket[] }>('/api/bootstrap', { method: 'GET', role: activeRole });
          const wardTickets = bootRes.ok && bootRes.data?.tickets ? bootRes.data.tickets.filter(tk => tk.ward_number === activeWardRef.current && tk.status !== 'CLOSED_VERIFIED') : [];
          const targetTicket = wardTickets.length > 0 ? wardTickets[0] : (bootRes.data?.tickets?.[0] || null);

          if (!targetTicket) {
            speakAndThen(
              languageRef.current === 'ta-IN'
                ? 'உங்கள் வார்டில் தற்போது திறந்த புகார்கள் எதுவும் இல்லை.'
                : 'There are currently no open complaints in your ward to upvote.',
              true
            );
            return;
          }

          const upRes = await apiFetch<{ ticket: Ticket; upvote_count: number }>(`/api/tickets/${targetTicket.ticket_id}/upvote`, {
            method: 'POST',
            role: activeRole,
            body: {
              voter_identifier: activePcnRef.current || callerPhoneRef.current,
            },
          });

          if (!upRes.ok || !upRes.data) {
            speakAndThen(
              languageRef.current === 'ta-IN'
                ? 'உங்கள் ஆதரவை பதிவு செய்வதில் பிழை ஏற்பட்டது. ஏற்கனவே இந்த புகாரை நீங்கள் ஆதரித்திருக்கலாம்.'
                : upRes.error || 'You may have already upvoted this ticket or an error occurred.',
              true
            );
            return;
          }

          const newCount = upRes.data.upvote_count;
          setCallStage('AUTHENTICATED_MENU');
          setLcdLine1(`UPVOTED: ${newCount} VOTES`);
          setLcdLine2(landline ? '4=VOTE 5=INFO 9=SOS' : '3=FAM  4=VOTE  5=INFO');

          const spokenUpvote =
            languageRef.current === 'ta-IN'
              ? `நன்றி! உங்கள் ஆதரவு பதிவு செய்யப்பட்டது. புகார் ${targetTicket.ticket_id}-க்கு இப்போது ${newCount} ஆதரவுகள் உள்ளன. இது வரவிருக்கும் கிராம சபை கூட்ட நிகழ்ச்சி நிரலில் அதிகாரப்பூர்வமாக சேர்க்கப்பட்டுள்ளது. புதிய புகார் அளிக்க 1 அழுத்துங்கள், நிலையை அறிய 2 அழுத்துங்கள், பட்ஜெட் தகவலுக்கு 5 அழுத்துங்கள்.`
              : `Thank you! Your co-signature has been recorded. Complaint ${targetTicket.ticket_id} now has ${newCount} community upvotes and is officially escalated for the upcoming Gram Sabha agenda. Press 1 for new issue, 2 for status, or 5 for Info Desk.`;
          speakAndThen(spokenUpvote, true);
        } else if (landline && pinVerifiedThisCallRef.current && text.trim().length >= 8) {
          // On Landline post-PIN, allow caller to speak their normal civic complaint naturally without pressing 1 first
          setCallStage('RECORD_COMPLAINT');
          await processGrievanceSpeech(text);
        } else {
          speakAndThen(
            landline
              ? languageRef.current === 'ta-IN'
                ? 'புதிய புகார் அளிக்க 1 அழுத்துங்கள் அல்லது நேரடியாகப் பேசுங்கள். நிலையை அறிய 2, வார்டு புகாரை ஆதரிக்க 4, பஞ்சாயத்து தகவல் மற்றும் பட்ஜெட் மையத்திற்கு 5, அவசர SOS உதவிக்கு 9, மனித உதவியாளருக்கு 0 அழுத்துங்கள்.'
                : 'Press 1 or speak your complaint directly, press 2 for status, press 4 to co-sign a ward complaint, press 5 for Panchayat Info and Budget Desk, press 9 for Emergency SOS, or press 0 for human operator.'
              : languageRef.current === 'ta-IN'
                ? 'புதிய புகார் அளிக்க 1 அழுத்துங்கள், நிலையை அறிய 2 அழுத்துங்கள், குடும்ப உறுப்பினருக்கு 3 அழுத்துங்கள், வார்டு புகாரை ஆதரிக்க 4 அழுத்துங்கள், பஞ்சாயத்து தகவல் மற்றும் பட்ஜெட் மையத்திற்கு 5 அழுத்துங்கள், மனித உதவியாளருக்கு 0 அழுத்துங்கள்.'
                : 'Press 1 for a new complaint, press 2 for status, press 3 for family member, press 4 to upvote/co-sign ward complaint, press 5 for Panchayat Info and Budget Desk, or press 0 for human operator.',
            true
          );
        }
        return;
      }

      if (stage === 'STATUS_READ_MENU') {
        const num = text.replace(/\D/g, '');
        const t = text.toLowerCase();
        if (num === '1' || t.includes('1') || t.includes('new') || t.includes('புதிய')) {
          if (pinVerifiedThisCallRef.current) {
            setCallStage('RECORD_COMPLAINT');
            setLcdLine1('RECORD COMPLAINT');
            setLcdLine2('Speak clearly after beep');
            playRecordBeep();
            speakAndThen(
              languageRef.current === 'ta-IN'
                ? 'ஒலிச் சைகைக்குப் பிறகு உங்கள் ஊராட்சி புகாரை தமிழில் அல்லது ஆங்கிலத்தில் தெளிவாகக் கூறுங்கள்.'
                : 'After the beep, please speak your village civic complaint clearly in Tamil or English.',
              true
            );
          } else {
            setCallStage('EXISTING_PIN');
            postPinActionRef.current = 'RECORD_COMPLAINT';
            setLcdLine1('ENTER PIN FOR NEW');
            setLcdLine2('Speak/Enter 4-digit PIN');
            speakAndThen(
              languageRef.current === 'ta-IN'
                ? 'புதிய புகார் அளிக்க உங்கள் 4 இலக்க PIN எண்ணைச் சொல்லுங்கள் அல்லது கீபேடில் அழுத்துங்கள்.'
                : 'Please speak or enter your 4-digit PIN to report a new complaint.',
              true
            );
          }
        } else {
          speakAndThen(
            languageRef.current === 'ta-IN'
              ? 'புதிய புகார் அளிக்க 1 அழுத்துங்கள், பஞ்சாயத்து தகவல் மற்றும் பட்ஜெட் மையத்திற்கு 5 அழுத்துங்கள், அல்லது மனித உதவியாளருக்கு 0 அழுத்துங்கள்.'
              : 'Press 1 to file a new complaint, press 5 for Panchayat Info and Budget Desk, or press 0 for a human operator.',
            true
          );
        }
        return;
      }

      if (stage === 'RECORD_COMPLAINT') {
        await processGrievanceSpeech(text);
        return;
      }

      if (stage === 'CONFIRM_COMPLAINT') {
        const conf = parseSpokenConfirmation(text);
        if (conf === 'YES') {
          await submitConfirmedTicket();
        } else if (conf === 'NO') {
          setPendingExtraction(null);
          setCallStage('RECORD_COMPLAINT');
          setLcdLine1('RE-RECORDING...');
          setLcdLine2('Speak complaint clearly');
          playRecordBeep();
          speakAndThen(
            languageRef.current === 'ta-IN'
              ? 'சரி, ஒலிச் சைகைக்குப் பிறகு உங்கள் புகாரை மீண்டும் தெளிவாகக் கூறுங்கள்.'
              : 'Okay, please describe your complaint again after the beep.',
            true
          );
        } else {
          speakAndThen(
            languageRef.current === 'ta-IN'
              ? 'புகாரை உறுதிப்படுத்த ஆமாம் என்று சொல்லுங்கள் அல்லது 1 அழுத்துங்கள். மீண்டும் பதிவு செய்ய இல்லை என்று சொல்லுங்கள் அல்லது 2 அழுத்துங்கள்.'
              : 'Please say Yes or press 1 to confirm and file, or say No or press 2 to re-record.',
            true
          );
        }
        return;
      }

      if (stage === 'OUTBOUND_VERIFY') {
        const conf = parseSpokenConfirmation(text);
        if (conf === 'YES') {
          await handleOutboundVerificationDecision(true);
        } else if (conf === 'NO') {
          await handleOutboundVerificationDecision(false);
        } else {
          speakAndThen(
            languageRef.current === 'ta-IN'
              ? 'பிரச்சினை சரிசெய்யப்பட்டுவிட்டது என்றால் ஆமாம் என்று சொல்லுங்கள் அல்லது 1 அழுத்துங்கள். இன்னும் சரியாகவில்லை என்றால் இல்லை என்று சொல்லுங்கள் அல்லது 2 அழுத்துங்கள்.'
              : 'Please say Yes or press 1 if the issue is fixed, or say No or press 2 to dispute and reopen.',
            true
          );
        }
      }
    },
    [
      activeRole,
      appendDialogue,
      checkLatestTicketStatus,
      citizens,
      completeLandlinePreregistration,
      completeVoiceRegistration,
      handleOutboundVerificationDecision,
      processGrievanceSpeech,
      speakAndThen,
      submitConfirmedTicket,
      triggerNewCallerOtp,
      triggerPinUnlockOtp,
      verifyExistingPin,
      verifyPinUnlockOtp,
      verifyRegistrationOtp,
    ]
  );

  utteranceHandlerRef.current = handleSpokenUtterance;

  // Dial Toll-Free 1800-425-6000 (Speaking-First Greeting + Shared-Landline-Isolated CLI Lookup + Proactive Status Greeting)
  const handleDialTollFree = async () => {
    if (wardDtmfTimerRef.current !== null) {
      window.clearTimeout(wardDtmfTimerRef.current);
      wardDtmfTimerRef.current = null;
    }
    pinVerifiedThisCallRef.current = false;
    pauseNormalAudioAndMic();
    stopSpeaking();
    setDialogue([]);
    setLastCreatedTicket(null);
    setLastTicketNotificationChannel(null);
    setNewlyIssuedCard(null);
    setLandlinePreregResult(null);
    setPendingNewCallerName('');
    setPreregName('');
    preregNameRef.current = '';
    setPreregAge(null);
    preregAgeRef.current = null;
    setPreregWard(null);
    preregWardRef.current = null;
    setPendingExtraction(null);
    setDtmfBuffer('');
    setDtmfLogTrail([]);
    setCallSeconds(0);
    setCallStage('RINGING');
    setLcdLine1('DIALING 1800-425-6000');
    setLcdLine2('Connecting Oor-Kural...');
    playRingbackTone();

    const checkRes = await apiFetch<{
      valid: boolean;
      exists: boolean;
      registered?: boolean;
      is_shared_landline?: boolean;
      masked_phone: string;
      pcn_hint?: string;
      citizen_name?: string;
      ward_number?: number;
      latest_ticket?: any;
      pending_verification_ticket?: any;
    }>(`/api/auth/lookup-phone/${encodeURIComponent(callerPhone)}`, {
      method: 'GET',
      role: activeRole,
    });

    window.setTimeout(() => {
      if (!checkRes.ok || !checkRes.data) {
        setCallStage('IDLE');
        setLcdLine1('INVALID NUMBER');
        setLcdLine2('Enter 10-digit mobile');
        return;
      }

      const info = checkRes.data;
      const sharedLandline = Boolean(info.is_shared_landline) || isSharedLandlinePhone(callerPhone);

      if (sharedLandline) {
        setActivePcn(null);
        setCallStage('CALL_GREETING');
        setLcdLine1('PANCHAYAT LANDLINE');
        setLcdLine2('1=NEW 2=EXST 5=INFO 9=SOS');

        const greetLandline =
          languageRef.current === 'ta-IN'
            ? "வணக்கம்! நீங்கள் ஊராட்சி பொது தரைவழி தொலைபேசியில் இருந்து அழைத்துள்ளீர்கள். 1 — புதிய பயனர் இ-சேவை முன்பதிவு OTP பெற 1 அழுத்துங்கள் அல்லது 'புதிய பதிவு' என்று சொல்லுங்கள். 2 — ஏற்கனவே PCN மற்றும் PIN இருந்தால் 2 அழுத்துங்கள் அல்லது 'பழைய பயனர்' என்று சொல்லுங்கள். 5 — PIN இல்லாமல் பொது பஞ்சாயத்து தகவல் மற்றும் e-GramSwaraj பட்ஜெட் மையத்திற்கு 5 அழுத்துங்கள் அல்லது 'பட்ஜெட்' என்று சொல்லுங்கள். 9 — அவசர SOS உதவிக்கு 9 அழுத்துங்கள். மனித உதவியாளருக்கு 0 அழுத்துங்கள்."
            : "Vanakkam! You are calling from the shared Panchayat Landline. Press 1 or say New user for New User Pre-Registration with e-Sevai OTP. Press 2 or say Existing for Existing Citizen PCN and PIN login. Press 5 or say Budget or Info desk for the Zero-PIN Public Panchayat Info and e-GramSwaraj Budget Desk. Press 9 for Priority Emergency SOS, or press 0 for a human operator.";
        speakAndThen(greetLandline, true);
      } else if (info.pending_verification_ticket) {
        setActivePcn(info.pcn_hint || null);
        if (info.ward_number) setActiveWard(info.ward_number);
        setActiveVerifyTicket({
          ticket_id: info.pending_verification_ticket.ticket_id,
          category: info.pending_verification_ticket.category,
          ward_number: info.pending_verification_ticket.ward_number,
          status: info.pending_verification_ticket.status,
          pcn: info.pcn_hint || '',
          citizen_name: info.citizen_name || 'Citizen',
          created_at: new Date().toISOString(),
        } as any);
        setCallStage('PENDING_VERIFICATION_PROMPT');
        setLcdLine1(`VERIFY ${info.pending_verification_ticket.ticket_id}`);
        setLcdLine2('1=CONFIRM  2=NEW  0=HUMAN');

        const verPrompt =
          languageRef.current === 'ta-IN'
            ? `வணக்கம் ${info.citizen_name}, உங்கள் வார்டு ${info.pending_verification_ticket.ward_number} ${info.pending_verification_ticket.category} புகார் (${info.pending_verification_ticket.ticket_id}) தீர்க்கப்பட்டதாக அதிகாரி பதிவிட்டுள்ளார். வேலை முடிந்துவிட்டது என உறுதி செய்ய 1 அழுத்துங்கள், புதிய புகார் அளிக்க 2 அழுத்துங்கள், மனித உதவியாளருக்கு 0 அழுத்துங்கள்.`
            : `Vanakkam ${info.citizen_name}, your Ward ${info.pending_verification_ticket.ward_number} ${info.pending_verification_ticket.category} complaint (${info.pending_verification_ticket.ticket_id}) was marked resolved. Press 1 to confirm or dispute resolution, press 2 to report a new issue, or press 0 for a human operator.`;
        speakAndThen(verPrompt, true);
      } else if (info.exists && info.pcn_hint) {
        setActivePcn(info.pcn_hint);
        if (info.ward_number) setActiveWard(info.ward_number);
        const callerName = info.citizen_name || 'Citizen';
        returningCallerNameRef.current = callerName;

        // Oor-Arivippu: Check active ward maintenance alert before complaint intake (non-demo mobile calls only)
        void (async () => {
          if (info.ward_number) {
            const alertRes = await apiFetch<{ alerts: WardAlert[] }>(
              `/api/ward-alerts?ward_number=${encodeURIComponent(String(info.ward_number))}&active_only=true`,
              { method: 'GET', role: activeRole }
            );
            const activeAlert = alertRes.ok && alertRes.data?.alerts?.length ? alertRes.data.alerts[0] : null;
            if (activeAlert) {
              activeWardAlertRef.current = activeAlert;
              setCallStage('WARD_ALERT_BROADCAST');
              setLcdLine1(`WARD ${activeAlert.ward_number} ALERT`);
              setLcdLine2('1=SAME ISSUE  2=NEW');
              appendDialogue(
                'SYSTEM',
                `Oor-Arivippu Active Ward ${activeAlert.ward_number} Alert: ${activeAlert.title_en} (ETA: ${activeAlert.eta_text})`
              );
              const alertPrompt =
                languageRef.current === 'ta-IN'
                  ? `முக்கிய வார்டு அறிவிப்பு: உங்கள் வார்டு ${activeAlert.ward_number} பகுதியில் ${activeAlert.title_ta} காரணமாக பராமரிப்பு பணி நடைபெறுகிறது (${activeAlert.eta_text} வரை). இதே புகாரைத் தெரிவிக்க அழைத்திருந்தால் 1 அழுத்தி அழைப்பை முடிக்கவும்; வேறு புதிய புகார் அளிக்க 2 அழுத்தவும்.`
                  : `Ward Maintenance Alert: Repair work is underway in Ward ${activeAlert.ward_number} for ${activeAlert.title_en} (expected completion: ${activeAlert.eta_text}). If you called about this known issue, press 1 to log deflection and end call; press 2 to continue with a different issue.`;
              speakAndThen(alertPrompt, true);
              return;
            }
          }

          activeWardAlertRef.current = null;
          setCallStage('AUTHENTICATED_MENU');
          setLcdLine1('1=NEW  2=STATUS');
          setLcdLine2('3=FAM  4=VOTE  0=OP');

          const menuPrompt =
            languageRef.current === 'ta-IN'
              ? `வணக்கம் ${callerName}. புதிய புகார் அளிக்க 1 அழுத்துங்கள், முந்தைய புகாரின் நிலையை அறிய 2 அழுத்துங்கள், குடும்ப உறுப்பினர் கணக்கிற்கு 3 அழுத்துங்கள், வார்டு புகாரை ஆதரிக்க 4 அழுத்துங்கள், மனித உதவியாளருக்கு 0 அழுத்துங்கள்.`
              : `Vanakkam ${callerName}. Press 1 for a new complaint, press 2 to check your complaint status, press 3 for another family member, press 4 to upvote ward complaint, or press 0 for human operator.`;
          speakAndThen(menuPrompt, true);
        })();
      } else {
        setActivePcn(null);
        setCallStage('CALL_GREETING');
        setLcdLine1('1=NEW USER  2=EXISTING PCN');
        setLcdLine2('0=HUMAN OPERATOR');

        const greetUnregistered =
          languageRef.current === 'ta-IN'
            ? "வணக்கம்! இந்த எண் இன்னும் பதிவு செய்யப்படவில்லை. உங்களிடம் ஏற்கனவே இ-சேவை PCN இருந்தால் 'பழைய பயனர்' என்று சொல்லுங்கள் அல்லது 2 அழுத்துங்கள். புதிய பதிவுக்கு 'புதிய பயனர்' என்று சொல்லுங்கள் அல்லது 1 அழுத்துங்கள். மனித உதவியாளருக்கு 0 அழுத்துங்கள்."
            : 'Vanakkam! This number is not linked to a mobile PCN yet. If you already have an e-Sevai or Landline PCN, say Existing or press 2. To register as a new mobile user, say New or press 1. Press 0 anytime for a human operator.';
        speakAndThen(greetUnregistered, true);
      }
    }, 1050);
  };

  // ₹0-Balance Missed Call Callback
  const handleMissedCallCallback = useCallback(() => {
    if (wardDtmfTimerRef.current !== null) {
      window.clearTimeout(wardDtmfTimerRef.current);
      wardDtmfTimerRef.current = null;
    }
    stopSpeaking();
    stopMic();
    setDialogue([]);
    setLastCreatedTicket(null);
    setLastTicketNotificationChannel(null);
    setNewlyIssuedCard(null);
    setLandlinePreregResult(null);
    setPendingNewCallerName('');
    setPreregName('');
    preregNameRef.current = '';
    setPreregAge(null);
    preregAgeRef.current = null;
    setPreregWard(null);
    preregWardRef.current = null;
    setPendingExtraction(null);
    setDtmfBuffer('');
    setDtmfLogTrail([]);
    setCallSeconds(0);
    setCallStage('RINGING');
    setLcdLine1('1 RING · MISSED CALL');
    setLcdLine2('Disconnecting...');
    playRingbackTone();

    appendDialogue('SYSTEM', 'Missed call detected (₹0 balance used). GramaVani toll-free callback initiated...');

    window.setTimeout(() => {
      setLcdLine1('FREE CALLBACK IN 2s...');
      setLcdLine2('₹0 Toll-Free Call');
      playRingbackTone();

      window.setTimeout(async () => {
        setLcdLine1('INCOMING: OOR-KURAL AI');
        setLcdLine2('Connecting callback...');

        const checkRes = await apiFetch<{
          valid: boolean;
          exists: boolean;
          registered?: boolean;
          is_shared_landline?: boolean;
          masked_phone: string;
          pcn_hint?: string;
          citizen_name?: string;
          ward_number?: number;
          latest_ticket?: any;
          pending_verification_ticket?: any;
        }>(`/api/auth/lookup-phone/${encodeURIComponent(callerPhone)}`, {
          method: 'GET',
          role: activeRole,
        });

        if (!checkRes.ok || !checkRes.data) {
          setCallStage('IDLE');
          setLcdLine1('INVALID NUMBER');
          setLcdLine2('Enter 10-digit mobile');
          return;
        }

        const info = checkRes.data;
        const sharedLandline = Boolean(info.is_shared_landline) || isSharedLandlinePhone(callerPhone);

        if (sharedLandline) {
          setActivePcn(null);
          setCallStage('CALL_GREETING');
          setLcdLine1('PANCHAYAT LANDLINE');
          setLcdLine2('1=NEW 2=EXST 5=INFO 9=SOS');
          const greetLandline =
            languageRef.current === 'ta-IN'
              ? "வணக்கம்! நீங்கள் ஊராட்சி பொது தரைவழி தொலைபேசியில் இருந்து அழைத்துள்ளீர்கள். 1 — புதிய பயனர் இ-சேவை முன்பதிவு OTP பெற 1 அழுத்துங்கள் அல்லது 'புதிய பதிவு' என்று சொல்லுங்கள். 2 — ஏற்கனவே PCN மற்றும் PIN இருந்தால் 2 அழுத்துங்கள் அல்லது 'பழைய பயனர்' என்று சொல்லுங்கள். 5 — PIN இல்லாமல் பொது பஞ்சாயத்து தகவல் மற்றும் e-GramSwaraj பட்ஜெட் மையத்திற்கு 5 அழுத்துங்கள் அல்லது 'பட்ஜெட்' என்று சொல்லுங்கள். 9 — அவசர SOS உதவிக்கு 9 அழுத்துங்கள். மனித உதவியாளருக்கு 0 அழுத்துங்கள்."
              : "Vanakkam! You are calling from the shared Panchayat Landline. Press 1 or say New user for New User Pre-Registration with e-Sevai OTP. Press 2 or say Existing for Existing Citizen PCN and PIN login. Press 5 or say Budget or Info desk for the Zero-PIN Public Panchayat Info and e-GramSwaraj Budget Desk. Press 9 for Priority Emergency SOS, or press 0 for a human operator.";
          speakAndThen(greetLandline, true);
        } else if (info.pending_verification_ticket) {
          setActivePcn(info.pcn_hint || null);
          if (info.ward_number) setActiveWard(info.ward_number);
          setActiveVerifyTicket({
            ticket_id: info.pending_verification_ticket.ticket_id,
            category: info.pending_verification_ticket.category,
            ward_number: info.pending_verification_ticket.ward_number,
            status: info.pending_verification_ticket.status,
            pcn: info.pcn_hint || '',
            citizen_name: info.citizen_name || 'Citizen',
            created_at: new Date().toISOString(),
          } as any);
          setCallStage('PENDING_VERIFICATION_PROMPT');
          setLcdLine1(`VERIFY ${info.pending_verification_ticket.ticket_id}`);
          setLcdLine2('1=CONFIRM  2=NEW  0=HUMAN');

          const verPrompt =
            languageRef.current === 'ta-IN'
              ? `வணக்கம் ${info.citizen_name}, உங்கள் வார்டு ${info.pending_verification_ticket.ward_number} ${info.pending_verification_ticket.category} புகார் (${info.pending_verification_ticket.ticket_id}) தீர்க்கப்பட்டதாக அதிகாரி பதிவிட்டுள்ளார். வேலை முடிந்துவிட்டது என உறுதி செய்ய 1 அழுத்துங்கள், புதிய புகார் அளிக்க 2 அழுத்துங்கள், மனித உதவியாளருக்கு 0 அழுத்துங்கள்.`
              : `Vanakkam ${info.citizen_name}, your Ward ${info.pending_verification_ticket.ward_number} ${info.pending_verification_ticket.category} complaint (${info.pending_verification_ticket.ticket_id}) was marked resolved. Press 1 to confirm or dispute resolution, press 2 to report a new issue, or press 0 for a human operator.`;
          speakAndThen(verPrompt, true);
        } else if (info.exists && info.pcn_hint) {
          setActivePcn(info.pcn_hint);
          if (info.ward_number) setActiveWard(info.ward_number);
          const callerName = info.citizen_name || 'Citizen';
          returningCallerNameRef.current = callerName;

          if (info.ward_number) {
            const alertRes = await apiFetch<{ alerts: WardAlert[] }>(
              `/api/ward-alerts?ward_number=${encodeURIComponent(String(info.ward_number))}&active_only=true`,
              { method: 'GET', role: activeRole }
            );
            const activeAlert = alertRes.ok && alertRes.data?.alerts?.length ? alertRes.data.alerts[0] : null;
            if (activeAlert) {
              activeWardAlertRef.current = activeAlert;
              setCallStage('WARD_ALERT_BROADCAST');
              setLcdLine1(`WARD ${activeAlert.ward_number} ALERT`);
              setLcdLine2('1=SAME ISSUE  2=NEW');
              appendDialogue(
                'SYSTEM',
                `Oor-Arivippu Active Ward ${activeAlert.ward_number} Alert: ${activeAlert.title_en} (ETA: ${activeAlert.eta_text})`
              );
              const alertPrompt =
                languageRef.current === 'ta-IN'
                  ? `முக்கிய வார்டு அறிவிப்பு: உங்கள் வார்டு ${activeAlert.ward_number} பகுதியில் ${activeAlert.title_ta} காரணமாக பராமரிப்பு பணி நடைபெறுகிறது (${activeAlert.eta_text} வரை). இதே புகாரைத் தெரிவிக்க அழைத்திருந்தால் 1 அழுத்தி அழைப்பை முடிக்கவும்; வேறு புதிய புகார் அளிக்க 2 அழுத்தவும்.`
                  : `Ward Maintenance Alert: Repair work is underway in Ward ${activeAlert.ward_number} for ${activeAlert.title_en} (expected completion: ${activeAlert.eta_text}). If you called about this known issue, press 1 to log deflection and end call; press 2 to continue with a different issue.`;
              speakAndThen(alertPrompt, true);
              return;
            }
          }

          activeWardAlertRef.current = null;
          setCallStage('AUTHENTICATED_MENU');
          setLcdLine1('1=NEW  2=STATUS');
          setLcdLine2('3=FAM  4=VOTE  0=OP');

          const menuPrompt =
            languageRef.current === 'ta-IN'
              ? `வணக்கம் ${callerName}. புதிய புகார் அளிக்க 1 அழுத்துங்கள், முந்தைய புகாரின் நிலையை அறிய 2 அழுத்துங்கள், குடும்ப உறுப்பினர் கணக்கிற்கு 3 அழுத்துங்கள், வார்டு புகாரை ஆதரிக்க 4 அழுத்துங்கள், மனித உதவியாளருக்கு 0 அழுத்துங்கள்.`
              : `Vanakkam ${callerName}. Press 1 for a new complaint, press 2 to check your complaint status, press 3 for another family member, press 4 to upvote ward complaint, or press 0 for human operator.`;
          speakAndThen(menuPrompt, true);
        } else {
          setActivePcn(null);
          setCallStage('CALL_GREETING');
          setLcdLine1('1=NEW USER  2=EXISTING PCN');
          setLcdLine2('0=HUMAN OPERATOR');

          const greetUnregistered =
            languageRef.current === 'ta-IN'
              ? "வணக்கம்! இந்த எண் இன்னும் பதிவு செய்யப்படவில்லை. உங்களிடம் ஏற்கனவே இ-சேவை PCN இருந்தால் 'பழைய பயனர்' என்று சொல்லுங்கள் அல்லது 2 அழுத்துங்கள். புதிய பதிவுக்கு 'புதிய பயனர்' என்று சொல்லுங்கள் அல்லது 1 அழுத்துங்கள். மனித உதவியாளருக்கு 0 அழுத்துங்கள்."
              : 'Vanakkam! This number is not linked to a mobile PCN yet. If you already have an e-Sevai or Landline PCN, say Existing or press 2. To register as a new mobile user, say New or press 1. Press 0 anytime for a human operator.';
          speakAndThen(greetUnregistered, true);
        }
      }, 1800);
    }, 1000);
  }, [callerPhone, activeRole, speakAndThen, appendDialogue]);

  // Run one-click speaking demo scenario (Case 1, Case 2, or Case 4)
  const handleRunScenarioWalkthrough = async () => {
    if (!activeScenario) return;
    if (wardDtmfTimerRef.current !== null) {
      window.clearTimeout(wardDtmfTimerRef.current);
      wardDtmfTimerRef.current = null;
    }
    stopSpeaking();
    stopMic();
    setDialogue([]);
    setLastCreatedTicket(null);
    setLastTicketNotificationChannel(null);
    setNewlyIssuedCard(null);
    setLandlinePreregResult(null);
    setPendingNewCallerName('');
    setPendingExtraction(null);
    setDtmfBuffer('');
    setCallSeconds(0);

    const cred = demoCredentials.find((c) => c.pcn === activeScenario.citizenPcn);
    if (!cred) return;

    setCallerPhone(cred.demo_phone);
    setActivePcn(cred.pcn);
    setActiveWard(activeScenario.wardNumber);
    setLanguage(activeScenario.language);
    setCallStage('RINGING');
    setLcdLine1(`SCENARIO: ${activeScenario.id.toUpperCase()}`);
    setLcdLine2(`Auth ${cred.pcn.slice(-4)}...`);
    playRingbackTone();

    appendDialogue(
      'SYSTEM',
      `Launching ${activeScenario.label} — Authenticating ${cred.full_name} (${cred.pcn}) with unique scrypt PIN ****.`
    );

    const verifyRes = await apiFetch<{ verified: boolean }>('/api/auth/verify', {
      method: 'POST',
      role: activeRole,
      body: {
        pcn: cred.pcn,
        pin_or_otp: cred.unique_pin,
        mode: 'VOICE_PIN',
      },
    });

    if (!verifyRes.ok) {
      setCallStage('IDLE');
      appendDialogue('SYSTEM', verifyRes.error || 'Demo credential verification failed.');
      return;
    }

    setDtmfLogTrail(['PIN(****)', 'Voice Grievance']);
    const spokenSample =
      activeScenario.language === 'ta-IN' ? activeScenario.transcriptTa : activeScenario.transcriptEn;
    appendDialogue('CITIZEN', spokenSample);
    await processGrievanceSpeech(spokenSample);
  };

  const handleHangUp = () => {
    if (wardDtmfTimerRef.current !== null) {
      window.clearTimeout(wardDtmfTimerRef.current);
      wardDtmfTimerRef.current = null;
    }
    pinVerifiedThisCallRef.current = false;
    pauseNormalAudioAndMic();
    stopSpeaking();
    setCallStage('IDLE');
    setDtmfBuffer('');
    setLcdLine1('CALL ENDED');
    setLcdLine2('Dial 1800-425-6000');
  };

  const handleEscalateHuman = async () => {
    stopSpeaking();
    stopMic();
    setCallStage('HUMAN_ESCALATED');
    setLcdLine1('HUMAN OPERATOR');
    setLcdLine2('Kunnathur Desk Live');
    setDtmfLogTrail((prev) => [...prev, '0 (Human)']);

    const msg =
      languageRef.current === 'ta-IN'
        ? '0 அழுத்தினீர்கள். குன்னத்தூர் வட்டார ஊர்-குரல் மனித உதவியாளருடன் உடனடியாக இணைக்கிறேன். தயவுசெய்து காத்திருங்கள்.'
        : 'You pressed 0. Connecting you immediately to a human GramaVani operator at Kunnathur Block Desk.';
    speakAndThen(msg, false);

    await apiFetch('/api/calls/log', {
      method: 'POST',
      role: activeRole,
      body: {
        pcn: activePcnRef.current,
        caller_masked: callerPhoneRef.current ? `******${callerPhoneRef.current.slice(-4)}` : 'e-Sevai PCN',
        channel: networkMode === 'POOR_RURAL_2G' ? 'DTMF_2G_FALLBACK' : 'FEATURE_PHONE_VOICE',
        dtmf_sequence_masked: [...dtmfLogTrail, '0 (Human Escalation)'].join(' -> '),
        denoising_enabled: denoisedAudio,
        network_mode: networkMode,
        escalated_to_human: true,
        duration_sec: Math.max(12, callSeconds),
        summary: 'Instant Press-0 escalation to Kunnathur Block human operator.',
      },
    });
    await onCallLogged();
  };

  // DTMF Keypad Handler (Masks PIN as **** on LCD & logs)
  const handlePressDtmfKey = (key: string) => {
    const enteringMultiDigitNumber =
      (callStage === 'LANDLINE_PREREG_AGE' || callStage === 'LANDLINE_PREREG_WARD') &&
      dtmfBuffer.length > 0;

    if (
      key === '0' &&
      callStage !== 'EXISTING_PIN' &&
      callStage !== 'NEW_OTP' &&
      callStage !== 'UNLOCK_OTP_VERIFY' &&
      callStage !== 'EXISTING_PCN' &&
      !enteringMultiDigitNumber
    ) {
      if (wardDtmfTimerRef.current !== null) {
        window.clearTimeout(wardDtmfTimerRef.current);
        wardDtmfTimerRef.current = null;
      }
      handleEscalateHuman();
      return;
    }
    if (key === '*') {
      if (wardDtmfTimerRef.current !== null) {
        window.clearTimeout(wardDtmfTimerRef.current);
        wardDtmfTimerRef.current = null;
      }
      setDtmfBuffer('');
      return;
    }

    if (callStage === 'CALL_GREETING') {
      if (key === '1') handleSpokenUtterance('1');
      if (key === '2') handleSpokenUtterance('2');
      return;
    }
    if (callStage === 'NEW_CONSENT') {
      if (key === '1') handleSpokenUtterance('yes');
      return;
    }
    if (
      callStage === 'LANDLINE_PREREG_CONFIRM_NAME' ||
      callStage === 'LANDLINE_PREREG_CONFIRM_AGE' ||
      callStage === 'LANDLINE_PREREG_CONFIRM_WARD'
    ) {
      if (key === '1') handleSpokenUtterance('yes');
      if (key === '2') handleSpokenUtterance('no');
      return;
    }
    if (callStage === 'LANDLINE_PREREG_AGE') {
      if (key === '#' && dtmfBuffer.length > 0) {
        const val = dtmfBuffer;
        setDtmfBuffer('');
        handleSpokenUtterance(val);
        return;
      }
      if (/^\d$/.test(key)) {
        const next = (dtmfBuffer + key).slice(0, 3);
        setDtmfBuffer(next);
        const asNum = Number(next);
        if ((next.length === 2 && asNum >= 18) || next.length === 3) {
          setDtmfBuffer('');
          handleSpokenUtterance(next);
        }
      }
      return;
    }
    if (callStage === 'LANDLINE_PREREG_WARD') {
      if (wardDtmfTimerRef.current !== null) {
        window.clearTimeout(wardDtmfTimerRef.current);
        wardDtmfTimerRef.current = null;
      }
      if (key === '#' && dtmfBuffer.length > 0) {
        const val = dtmfBuffer;
        setDtmfBuffer('');
        handleSpokenUtterance(val);
        return;
      }
      if (/^\d$/.test(key)) {
        const next = (dtmfBuffer + key).slice(0, 2);
        setDtmfBuffer(next);
        if (next.length === 2) {
          setDtmfBuffer('');
          handleSpokenUtterance(next);
        } else if (next.length === 1 && next !== '0') {
          wardDtmfTimerRef.current = window.setTimeout(() => {
            wardDtmfTimerRef.current = null;
            if (stageRef.current === 'LANDLINE_PREREG_WARD') {
              setDtmfBuffer('');
              handleSpokenUtterance(next);
            }
          }, 950);
        }
      }
      return;
    }
    if (callStage === 'NEW_WARD') {
      if (/^[1-9]$/.test(key)) {
        handleSpokenUtterance(key);
      }
      return;
    }
    if (callStage === 'PIN_LOCKED_RECOVERY') {
      if (key === '9') {
        void triggerPinUnlockOtp();
      }
      return;
    }
    if (callStage === 'WARD_ALERT_BROADCAST') {
      if (key === '1') handleSpokenUtterance('1');
      if (key === '2') handleSpokenUtterance('2');
      return;
    }
    if (callStage === 'PENDING_VERIFICATION_PROMPT') {
      if (key === '1') handleSpokenUtterance('1');
      if (key === '2') handleSpokenUtterance('2');
      return;
    }
    if (callStage === 'AUTHENTICATED_MENU') {
      if (key === '1') handleSpokenUtterance('1');
      if (key === '2') handleSpokenUtterance('2');
      if (key === '3') handleSpokenUtterance('3');
      if (key === '4') handleSpokenUtterance('4');
      return;
    }
    if (callStage === 'STATUS_READ_MENU') {
      if (key === '1') handleSpokenUtterance('1');
      return;
    }
    if (callStage === 'CONFIRM_COMPLAINT') {
      if (key === '1') submitConfirmedTicket();
      if (key === '2') handleSpokenUtterance('no');
      return;
    }
    if (callStage === 'OUTBOUND_VERIFY') {
      if (key === '1') handleOutboundVerificationDecision(true);
      if (key === '2') handleOutboundVerificationDecision(false);
      return;
    }

    if (callStage === 'EXISTING_PIN') {
      if (key === '#' && dtmfBuffer.length === 4) {
        verifyExistingPin(dtmfBuffer);
        return;
      }
      if (/^\d$/.test(key)) {
        const next = (dtmfBuffer + key).slice(0, 4);
        setDtmfBuffer(next);
        if (next.length === 4) {
          verifyExistingPin(next);
        }
      }
      return;
    }

    if (callStage === 'NEW_OTP') {
      if (key === '#' && dtmfBuffer.length === 4) {
        verifyRegistrationOtp(dtmfBuffer);
        return;
      }
      if (/^\d$/.test(key)) {
        const next = (dtmfBuffer + key).slice(0, 4);
        setDtmfBuffer(next);
        if (next.length === 4) {
          verifyRegistrationOtp(next);
        }
      }
      return;
    }

    if (callStage === 'UNLOCK_OTP_VERIFY') {
      if (key === '#' && dtmfBuffer.length === 4) {
        verifyPinUnlockOtp(dtmfBuffer);
        return;
      }
      if (/^\d$/.test(key)) {
        const next = (dtmfBuffer + key).slice(0, 4);
        setDtmfBuffer(next);
        if (next.length === 4) {
          verifyPinUnlockOtp(next);
        }
      }
      return;
    }

    if (callStage === 'EXISTING_PCN') {
      if (/^\d$/.test(key)) {
        const next = (dtmfBuffer + key).slice(0, 4);
        setDtmfBuffer(next);
        if (next.length === 4) {
          setDtmfBuffer('');
          handleSpokenUtterance(next);
        }
      }
    }
  };

  const syncMeasuredAudioTelemetry = (metrics: PcmAudioMetrics) => {
    apiFetch('/api/audio/denoise', {
      method: 'POST',
      role: activeRole,
      body: {
        enabled: metrics.denoised,
        sample_rate: metrics.sampleRate,
        rms_signal: metrics.rmsSignal,
        rms_noise_before: metrics.rmsNoiseBefore,
        rms_noise_after: metrics.rmsNoiseAfter,
        snr_before_db: metrics.snrBeforeDb,
        snr_after_db: metrics.snrAfterDb,
        snr_gain_db: metrics.snrGainDb,
      },
    }).catch(() => {});
  };

  const handleToggleDenoise = () => {
    const next = !denoisedAudio;
    setDenoisedAudio(next);
    setFilterDemoRan(true);
    const metrics = playTelephonyAudioSample(next, true);
    setAudioMetrics(metrics);
    syncMeasuredAudioTelemetry(metrics);
  };

  const handlePlaySampleAudio = () => {
    setFilterDemoRan(true);
    const metrics = playTelephonyAudioSample(denoisedAudio, true);
    setAudioMetrics(metrics);
    syncMeasuredAudioTelemetry(metrics);
  };

  const handleSubmitManualInput = () => {
    const val = manualInput.trim();
    if (!val) return;
    setManualInput('');
    handleSpokenUtterance(val);
  };

  const handleRetryComplaint = () => {
    setPendingExtraction(null);
    setCallStage('RECORD_COMPLAINT');
    setLcdLine1('RE-RECORDING...');
    setLcdLine2('Speak complaint now');
    playRecordBeep();
    speakAndThen(
      languageRef.current === 'ta-IN'
        ? 'ஒலிச் சைகைக்குப் பிறகு உங்கள் புகாரை மீண்டும் தெளிவாகக் கூறுங்கள்.'
        : 'Please speak your complaint again after the beep.',
      true
    );
  };

  const maskedDtmfDisplay =
    callStage === 'EXISTING_PIN' ? '*'.repeat(dtmfBuffer.length) : dtmfBuffer;

  return {
    callerPhone,
    setCallerPhone,
    language,
    setLanguage,
    networkMode,
    setNetworkMode,
    denoisedAudio,
    audioMetrics,
    callStage,
    callSeconds,
    aiSpeaking,
    micListening,
    interimTranscript,
    lcdLine1,
    lcdLine2,
    maskedDtmfDisplay,
    activePcn,
    dialogue,
    manualInput,
    setManualInput,
    pendingExtraction,
    submittingTicket,
    lastCreatedTicket,
    lastTicketNotificationChannel,
    newlyIssuedCard,
    landlinePreregResult,
    activeVerifyTicket,
    handleDialTollFree,
    handleMissedCallCallback,
    handleHangUp,
    handlePressDtmfKey,
    handleEscalateHuman,
    handleRunScenarioWalkthrough,
    handleToggleDenoise,
    handlePlaySampleAudio,
    handleSubmitManualInput,
    handleRetryComplaint,
    submitConfirmedTicket,
    verifyRegistrationOtp,
    verifyPinUnlockOtp,
    answerOutboundVerificationCall,
    handleOutboundVerificationDecision,
    appendDialogue,
    pauseNormalAudioAndMic,
    startMic,
    stopMic,
  };
}
