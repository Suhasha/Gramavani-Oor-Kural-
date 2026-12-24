import { useState } from 'react';
import { Check, Copy, MessageSquare, Trash2 } from 'lucide-react';
import type { SmsMessage } from '../../types/gramavani';

interface LiveSmsInboxProps {
  messages: SmsMessage[];
  onApplyOtp?: (otp: string) => void;
  onClearMessages?: () => void;
}

function extractOtp(body: string): string | null {
  const labeled = body.match(/OTP\s*[:\-]?\s*(\d{4})\b/i);
  if (labeled) return labeled[1];
  const fallback = body.match(/\b(\d{4})\b/);
  return fallback ? fallback[1] : null;
}

function typeLabel(type: SmsMessage['type']): { text: string; color: string } {
  switch (type) {
    case 'OTP':
      return { text: 'OTP Security', color: 'text-amber-800' };
    case 'REGISTRATION':
      return { text: 'PCN & PIN Issued', color: 'text-emerald-800' };
    case 'TICKET_CONFIRMATION':
      return { text: 'Ticket Receipt', color: 'text-blue-700' };
    case 'VERIFICATION':
      return { text: 'Closure Check', color: 'text-amber-700' };
    case 'BROADCAST':
      return { text: 'TRAI Broadcast', color: 'text-slate-700' };
    default:
      return { text: 'Civic SMS', color: 'text-slate-700' };
  }
}

export function LiveSmsInbox({ messages, onApplyOtp, onClearMessages }: LiveSmsInboxProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = (smsId: string, text: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    setCopiedId(smsId);
    window.setTimeout(() => setCopiedId((prev) => (prev === smsId ? null : prev)), 1500);
  };

  return (
    <div className="gv-glass-card rounded-xl p-4 flex flex-col justify-between h-full">
      <div className="space-y-3 flex-1 flex flex-col">
        <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-200/80 dark:border-slate-700/70">
          <div className="flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-blue-700 dark:text-sky-400 shrink-0" />
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Live Citizen SMS Inbox</h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Sender CLI: 1600-GRAMAVANI (TRAI 2026)</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono-tabular font-semibold text-slate-700 dark:text-slate-200">
              {messages.length}
            </span>
            {messages.length > 0 && onClearMessages && (
              <button
                type="button"
                onClick={onClearMessages}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded cursor-pointer"
                title="Clear inbox preview"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Companion Feature-Phone SMS Feed */}
        <div className="flex-1 overflow-y-auto space-y-2.5 max-h-[455px] pr-0.5">
          {messages.length === 0 ? (
            <div className="gv-glass-panel h-full min-h-[260px] flex flex-col items-center justify-center text-center p-4 border-dashed rounded-lg space-y-1.5">
              <MessageSquare className="w-5 h-5 text-slate-400 dark:text-slate-500" />
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">No SMS received yet</div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed max-w-[220px]">
                Dial 1800-425-6000 to receive live OTP codes, newly issued unique PCN + PIN receipts,
                grievance confirmations, or TRAI Panchayat broadcasts here immediately.
              </p>
            </div>
          ) : (
            messages.map((sms, idx) => {
              const badge = typeLabel(sms.type);
              const otpCode = sms.type === 'OTP' ? extractOtp(sms.body) : null;
              const isNewest = idx === 0;
              return (
                <div
                  key={sms.sms_id}
                  className={`rounded-lg border p-3 text-xs space-y-1.5 transition-all ${
                    isNewest
                      ? 'bg-blue-50/75 dark:bg-sky-950/45 border-blue-300 dark:border-sky-500/50 shadow-xs'
                      : 'gv-glass-panel'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
                      {isNewest && (
                        <span className="relative flex h-2 w-2" aria-hidden="true">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-sky-500 opacity-75" />
                          <span className="relative inline-flex rounded-full h-2 w-2 bg-sky-500" />
                        </span>
                      )}
                      {sms.sender}
                    </span>
                    <span className={`font-semibold ${badge.color}`}>
                      {isNewest ? 'New · ' : ''}
                      {badge.text}
                    </span>
                  </div>

                  <p className="text-xs text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-wrap break-words">
                    {sms.body}
                  </p>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[10px] text-slate-500 dark:text-slate-400 font-mono-tabular">
                    <span>
                      To: {sms.to} ·{' '}
                      {new Date(sms.timestamp).toLocaleTimeString('en-IN', {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {otpCode && onApplyOtp && (
                        <button
                          type="button"
                          onClick={() => onApplyOtp(otpCode)}
                          className="px-2 py-0.5 rounded bg-blue-700 hover:bg-blue-800 text-white font-sans font-semibold text-[11px] cursor-pointer"
                        >
                          Use OTP {otpCode}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleCopy(sms.sms_id, sms.body)}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/90 dark:bg-slate-800/90 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:border-slate-400 cursor-pointer"
                      >
                        {copiedId === sms.sms_id ? (
                          <Check className="w-3 h-3 text-emerald-700 dark:text-emerald-400" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        Copy
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      <div className="mt-3 pt-2.5 border-t border-slate-200/80 dark:border-slate-700/70 text-[11px] text-slate-500 dark:text-slate-400">
        Feature phones receive plain GSM SMS without smartphones or internet data.
      </div>
    </div>
  );
}
