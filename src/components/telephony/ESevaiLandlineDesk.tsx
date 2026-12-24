import { useState } from 'react';
import {
  CheckCircle2,
  Download,
  KeyRound,
  MapPin,
  PhoneCall,
  ShieldAlert,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import type {
  Citizen,
  GramaVaniRole,
  LandlinePreregistration,
  ResolvedLocation,
} from '../../types/gramavani';
import { apiFetch } from '../../utils/api';
import { downloadPcnCardPdf } from '../../utils/pdfGenerator';
import { ESevaiWelfareSlipQueue } from '../v3/ESevaiWelfareSlipQueue';

interface ESevaiLandlineDeskProps {
  citizens: Citizen[];
  activeRole: GramaVaniRole;
  resolvedLocation: ResolvedLocation | null;
  sessionPins: Record<string, string>;
  onRecordSessionPin: (pcn: string, pin: string) => void;
  onSwitchRole: (role: GramaVaniRole) => void;
  onCitizenRegistered: () => Promise<void>;
}

export function ESevaiLandlineDesk({
  citizens,
  activeRole,
  resolvedLocation,
  sessionPins,
  onRecordSessionPin,
  onSwitchRole,
  onCitizenRegistered,
}: ESevaiLandlineDeskProps) {
  const [fullName, setFullName] = useState('');
  const [age, setAge] = useState('58');
  const [wardNumber, setWardNumber] = useState('3');
  const [offlineDocType, setOfflineDocType] = useState<
    'SMART_FAMILY_CARD' | 'VOTER_ID' | 'MASKED_AADHAAR_OFFLINE_KYC'
  >('SMART_FAMILY_CARD');
  const [maskedAadhaarLast4, setMaskedAadhaarLast4] = useState('');
  const [authChannel, setAuthChannel] = useState<'ESEVAI_OFFLINE_KYC' | 'LANDLINE_PCN'>('ESEVAI_OFFLINE_KYC');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [issuedResult, setIssuedResult] = useState<{ citizen: Citizen; issuedPin: string } | null>(
    null
  );
  const [reissuingPcn, setReissuingPcn] = useState<string | null>(null);
  const [reissueError, setReissueError] = useState<string | null>(null);
  const [reissuedResult, setReissuedResult] = useState<{
    citizen: Citizen;
    issuedPin: string;
  } | null>(null);
  const [landlineOtp, setLandlineOtp] = useState('');
  const [fetchingOtp, setFetchingOtp] = useState(false);
  const [appliedLandlineOtp, setAppliedLandlineOtp] = useState<string | null>(null);
  const [otpError, setOtpError] = useState<string | null>(null);

  const hasPermission =
    activeRole === 'ESEVAI_OPERATOR' ||
    activeRole === 'GP_SECRETARY' ||
    activeRole === 'BDO_OFFICIAL';

  const activeLocationLabel = resolvedLocation
    ? `${resolvedLocation.nearest_gp.gp_name}, ${resolvedLocation.nearest_gp.block_name} Block, ${resolvedLocation.nearest_gp.district}`
    : 'Somangalam Gram Panchayat';

  const isMaskedAadhaarSelected = offlineDocType === 'MASKED_AADHAAR_OFFLINE_KYC';
  const isMaskedAadhaarValid = !isMaskedAadhaarSelected || /^\d{4}$/.test(maskedAadhaarLast4);

  const handleFetchLandlineOtp = async () => {
    const cleanOtp = landlineOtp.replace(/\D/g, '').slice(0, 4);
    setOtpError(null);
    if (cleanOtp.length !== 4) {
      setOtpError('Enter a valid 4-digit Landline Pre-Registration OTP.');
      return;
    }

    setFetchingOtp(true);
    const res = await apiFetch<{
      found: boolean;
      preregistration?: LandlinePreregistration;
      error?: string;
    }>(`/api/landline/preregister/${encodeURIComponent(cleanOtp)}`, {
      method: 'GET',
      role: activeRole,
    });
    setFetchingOtp(false);

    if (!res.ok || !res.data?.found || !res.data.preregistration) {
      setAppliedLandlineOtp(null);
      setOtpError(
        res.error ||
          res.data?.error ||
          'Invalid or already used Landline Pre-Registration OTP.'
      );
      return;
    }

    const pre = res.data.preregistration;
    setFullName(pre.full_name);
    setAge(String(pre.age));
    setWardNumber(String(pre.ward_number));
    setAuthChannel('LANDLINE_PCN');
    setAppliedLandlineOtp(pre.otp_code);
    setOtpError(null);
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (isMaskedAadhaarSelected && !/^\d{4}$/.test(maskedAadhaarLast4)) {
      setErrorMsg(
        'Enter only the last 4 digits of the Masked Aadhaar QR/slip (XXXX-XXXX-NNNN). Never enter a 12-digit Aadhaar number.'
      );
      return;
    }

    setSubmitting(true);

    const payload: Record<string, unknown> = {
      full_name: fullName.trim(),
      age: Number(age) || 55,
      ward_number: Number(wardNumber) || 3,
      auth_channel: authChannel,
      panchayat_name: activeLocationLabel,
      offline_doc_type: offlineDocType,
      offline_doc_verified: offlineDocType,
    };
    if (isMaskedAadhaarSelected) {
      payload.masked_aadhaar_last4 = maskedAadhaarLast4;
    }
    if (appliedLandlineOtp && /^\d{4}$/.test(appliedLandlineOtp)) {
      payload.landline_otp = appliedLandlineOtp;
    }

    const res = await apiFetch<{
      citizen: Citizen;
      issued_pin?: string;
      issued_pin_once: string;
      notice: string;
    }>('/api/kyc/register', {
      method: 'POST',
      role: activeRole,
      body: payload,
    });

    setSubmitting(false);
    if (!res.ok || !res.data) {
      setErrorMsg(res.error || 'Failed to issue Permanent Citizen Number.');
      return;
    }

    const pin = res.data.issued_pin || res.data.issued_pin_once;
    if (pin) {
      onRecordSessionPin(res.data.citizen.pcn, pin);
    }
    setIssuedResult({
      citizen: res.data.citizen,
      issuedPin: pin,
    });
    setFullName('');
    setMaskedAadhaarLast4('');
    setLandlineOtp('');
    setAppliedLandlineOtp(null);
    setOtpError(null);
    await onCitizenRegistered();
  };

  const handleUnlockReissuePin = async (pcn: string) => {
    setReissueError(null);
    setReissuingPcn(pcn);
    const res = await apiFetch<{
      unlocked: boolean;
      citizen: Citizen;
      issued_pin: string;
      notice?: string;
    }>('/api/kyc/unlock-reissue-pin', {
      method: 'POST',
      role: activeRole,
      body: { pcn },
    });
    setReissuingPcn(null);

    if (!res.ok || !res.data) {
      setReissueError(res.error || 'Failed to unlock account and reissue PIN.');
      return;
    }

    onRecordSessionPin(res.data.citizen.pcn, res.data.issued_pin);
    setReissuedResult({
      citizen: res.data.citizen,
      issuedPin: res.data.issued_pin,
    });
    await onCitizenRegistered();
  };

  return (
    <div className="space-y-6">
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* LEFT: Offline e-Sevai / Panchayat Landline Registration Form */}
      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="pb-3 border-b border-slate-200 space-y-2">
          <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-blue-700" />
            e-Sevai Maiyam & Panchayat Landline KYC Desk
          </h3>
          <p className="text-xs text-slate-500">
            Offline PCN enrollment for citizens without mobile phones — Zero raw Aadhaar digits stored
          </p>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-blue-50 border border-blue-200 text-[11px] font-medium text-blue-900">
            <MapPin className="w-3.5 h-3.5 text-blue-700 shrink-0" />
            <span>
              Active Jurisdiction: <strong>{activeLocationLabel}</strong>
            </span>
          </div>
        </div>

        {!hasPermission && (
          <div className="bg-amber-50 border border-amber-200 rounded-md p-3.5 text-xs text-amber-950 space-y-2">
            <div className="flex items-center gap-1.5 font-semibold">
              <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0" />
              <span>RBAC Guard Active: Operator Role Required</span>
            </div>
            <p className="text-amber-900 leading-relaxed">
              Issuing a Permanent Citizen Number via e-Sevai requires <strong>e-Sevai Operator</strong>,{' '}
              <strong>GP Secretary</strong>, or <strong>BDO Official</strong> privileges (current role:{' '}
              <span className="font-mono-tabular font-semibold">{activeRole}</span>).
            </p>
            <button
              type="button"
              onClick={() => onSwitchRole('ESEVAI_OPERATOR')}
              className="px-3 py-1.5 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-md"
            >
              Switch Role to e-Sevai Operator
            </button>
          </div>
        )}

        <form onSubmit={handleRegister} className="space-y-3 text-xs">
          {/* Optional Landline Call Pre-Registration OTP Auto-Fill Box */}
          <div className="bg-[#F7F8FA] border border-slate-200 rounded-md p-3 space-y-2">
            <label
              htmlFor="kyc-landline-otp"
              className="flex items-center gap-1.5 font-semibold text-slate-800"
            >
              <PhoneCall className="w-3.5 h-3.5 text-blue-700 shrink-0" />
              <span>
                Landline Call Pre-Registration OTP (Optional — leave blank for walk-in citizens)
              </span>
            </label>
            <div className="flex items-center gap-2">
              <input
                id="kyc-landline-otp"
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={landlineOtp}
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, '').slice(0, 4);
                  setLandlineOtp(digits);
                  setOtpError(null);
                  if (appliedLandlineOtp && digits !== appliedLandlineOtp) {
                    setAppliedLandlineOtp(null);
                  }
                }}
                placeholder="e.g. 4829"
                className="w-32 h-9 px-3 border border-slate-300 rounded-md bg-white font-mono-tabular text-sm font-semibold tracking-widest text-slate-900"
              />
              <button
                type="button"
                disabled={fetchingOtp || landlineOtp.length !== 4}
                onClick={() => void handleFetchLandlineOtp()}
                className="h-9 px-3 text-xs font-semibold bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white rounded-md whitespace-nowrap transition-colors"
              >
                {fetchingOtp ? 'Fetching...' : 'Fetch Call Details'}
              </button>
            </div>

            {appliedLandlineOtp && (
              <div className="bg-emerald-50 border border-emerald-300 text-emerald-950 rounded px-2.5 py-2 text-[11px] flex items-start gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                <span>
                  Pre-filled from Panchayat Landline Call (OTP:{' '}
                  <strong className="font-mono-tabular">{appliedLandlineOtp}</strong>). Review or
                  edit any detail below before verifying ID and issuing PCN.
                </span>
              </div>
            )}

            {otpError && (
              <div className="bg-red-50 border border-red-200 text-red-800 rounded px-2.5 py-1.5 text-[11px]">
                {otpError}
              </div>
            )}
          </div>

          <div>
            <label htmlFor="kyc-fullname" className="block font-medium text-slate-700 mb-1">
              Citizen Full Name
            </label>
            <input
              id="kyc-fullname"
              type="text"
              required
              minLength={2}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g., Kaveri Ammal"
              className="w-full h-9 px-3 border border-slate-300 rounded-md bg-white text-slate-900"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="kyc-age" className="block font-medium text-slate-700 mb-1">
                Age
              </label>
              <input
                id="kyc-age"
                type="number"
                min={18}
                max={110}
                value={age}
                onChange={(e) => setAge(e.target.value)}
                className="w-full h-9 px-3 border border-slate-300 rounded-md bg-white font-mono-tabular text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="kyc-ward" className="block font-medium text-slate-700 mb-1">
                Ward Number (1–99)
              </label>
              <input
                id="kyc-ward"
                type="number"
                min={1}
                max={99}
                value={wardNumber}
                onChange={(e) => setWardNumber(e.target.value)}
                className="w-full h-9 px-3 border border-slate-300 rounded-md bg-white font-mono-tabular text-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="kyc-idtype" className="block font-medium text-slate-700 mb-1">
                Offline ID Inspected
              </label>
              <select
                id="kyc-idtype"
                value={offlineDocType}
                onChange={(e) => {
                  const next = e.target.value as
                    | 'SMART_FAMILY_CARD'
                    | 'VOTER_ID'
                    | 'MASKED_AADHAAR_OFFLINE_KYC';
                  setOfflineDocType(next);
                  if (next !== 'MASKED_AADHAAR_OFFLINE_KYC') {
                    setMaskedAadhaarLast4('');
                  }
                }}
                className="w-full h-9 px-2.5 border border-slate-300 rounded-md bg-white text-slate-900"
              >
                <option value="SMART_FAMILY_CARD">TN Smart Family Card (Ration)</option>
                <option value="VOTER_ID">Electoral Voter ID (EPIC)</option>
                <option value="MASKED_AADHAAR_OFFLINE_KYC">
                  Masked Aadhaar / Offline QR e-KYC (Voluntary · Zero Raw Storage)
                </option>
              </select>
            </div>
            <div>
              <label htmlFor="kyc-channel" className="block font-medium text-slate-700 mb-1">
                Enrollment Channel
              </label>
              <select
                id="kyc-channel"
                value={authChannel}
                onChange={(e) =>
                  setAuthChannel(e.target.value as 'ESEVAI_OFFLINE_KYC' | 'LANDLINE_PCN')
                }
                className="w-full h-9 px-2.5 border border-slate-300 rounded-md bg-white text-slate-900"
              >
                <option value="ESEVAI_OFFLINE_KYC">e-Sevai Offline KYC</option>
                <option value="LANDLINE_PCN">Panchayat Landline PCN</option>
              </select>
            </div>
          </div>

          {isMaskedAadhaarSelected && (
            <div className="bg-emerald-50 border border-emerald-300 rounded-md p-3 space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <label
                  htmlFor="kyc-masked-aadhaar-last4"
                  className="font-semibold text-emerald-950"
                >
                  Voluntary Masked Aadhaar (Last 4 Digits Only)
                </label>
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold bg-emerald-100 text-emerald-900 border border-emerald-300 px-2 py-0.5 rounded">
                  <ShieldCheck className="w-3 h-3 shrink-0" />
                  UIDAI Offline Masked e-KYC · Zero 12-Digit Aadhaar Stored (DPDP Act 2023)
                </span>
              </div>

              <div className="flex items-center gap-2">
                <span className="h-9 px-3 inline-flex items-center rounded-md bg-slate-100 border border-slate-300 font-mono-tabular text-xs font-semibold text-slate-600 select-none">
                  XXXX-XXXX-
                </span>
                <input
                  id="kyc-masked-aadhaar-last4"
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  pattern="\d{4}"
                  required
                  value={maskedAadhaarLast4}
                  onChange={(e) =>
                    setMaskedAadhaarLast4(e.target.value.replace(/\D/g, '').slice(0, 4))
                  }
                  placeholder="4821"
                  aria-label="Last 4 digits of Masked Aadhaar"
                  className="w-28 h-9 px-3 border border-emerald-400 rounded-md bg-white font-mono-tabular text-sm font-bold tracking-widest text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <span className="text-[11px] text-emerald-900">
                  First 8 digits physically masked; full 12-digit input blocked.
                </span>
              </div>
            </div>
          )}

          <div className="bg-[#F7F8FA] border border-slate-200 rounded-md p-2.5 text-[11px] text-slate-600 flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            <span>
              <strong>DPDP Act 2023 Privacy Guarantee:</strong> Physical ID is visually verified only.
              Zero raw 12-digit Aadhaar numbers are collected or saved. A unique random 4-digit Voice PIN is
              generated and stored strictly as a salted <code className="font-mono-tabular">scrypt</code>{' '}
              hash.
            </span>
          </div>

          {errorMsg && (
            <div className="bg-red-50 border border-red-200 text-red-800 rounded-md p-2.5 text-xs">
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || !fullName.trim() || !isMaskedAadhaarValid}
            className="w-full py-2.5 px-4 text-xs font-semibold bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white rounded-md transition-colors"
          >
            {submitting ? 'Generating Unique PCN & scrypt PIN...' : 'Issue Permanent Citizen Number (PCN)'}
          </button>
        </form>

        {/* One-Time Issued PCN & PIN Slip + Direct PDF Download */}
        {issuedResult && (
          <div className="bg-emerald-50 border border-emerald-300 rounded-md p-4 space-y-2.5 text-xs">
            <div className="flex items-center justify-between font-semibold text-emerald-950">
              <span>New PCN Issued Successfully</span>
              <span className="font-mono-tabular text-emerald-800">{issuedResult.citizen.pcn}</span>
            </div>
            <div className="grid grid-cols-2 gap-2 font-mono-tabular text-[11px] bg-white border border-emerald-200 rounded p-2.5">
              <div>
                <div className="text-slate-500">Citizen</div>
                <div className="font-semibold text-slate-900 font-sans">
                  {issuedResult.citizen.full_name} (W{issuedResult.citizen.ward_number})
                </div>
              </div>
              <div>
                <div className="text-slate-500">One-Time Unique PIN</div>
                <div className="font-bold text-blue-700 text-sm">{issuedResult.issuedPin}</div>
              </div>
            </div>
            <p className="text-[11px] text-emerald-900">
              This unique PIN is shown once for printing and is stored on the server strictly as a
              salted scrypt hash.
            </p>
            <button
              type="button"
              onClick={() => downloadPcnCardPdf(issuedResult.citizen, issuedResult.issuedPin)}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-md"
            >
              <Download className="w-3.5 h-3.5" />
              Download PCN Identity Card (.pdf)
            </button>
          </div>
        )}
      </div>

      {/* RIGHT: Registered Zero-Aadhaar Citizen PCN Registry */}
      <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-5 space-y-3">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              {resolvedLocation ? resolvedLocation.nearest_gp.gp_name : 'Gram Panchayat'} Zero-Aadhaar PCN Registry
            </h3>
            <p className="text-xs text-slate-500">
              No plaintext PINs or raw hashes exposed in public API responses
            </p>
          </div>
          <span className="text-xs font-mono-tabular font-semibold text-slate-600">
            {citizens.length} Citizens
          </span>
        </div>

        {reissueError && (
          <div className="bg-red-50 border border-red-200 text-red-800 rounded-md p-2.5 text-xs">
            {reissueError}
          </div>
        )}

        {reissuedResult && (
          <div className="bg-emerald-50 border border-emerald-300 rounded-md p-3.5 flex flex-wrap items-center justify-between gap-2.5 text-xs">
            <div className="space-y-0.5">
              <div className="font-semibold text-emerald-950">
                Account Unlocked &amp; Fresh 4-Digit Voice PIN Issued
              </div>
              <div className="text-[11px] text-emerald-900 font-mono-tabular">
                {reissuedResult.citizen.full_name} · <strong>{reissuedResult.citizen.pcn}</strong> ·
                New PIN: <strong className="text-blue-700">{reissuedResult.issuedPin}</strong> (saved
                as salted scrypt hash)
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                downloadPcnCardPdf(reissuedResult.citizen, reissuedResult.issuedPin)
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-md whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Download Updated PCN &amp; PIN Card (.pdf)
            </button>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#F7F8FA] border-b border-slate-200 text-slate-600">
                <th className="py-2 px-3 font-semibold">PCN</th>
                <th className="py-2 px-3 font-semibold">Citizen</th>
                <th className="py-2 px-3 font-semibold">Channel</th>
                <th className="py-2 px-3 font-semibold">PIN / Lock</th>
                <th className="py-2 px-3 font-semibold text-right">Actions &amp; PCN Card</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {citizens.map((c) => {
                const sessionPin = sessionPins[c.pcn];
                return (
                  <tr key={c.pcn} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 font-mono-tabular font-semibold text-blue-700 whitespace-nowrap">
                      {c.pcn}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-medium text-slate-900">{c.full_name}</div>
                      <div className="text-[11px] text-slate-500">
                        Age {c.age} · Ward {c.ward_number} · {c.masked_phone}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">{c.auth_channel}</td>
                    <td className="py-2.5 px-3 font-mono-tabular whitespace-nowrap">
                      <span className="text-slate-700">{c.pin_masked}</span>
                      {c.locked && (
                        <span className="ml-1.5 text-[10px] font-sans font-semibold text-red-700 bg-red-50 border border-red-200 px-1.5 py-0.5 rounded">
                          LOCKED
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {hasPermission && (
                          <button
                            type="button"
                            disabled={reissuingPcn === c.pcn}
                            onClick={() => void handleUnlockReissuePin(c.pcn)}
                            className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded border transition-colors disabled:opacity-50 ${
                              c.locked
                                ? 'bg-amber-600 hover:bg-amber-700 text-white border-amber-700'
                                : 'bg-white hover:border-blue-600 text-slate-700 border-slate-300'
                            }`}
                          >
                            <KeyRound className="w-3 h-3" />
                            {reissuingPcn === c.pcn
                              ? 'Reissuing...'
                              : c.locked
                                ? 'Unlock / Reissue PIN'
                                : 'Reissue PIN'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => downloadPcnCardPdf(c, sessionPin)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-white border border-slate-300 hover:border-blue-600 text-slate-800 rounded"
                          title={
                            sessionPin
                              ? 'Download PCN & PIN Card (.pdf) with active-session PIN'
                              : 'Download PCN Identity Card (.pdf)'
                          }
                        >
                          <Download className="w-3 h-3" />
                          .pdf
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>

    {/* v3.0C Doorstep Welfare Eligibility Slip Queue */}
    <ESevaiWelfareSlipQueue />
    </div>
  );
}
