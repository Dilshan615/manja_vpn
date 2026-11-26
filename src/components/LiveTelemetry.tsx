import React from 'react';
import { ArrowUpRight, ArrowDownRight, Activity } from 'lucide-react';
import { TrafficDataPoint } from '../types/vpn';

interface LiveTelemetryProps {
  uploadSpeed: number; // KB/s
  downloadSpeed: number; // KB/s
  history: TrafficDataPoint[];
}

export const LiveTelemetry: React.FC<LiveTelemetryProps> = ({
  uploadSpeed = 0,
  downloadSpeed = 0,
  history = [],
}) => {
  const safeHistory = Array.isArray(history) ? history : [];
  const formatSpeed = (kbps: number) => {
    const val = typeof kbps === 'number' && !isNaN(kbps) && kbps > 0 ? kbps : 0;
    if (val >= 1024) {
      return `${(val / 1024).toFixed(1)} MB/s`;
    }
    return `${Math.round(val)} KB/s`;
  };

  // Sparkline coordinates generation
  const maxRate = Math.max(10, ...safeHistory.map((h) => Math.max(h?.upload || 0, h?.download || 0)));
  const width = 280;
  const height = 48;

  const pointsDown = safeHistory.map((point, index) => {
    const x = (index / Math.max(1, safeHistory.length - 1)) * width;
    const y = height - ((point?.download || 0) / maxRate) * (height - 6) - 3;
    return `${x},${y}`;
  }).join(' ');

  const pointsUp = safeHistory.map((point, index) => {
    const x = (index / Math.max(1, safeHistory.length - 1)) * width;
    const y = height - ((point?.upload || 0) / maxRate) * (height - 6) - 3;
    return `${x},${y}`;
  }).join(' ');

  return (
    <div className="grid grid-cols-2 gap-2.5 w-full">
      {/* Download Gauge */}
      <div className="glass-panel p-2.5 sm:p-3 rounded-xl border border-cyan-500/15 flex flex-col justify-between">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <div className="p-1.5 rounded-lg bg-cyan-950/60 border border-cyan-500/30 text-cyan-400">
              <ArrowDownRight className="w-3.5 h-3.5" />
            </div>
            <div>
              <div className="text-[10px] font-mono tracking-wider text-slate-400 uppercase">DOWNLOAD SPEED</div>
              <div className="text-sm sm:text-base font-mono font-bold text-cyan-300 drop-shadow-[0_0_8px_rgba(0,240,255,0.4)]">
                {formatSpeed(downloadSpeed)}
              </div>
            </div>
          </div>
          <Activity className="w-3.5 h-3.5 text-cyan-500/40 animate-pulse" />
        </div>
      </div>

      {/* Upload Gauge */}
      <div className="glass-panel p-2.5 sm:p-3 rounded-xl border border-purple-500/15 flex flex-col justify-between">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <div className="p-1.5 rounded-lg bg-purple-950/60 border border-purple-500/30 text-purple-400">
              <ArrowUpRight className="w-3.5 h-3.5" />
            </div>
            <div>
              <div className="text-[10px] font-mono tracking-wider text-slate-400 uppercase">UPLOAD SPEED</div>
              <div className="text-sm sm:text-base font-mono font-bold text-purple-300 drop-shadow-[0_0_8px_rgba(139,92,246,0.4)]">
                {formatSpeed(uploadSpeed)}
              </div>
            </div>
          </div>
          <Activity className="w-3.5 h-3.5 text-purple-500/40 animate-pulse" />
        </div>
      </div>

      {/* Compact Real-Time Sparkline */}
      <div className="col-span-2 glass-panel p-2.5 rounded-xl border border-white/5 relative overflow-hidden flex flex-col justify-center">
        <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 mb-1 px-1">
          <span>LIVE INTERNET SPEED</span>
          <div className="flex items-center space-x-3">
            <span className="flex items-center space-x-1">
              <span className="w-2 h-0.5 bg-cyan-400 inline-block rounded" />
              <span>Download</span>
            </span>
            <span className="flex items-center space-x-1">
              <span className="w-2 h-0.5 bg-purple-400 inline-block rounded" />
              <span>Upload</span>
            </span>
          </div>
        </div>

        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-9 overflow-visible">
          <defs>
            <linearGradient id="cyanGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#00F0FF" stopOpacity="0.3" />
              <stop offset="100%" stopColor="#00F0FF" stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Grid lines */}
          <line x1="0" y1={height / 2} x2={width} y2={height / 2} stroke="rgba(255,255,255,0.05)" strokeDasharray="2,2" />

          {/* Download path */}
          {pointsDown && (
            <polyline
              fill="none"
              stroke="#00F0FF"
              strokeWidth="1.8"
              points={pointsDown}
              className="drop-shadow-[0_0_4px_rgba(0,240,255,0.8)]"
            />
          )}

          {/* Upload path */}
          {pointsUp && (
            <polyline
              fill="none"
              stroke="#8B5CF6"
              strokeWidth="1.5"
              points={pointsUp}
              strokeDasharray="3,1"
              className="drop-shadow-[0_0_4px_rgba(139,92,246,0.8)]"
            />
          )}
        </svg>
      </div>
    </div>
  );
};
