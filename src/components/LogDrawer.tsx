import React, { useRef, useEffect, useState } from 'react';
import { Terminal, Copy, Trash2, Check, Search, ArrowDown } from 'lucide-react';

interface LogDrawerProps {
  logs: string[];
  onClearLogs: () => void;
  isOpen?: boolean;
  onClose?: () => void;
  embedded?: boolean;
}

export const LogDrawer: React.FC<LogDrawerProps> = ({
  logs,
  onClearLogs,
  isOpen = true,
  onClose,
  embedded = false,
}) => {
  const [copied, setCopied] = useState(false);
  const [filter, setFilter] = useState('');
  const [autoScroll, setAutoScroll] = useState(true);
  const logEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if ((isOpen || embedded) && autoScroll) {
      logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs, isOpen, embedded, autoScroll]);

  const handleCopy = () => {
    navigator.clipboard.writeText(logs.join('\n'));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (!isOpen && !embedded) return null;

  const filteredLogs = filter.trim()
    ? logs.filter((l) => l.toLowerCase().includes(filter.toLowerCase()))
    : logs;

  const content = (
    <div className="flex-1 flex flex-col h-full space-y-4">
      {/* Header if embedded */}
      {embedded ? (
        <div className="pb-4 border-b border-white/5 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 rounded-xl bg-amber-950/40 border border-amber-500/30 text-amber-400 shadow-[0_0_15px_rgba(245,158,11,0.2)]">
              <Terminal className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold font-mono tracking-wider text-slate-100">
                CORE TELEMETRY & RUNTIME LOGS [{logs.length}]
              </h1>
              <p className="text-xs text-slate-400">
                Live stdout/stderr stream from sing-box.exe and Tauri Rust bridge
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
              SING-BOX LOGS
            </h2>
          </div>
          <div className="flex items-center space-x-2">
            <button
              onClick={handleCopy}
              className="p-1.5 rounded-lg bg-emerald-950/60 border border-emerald-500/30 text-emerald-300 hover:text-white transition-colors"
              title="Copy Logs"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
            <button
              onClick={onClearLogs}
              className="p-1.5 rounded-lg bg-rose-950/40 border border-rose-500/30 text-rose-300 hover:text-white transition-colors"
              title="Clear Logs"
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

      {/* Filter Input */}
      {embedded && (
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-3 text-slate-500" />
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter logs by keyword (e.g. error, handshake, vless, detour)..."
            className="w-full pl-9 pr-4 py-2 rounded-xl bg-black/40 border border-white/10 text-xs font-mono text-slate-200 placeholder-slate-500 focus:outline-none focus:border-amber-400"
          />
        </div>
      )}

      {/* Terminal Output */}
      <div className="flex-1 overflow-y-auto p-4 font-mono text-[11px] leading-relaxed space-y-1 bg-black/70 border border-white/5 rounded-2xl shadow-inner backdrop-blur-xl">
        {filteredLogs.length === 0 ? (
          <div className="text-slate-600 italic p-6 text-center">
            No runtime events or matching logs captured.
          </div>
        ) : (
          filteredLogs.map((log, index) => {
            const isErr =
              log.includes('ERR') ||
              log.includes('error') ||
              log.includes('FATAL') ||
              log.includes('ERROR') ||
              log.includes('CRITICAL');
            const isWarn = log.includes('warn') || log.includes('WARN');
            const isVerified = log.includes('VERIFIED') || log.includes('success');
            return (
              <div
                key={index}
                className={`break-all py-0.5 ${
                  isErr
                    ? 'text-rose-400 font-bold bg-rose-950/20 px-2 rounded'
                    : isWarn
                    ? 'text-amber-300 bg-amber-950/20 px-2 rounded'
                    : isVerified
                    ? 'text-emerald-400 font-semibold'
                    : 'text-slate-300'
                }`}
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
    <div className="fixed inset-y-11 right-0 w-80 sm:w-[450px] bg-[#07090E]/98 border-l border-emerald-500/20 backdrop-blur-2xl z-40 flex flex-col shadow-[-10px_0_30px_rgba(0,0,0,0.8)] transition-all">
      {content}
    </div>
  );
};
