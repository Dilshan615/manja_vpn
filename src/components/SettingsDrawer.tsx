import React, { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/tauri';
import { AppSettings, ConnectionPreset } from '../types/vpn';
import {
  Zap,
  Sparkles,
  CheckCircle2,
  Lock,
  ShieldCheck,
} from 'lucide-react';

interface SettingsDrawerProps {
  settings?: AppSettings;
  onUpdateSettings: (newSettings: Partial<AppSettings>, autoReconnect?: boolean) => void;
  isConnected?: boolean;
  isSwitching?: boolean;
  isOpen?: boolean;
  onClose?: () => void;
  embedded?: boolean;
}

const DEFAULT_SETTINGS: AppSettings = {
  preset: 'normal_mode',
  mode: 'tun',
  socksPort: 2080,
  httpPort: 2081,
  clashApiPort: 9090,
  bypassLan: true,
  strictRoute: false,
  killSwitch: false,
  enableWarp: false,
  enableMultiplex: false,
  dnsProvider: 'cloudflare',
  customDns: '',
  autoConnectOnLaunch: false,
};

export const SettingsDrawer: React.FC<SettingsDrawerProps> = ({
  settings = DEFAULT_SETTINGS,
  onUpdateSettings,
  isConnected = false,
  isOpen = true,
  onClose,
  embedded = false,
}) => {
  const [isAdmin, setIsAdmin] = useState<boolean>(false);
  const [lockNotice, setLockNotice] = useState<boolean>(false);

  useEffect(() => {
    invoke<boolean>('check_is_admin')
      .then((val) => setIsAdmin(Boolean(val)))
      .catch(() => setIsAdmin(false));
  }, []);

  useEffect(() => {
    if (!isConnected) {
      setLockNotice(false);
    }
  }, [isConnected]);

  if (!isOpen && !embedded) return null;

  const triggerLockAlert = () => {
    setLockNotice(true);
  };

  const activePreset: ConnectionPreset =
    settings?.preset === 'warp_mode' || settings?.enableWarp
      ? 'warp_mode'
      : 'normal_mode';

  const ensureAdminForTunIfPossible = async () => {
    if (!isAdmin) {
      try {
        await invoke<boolean>('relaunch_as_admin');
      } catch {
        // If declined or in dev mode, Rust backend automatically elevates sing-box.exe via UAC on Connect
      }
    }
  };

  const handleSelectPreset = async (preset: ConnectionPreset) => {
    if (isConnected) {
      triggerLockAlert();
      return;
    }
    if (preset === 'normal_mode') {
      onUpdateSettings(
        {
          preset: 'normal_mode',
          mode: 'tun',
          enableWarp: false,
          strictRoute: false,
          dnsProvider: 'cloudflare',
          bypassLan: true,
          socksPort: 2080,
          clashApiPort: 9090,
        },
        true
      );
      await ensureAdminForTunIfPossible();
      return;
    }

    if (preset === 'warp_mode') {
      onUpdateSettings(
        {
          preset: 'warp_mode',
          mode: 'tun',
          enableWarp: true,
          strictRoute: false,
          dnsProvider: 'cloudflare',
          bypassLan: true,
          socksPort: 2080,
          clashApiPort: 9090,
        },
        true
      );
      await ensureAdminForTunIfPossible();
    }
  };

  const presets: {
    id: ConnectionPreset;
    title: string;
    badge: string;
    subtitle: string;
    description: string;
    icon: React.FC<{ className?: string }>;
    accentBorder: string;
    accentBg: string;
    accentText: string;
    footerTag: string;
  }[] = [
    {
      id: 'normal_mode',
      title: 'Normal Mode',
      badge: 'DEFAULT • FASTEST',
      subtitle: 'Best for everyday browsing, videos, gaming, Discord & WhatsApp.',
      description:
        'Fast and direct connection for all your daily apps and websites.',
      icon: Zap,
      accentBorder: 'border-cyan-400 shadow-[0_0_20px_rgba(0,240,255,0.16)]',
      accentBg: 'bg-cyan-950/35',
      accentText: 'text-cyan-300',
      footerTag: 'DIRECT CONNECTION',
    },
    {
      id: 'warp_mode',
      title: 'AI & Work Mode (WARP)',
      badge: 'AI & WORK UNLOCK',
      subtitle: 'Unblocks Gemini, ChatGPT, Antigravity & AI tools.',
      description:
        'Safely connects your AI apps and coding tools without region blocks.',
      icon: Sparkles,
      accentBorder: 'border-purple-400 shadow-[0_0_20px_rgba(139,92,246,0.18)]',
      accentBg: 'bg-purple-950/35',
      accentText: 'text-purple-300',
      footerTag: 'CLOUDFLARE WARP',
    },
  ];

  const getActiveModeLabel = () => {
    return activePreset === 'warp_mode'
      ? 'Active: AI & Work Mode (WARP)'
      : 'Active: Normal Mode';
  };

  const content = (
    <div className="space-y-4 select-none">
      {/* Clean Header */}
      {embedded && (
        <div className="pb-3 border-b border-white/5 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="p-2 rounded-xl bg-cyan-950/40 border border-cyan-500/30 text-cyan-400">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-wide text-slate-100">
                Choose Your Connection Mode
              </h1>
              <p className="text-xs text-slate-400">
                Pick Normal Mode for daily use or AI & Work Mode to unblock Gemini and AI tools.
              </p>
            </div>
          </div>

          {isConnected && (
            <div
              title="Disconnect VPN to modify settings or servers"
              className="flex items-center space-x-1.5 px-3 py-1.5 rounded-full bg-amber-950/60 border border-amber-500/40 text-amber-300 text-xs font-mono"
            >
              <Lock className="w-3.5 h-3.5 text-amber-400" />
              <span>LOCKED WHILE CONNECTED</span>
            </div>
          )}
        </div>
      )}

      {/* Lock Banner when VPN is Connected / Connecting */}
      {isConnected && (
        <div
          className={`flex items-center justify-between p-3.5 rounded-2xl border text-xs font-mono transition-all ${
            lockNotice
              ? 'bg-rose-950/50 border-rose-500/60 text-rose-200 shadow-[0_0_15px_rgba(244,63,94,0.25)]'
              : 'bg-amber-950/30 border-amber-500/30 text-amber-300'
          }`}
        >
          <div className="flex items-center space-x-2.5">
            <Lock className="w-4 h-4 shrink-0 text-amber-400" />
            <span className="font-bold">Disconnect VPN to modify settings or servers</span>
          </div>
          <span className="text-[10px] uppercase px-2 py-0.5 rounded bg-black/40 border border-white/10">
            ACTIVE TUNNEL LOCK
          </span>
        </div>
      )}

      {/* 2 Clean Responsive Mode Cards (Left: Normal Mode, Right: Cloudflare WARP Mode) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {presets.map((item) => {
          const Icon = item.icon;
          const isSelected = activePreset === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-disabled={isConnected}
              title={
                isConnected
                  ? 'Disconnect VPN to modify settings or servers'
                  : `Switch to ${item.title}`
              }
              onClick={() => handleSelectPreset(item.id)}
              className={`relative p-5 rounded-2xl border text-left flex flex-col justify-between transition-all duration-200 ${
                isConnected ? 'opacity-50 cursor-not-allowed' : ''
              } ${
                isSelected
                  ? `${item.accentBg} ${item.accentBorder}`
                  : isConnected
                  ? 'bg-[#0B0F19] border-white/10'
                  : 'bg-[#0B0F19] border-white/10 hover:border-white/25 hover:bg-[#0E1422]'
              }`}
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div
                    className={`p-2.5 rounded-xl border ${
                      isSelected
                        ? `${item.accentBg} border-white/20 ${item.accentText}`
                        : 'bg-black/40 border-white/10 text-slate-400'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>

                  <span
                    className={`text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full border flex items-center space-x-1 ${
                      isSelected
                        ? `${item.accentText} border-current bg-black/40`
                        : 'text-slate-400 border-white/10 bg-black/30'
                    }`}
                  >
                    {isConnected && <Lock className="w-2.5 h-2.5 mr-1 text-amber-400" />}
                    <span>{item.badge}</span>
                  </span>
                </div>

                <h3 className="text-base font-bold text-slate-100 mb-1 flex items-center justify-between">
                  <span>{item.title}</span>
                  {isSelected && <CheckCircle2 className={`w-4 h-4 ${item.accentText}`} />}
                </h3>

                <div className={`text-xs font-medium mb-2 ${isSelected ? item.accentText : 'text-slate-300'}`}>
                  {item.subtitle}
                </div>

                <p className="text-xs text-slate-400 leading-relaxed">{item.description}</p>
              </div>

              <div className="mt-4 pt-3 border-t border-white/5 flex items-center justify-between text-[11px] font-mono">
                <span className={isSelected ? item.accentText : 'text-slate-500'}>
                  {isConnected
                    ? isSelected
                      ? 'ACTIVE MODE (LOCKED)'
                      : 'LOCKED — DISCONNECT FIRST'
                    : isSelected
                    ? 'ACTIVE MODE'
                    : 'CLICK TO ACTIVATE'}
                </span>
                <span className="text-[10px] text-slate-500">{item.footerTag}</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Automatic Background Status Summary */}
      <div className="p-3.5 rounded-2xl bg-[#0B0F19] border border-white/5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
        <div className="flex items-center space-x-2">
          <span className="w-2 h-2 rounded-full bg-emerald-400" />
          <span>
            <strong>Smart Protection:</strong> Safe DNS and local Wi-Fi protection are configured automatically.
          </span>
        </div>
        <span className="text-[11px] font-mono text-cyan-300 bg-cyan-950/40 px-2.5 py-1 rounded-lg border border-cyan-500/20">
          {getActiveModeLabel()}
        </span>
      </div>

      {/* Single Optional Safety Switch */}
      <div
        onClick={() => {
          if (isConnected) triggerLockAlert();
        }}
        title={isConnected ? 'Disconnect VPN to modify settings or servers' : undefined}
        className={`flex items-center justify-between p-3.5 rounded-2xl bg-[#0B0F19] border border-white/10 ${
          isConnected ? 'opacity-50 cursor-not-allowed' : ''
        }`}
      >
        <div className="flex items-start space-x-3 pr-4">
          <div className="p-2 rounded-xl bg-amber-950/40 border border-amber-500/30 text-amber-400 mt-0.5">
            <Lock className="w-4 h-4" />
          </div>
          <div>
            <div className="text-xs font-bold text-slate-200">
              Safety Kill Switch <span className="text-[11px] font-normal text-slate-400">(Optional)</span>
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              Automatically pause internet if the VPN drops unexpectedly, keeping your connection private.
            </div>
          </div>
        </div>
        <input
          type="checkbox"
          disabled={isConnected}
          checked={Boolean(settings?.killSwitch)}
          onChange={(e) => {
            if (isConnected) {
              triggerLockAlert();
              return;
            }
            onUpdateSettings({ killSwitch: e.target.checked }, false);
          }}
          className={`accent-amber-400 w-4 h-4 flex-shrink-0 ${
            isConnected ? 'cursor-not-allowed' : 'cursor-pointer'
          }`}
        />
      </div>
    </div>
  );

  if (embedded) {
    return <div className="flex-1 flex flex-col h-full overflow-y-auto p-4 sm:p-5 max-w-4xl mx-auto w-full">{content}</div>;
  }

  return (
    <div className="fixed inset-y-11 right-0 w-80 sm:w-96 bg-[#0B0F19] border-l border-purple-500/20 z-40 flex flex-col shadow-[-10px_0_30px_rgba(0,0,0,0.8)] transition-all">
      <div className="p-4 border-b border-white/5 flex items-center justify-between">
        <span className="text-sm font-bold text-slate-100">Operation Mode</span>
        {onClose && (
          <button onClick={onClose} className="text-xs font-mono text-slate-400 hover:text-white px-2 py-1">
            ESC
          </button>
        )}
      </div>
      <div className="flex-1 overflow-y-auto p-4">{content}</div>
    </div>
  );
};
export default SettingsDrawer;
