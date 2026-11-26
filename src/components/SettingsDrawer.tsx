import React, { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/tauri';
import { AppSettings, ConnectionPreset } from '../types/vpn';
import {
  Layers,
  Sparkles,
  Gamepad2,
  Download,
  CheckCircle2,
  Lock,
  ShieldCheck,
  RefreshCw,
  Zap,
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
  preset: 'all_mode',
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
    settings?.preset && ['all_mode', 'ai_unlock', 'full_tun', 'downloading'].includes(settings.preset)
      ? settings.preset
      : settings?.enableWarp
      ? 'ai_unlock'
      : settings?.strictRoute
      ? 'full_tun'
      : 'all_mode';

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
    if (preset === 'all_mode') {
      onUpdateSettings(
        {
          preset: 'all_mode',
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

    if (preset === 'ai_unlock') {
      onUpdateSettings(
        {
          preset: 'ai_unlock',
          mode: 'system_proxy',
          enableWarp: true,
          strictRoute: false,
          dnsProvider: 'cloudflare',
          bypassLan: true,
          socksPort: 2080,
          clashApiPort: 9090,
        },
        true
      );
      return;
    }

    if (preset === 'full_tun') {
      onUpdateSettings(
        {
          preset: 'full_tun',
          mode: 'tun',
          enableWarp: false,
          strictRoute: true,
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

    if (preset === 'downloading') {
      onUpdateSettings(
        {
          preset: 'downloading',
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
      id: 'all_mode',
      title: 'All Mode / Normal Using',
      badge: 'DEFAULT • DAILY APPS',
      subtitle: 'Browsers, Discord (Voice & Screen Share), WhatsApp & Telegram',
      description:
        'Balanced Wintun TCP & UDP routing (auto_route, non-strict) for smooth daily browsing, YouTube, Discord Screen Share, and WhatsApp calls with zero WARP slowdown.',
      icon: Layers,
      accentBorder: 'border-cyan-400 shadow-[0_0_20px_rgba(0,240,255,0.16)]',
      accentBg: 'bg-cyan-950/35',
      accentText: 'text-cyan-300',
    },
    {
      id: 'ai_unlock',
      title: 'AI & Work Unlock',
      badge: 'GEMINI & AI',
      subtitle: 'Google Gemini, ChatGPT, Claude & Antigravity IDE',
      description:
        'Unblocks Google Gemini, AI tools, and coding IDEs automatically via Dual-Stack Cloudflare WARP routing with localhost loopback protection.',
      icon: Sparkles,
      accentBorder: 'border-purple-400 shadow-[0_0_20px_rgba(139,92,246,0.18)]',
      accentBg: 'bg-purple-950/35',
      accentText: 'text-purple-300',
    },
    {
      id: 'full_tun',
      title: 'Full PC & Gaming',
      badge: isAdmin ? 'ADMIN READY • LOW PING' : 'LOWEST PING',
      subtitle: 'Valorant, CS2, Steam, Emulators & Competitive Multiplayer',
      description:
        'Pure Direct Wintun kernel tunnel (strict_route, MTU 1500, XUDP) straight to your VPS for minimum gaming ping and full NAT UDP forwarding.',
      icon: Gamepad2,
      accentBorder: 'border-emerald-400 shadow-[0_0_20px_rgba(16,185,129,0.18)]',
      accentBg: 'bg-emerald-950/35',
      accentText: 'text-emerald-300',
    },
    {
      id: 'downloading',
      title: 'High-Speed Downloading',
      badge: 'MAX BANDWIDTH',
      subtitle: 'Torrents, IDM, Steam/Epic Downloads & Large 4K/8K Files',
      description:
        'Tuned for maximum raw throughput via direct Wintun (MTU 1500), TCP Fast Open, high-capacity DNS caching, and unthrottled parallel streams.',
      icon: Download,
      accentBorder: 'border-amber-400 shadow-[0_0_20px_rgba(245,158,11,0.18)]',
      accentBg: 'bg-amber-950/30',
      accentText: 'text-amber-300',
    },
  ];

  const getActiveModeLabel = () => {
    switch (activePreset) {
      case 'all_mode':
        return 'Mode: All Mode / Normal Using';
      case 'ai_unlock':
        return 'Mode: AI & Work Unlock';
      case 'full_tun':
        return 'Mode: Full PC & Gaming';
      case 'downloading':
        return 'Mode: High-Speed Downloading';
    }
  };

  const content = (
    <div className="space-y-5 select-none">
      {/* Clean Header */}
      {embedded && (
        <div className="pb-4 border-b border-white/5 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 rounded-xl bg-cyan-950/40 border border-cyan-500/30 text-cyan-400">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-wide text-slate-100">
                Choose Your Operation Mode
              </h1>
              <p className="text-xs text-slate-400">
                Select one of the 4 optimized presets — Wintun, DNS, UDP/WebRTC, and routing adapt automatically.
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

      {/* 4 Clean Responsive Mode Cards (2x2 Grid) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {presets.map((item) => {
          const Icon = item.icon;
          const isSelected = activePreset === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectPreset(item.id)}
              className={`relative p-4 sm:p-5 rounded-2xl border text-left flex flex-col justify-between transition-all duration-200 ${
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
                  {isSelected ? 'ACTIVE MODE' : 'CLICK TO ACTIVATE'}
                </span>
                <span className="text-[10px] text-slate-500">
                  {item.id === 'ai_unlock' ? 'WARP + PROXY' : 'DIRECT WINTUN'}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Optional High-Concurrency Multiplexing Toggle when High-Speed Downloading is selected */}
      {activePreset === 'downloading' && (
        <div className="flex items-center justify-between p-4 rounded-2xl bg-amber-950/20 border border-amber-500/30">
          <div className="flex items-start space-x-3 pr-4">
            <div className="p-2 rounded-xl bg-amber-950/60 border border-amber-500/30 text-amber-300 mt-0.5">
              <Zap className="w-4 h-4" />
            </div>
            <div>
              <div className="text-sm font-bold text-slate-200">
                High-Concurrency Multiplexing (`h2mux` • 8 Connections){' '}
                <span className="text-xs font-normal text-amber-300/80">(For sing-box Mux Servers)</span>
              </div>
              <div className="text-xs text-slate-400 mt-0.5">
                Enable `multiplex` (`max_connections: 8`) if your VPS inbound supports `sing-mux`. Leave off for standard Xray / Reality Vision servers.
              </div>
            </div>
          </div>
          <input
            type="checkbox"
            checked={Boolean(settings?.enableMultiplex)}
            onChange={(e) => onUpdateSettings({ enableMultiplex: e.target.checked }, true)}
            className="accent-amber-400 w-5 h-5 cursor-pointer flex-shrink-0"
          />
        </div>
      )}

      {/* Automatic Background Status Summary */}
      <div className="p-4 rounded-2xl bg-[#0B0F19] border border-white/5 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-300">
        <div className="flex items-center space-x-2">
          <span className="w-2 h-2 rounded-full bg-emerald-400" />
          <span>
            <strong>Automatic Setup:</strong> Leak-free Cloudflare DNS, LAN/Loopback protection, and Wintun adapter routing are managed automatically.
          </span>
        </div>
        <span className="text-[11px] font-mono text-cyan-300 bg-cyan-950/40 px-2.5 py-1 rounded-lg border border-cyan-500/20">
          {getActiveModeLabel()}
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
    return <div className="flex-1 flex flex-col h-full overflow-y-auto p-6 max-w-5xl mx-auto w-full">{content}</div>;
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
