import React, { useState } from 'react';
import { AppSettings } from '../types/vpn';
import {
  Settings,
  Power,
  Shield,
  Network,
  Database,
  Lock,
  ChevronDown,
  ChevronUp,
  Trash2,
  RotateCcw,
  CheckCircle2,
} from 'lucide-react';

interface SettingsScreenProps {
  settings: AppSettings;
  onUpdateSettings: (partial: Partial<AppSettings>) => void;
  onResetSettings: () => void;
  onClearHistory: () => void;
  isLocked: boolean;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  settings,
  onUpdateSettings,
  onResetSettings,
  onClearHistory,
  isLocked,
}) => {
  const [showAdvancedPorts, setShowAdvancedPorts] = useState<boolean>(true);
  const [lockNotice, setLockNotice] = useState<boolean>(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const triggerLockAlert = () => {
    setLockNotice(true);
  };

  const showToast = (msg: string) => {
    setFeedbackMsg(msg);
    setTimeout(() => setFeedbackMsg(null), 2500);
  };

  const handleToggle = (key: keyof AppSettings, currentValue: boolean | undefined) => {
    if (isLocked) {
      triggerLockAlert();
      return;
    }
    onUpdateSettings({ [key]: !currentValue });
  };

  const handlePortChange = (key: 'localSocksPort' | 'localHttpPort', raw: string) => {
    if (isLocked) {
      triggerLockAlert();
      return;
    }
    const parsed = parseInt(raw, 10);
    if (!isNaN(parsed) && parsed >= 1024 && parsed <= 65535) {
      if (key === 'localSocksPort') {
        onUpdateSettings({ localSocksPort: parsed, socksPort: parsed });
      } else {
        onUpdateSettings({ localHttpPort: parsed, httpPort: parsed });
      }
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-y-auto p-4 sm:p-5 max-w-4xl mx-auto w-full space-y-4 select-none">
      {/* Header */}
      <div className="pb-3 border-b border-white/5 flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <div className="p-2 rounded-xl bg-cyan-950/40 border border-cyan-500/30 text-cyan-400">
            <Settings className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-bold tracking-wide text-slate-100">
              Application Settings
            </h1>
            <p className="text-xs text-slate-400">
              Customize startup behavior, network protection, DNS, and local ports.
            </p>
          </div>
        </div>

        {isLocked && (
          <div
            title="Disconnect VPN to modify settings or servers"
            className="flex items-center space-x-1.5 px-2.5 py-1 rounded-full bg-amber-950/60 border border-amber-500/40 text-amber-300 text-[11px] font-mono"
          >
            <Lock className="w-3 h-3 text-amber-400" />
            <span>LOCKED</span>
          </div>
        )}
      </div>

      {/* Lock Notice Banner */}
      {isLocked && (
        <div
          className={`flex items-center justify-between p-3 rounded-xl border text-xs font-mono transition-all ${
            lockNotice
              ? 'bg-rose-950/50 border-rose-500/60 text-rose-200 shadow-[0_0_12px_rgba(244,63,94,0.2)]'
              : 'bg-amber-950/30 border-amber-500/30 text-amber-300'
          }`}
        >
          <div className="flex items-center space-x-2">
            <Lock className="w-3.5 h-3.5 shrink-0 text-amber-400" />
            <span className="font-semibold">Disconnect VPN to modify settings or servers</span>
          </div>
          <span className="text-[10px] uppercase px-2 py-0.5 rounded bg-black/40 border border-white/10">
            VPN ACTIVE
          </span>
        </div>
      )}

      {/* Feedback Banner */}
      {feedbackMsg && (
        <div className="flex items-center space-x-2 p-2.5 rounded-xl bg-emerald-950/50 border border-emerald-500/40 text-emerald-300 text-xs">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{feedbackMsg}</span>
        </div>
      )}

      {/* 1. Startup & Window Behavior */}
      <div
        onClick={() => {
          if (isLocked) triggerLockAlert();
        }}
        title={isLocked ? 'Disconnect VPN to modify settings or servers' : undefined}
        className={`rounded-2xl bg-[#0B0F19] border border-white/10 p-4 space-y-3 ${
          isLocked ? 'opacity-50 cursor-not-allowed' : ''
        }`}
      >
        <div className="flex items-center space-x-2 text-xs font-bold text-cyan-300 uppercase tracking-wider pb-1 border-b border-white/5">
          <Power className="w-3.5 h-3.5" />
          <span>1. Startup & Window Behavior</span>
        </div>

        <div className="space-y-2.5">
          {/* Launch on Windows Startup */}
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs font-semibold text-slate-200">Launch on Windows Startup</div>
              <div className="text-[11px] text-slate-400">
                Automatically open Manja VPN when you sign in to Windows.
              </div>
            </div>
            <input
              type="checkbox"
              disabled={isLocked}
              checked={Boolean(settings.launchOnStartup)}
              onChange={() => handleToggle('launchOnStartup', settings.launchOnStartup)}
              className={`accent-cyan-400 w-4 h-4 ${isLocked ? 'cursor-not-allowed' : 'cursor-pointer'}`}
            />
          </div>

          {/* Auto-Connect on App Launch */}
          <div className="flex items-center justify-between pt-2 border-t border-white/5">
            <div>
              <div className="text-xs font-semibold text-slate-200">Auto-Connect on App Launch</div>
              <div className="text-[11px] text-slate-400">
                Connect to your last selected server automatically when the app opens.
              </div>
            </div>
            <input
              type="checkbox"
              disabled={isLocked}
              checked={Boolean(settings.autoConnectOnLaunch)}
              onChange={() => handleToggle('autoConnectOnLaunch', settings.autoConnectOnLaunch)}
              className={`accent-cyan-400 w-4 h-4 ${isLocked ? 'cursor-not-allowed' : 'cursor-pointer'}`}
            />
          </div>

          {/* Minimize to System Tray on Close */}
          <div className="flex items-center justify-between pt-2 border-t border-white/5">
            <div>
              <div className="text-xs font-semibold text-slate-200">Minimize to System Tray on Close</div>
              <div className="text-[11px] text-slate-400">
                Keep Manja VPN running quietly in the background tray when you click the close button.
              </div>
            </div>
            <input
              type="checkbox"
              disabled={isLocked}
              checked={settings.minimizeToTrayOnClose !== false}
              onChange={() =>
                handleToggle('minimizeToTrayOnClose', settings.minimizeToTrayOnClose !== false)
              }
              className={`accent-cyan-400 w-4 h-4 ${isLocked ? 'cursor-not-allowed' : 'cursor-pointer'}`}
            />
          </div>
        </div>
      </div>

      {/* 2. Network & Protection */}
      <div
        onClick={() => {
          if (isLocked) triggerLockAlert();
        }}
        title={isLocked ? 'Disconnect VPN to modify settings or servers' : undefined}
        className={`rounded-2xl bg-[#0B0F19] border border-white/10 p-4 space-y-3 ${
          isLocked ? 'opacity-50 cursor-not-allowed' : ''
        }`}
      >
        <div className="flex items-center space-x-2 text-xs font-bold text-purple-300 uppercase tracking-wider pb-1 border-b border-white/5">
          <Shield className="w-3.5 h-3.5" />
          <span>2. Network & Protection</span>
        </div>

        <div className="space-y-2.5">
          {/* System Proxy Mode */}
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs font-semibold text-slate-200">System Proxy Mode</div>
              <div className="text-[11px] text-slate-400">
                Automatically configure Windows system proxy settings on connect (routes OS and browser traffic).
              </div>
            </div>
            <input
              type="checkbox"
              disabled={isLocked}
              checked={settings.systemProxyMode !== false}
              onChange={() => handleToggle('systemProxyMode', settings.systemProxyMode !== false)}
              className={`accent-purple-400 w-4 h-4 ${isLocked ? 'cursor-not-allowed' : 'cursor-pointer'}`}
            />
          </div>

          {/* Bypass Local Network (LAN) */}
          <div className="flex items-center justify-between pt-2 border-t border-white/5">
            <div>
              <div className="text-xs font-semibold text-slate-200">Bypass Local Network (LAN)</div>
              <div className="text-[11px] text-slate-400">
                Allow local network devices (LAN) to bypass the VPN tunnel (default OFF to prevent routing leaks).
              </div>
            </div>
            <input
              type="checkbox"
              disabled={isLocked}
              checked={Boolean(settings.bypassLan)}
              onChange={() => handleToggle('bypassLan', settings.bypassLan)}
              className={`accent-purple-400 w-4 h-4 ${isLocked ? 'cursor-not-allowed' : 'cursor-pointer'}`}
            />
          </div>

          {/* Local Cloudflare WARP AI Outbound */}
          <div className="flex items-center justify-between pt-2 border-t border-white/5">
            <div className="pr-2">
              <div className="text-xs font-semibold text-slate-200">Local Cloudflare WARP AI Outbound</div>
              <div className="text-[11px] text-slate-400">
                Route AI, Gemini, and anti-detect tools through local Cloudflare WARP SOCKS5 proxy chained via VPN.
              </div>
            </div>
            <div className="flex items-center space-x-2 flex-shrink-0">
              <div className="flex items-center space-x-1 bg-black/60 px-2 py-0.5 rounded-lg border border-white/10">
                <span className="text-[10px] font-mono text-slate-400">PORT:</span>
                <input
                  type="number"
                  disabled={isLocked || settings.enableLocalWarp === false}
                  value={settings.warpLocalPort || 40000}
                  onChange={(e) => {
                    const val = parseInt(e.target.value, 10);
                    onUpdateSettings({ warpLocalPort: isNaN(val) ? 40000 : val });
                  }}
                  className="w-14 text-[11px] font-mono bg-transparent text-cyan-300 text-right focus:outline-none disabled:opacity-40"
                  min={1025}
                  max={65535}
                />
              </div>
              <input
                type="checkbox"
                disabled={isLocked}
                checked={settings.enableLocalWarp !== false}
                onChange={() => handleToggle('enableLocalWarp', settings.enableLocalWarp !== false)}
                className={`accent-purple-400 w-4 h-4 ${isLocked ? 'cursor-not-allowed' : 'cursor-pointer'}`}
              />
            </div>
          </div>

          {/* Block Ads & Trackers */}
          <div className="flex items-center justify-between pt-2 border-t border-white/5">
            <div>
              <div className="text-xs font-semibold text-slate-200">Block Ads & Trackers (Safe DNS)</div>
              <div className="text-[11px] text-slate-400">
                Use encrypted DNS filtering to protect against malicious trackers.
              </div>
            </div>
            <input
              type="checkbox"
              disabled={isLocked}
              checked={settings.blockAdsAndTrackers !== false}
              onChange={() =>
                handleToggle('blockAdsAndTrackers', settings.blockAdsAndTrackers !== false)
              }
              className={`accent-purple-400 w-4 h-4 ${isLocked ? 'cursor-not-allowed' : 'cursor-pointer'}`}
            />
          </div>

          {/* Safety Kill Switch */}
          <div className="flex items-center justify-between pt-2 border-t border-white/5">
            <div>
              <div className="text-xs font-semibold text-slate-200">Internet Kill Switch</div>
              <div className="text-[11px] text-slate-400">
                Block internet traffic if the VPN disconnects unexpectedly.
              </div>
            </div>
            <input
              type="checkbox"
              disabled={isLocked}
              checked={Boolean(settings.killSwitch)}
              onChange={() => handleToggle('killSwitch', settings.killSwitch)}
              className={`accent-purple-400 w-4 h-4 ${isLocked ? 'cursor-not-allowed' : 'cursor-pointer'}`}
            />
          </div>

          {/* DNS Server Dropdown */}
          <div className="flex items-center justify-between pt-2 border-t border-white/5">
            <div>
              <div className="text-xs font-semibold text-slate-200">DNS Server</div>
              <div className="text-[11px] text-slate-400">
                Choose the DNS provider used to look up websites securely.
              </div>
            </div>
            <select
              disabled={isLocked}
              value={settings.dnsProvider || 'cloudflare'}
              onChange={(e) => {
                if (isLocked) {
                  triggerLockAlert();
                  return;
                }
                onUpdateSettings({
                  dnsProvider: e.target.value as AppSettings['dnsProvider'],
                });
              }}
              className={`px-3 py-1.5 rounded-xl bg-black/60 border border-white/10 text-xs text-slate-200 focus:outline-none focus:border-cyan-400 ${
                isLocked ? 'cursor-not-allowed' : 'cursor-pointer'
              }`}
            >
              <option value="cloudflare">Cloudflare (1.1.1.1)</option>
              <option value="google">Google (8.8.8.8)</option>
              <option value="quad9">Quad9 (9.9.9.9)</option>
            </select>
          </div>
        </div>
      </div>

      {/* 3. Local Ports & Advanced (Clean Collapsible Section) */}
      <div
        title={isLocked ? 'Disconnect VPN to modify settings or servers' : undefined}
        className={`rounded-2xl bg-[#0B0F19] border border-white/10 overflow-hidden ${
          isLocked ? 'opacity-50' : ''
        }`}
      >
        <button
          type="button"
          onClick={() => setShowAdvancedPorts(!showAdvancedPorts)}
          className="w-full p-4 flex items-center justify-between text-left hover:bg-white/[0.02] transition-colors"
        >
          <div className="flex items-center space-x-2 text-xs font-bold text-sky-300 uppercase tracking-wider">
            <Network className="w-3.5 h-3.5" />
            <span>3. Local Ports & Advanced</span>
          </div>
          {showAdvancedPorts ? (
            <ChevronUp className="w-4 h-4 text-slate-400" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-400" />
          )}
        </button>

        {showAdvancedPorts && (
          <div
            onClick={() => {
              if (isLocked) triggerLockAlert();
            }}
            className="px-4 pb-4 pt-1 border-t border-white/5 space-y-3"
          >
            {/* Local SOCKS5 Port */}
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold text-slate-200">Local SOCKS5 Port</div>
                <div className="text-[11px] text-slate-400">
                  Local port for SOCKS5 connections (Default: 10808).
                </div>
              </div>
              <input
                type="number"
                disabled={isLocked}
                value={settings.localSocksPort ?? 10808}
                onChange={(e) => handlePortChange('localSocksPort', e.target.value)}
                className={`w-24 px-2.5 py-1 rounded-xl bg-black/60 border border-white/10 text-xs font-mono text-center text-slate-200 focus:outline-none focus:border-cyan-400 ${
                  isLocked ? 'cursor-not-allowed' : ''
                }`}
              />
            </div>

            {/* Local HTTP Port */}
            <div className="flex items-center justify-between pt-2 border-t border-white/5">
              <div>
                <div className="text-xs font-semibold text-slate-200">Local HTTP Port</div>
                <div className="text-[11px] text-slate-400">
                  Local port for HTTP proxy connections (Default: 10809).
                </div>
              </div>
              <input
                type="number"
                disabled={isLocked}
                value={settings.localHttpPort ?? 10809}
                onChange={(e) => handlePortChange('localHttpPort', e.target.value)}
                className={`w-24 px-2.5 py-1 rounded-xl bg-black/60 border border-white/10 text-xs font-mono text-center text-slate-200 focus:outline-none focus:border-cyan-400 ${
                  isLocked ? 'cursor-not-allowed' : ''
                }`}
              />
            </div>

            {/* Allow LAN Connections */}
            <div className="flex items-center justify-between pt-2 border-t border-white/5">
              <div>
                <div className="text-xs font-semibold text-slate-200">Allow LAN Connections</div>
                <div className="text-[11px] text-slate-400">
                  Share your VPN connection over local Wi-Fi or hotspot.
                </div>
              </div>
              <input
                type="checkbox"
                disabled={isLocked}
                checked={Boolean(settings.allowLanConnections)}
                onChange={() => handleToggle('allowLanConnections', settings.allowLanConnections)}
                className={`accent-sky-400 w-4 h-4 ${isLocked ? 'cursor-not-allowed' : 'cursor-pointer'}`}
              />
            </div>
          </div>
        )}
      </div>

      {/* 4. Data & Reset */}
      <div className="rounded-2xl bg-[#0B0F19] border border-white/10 p-4 space-y-3">
        <div className="flex items-center space-x-2 text-xs font-bold text-amber-300 uppercase tracking-wider pb-1 border-b border-white/5">
          <Database className="w-3.5 h-3.5" />
          <span>4. Data & Reset</span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              if (confirm('Are you sure you want to clear all data usage history?')) {
                onClearHistory();
                showToast('Data usage history cleared.');
              }
            }}
            className="flex items-center space-x-2 px-3.5 py-2 rounded-xl bg-rose-950/40 hover:bg-rose-900/50 border border-rose-500/30 text-rose-300 text-xs font-medium transition-all"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear Data Usage History</span>
          </button>

          <button
            type="button"
            disabled={isLocked}
            title={
              isLocked
                ? 'Disconnect VPN to modify settings or servers'
                : 'Reset all settings to their default values'
            }
            onClick={() => {
              if (isLocked) {
                triggerLockAlert();
                return;
              }
              if (confirm('Reset all settings back to default? Your saved servers will not be deleted.')) {
                onResetSettings();
                showToast('All settings have been reset to default.');
              }
            }}
            className={`flex items-center space-x-2 px-3.5 py-2 rounded-xl bg-amber-950/40 border border-amber-500/30 text-amber-300 text-xs font-medium transition-all ${
              isLocked ? 'opacity-50 cursor-not-allowed' : 'hover:bg-amber-900/50'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset All Settings to Default</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default SettingsScreen;
