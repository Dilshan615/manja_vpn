import React from 'react';
import { DataSessionRecord } from '../types/vpn';
import {
  BarChart3,
  ArrowDownCircle,
  ArrowUpCircle,
  Clock,
  Shield,
  Trash2,
  Download,
  Calendar,
  Layers,
} from 'lucide-react';

interface DataHistoryScreenProps {
  history: DataSessionRecord[];
  onClearHistory: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

function formatDuration(seconds: number): string {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  if (hrs > 0) return `${hrs}h ${mins}m ${secs}s`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

export const DataHistoryScreen: React.FC<DataHistoryScreenProps> = ({
  history,
  onClearHistory,
}) => {
  const totalDownload = history.reduce((acc, curr) => acc + curr.totalDownloadBytes, 0);
  const totalUpload = history.reduce((acc, curr) => acc + curr.totalUploadBytes, 0);
  const totalSeconds = history.reduce((acc, curr) => acc + curr.durationSecs, 0);

  const handleExportJson = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(history, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `manja_vpn_history_${Date.now()}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden p-6 space-y-6 max-w-5xl mx-auto w-full">
      {/* Header */}
      <div className="flex items-center justify-between pb-4 border-b border-white/5">
        <div className="flex items-center space-x-3">
          <div className="p-2.5 rounded-xl bg-emerald-950/40 border border-emerald-500/30 text-emerald-400 shadow-[0_0_15px_rgba(16,185,129,0.2)]">
            <BarChart3 className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold font-mono tracking-wider text-slate-100">
              DATA HISTORY & USAGE ANALYTICS
            </h1>
            <p className="text-xs text-slate-400">
              Historical bandwidth consumption, duration, and node session logs
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          {history.length > 0 && (
            <>
              <button
                onClick={handleExportJson}
                className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-cyan-950/40 hover:bg-cyan-900/40 border border-cyan-500/30 text-cyan-300 text-xs font-mono transition-all"
                title="Export session data as JSON"
              >
                <Download className="w-3.5 h-3.5" />
                <span>EXPORT</span>
              </button>
              <button
                onClick={() => {
                  if (confirm('Are you sure you want to clear all data usage history?')) {
                    onClearHistory();
                  }
                }}
                className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-rose-950/40 hover:bg-rose-900/40 border border-rose-500/30 text-rose-300 text-xs font-mono transition-all"
                title="Clear all session history"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>CLEAR</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Metric Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Download */}
        <div className="p-4 rounded-2xl bg-black/40 border border-cyan-500/20 backdrop-blur-xl relative overflow-hidden shadow-[0_0_20px_rgba(0,240,255,0.05)]">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-mono tracking-wider text-slate-400 uppercase">
              TOTAL DOWNLOAD
            </span>
            <ArrowDownCircle className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="text-2xl font-black font-mono text-cyan-300">
            {formatBytes(totalDownload)}
          </div>
          <div className="mt-1 text-[10px] text-slate-400">Inbound VPN payload</div>
        </div>

        {/* Total Upload */}
        <div className="p-4 rounded-2xl bg-black/40 border border-purple-500/20 backdrop-blur-xl relative overflow-hidden shadow-[0_0_20px_rgba(139,92,246,0.05)]">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-mono tracking-wider text-slate-400 uppercase">
              TOTAL UPLOAD
            </span>
            <ArrowUpCircle className="w-4 h-4 text-purple-400" />
          </div>
          <div className="text-2xl font-black font-mono text-purple-300">
            {formatBytes(totalUpload)}
          </div>
          <div className="mt-1 text-[10px] text-slate-400">Outbound VPN payload</div>
        </div>

        {/* Total Tunnel Duration */}
        <div className="p-4 rounded-2xl bg-black/40 border border-emerald-500/20 backdrop-blur-xl relative overflow-hidden shadow-[0_0_20px_rgba(16,185,129,0.05)]">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-mono tracking-wider text-slate-400 uppercase">
              TUNNEL UPTIME
            </span>
            <Clock className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-black font-mono text-emerald-300">
            {formatDuration(totalSeconds)}
          </div>
          <div className="mt-1 text-[10px] text-slate-400">Cumulative connected time</div>
        </div>

        {/* Total Sessions */}
        <div className="p-4 rounded-2xl bg-black/40 border border-amber-500/20 backdrop-blur-xl relative overflow-hidden shadow-[0_0_20px_rgba(245,158,11,0.05)]">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-mono tracking-wider text-slate-400 uppercase">
              RECORDED SESSIONS
            </span>
            <Layers className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-black font-mono text-amber-300">
            {history.length}
          </div>
          <div className="mt-1 text-[10px] text-slate-400">Total connection events</div>
        </div>
      </div>

      {/* Session History List */}
      <div className="flex-1 flex flex-col min-h-0 bg-black/30 border border-white/5 rounded-2xl overflow-hidden backdrop-blur-xl">
        <div className="px-4 py-3 border-b border-white/5 flex items-center justify-between">
          <h2 className="text-xs font-mono font-bold tracking-wider text-slate-300 uppercase flex items-center space-x-2">
            <Calendar className="w-3.5 h-3.5 text-slate-400" />
            <span>SESSION LOGS [{history.length}]</span>
          </h2>
          <span className="text-[10px] font-mono text-slate-400">PERSISTED IN STORAGE</span>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {history.length === 0 ? (
            <div className="h-48 flex flex-col items-center justify-center text-center p-6 text-slate-500 space-y-2">
              <Shield className="w-10 h-10 stroke-1 text-slate-600" />
              <p className="text-xs font-mono text-slate-400">No session history recorded yet.</p>
              <p className="text-[11px] text-slate-400">
                Connect and disconnect a VPN server node to start tracking session bandwidth.
              </p>
            </div>
          ) : (
            history.map((item) => (
              <div
                key={item.id}
                className="p-3.5 rounded-xl bg-black/40 border border-white/5 hover:border-cyan-500/30 transition-all flex items-center justify-between"
              >
                <div className="flex items-center space-x-3">
                  <div className="w-2.5 h-2.5 rounded-full bg-cyan-400" />
                  <div>
                    <div className="flex items-center space-x-2 mb-0.5">
                      <span className="text-xs font-bold text-slate-200">{item.serverName}</span>
                      <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded bg-cyan-950/60 text-cyan-300 border border-cyan-500/30">
                        {item.protocol}
                      </span>
                      <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded bg-purple-950/60 text-purple-300 border border-purple-500/30">
                        {item.mode}
                      </span>
                    </div>
                    <div className="text-[10px] font-mono text-slate-400">
                      {new Date(item.startTime).toLocaleString()}
                    </div>
                  </div>
                </div>

                <div className="flex items-center space-x-6 text-right font-mono">
                  <div>
                    <div className="text-xs font-bold text-cyan-300">
                      ↓ {formatBytes(item.totalDownloadBytes)}
                    </div>
                    <div className="text-[10px] text-purple-300">
                      ↑ {formatBytes(item.totalUploadBytes)}
                    </div>
                  </div>

                  <div className="w-20 text-right">
                    <span className="text-xs font-bold text-emerald-300">
                      {formatDuration(item.durationSecs)}
                    </span>
                    <div className="text-[9px] text-slate-400">DURATION</div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
