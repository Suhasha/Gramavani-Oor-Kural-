import { useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Radio,
  RefreshCw,
  ArrowRight,
} from 'lucide-react';
import type { Ticket } from '../../types/gramavani';

interface LiveWebhookBridgeProps {
  pstnTickets: Ticket[];
  onRefresh: () => Promise<void>;
  onInspectTicket: (ticketId: string) => void;
}

export function LiveWebhookBridge({
  pstnTickets,
  onRefresh,
  onInspectTicket,
}: LiveWebhookBridgeProps) {
  const [open, setOpen] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'http://localhost:3000';

  const twilioUrl = `${origin}/api/telephony/webhook/twilio`;
  const exotelUrl = `${origin}/api/telephony/webhook/exotel`;

  const twilioCurl = `curl -X POST "${twilioUrl}" -H "Content-Type: application/x-www-form-urlencoded" --data-urlencode "CallSid=CA_DEMO_901" --data-urlencode "From=+919443201812" --data-urlencode "SpeechResult=Ward 3 Mariamman Koil Street tail-end tap has no drinking water for 3 days"`;
  const exotelCurl = `curl -X POST "${exotelUrl}" -H "Content-Type: application/json" -d '{"CallSid":"EX_DEMO_902","From":"+919840102244","transcript":"Ward 5 link road has knee-deep monsoon waterlogging"}'`;

  const handleCopy = (key: string, text: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1500);
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="gv-glass-card rounded-xl overflow-hidden">
      <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="inline-flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100 hover:text-blue-700 dark:hover:text-sky-400 transition-colors cursor-pointer"
        >
          <Radio className="w-4 h-4 text-blue-700 dark:text-sky-400 shrink-0" />
          <span>Live PSTN Webhook Bridge (Twilio TwiML &amp; Exotel India Add-On)</span>
          {open ? <ChevronUp className="w-4 h-4 text-slate-500 dark:text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-500 dark:text-slate-400" />}
        </button>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {pstnTickets.length > 0 ? (
            <button
              type="button"
              onClick={() => onInspectTicket(pstnTickets[0].ticket_id)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-600/60 text-emerald-900 dark:text-emerald-200 font-semibold hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition-colors cursor-pointer"
            >
              <span>
                {pstnTickets.length} Live PSTN Webhook Ticket{pstnTickets.length > 1 ? 's' : ''} Received (
                <span className="font-mono-tabular">{pstnTickets[0].ticket_id}</span>)
              </span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Ready for external Twilio / Exotel PSTN calls alongside browser simulator
            </span>
          )}

          <button
            type="button"
            disabled={refreshing}
            onClick={handleRefresh}
            className="gv-glass-panel inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md text-slate-700 dark:text-slate-200 hover:border-blue-400 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3 h-3 ${refreshing ? 'animate-spin' : ''}`} />
            Sync Webhooks
          </button>
        </div>
      </div>

      {open && (
        <div className="border-t border-slate-200/80 dark:border-slate-700/70 bg-slate-50/60 dark:bg-slate-900/40 p-4 space-y-3.5 text-xs">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            {/* Twilio Voice TwiML */}
            <div className="gv-glass-card rounded-lg p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-900">Twilio Voice Webhook (TwiML XML)</span>
                <span className="font-mono-tabular text-[10px] font-semibold text-blue-700">
                  POST · form-urlencoded
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 bg-[#F7F8FA] border border-slate-200 rounded px-2.5 py-1.5 font-mono-tabular text-[11px] text-slate-800">
                <span className="truncate">{twilioUrl}</span>
                <button
                  type="button"
                  onClick={() => handleCopy('twilio-url', twilioUrl)}
                  className="inline-flex items-center gap-1 text-blue-700 hover:underline shrink-0 font-sans font-semibold"
                >
                  {copiedKey === 'twilio-url' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  URL
                </button>
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>Live cURL Test (Creates REAL_PSTN_WEBHOOK ticket &amp; returns TwiML):</span>
                  <button
                    type="button"
                    onClick={() => handleCopy('twilio-curl', twilioCurl)}
                    className="inline-flex items-center gap-1 text-slate-700 hover:text-blue-700 font-semibold"
                  >
                    {copiedKey === 'twilio-curl' ? <Check className="w-3 h-3 text-emerald-700" /> : <Copy className="w-3 h-3" />}
                    Copy cURL
                  </button>
                </div>
                <pre className="p-2 rounded bg-slate-900 text-slate-100 text-[10px] font-mono-tabular overflow-x-auto whitespace-pre-wrap break-all">
                  {twilioCurl}
                </pre>
              </div>
            </div>

            {/* Exotel India Passthru / Voice Applet */}
            <div className="bg-white border border-slate-200 rounded-md p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-900">Exotel India Passthru / Voice Webhook</span>
                <span className="font-mono-tabular text-[10px] font-semibold text-emerald-700">
                  POST · JSON / form
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 bg-[#F7F8FA] border border-slate-200 rounded px-2.5 py-1.5 font-mono-tabular text-[11px] text-slate-800">
                <span className="truncate">{exotelUrl}</span>
                <button
                  type="button"
                  onClick={() => handleCopy('exotel-url', exotelUrl)}
                  className="inline-flex items-center gap-1 text-blue-700 hover:underline shrink-0 font-sans font-semibold"
                >
                  {copiedKey === 'exotel-url' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  URL
                </button>
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>Live cURL Test (Returns Exotel JSON acknowledgment):</span>
                  <button
                    type="button"
                    onClick={() => handleCopy('exotel-curl', exotelCurl)}
                    className="inline-flex items-center gap-1 text-slate-700 hover:text-blue-700 font-semibold"
                  >
                    {copiedKey === 'exotel-curl' ? <Check className="w-3 h-3 text-emerald-700" /> : <Copy className="w-3 h-3" />}
                    Copy cURL
                  </button>
                </div>
                <pre className="p-2 rounded bg-slate-900 text-slate-100 text-[10px] font-mono-tabular overflow-x-auto whitespace-pre-wrap break-all">
                  {exotelCurl}
                </pre>
              </div>
            </div>
          </div>

          {pstnTickets.length > 0 && (
            <div className="bg-white border border-emerald-200 rounded-md p-3 space-y-1.5">
              <div className="font-semibold text-emerald-900">
                Incoming REAL_PSTN_WEBHOOK Tickets in SQLite ({pstnTickets.length})
              </div>
              <div className="divide-y divide-slate-100">
                {pstnTickets.slice(0, 4).map((t) => (
                  <div key={t.ticket_id} className="py-1.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs">
                      <span className="font-mono-tabular font-semibold text-blue-700">{t.ticket_id}</span>
                      {' · '}
                      <span className="font-mono-tabular">{t.pai_indicator_code}</span>
                      {' · '}
                      <span className="text-slate-700">{t.transcript_english}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onInspectTicket(t.ticket_id)}
                      className="text-[11px] font-semibold text-blue-700 hover:underline whitespace-nowrap"
                    >
                      Inspect in Triangulation →
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
