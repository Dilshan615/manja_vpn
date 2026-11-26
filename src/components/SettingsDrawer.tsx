import React, { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/tauri';
import { AppSettings, ConnectionPreset } from '../types/vpn';
import { Globe, Sparkles, Gamepad2, CheckCircle2, Lock, ShieldCheck, RefreshCw } from 'lucide-react';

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
  preset: 'ai_unlock',
  mode: 'system_proxy',
  socksPort: 2080,
  httpPort: 2081,
  clashApiPort: 9090,
  bypassLan: true,
  strictRoute: false,
  killSwitch: false,
  enableWarp: true,
  dnsProvider: 'cloudflare',
  customDns: '',
  autoConnectOnLaunch: false,
};

export const SettingsDrawer: React.FC<SettingsDrawerProps> = ({
  settings = DEFAULT_SETTINGS,
  onUpdateSettings,
  isConnected = false,
  isSwitching = false,
  isOpen = true,
  onClose,
  embedded = false,
}) => {
  const [isAdmin, setIsAdmin] = useState<boolean>(false);

  useEffect(() => {
    invoke<boolean>('check_is_admin')
      .then((val) => setIsAdmin(Boolean(val)))
      .catch(() => setIsAdmin(false));
  }, []);

  if (!isOpen && !embedded) return null;

  const activePreset: ConnectionPreset =
    settings?.preset ||
    (settings?.mode === 'tun' ? 'full_tun' : settings?.enableWarp ? 'ai_unlock' : 'smart');

  const handleSelectPreset = async (preset: ConnectionPreset) => {
    if (preset === 'smart') {
      onUpdateSettings(
        {
          preset: 'smart',
          mode: 'system_proxy',
          enableWarp: false,
          dnsProvider: 'cloudflare',
          bypassLan: true,
          strictRoute: false,
          socksPort: 2080,
          clashApiPort: 9090,
        },
        true
      );
      return;
    }

    if (preset === 'ai_unlock') {
      onUpdateSettings(
        {
          preset: 'ai_unlock',
          mode: 'system_proxy',
          enableWarp: true,
          dnsProvider: 'cloudflare',
          bypassLan: true,
          strictRoute: false,
          socksPort: 2080,
          clashApiPort: 9090,
        },
        true
      );
      return;
    }

    if (preset === 'full_tun') {
      // Save full_tun preset first so if elevated relaunch occurs it boots right into Full PC mode
      onUpdateSettings(
        {
          preset: 'full_tun',
          mode: 'tun',
          enableWarp: true,
          dnsProvider: 'cloudflare',
          bypassLan: true,
          strictRoute: false,
          socksPort: 2080,
          clashApiPort: 9090,
        },
        true
      );

      if (!isAdmin) {
        try {
          await invoke<boolean>('relaunch_as_admin');
        } catch {
          // If cancelled, backend automatically falls back cleanly to Smart Proxy
        }
      }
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
  }[] = [
    {
      id: 'smart',
      title: 'Everyday Browsing',
      badge: 'FASTEST SPEED',
      subtitle: 'Websites, YouTube, Social Media & Videos',
      description:
        'Best for normal daily internet use. Automatically sets up browser proxy and fast Cloudflare DNS with one click.',
      icon: Globe,
      accentBorder: 'border-cyan-400 shadow-[0_0_20px_rgba(0,240,255,0.15)]',
      accentBg: 'bg-cyan-950/35',
      accentText: 'text-cyan-300',
    },
    {
      id: 'ai_unlock',
      title: 'AI & Work Unlock',
      badge: 'RECOMMENDED',
      subtitle: 'Google Gemini, ChatGPT, Claude & Coding IDEs',
      description:
        'Unblocks AI tools and region-restricted sites automatically using Cloudflare WARP smart routing.',
      icon: Sparkles,
      accentBorder: 'border-purple-400 shadow-[0_0_20px_rgba(139,92,246,0.18)]',
      accentBg: 'bg-purple-950/35',
      accentText: 'text-purple-300',
    },
    {
      id: 'full_tun',
      title: 'Full PC & Games',
      badge: isAdmin ? 'ADMIN READY' : 'ALL APPS',
      subtitle: 'Games, Emulators, Calls & All Desktop Apps',
      description:
        'Protects every app and game on your computer at once using a virtual network adapter.',
      icon: Gamepad2,
      accentBorder: 'border-emerald-400 shadow-[0_0_20px_rgba(16,185,129,0.18)]',
      accentBg: 'bg-emerald-950/35',
      accentText: 'text-emerald-300',
    },
  ];

  const content = (
    <div className="space-y-6 select-none">
      {/* Clean Header */}
      {embedded && (
        <div className="pb-4 border-b border-white/5 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 rounded-xl bg-cyan-950/40 border border-cyan-500/30 text-cyan-400">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-wide text-slate-100">
                Choose Your Connection Mode
              </h1>
              <p className="text-xs text-slate-400">
                Pick one mode below — DNS, ports, and routing switch automatically for you.
              </p>
            </div>
          </div>

          {isConnected && (
            <div className="flex items-center space-x-1.5 px-3 py-1.5 rounded-full bg-emerald-950/50 border border-emerald-500/30 text-emerald-300 text-xs font-mono">
              <RefreshCw className={`w-3.5 h-3.5 ${isSwitching ? 'animate-spin' : ''}`} />
              <span>{isSwitching ? 'SWITCHING...' : 'AUTO-SWITCH ACTIVE'}</span>
            </div>
          )}
        </div>
      )}

      {/* 3 Simple One-Click Mode Buttons */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {presets.map((item) => {
          const Icon = item.icon;
          const isSelected = activePreset === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectPreset(item.id)}
              className={`relative p-5 rounded-2xl border text-left flex flex-col justify-between transition-all duration-200 ${
                isSelected
                  ? `${item.accentBg} ${item.accentBorder}`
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
                    className={`text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full border ${
                      isSelected
                        ? `${item.accentText} border-current bg-black/40`
                        : 'text-slate-400 border-white/10 bg-black/30'
                    }`}
                  >
                    {item.badge}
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
                  {isSelected ? 'ACTIVE MODE' : 'CLICK TO SWITCH'}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Automatic Background Status Summary (Plain Language) */}
      <div className="p-4 rounded-2xl bg-[#0B0F19] border border-white/5 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-300">
        <div className="flex items-center space-x-2">
          <span className="w-2 h-2 rounded-full bg-emerald-400" />
          <span>
            <strong>Automatic Setup:</strong> Secure Cloudflare DNS, Wi-Fi/LAN protection, and system ports are managed automatically.
          </span>
        </div>
        <span className="text-[11px] font-mono text-cyan-300 bg-cyan-950/40 px-2.5 py-1 rounded-lg border border-cyan-500/20">
          {activePreset === 'smart'
            ? 'Mode: Everyday Browsing'
            : activePreset === 'ai_unlock'
            ? 'Mode: AI & Work Unlock'
            : 'Mode: Full PC & Games'}
        </span>
      </div>

      {/* Single Optional Safety Switch */}
      <div className="flex items-center justify-between p-4 rounded-2xl bg-[#0B0F19] border border-white/10">
        <div className="flex items-start space-x-3 pr-4">
          <div className="p-2 rounded-xl bg-amber-950/40 border border-amber-500/30 text-amber-400 mt-0.5">
            <Lock className="w-4 h-4" />
          </div>
          <div>
            <div className="text-sm font-bold text-slate-200">
              Safety Kill Switch <span className="text-xs font-normal text-slate-400">(Optional)</span>
            </div>
            <div className="text-xs text-slate-400 mt-0.5">
              Automatically pause internet if the VPN connection drops unexpectedly, so your real IP is never exposed.
            </div>
          </div>
        </div>
        <input
          type="checkbox"
          checked={Boolean(settings?.killSwitch)}
          onChange={(e) => onUpdateSettings({ killSwitch: e.target.checked }, false)}
          className="accent-amber-400 w-5 h-5 cursor-pointer flex-shrink-0"
        />
      </div>
    </div>
  );

  if (embedded) {
    return <div className="flex-1 flex flex-col h-full overflow-y-auto p-6 max-w-4xl mx-auto w-full">{content}</div>;
  }

  return (
    <div className="fixed inset-y-11 right-0 w-80 sm:w-96 bg-[#0B0F19] border-l border-purple-500/20 z-40 flex flex-col shadow-[-10px_0_30px_rgba(0,0,0,0.8)] transition-all">
      <div className="p-4 border-b border-white/5 flex items-center justify-between">
        <span className="text-sm font-bold text-slate-100">Connection Mode</span>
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
