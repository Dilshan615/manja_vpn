import React from 'react';
import { Power, ShieldCheck, ShieldAlert, Radio, AlertTriangle } from 'lucide-react';
import { VpnStatus, VpnProfile } from '../types/vpn';
import { validateProfile } from '../utils/configGenerator';

interface HeroConnectionHubProps {
  status: VpnStatus;
  activeProfile: VpnProfile | null;
  onConnectToggle: () => void;
  publicIp?: string;
  isIpMasked?: boolean;
  onToggleIpMask?: () => void;
  onOpenLogs?: () => void;
}

export const HeroConnectionHub: React.FC<HeroConnectionHubProps> = ({
  status,
  activeProfile,
  onConnectToggle,
  onOpenLogs,
}) => {
  const safeState = status?.state || 'Disconnected';
  const isConnected = safeState === 'Connected';
  const isConnecting = safeState === 'Connecting';
  const isError = safeState === 'Error';

  const profileValidation = validateProfile(activeProfile);
  const hasValidProfile = profileValidation.valid;

  // Format uptime HH:MM:SS
  const formatUptime = (secs?: number) => {
    const safeSecs = typeof secs === 'number' && !isNaN(secs) && secs > 0 ? Math.floor(secs) : 0;
    const h = Math.floor(safeSecs / 3600);
    const m = Math.floor((safeSecs % 3600) / 60);
    const s = safeSecs % 60;
    return [h, m, s].map((v) => (v < 10 ? '0' + v : v)).join(':');
  };

  const statusHeadline = isConnected
    ? 'Protected & Connected'
    : isConnecting
    ? 'Connecting...'
    : isError
    ? 'Connection Error'
    : hasValidProfile
    ? 'Ready to Connect'
    : 'No Server Selected';

  return (
    <div className="relative flex flex-col items-center justify-center p-4 sm:p-5 rounded-2xl glass-panel border border-cyan-500/20 overflow-hidden shadow-2xl">
      {/* Background cyber grid & aura */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-cyan-950/20 via-transparent to-transparent pointer-events-none" />
      <div
        className={`absolute -top-24 -left-24 w-56 h-56 rounded-full pointer-events-none transition-all duration-700 ${
          isConnected ? 'bg-cyan-500/10' : isConnecting ? 'bg-amber-500/10' : isError ? 'bg-rose-500/10' : 'bg-purple-900/10'
        }`}
      />
      <div
        className={`absolute -bottom-24 -right-24 w-56 h-56 rounded-full pointer-events-none transition-all duration-700 ${
          isConnected ? 'bg-emerald-500/10' : isConnecting ? 'bg-amber-500/10' : isError ? 'bg-rose-950/10' : 'bg-cyan-950/10'
        }`}
      />

      {/* Top Protocol & Friendly Status Pill */}
      <div className="flex items-center space-x-2.5 mb-3 z-10">
        <div
          className={`flex items-center space-x-1.5 px-3 py-1 rounded-full text-xs font-medium tracking-wide border transition-all ${
            isConnected
              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40 shadow-[0_0_12px_rgba(16,185,129,0.3)]'
              : isConnecting
              ? 'bg-amber-500/15 text-amber-300 border-amber-500/40 shadow-[0_0_12px_rgba(245,158,11,0.3)]'
              : isError
              ? 'bg-rose-500/20 text-rose-300 border-rose-500/50 shadow-[0_0_12px_rgba(244,63,94,0.3)]'
              : 'bg-slate-900/60 text-slate-300 border-white/10'
          }`}
        >
          {isConnected ? (
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
          ) : isConnecting ? (
            <Radio className="w-3.5 h-3.5 text-amber-400 animate-spin" />
          ) : isError ? (
            <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
          ) : (
            <ShieldAlert className="w-3.5 h-3.5 text-slate-400" />
          )}
          <span className="font-bold">{statusHeadline}</span>
        </div>

        {activeProfile && (
          <div className="px-2.5 py-1 rounded-full text-[11px] font-mono uppercase bg-cyan-950/40 border border-cyan-500/30 text-cyan-300">
            {activeProfile.protocol}
          </div>
        )}
      </div>

      {/* Error Banner when state === 'Error' */}
      {isError && (
        <div
          onClick={onOpenLogs}
          className="mb-2.5 max-w-md w-full px-3 py-1.5 rounded-lg bg-rose-950/60 border border-rose-500/40 text-rose-200 text-xs flex items-center justify-between cursor-pointer hover:bg-rose-950/80 transition-all z-20"
        >
          <div className="flex items-center space-x-2 truncate">
            <AlertTriangle className="w-4 h-4 text-rose-400 flex-shrink-0" />
            <span className="truncate">
              {status?.error_message || 'Could not connect to server. Please check your server or try again.'}
            </span>
          </div>
          <span className="text-[10px] font-mono text-rose-400 uppercase tracking-wider flex-shrink-0 ml-2">
            LOGS
          </span>
        </div>
      )}

      {/* Main Glowing Holographic Power Ring */}
      <div className="relative my-2 flex items-center justify-center z-10">
        {/* Outer Rotating Cyber Arc */}
        <div
          className={`absolute w-40 h-40 rounded-full border-2 border-dashed transition-all duration-1000 ${
            isConnected
              ? 'border-cyan-400/60 animate-spin-slow'
              : isConnecting
              ? 'border-amber-400/80 animate-spin'
              : isError
              ? 'border-rose-400/50'
              : 'border-white/10'
          }`}
        />

        {/* Pulsing Aura Ring */}
        <div
          className={`absolute w-36 h-36 rounded-full transition-all duration-700 ${
            isConnected
              ? 'bg-cyan-500/15 shadow-[0_0_30px_rgba(0,240,255,0.35)] animate-pulse'
              : isConnecting
              ? 'bg-amber-500/15 shadow-[0_0_30px_rgba(245,158,11,0.35)] animate-pulse'
              : isError
              ? 'bg-rose-500/15 shadow-[0_0_30px_rgba(244,63,94,0.25)] animate-pulse'
              : 'bg-transparent'
          }`}
        />

        {/* Action Button */}
        <button
          onClick={onConnectToggle}
          disabled={isConnecting}
          className={`relative group w-28 h-28 rounded-full flex flex-col items-center justify-center transition-all duration-300 focus:outline-none ${
            isConnected
              ? 'bg-gradient-to-b from-cyan-900/60 to-[#0B1528] border-2 border-cyan-400 text-cyan-300 shadow-neon-cyan hover:scale-105'
              : isConnecting
              ? 'bg-gradient-to-b from-amber-950/60 to-[#1F180E] border-2 border-amber-400 text-amber-300 shadow-[0_0_25px_rgba(245,158,11,0.35)]'
              : isError
              ? 'bg-gradient-to-b from-rose-950/60 to-[#1F0E14] border-2 border-rose-400 text-rose-300 shadow-[0_0_25px_rgba(244,63,94,0.35)] hover:scale-105'
              : !hasValidProfile
              ? 'bg-gradient-to-b from-slate-900/50 to-[#0A0D14] border-2 border-slate-700/40 text-slate-500 hover:border-cyan-500/50 hover:text-cyan-300 hover:shadow-neon-cyan'
              : 'bg-gradient-to-b from-slate-900/80 to-[#0A0D14] border-2 border-slate-700/60 text-slate-300 hover:border-cyan-500/50 hover:text-cyan-300 hover:shadow-neon-cyan hover:scale-105'
          }`}
        >
          <Power
            className={`w-10 h-10 transition-transform duration-300 group-hover:scale-110 ${
              isConnected
                ? 'text-cyan-300 drop-shadow-[0_0_10px_rgba(0,240,255,0.8)]'
                : isConnecting
                ? 'text-amber-300 drop-shadow-[0_0_10px_rgba(245,158,11,0.8)]'
                : isError
                ? 'text-rose-400 drop-shadow-[0_0_10px_rgba(244,63,94,0.8)]'
                : !hasValidProfile
                ? 'text-slate-500'
                : 'text-slate-400'
            }`}
          />
          <span className="text-[10px] font-mono font-bold tracking-widest mt-1 uppercase text-center px-1">
            {isConnected
              ? 'DISCONNECT'
              : isConnecting
              ? 'CONNECTING...'
              : isError
              ? 'TRY AGAIN'
              : !hasValidProfile
              ? 'SELECT NODE'
              : 'CONNECT'}
          </span>
        </button>
      </div>

      {/* Connection Timer & Friendly Status Footer */}
      <div className="flex flex-col items-center space-y-1.5 mt-2 z-10">
        <div className="flex items-center space-x-2 text-slate-400 font-mono text-xs">
          <span className="text-[11px] uppercase tracking-wider text-slate-400">CONNECTED TIME:</span>
          <span
            className={`font-semibold tracking-wider ${
              isConnected ? 'text-cyan-300 drop-shadow-[0_0_6px_rgba(0,240,255,0.6)]' : 'text-slate-400'
            }`}
          >
            {formatUptime(status?.uptime_secs)}
          </span>
        </div>

        {/* Server Node & Connection Status (No IP/Port exposed) */}
        <div className="flex items-center space-x-2 bg-black/60 px-3 py-1 rounded-lg border border-white/5">
          <span
            className={`w-2 h-2 rounded-full ${
              isConnected
                ? 'bg-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.8)]'
                : isConnecting
                ? 'bg-amber-400 animate-pulse'
                : isError
                ? 'bg-rose-400'
                : hasValidProfile
                ? 'bg-slate-400'
                : 'bg-slate-600'
            }`}
          />
          <span className="text-xs font-medium text-slate-200">
            {hasValidProfile ? activeProfile?.name : 'No Server Selected (Add or Import Node)'}
          </span>
          <span className="text-[11px] text-cyan-400/90">
            • {statusHeadline}
          </span>
        </div>
      </div>
    </div>
  );
};
