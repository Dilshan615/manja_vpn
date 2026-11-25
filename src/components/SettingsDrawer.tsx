import React from 'react';
import { AppSettings } from '../types/vpn';
import { Settings, Shield, Globe, Cpu, Radio, Lock } from 'lucide-react';

interface SettingsDrawerProps {
  settings: AppSettings;
  onUpdateSettings: (newSettings: Partial<AppSettings>) => void;
  isOpen: boolean;
  onClose: () => void;
}

export const SettingsDrawer: React.FC<SettingsDrawerProps> = ({
  settings,
  onUpdateSettings,
  isOpen,
  onClose,
}) => {
  if (!isOpen) return null;

  const isTun = settings.mode === 'tun';

  return (
    <div className="fixed inset-y-11 right-0 w-80 sm:w-96 bg-[#0B0F19]/95 border-l border-purple-500/20 backdrop-blur-2xl z-40 flex flex-col shadow-[-10px_0_30px_rgba(0,0,0,0.8)] transition-all">
      {/* Header */}
      <div className="p-4 border-b border-white/5 flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <Settings className="w-4 h-4 text-purple-400" />
          <h2 className="text-sm font-bold font-mono tracking-wider text-slate-100">
            TUNNEL CONFIGURATION
          </h2>
        </div>
        <button
          onClick={onClose}
          className="text-xs font-mono text-slate-400 hover:text-white px-2 py-1"
        >
          ESC
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {/* Operating Mode Section */}
        <div className="space-y-2">
          <label className="text-xs font-mono font-bold text-slate-300 flex items-center space-x-1.5">
            <Cpu className="w-3.5 h-3.5 text-cyan-400" />
            <span>PROXY OPERATION MODE</span>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => onUpdateSettings({ mode: 'tun' })}
              className={`p-3 rounded-xl border text-left flex flex-col justify-between transition-all ${
                settings.mode === 'tun'
                  ? 'bg-cyan-950/40 border-cyan-400 text-cyan-300 shadow-[0_0_15px_rgba(0,240,255,0.2)]'
                  : 'bg-black/30 border-white/5 text-slate-400 hover:border-white/20'
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-bold font-mono">TUN MODE</span>
                <Radio className="w-3 h-3 text-cyan-400" />
              </div>
              <span className="text-[10px] text-slate-400 leading-tight">
                Virtual adapter via wintun.dll. Routes all system apps.
              </span>
            </button>

            <button
              onClick={() => onUpdateSettings({ mode: 'system_proxy' })}
              className={`p-3 rounded-xl border text-left flex flex-col justify-between transition-all ${
                settings.mode === 'system_proxy'
                  ? 'bg-purple-950/40 border-purple-400 text-purple-300 shadow-[0_0_15px_rgba(139,92,246,0.2)]'
                  : 'bg-black/30 border-white/5 text-slate-400 hover:border-white/20'
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-bold font-mono">SYSTEM PROXY</span>
                <Globe className="w-3 h-3 text-purple-400" />
              </div>
              <span className="text-[10px] text-slate-400 leading-tight">
                Local SOCKS5/HTTP inbound at 127.0.0.1:{settings.socksPort}.
              </span>
            </button>
          </div>
        </div>

        {/* DNS Configuration */}
        <div className="space-y-2">
          <label className="text-xs font-mono font-bold text-slate-300 flex items-center space-x-1.5">
            <Globe className="w-3.5 h-3.5 text-purple-400" />
            <span>SECURE DNS OVER HTTPS</span>
          </label>
          <div className="grid grid-cols-3 gap-2">
            {(['cloudflare', 'google', 'quad9'] as const).map((provider) => (
              <button
                key={provider}
                onClick={() => onUpdateSettings({ dnsProvider: provider })}
                className={`py-2 px-2.5 rounded-lg border text-center text-xs font-mono capitalize transition-all ${
                  settings.dnsProvider === provider
                    ? 'bg-purple-500/20 border-purple-400 text-purple-300 shadow-[0_0_10px_rgba(139,92,246,0.3)]'
                    : 'bg-black/30 border-white/5 text-slate-400 hover:border-white/20'
                }`}
              >
                {provider}
              </button>
            ))}
          </div>
        </div>

        {/* Security & Routing Toggles */}
        <div className="space-y-3 pt-2 border-t border-white/5">
          <div className="flex items-center justify-between p-3 rounded-xl bg-black/30 border border-white/5">
            <div className="flex flex-col">
              <span className="text-xs font-bold text-slate-200">Bypass LAN & Local IPs</span>
              <span className="text-[10px] text-slate-400">
                Direct route private network ranges (192.168.x, 10.x)
              </span>
            </div>
            <input
              type="checkbox"
              checked={settings.bypassLan}
              onChange={(e) => onUpdateSettings({ bypassLan: e.target.checked })}
              className="accent-cyan-400 w-4 h-4 cursor-pointer"
            />
          </div>

          <div className={`flex items-center justify-between p-3 rounded-xl border transition-all ${
            isTun ? 'bg-black/30 border-white/5' : 'bg-black/10 border-white/5 opacity-50'
          }`}>
            <div className="flex flex-col">
              <div className="flex items-center space-x-1.5">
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
                  : 'Ignored in System Proxy mode to preserve system routing'}
              </span>
            </div>
            <input
              type="checkbox"
              disabled={!isTun}
              checked={isTun && settings.strictRoute}
              onChange={(e) => onUpdateSettings({ strictRoute: e.target.checked })}
              className="accent-cyan-400 w-4 h-4 cursor-pointer disabled:cursor-not-allowed"
            />
          </div>

          <div className="flex items-center justify-between p-3 rounded-xl bg-black/30 border border-white/5">
            <div className="flex flex-col">
              <span className="text-xs font-bold text-slate-200 flex items-center space-x-1">
                <Lock className="w-3 h-3 text-amber-400" />
                <span>Kill Switch Emulation</span>
              </span>
              <span className="text-[10px] text-slate-400">
                Block non-proxied socket leaks on drop
              </span>
            </div>
            <input
              type="checkbox"
              checked={settings.killSwitch}
              onChange={(e) => onUpdateSettings({ killSwitch: e.target.checked })}
              className="accent-amber-400 w-4 h-4 cursor-pointer"
            />
          </div>
        </div>

        {/* Port Specifications */}
        <div className="space-y-2 pt-2 border-t border-white/5">
          <label className="text-xs font-mono font-bold text-slate-300 flex items-center space-x-1.5">
            <Shield className="w-3.5 h-3.5 text-slate-400" />
            <span>LOCAL PORTS</span>
          </label>
          <div className="grid grid-cols-2 gap-2 text-xs font-mono">
            <div>
              <span className="text-[10px] text-slate-400">MIXED PROXY:</span>
              <input
                type="number"
                value={settings.socksPort}
                onChange={(e) => onUpdateSettings({ socksPort: parseInt(e.target.value, 10) || 2080 })}
                className="w-full mt-1 p-2 rounded-lg bg-black/40 border border-white/10 text-slate-200 focus:outline-none focus:border-cyan-400"
              />
            </div>
            <div>
              <span className="text-[10px] text-slate-400">CLASH API:</span>
              <input
                type="number"
                value={settings.clashApiPort}
                onChange={(e) => onUpdateSettings({ clashApiPort: parseInt(e.target.value, 10) || 9090 })}
                className="w-full mt-1 p-2 rounded-lg bg-black/40 border border-white/10 text-slate-200 focus:outline-none focus:border-cyan-400"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
