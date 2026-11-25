import React from 'react';
import { AppSettings } from '../types/vpn';
import { Settings, Shield, Globe, Cpu, Radio, Lock, Zap } from 'lucide-react';

interface SettingsDrawerProps {
  settings?: AppSettings;
  onUpdateSettings: (newSettings: Partial<AppSettings>) => void;
  isOpen?: boolean;
  onClose?: () => void;
  embedded?: boolean;
}

const DEFAULT_SETTINGS: AppSettings = {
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
  isOpen = true,
  onClose,
  embedded = false,
}) => {
  if (!isOpen && !embedded) return null;

  const safeSettings: AppSettings = {
    mode: settings?.mode || 'system_proxy',
    socksPort: settings?.socksPort || 2080,
    httpPort: settings?.httpPort || 2081,
    clashApiPort: settings?.clashApiPort || 9090,
    bypassLan: settings?.bypassLan ?? true,
    strictRoute: settings?.strictRoute ?? false,
    killSwitch: settings?.killSwitch ?? false,
    enableWarp: settings?.enableWarp ?? true,
    dnsProvider: settings?.dnsProvider || 'cloudflare',
    customDns: settings?.customDns || '',
    autoConnectOnLaunch: settings?.autoConnectOnLaunch ?? false,
  };

  const isTun = safeSettings.mode === 'tun';

  const content = (
    <div className="space-y-6 select-none">
      {/* Header if embedded */}
      {embedded && (
        <div className="pb-4 border-b border-white/5 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 rounded-xl bg-sky-950/40 border border-sky-500/30 text-sky-400 shadow-[0_0_15px_rgba(56,189,248,0.2)]">
              <Settings className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold font-mono tracking-wider text-slate-100">
                TUNNEL CONFIGURATION & ROUTING
              </h1>
              <p className="text-xs text-slate-400">
                Network driver, DNS resolvers, WARP chaining, and leak protection
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Operating Mode Section */}
      <div className="space-y-2.5">
        <label className="text-xs font-mono font-bold text-slate-300 flex items-center space-x-1.5">
          <Cpu className="w-4 h-4 text-cyan-400" />
          <span>PROXY OPERATION MODE</span>
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            onClick={() => onUpdateSettings({ mode: 'tun' })}
            className={`p-4 rounded-2xl border text-left flex flex-col justify-between transition-all ${
              safeSettings.mode === 'tun'
                ? 'bg-cyan-950/40 border-cyan-400 text-cyan-300 shadow-[0_0_20px_rgba(0,240,255,0.15)]'
                : 'bg-black/40 border-white/5 text-slate-400 hover:border-white/20'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-bold font-mono">TUN MODE</span>
              <Radio className="w-4 h-4 text-cyan-400" />
            </div>
            <span className="text-xs text-slate-400 leading-relaxed">
              Virtual network adapter via wintun.dll with auto-route. Captures all system processes, Antigravity IDE, and running Android/WSA Emulators.
            </span>
          </button>

          <button
            onClick={() => onUpdateSettings({ mode: 'system_proxy' })}
            className={`p-4 rounded-2xl border text-left flex flex-col justify-between transition-all ${
              safeSettings.mode === 'system_proxy'
                ? 'bg-purple-950/40 border-purple-400 text-purple-300 shadow-[0_0_20px_rgba(139,92,246,0.15)]'
                : 'bg-black/40 border-white/5 text-slate-400 hover:border-white/20'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-bold font-mono">SYSTEM PROXY</span>
              <Globe className="w-4 h-4 text-purple-400" />
            </div>
            <span className="text-xs text-slate-400 leading-relaxed">
              Local SOCKS5/HTTP inbound at 127.0.0.1:{safeSettings.socksPort}. Automatically toggles Windows Internet Settings WinINet proxy.
            </span>
          </button>
        </div>
      </div>

      {/* Cloudflare WARP & Gemini AI Routing Fix */}
      <div className="space-y-2.5">
        <label className="text-xs font-mono font-bold text-slate-300 flex items-center space-x-1.5">
          <Zap className="w-4 h-4 text-cyan-400" />
          <span>CLOUDFLARE WARP // GEMINI AI CHAINLESS DETOUR</span>
        </label>
        <div className="p-4 rounded-2xl bg-black/40 border border-cyan-500/30 flex items-center justify-between shadow-[0_0_20px_rgba(0,240,255,0.05)]">
          <div className="flex flex-col pr-4">
            <span className="text-xs font-bold text-slate-200 flex items-center space-x-1.5">
              <span>Enable Cloudflare WARP Chaining for Gemini / Google APIs</span>
            </span>
            <span className="text-[11px] text-slate-400 mt-1 leading-relaxed">
              Detours Google, Gemini AI (<code className="text-cyan-300">generativelanguage.googleapis.com</code>), and Antigravity IDE traffic through Cloudflare WARP via VLESS to bypass region restrictions and censorship.
            </span>
          </div>
          <input
            type="checkbox"
            checked={safeSettings.enableWarp}
            onChange={(e) => onUpdateSettings({ enableWarp: e.target.checked })}
            className="accent-cyan-400 w-5 h-5 cursor-pointer flex-shrink-0"
          />
        </div>
      </div>

      {/* DNS Configuration */}
      <div className="space-y-2.5">
        <label className="text-xs font-mono font-bold text-slate-300 flex items-center space-x-1.5">
          <Globe className="w-4 h-4 text-purple-400" />
          <span>SECURE DNS RESOLVER (DoH)</span>
        </label>
        <div className="grid grid-cols-3 gap-2.5">
          {(['cloudflare', 'google', 'quad9'] as const).map((provider) => (
            <button
              key={provider}
              onClick={() => onUpdateSettings({ dnsProvider: provider })}
              className={`py-3 px-3 rounded-xl border text-center text-xs font-mono capitalize transition-all ${
                safeSettings.dnsProvider === provider
                  ? 'bg-purple-500/20 border-purple-400 text-purple-300 shadow-[0_0_15px_rgba(139,92,246,0.2)]'
                  : 'bg-black/40 border-white/5 text-slate-400 hover:border-white/20'
              }`}
            >
              {provider}
            </button>
          ))}
        </div>
      </div>

      {/* Security & Routing Toggles */}
      <div className="space-y-3 pt-3 border-t border-white/5">
        <div className="flex items-center justify-between p-3.5 rounded-xl bg-black/40 border border-white/5">
          <div className="flex flex-col">
            <span className="text-xs font-bold text-slate-200">Bypass LAN & Local Networks</span>
            <span className="text-[10px] text-slate-400">
              Direct route private network ranges (192.168.x.x, 10.x.x.x, localhost)
            </span>
          </div>
          <input
            type="checkbox"
            checked={safeSettings.bypassLan}
            onChange={(e) => onUpdateSettings({ bypassLan: e.target.checked })}
            className="accent-cyan-400 w-4 h-4 cursor-pointer"
          />
        </div>

        <div
          className={`flex items-center justify-between p-3.5 rounded-xl border transition-all ${
            isTun ? 'bg-black/40 border-white/5' : 'bg-black/20 border-white/5 opacity-50'
          }`}
        >
          <div className="flex flex-col">
            <div className="flex items-center space-x-2">
              <span className="text-xs font-bold text-slate-200">Strict Route (Leak Protection)</span>
              {!isTun && (
                <span className="text-[9px] font-mono text-purple-300 bg-purple-950/60 px-1.5 py-0.5 rounded border border-purple-500/30">
                  TUN ONLY
                </span>
              )}
            </div>
            <span className="text-[10px] text-slate-400">
              {isTun
                ? 'Prevent Windows fallback gateway route leaks in TUN mode'
                : 'Disabled in System Proxy mode to preserve system routing'}
            </span>
          </div>
          <input
            type="checkbox"
            disabled={!isTun}
            checked={isTun && safeSettings.strictRoute}
            onChange={(e) => onUpdateSettings({ strictRoute: e.target.checked })}
            className="accent-cyan-400 w-4 h-4 cursor-pointer disabled:cursor-not-allowed"
          />
        </div>

        <div className="flex items-center justify-between p-3.5 rounded-xl bg-black/40 border border-amber-500/30 shadow-[0_0_15px_rgba(245,158,11,0.05)]">
          <div className="flex flex-col">
            <span className="text-xs font-bold text-slate-200 flex items-center space-x-1.5">
              <Lock className="w-3.5 h-3.5 text-amber-400" />
              <span>System & Emulator Firewall Kill Switch</span>
            </span>
            <span className="text-[10px] text-slate-400 mt-0.5">
              Instantly blocks non-VPN outgoing socket traffic at Windows Firewall level if VPN drops
            </span>
          </div>
          <input
            type="checkbox"
            checked={safeSettings.killSwitch}
            onChange={(e) => onUpdateSettings({ killSwitch: e.target.checked })}
            className="accent-amber-400 w-4 h-4 cursor-pointer"
          />
        </div>
      </div>

      {/* Port Specifications */}
      <div className="space-y-2.5 pt-3 border-t border-white/5">
        <label className="text-xs font-mono font-bold text-slate-300 flex items-center space-x-1.5">
          <Shield className="w-4 h-4 text-slate-400" />
          <span>LOCAL INBOUND PORTS</span>
        </label>
        <div className="grid grid-cols-2 gap-3 text-xs font-mono">
          <div>
            <span className="text-[10px] text-slate-400">MIXED PROXY:</span>
            <input
              type="number"
              value={safeSettings.socksPort}
              onChange={(e) => onUpdateSettings({ socksPort: parseInt(e.target.value, 10) || 2080 })}
              className="w-full mt-1 p-2.5 rounded-xl bg-black/40 border border-white/10 text-slate-200 focus:outline-none focus:border-cyan-400"
            />
          </div>
          <div>
            <span className="text-[10px] text-slate-400">CLASH API:</span>
            <input
              type="number"
              value={safeSettings.clashApiPort}
              onChange={(e) => onUpdateSettings({ clashApiPort: parseInt(e.target.value, 10) || 9090 })}
              className="w-full mt-1 p-2.5 rounded-xl bg-black/40 border border-white/10 text-slate-200 focus:outline-none focus:border-cyan-400"
            />
          </div>
        </div>
      </div>
    </div>
  );

  if (embedded) {
    return <div className="flex-1 flex flex-col h-full overflow-y-auto p-6 max-w-4xl mx-auto w-full">{content}</div>;
  }

  return (
    <div className="fixed inset-y-11 right-0 w-80 sm:w-96 bg-[#0B0F19]/95 border-l border-purple-500/20 backdrop-blur-2xl z-40 flex flex-col shadow-[-10px_0_30px_rgba(0,0,0,0.8)] transition-all">
      <div className="p-4 border-b border-white/5 flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <Settings className="w-4 h-4 text-purple-400" />
          <h2 className="text-sm font-bold font-mono tracking-wider text-slate-100">
            TUNNEL CONFIGURATION
          </h2>
        </div>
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
