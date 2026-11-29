import React, { useRef, useEffect, useState } from 'react';
import { Terminal, Copy, Trash2, Check, Search, ArrowDown } from 'lucide-react';

interface LogDrawerProps {
  logs?: string[];
  onClearLogs: () => void;
  isOpen?: boolean;
  onClose?: () => void;
  embedded?: boolean;
}

export const LogDrawer: React.FC<LogDrawerProps> = ({
  logs = [],
  onClearLogs,
  isOpen = true,
  onClose,
  embedded = false,
}) => {
  const [copied, setCopied] = useState(false);
  const [filter, setFilter] = useState('');
  const [autoScroll, setAutoScroll] = useState(true);
  const logEndRef = useRef<HTMLDivElement>(null);

  const safeLogs = Array.isArray(logs) ? logs : [];

  const sanitizeAndFilterLog = (rawLog: string): string | null => {
    if (!rawLog || typeof rawLog !== 'string') return null;
    const trimmed = rawLog.trim();
    if (!trimmed) return null;

    // Filter out verbose debug, packet routing, and internal process logs
    if (
      trimmed.includes('Binary path:') ||
      trimmed.includes('Checking wintun') ||
      trimmed.includes('Writing configuration') ||
      trimmed.includes('Config check output') ||
      trimmed.includes('started with PID') ||
      trimmed.includes('start_vpn command') ||
      trimmed.includes('stop_vpn completed') ||
      trimmed.includes('probe succeeded') ||
      trimmed.includes('WinINet proxy settings') ||
      trimmed.includes('127.0.0.1:') ||
      trimmed.includes('Dynamic network initialized') ||
      trimmed.includes('Pre-resolved gateway') ||
      trimmed.includes('IPC Listener Error') ||
      trimmed.includes('external_controller') ||
      trimmed.includes('check_proxy_connectivity')
    ) {
      return null;
    }

    if (trimmed.includes('[sing-box]') && !trimmed.includes('ERROR') && !trimmed.includes('FATAL')) {
      return null;
    }

    // Mask any accidental file paths or IP addresses
    return trimmed
      .replace(/[a-zA-Z]:\\[^"'\s\)]+/g, '[Protected Path]')
      .replace(/\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}(:\d+)?\b/g, '[Protected IP]');
  };

  const sanitizedLogs = safeLogs
    .map(sanitizeAndFilterLog)
    .filter((l): l is string => Boolean(l));

  useEffect(() => {
    if ((isOpen || embedded) && autoScroll) {
      logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [sanitizedLogs, isOpen, embedded, autoScroll]);

  const handleCopy = () => {
    try {
      navigator.clipboard.writeText(sanitizedLogs.join('\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (e) {
      console.error(e);
    }
  };

  if (!isOpen && !embedded) return null;

  const f = (filter || '').trim().toLowerCase();
  const filteredLogs = f
    ? sanitizedLogs.filter((l) => (l || '').toLowerCase().includes(f))
    : sanitizedLogs;

  const content = (
    <div className="flex-1 flex flex-col h-full space-y-4 select-none">
      {/* Header if embedded */}
      {embedded ? (
        <div className="pb-4 border-b border-white/5 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 rounded-xl bg-amber-950/40 border border-amber-500/30 text-amber-400 shadow-[0_0_15px_rgba(245,158,11,0.2)]">
              <Terminal className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold font-mono tracking-wider text-slate-100">
                CONNECTION LOGS [{sanitizedLogs.length}]
              </h1>
              <p className="text-xs text-slate-400">
                Live connection status and system events
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={() => setAutoScroll(!autoScroll)}
              className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-xl border text-xs font-mono transition-all ${
                autoScroll
                  ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300'
                  : 'bg-black/40 border-white/10 text-slate-400'
              }`}
              title="Toggle auto-scroll to bottom"
            >
              <ArrowDown className="w-3.5 h-3.5" />
              <span>AUTO-SCROLL</span>
            </button>
            <button
              onClick={handleCopy}
              className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-emerald-950/40 border border-emerald-500/30 text-emerald-300 hover:text-white transition-all text-xs font-mono"
              title="Copy all logs to clipboard"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'COPIED!' : 'COPY'}</span>
            </button>
            <button
              onClick={onClearLogs}
              className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-rose-950/40 border border-rose-500/30 text-rose-300 hover:text-white transition-all text-xs font-mono"
              title="Clear log buffer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>CLEAR</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="p-4 border-b border-white/5 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Terminal className="w-4 h-4 text-emerald-400" />
            <h2 className="text-sm font-bold font-mono tracking-wider text-slate-100">
              CONNECTION LOGS
            </h2>
          </div>
          <div className="flex items-center space-x-2">
            <button
              onClick={handleCopy}
              className="p-1.5 rounded-lg bg-emerald-950/40 border border-emerald-500/30 text-emerald-300 hover:text-white transition-colors"
              title="Copy logs"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
            <button
              onClick={onClearLogs}
              className="p-1.5 rounded-lg bg-rose-950/40 border border-rose-500/30 text-rose-300 hover:text-white transition-colors"
              title="Clear logs"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
            {onClose && (
              <button onClick={onClose} className="text-xs font-mono text-slate-400 hover:text-white px-2 py-1">
                ESC
              </button>
            )}
          </div>
        </div>
      )}

      {/* Search / Filter input */}
      <div className="relative">
        <Search className="w-4 h-4 absolute left-3 top-3 text-slate-500" />
        <input
          type="text"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Filter logs by keyword (e.g. error, dns, inbound, outbound)..."
          className="w-full pl-9 pr-4 py-2 rounded-xl bg-black/40 border border-white/10 text-xs font-mono text-slate-200 placeholder-slate-500 focus:outline-none focus:border-cyan-400"
        />
      </div>

      {/* Terminal View */}
      <div className="flex-1 bg-black/70 border border-white/5 rounded-2xl p-4 font-mono text-[11px] overflow-y-auto space-y-1.5 shadow-inner">
        {filteredLogs.length === 0 ? (
          <div className="text-slate-500 text-center py-12 flex flex-col items-center justify-center space-y-2">
            <Terminal className="w-8 h-8 text-slate-600 stroke-1" />
            <span>No telemetry logs captured in buffer.</span>
          </div>
        ) : (
          filteredLogs.map((log, index) => {
            const isErr =
              log.includes('ERROR') ||
              log.includes('FATAL') ||
              log.includes('[Core:ERROR]') ||
              log.includes('[CRITICAL');
            const isWarn = log.includes('WARN');
            const isRust = log.includes('[Rust') || log.includes('[Core]');
            const isUI = log.includes('[UI');
            const isVerified = log.includes('[Rust:VERIFIED');

            let textColor = 'text-slate-300';
            if (isVerified) textColor = 'text-emerald-300 font-bold';
            else if (isErr) textColor = 'text-rose-400 font-semibold';
            else if (isWarn) textColor = 'text-amber-400';
            else if (isRust) textColor = 'text-cyan-300';
            else if (isUI) textColor = 'text-purple-300';

            return (
              <div
                key={index}
                className={`leading-relaxed break-all select-text font-mono hover:bg-white/[0.02] px-1 py-0.5 rounded ${textColor}`}
              >
                {log}
              </div>
            );
          })
        )}
        <div ref={logEndRef} />
      </div>
    </div>
  );

  if (embedded) {
    return <div className="flex-1 flex flex-col h-full overflow-hidden p-6 max-w-5xl mx-auto w-full">{content}</div>;
  }

  return (
    <div className="fixed inset-y-11 right-0 w-80 sm:w-96 bg-[#0B0F19] border-l border-amber-500/20 z-40 flex flex-col shadow-[-10px_0_30px_rgba(0,0,0,0.8)] transition-all">
      {content}
    </div>
  );
};
export default LogDrawer;
