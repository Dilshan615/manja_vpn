import React, { useState, useEffect, useCallback, useRef } from 'react';
import { invoke } from '@tauri-apps/api/tauri';
import { listen } from '@tauri-apps/api/event';
import { TitleBar } from './components/TitleBar';
import { Sidebar, ActiveTab } from './components/Sidebar';
import { HeroConnectionHub } from './components/HeroConnectionHub';
import { LiveTelemetry } from './components/LiveTelemetry';
import { ServerDrawer } from './components/ServerDrawer';
import { SettingsDrawer } from './components/SettingsDrawer';
import { SettingsScreen } from './components/SettingsScreen';
import { LogDrawer } from './components/LogDrawer';
import { DataHistoryScreen } from './components/DataHistoryScreen';
import { ErrorBoundary } from './components/ErrorBoundary';
import { useVpnStorage } from './hooks/useVpnStorage';
import { parseShareLink } from './utils/linkParser';
import { generateSingBoxConfig } from './utils/configGenerator';
import { VpnStatus, TrafficDataPoint, DataSessionRecord } from './types/vpn';
import { Wifi, Cpu, ShieldCheck, Lock } from 'lucide-react';

export const App: React.FC = () => {
  const {
    profiles,
    activeProfileId,
    setActiveProfileId,
    addProfile,
    removeProfile,
    updateProfileLatency,
    settings,
    updateSettings,
    resetSettings,
    history,
    addSessionRecord,
    clearHistory,
  } = useVpnStorage();

  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);
  const [logs, setLogs] = useState<string[]>([
    `[System] Manja VPN started at ${new Date().toLocaleTimeString()}`,
    `[System] Ready to connect.`,
  ]);
  const [status, setStatus] = useState<VpnStatus>({
    state: 'Disconnected',
    uptime_secs: 0,
    active_server: null,
    error_message: null,
  });

  const [uploadSpeed, setUploadSpeed] = useState<number>(0);
  const [downloadSpeed, setDownloadSpeed] = useState<number>(0);
  const [trafficHistory, setTrafficHistory] = useState<TrafficDataPoint[]>([]);
  const [publicIp, setPublicIp] = useState<string>('Checking...');
  const [isIpMasked, setIsIpMasked] = useState<boolean>(true);

  // Session data accumulation refs
  const sessionStartTimeRef = useRef<number | null>(null);
  const accumulatedDownRef = useRef<number>(0);
  const accumulatedUpRef = useRef<number>(0);
  const prevStatusStateRef = useRef<string>('Disconnected');

  const activeProfile = profiles.find((p) => p.id === activeProfileId) || null;
  const statusRef = useRef(status);
  statusRef.current = status;

  const sessionContextRef = useRef({
    activeProfileId,
    activeProfile,
    mode: settings.mode,
    addSessionRecord,
  });
  sessionContextRef.current = {
    activeProfileId,
    activeProfile,
    mode: settings.mode,
    addSessionRecord,
  };

  const handleConnectToggleRef = useRef<() => void>();

  // Append log helper that works synchronously
  const appendLog = useCallback((msg: string) => {
    if (!msg) return;
    const lower = msg.toLowerCase();
    // Filter out normal disconnect, socket shutdown, and context canceled log noise
    if (
      lower.includes('use of closed network connection') ||
      lower.includes('dns: lookup failed') ||
      lower.includes('connection reset by peer') ||
      lower.includes('broken pipe') ||
      lower.includes('operation canceled') ||
      lower.includes('context canceled') ||
      lower.includes('ws: close')
    ) {
      return;
    }
    setLogs((prev) => [...prev.slice(-400), msg]);
  }, []);

  // Fetch Public IP
  const fetchPublicIp = useCallback(async () => {
    try {
      const res = await fetch('https://api.ipify.org?format=json', { cache: 'no-store' });
      const data = await res.json();
      if (data && data.ip) {
        setPublicIp(data.ip);
        return;
      }
    } catch {
      // Fallback
    }

    try {
      const res2 = await fetch('https://ifconfig.me/all.json', { cache: 'no-store' });
      const data2 = await res2.json();
      if (data2 && data2.ip_addr) {
        setPublicIp(data2.ip_addr);
      }
    } catch {
      // Offline or blocked
    }
  }, []);

  // Top-level unconditioned event listeners mounted once on app startup (StrictMode-safe)
  useEffect(() => {
    let isCancelled = false;
    fetchPublicIp();

    let unlistenState: (() => void) | null = null;
    let unlistenError: (() => void) | null = null;
    let unlistenLog: (() => void) | null = null;
    let unlistenIp: (() => void) | null = null;
    let unlistenTrayToggle: (() => void) | null = null;

    listen<VpnStatus>('vpn-state-changed', (event) => {
      if (isCancelled || !event.payload) return;
      const nextState = event.payload.state;
      const prevState = prevStatusStateRef.current;
      prevStatusStateRef.current = nextState;

      setStatus(event.payload);

      // Session start
      if (nextState === 'Connected' && prevState !== 'Connected') {
        sessionStartTimeRef.current = Date.now();
        accumulatedDownRef.current = 0;
        accumulatedUpRef.current = 0;
        setTimeout(fetchPublicIp, 1200);
      }

      // Session ended
      if (prevState === 'Connected' && nextState !== 'Connected') {
        const ctx = sessionContextRef.current;
        const startTime = sessionStartTimeRef.current || Date.now() - 5000;
        const durationSecs = Math.max(1, Math.round((Date.now() - startTime) / 1000));
        const sessionRecord: DataSessionRecord = {
          id: 'sess_' + Math.random().toString(36).substring(2, 9),
          serverId: event.payload.active_server?.id || ctx.activeProfileId || 'unknown',
          serverName: event.payload.active_server?.name || ctx.activeProfile?.name || 'Direct / Fallback',
          protocol: event.payload.active_server?.protocol || ctx.activeProfile?.protocol || 'vless',
          mode: ctx.mode,
          startTime,
          endTime: Date.now(),
          durationSecs,
          totalDownloadBytes: accumulatedDownRef.current,
          totalUploadBytes: accumulatedUpRef.current,
        };
        ctx.addSessionRecord(sessionRecord);
        sessionStartTimeRef.current = null;
      }
    })
      .then((unsub) => {
        if (isCancelled) {
          unsub();
        } else {
          unlistenState = unsub;
        }
      })
      .catch((err) => {
        if (!isCancelled) appendLog(`[IPC Listener Error] vpn-state-changed: ${String(err)}`);
      });

    listen<string>('vpn-error', (event) => {
      if (isCancelled || !event.payload) return;
      setStatus((prev) => ({
        ...prev,
        state: 'Error',
        error_message: event.payload,
      }));
      appendLog(`[CRITICAL_ERROR] ${event.payload}`);
    })
      .then((unsub) => {
        if (isCancelled) {
          unsub();
        } else {
          unlistenError = unsub;
        }
      })
      .catch((err) => {
        if (!isCancelled) appendLog(`[IPC Listener Error] vpn-error: ${String(err)}`);
      });

    listen<string>('vpn-log', (event) => {
      if (isCancelled || !event.payload) return;
      appendLog(event.payload);
    })
      .then((unsub) => {
        if (isCancelled) {
          unsub();
        } else {
          unlistenLog = unsub;
        }
      })
      .catch((err) => {
        if (!isCancelled) appendLog(`[IPC Listener Error] vpn-log: ${String(err)}`);
      });

    listen<string>('vpn-verified-ip', (event) => {
      if (isCancelled || !event.payload) return;
      setPublicIp(event.payload);
    })
      .then((unsub) => {
        if (isCancelled) {
          unsub();
        } else {
          unlistenIp = unsub;
        }
      })
      .catch((err) => {
        if (!isCancelled) appendLog(`[IPC Listener Error] vpn-verified-ip: ${String(err)}`);
      });

    listen('tray-toggle-vpn', () => {
      if (isCancelled) return;
      appendLog('[System Tray] Toggle VPN requested via Tray menu.');
      handleConnectToggleRef.current?.();
    })
      .then((unsub) => {
        if (isCancelled) {
          unsub();
        } else {
          unlistenTrayToggle = unsub;
        }
      })
      .catch((err) => {
        if (!isCancelled) appendLog(`[IPC Listener Error] tray-toggle-vpn: ${String(err)}`);
      });

    const onUnhandledError = (e: ErrorEvent) => {
      console.error('[Window Unhandled Error]:', e.error);
      appendLog(`[SYSTEM UNHANDLED ERROR] ${e.message}`);
    };
    const onUnhandledRejection = (e: PromiseRejectionEvent) => {
      console.error('[Window Unhandled Rejection]:', e.reason);
      appendLog(`[SYSTEM PROMISE REJECTION] ${String(e.reason)}`);
    };
    window.addEventListener('error', onUnhandledError);
    window.addEventListener('unhandledrejection', onUnhandledRejection);

    const ipInterval = setInterval(() => {
      if (statusRef.current.state === 'Connected') {
        fetchPublicIp();
      }
    }, 15000);

    return () => {
      isCancelled = true;
      window.removeEventListener('error', onUnhandledError);
      window.removeEventListener('unhandledrejection', onUnhandledRejection);
      if (unlistenTrayToggle) unlistenTrayToggle();
      if (unlistenState) unlistenState();
      if (unlistenError) unlistenError();
      if (unlistenLog) unlistenLog();
      if (unlistenIp) unlistenIp();
      clearInterval(ipInterval);
    };
  }, [fetchPublicIp, appendLog]);

  // Sync VPN status polling for uptime and state integrity
  useEffect(() => {
    const timer = setInterval(async () => {
      try {
        const s = await invoke<VpnStatus>('get_vpn_status');
        setStatus(s);
      } catch {
        // Dev outside Tauri
      }
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  // Clash API Traffic Polling via WebSocket / HTTP fallback
  useEffect(() => {
    let ws: WebSocket | null = null;
    let fallbackInterval: any = null;

    if (status.state === 'Connected') {
      const port = settings.clashApiPort || 9090;
      try {
        ws = new WebSocket(`ws://127.0.0.1:${port}/traffic`);
        ws.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);
            const upBytes = data.up || 0;
            const downBytes = data.down || 0;

            accumulatedDownRef.current += downBytes;
            accumulatedUpRef.current += upBytes;

            const up = Math.round(upBytes / 1024);
            const down = Math.round(downBytes / 1024);
            setUploadSpeed(up);
            setDownloadSpeed(down);
            setTrafficHistory((prev) => [
              ...prev.slice(-30),
              { time: new Date().toLocaleTimeString(), upload: up, download: down },
            ]);
          } catch {
            // JSON parse error
          }
        };

        ws.onerror = () => {
          if (!fallbackInterval) {
            fallbackInterval = setInterval(async () => {
              try {
                const res = await fetch(`http://127.0.0.1:${port}/traffic`);
                const data = await res.json();
                const upBytes = data.up || 0;
                const downBytes = data.down || 0;

                accumulatedDownRef.current += downBytes;
                accumulatedUpRef.current += upBytes;

                const up = Math.round(upBytes / 1024);
                const down = Math.round(downBytes / 1024);
                setUploadSpeed(up);
                setDownloadSpeed(down);
                setTrafficHistory((prev) => [
                  ...prev.slice(-30),
                  { time: new Date().toLocaleTimeString(), upload: up, download: down },
                ]);
              } catch {
                setUploadSpeed(0);
                setDownloadSpeed(0);
              }
            }, 1000);
          }
        };
      } catch {
        // Socket instantiation error
      }
    } else {
      setUploadSpeed(0);
      setDownloadSpeed(0);
      setTrafficHistory([]);
    }

    return () => {
      if (ws) ws.close();
      if (fallbackInterval) clearInterval(fallbackInterval);
    };
  }, [status.state, settings.clashApiPort]);

  const startWithSettings = async (targetProfile: any, targetSettings: typeof settings) => {
    setStatus((prev) => ({ ...prev, state: 'Connecting', error_message: null }));
    appendLog(
      `[System] Connecting to ${targetProfile.name}...`
    );

    try {
      const generatedConfig = generateSingBoxConfig(targetProfile, targetSettings);
      const configJson = JSON.stringify(generatedConfig, null, 2);

      const serverInfo = {
        id: targetProfile.id,
        name: targetProfile.name,
        server: targetProfile.server,
        port: targetProfile.port,
        protocol: targetProfile.protocol,
        mode: targetSettings.mode,
        kill_switch: targetSettings.killSwitch,
      };

      await invoke('start_vpn', { configJson, serverInfo });
    } catch (err: any) {
      const errorStr = String(err);
      appendLog(`[UI ERROR] Failed to start VPN: ${errorStr}`);
      setStatus((prev) => ({
        ...prev,
        state: 'Error',
        error_message: errorStr,
      }));
    }
  };

  const isConfigLocked = status.state === 'Connected' || status.state === 'Connecting';

  const handleSmartSettingsChange = async (
    partial: Partial<typeof settings>,
    _autoReconnect: boolean = false
  ) => {
    if (statusRef.current.state === 'Connected' || statusRef.current.state === 'Connecting') {
      appendLog('[UI LOCKED] Disconnect VPN to modify settings or servers.');
      return;
    }
    updateSettings(partial);
    const merged = { ...settings, ...partial };
    appendLog(`[UI] Switched connection mode to: ${(merged.preset || merged.mode).toUpperCase()}`);
  };

  // Connect / Disconnect Handler
  const handleConnectToggle = async () => {
    appendLog(`[UI] Connect button clicked (current state: ${status.state})...`);

    if (status.state === 'Connected' || status.state === 'Connecting') {
      try {
        appendLog('[UI] Requesting stop_vpn from Rust backend...');
        await invoke('stop_vpn');
        appendLog('[UI] stop_vpn completed successfully.');
      } catch (err: any) {
        appendLog(`[UI ERROR] Failed to stop VPN: ${String(err)}`);
        console.error('Stop error:', err);
      }
      return;
    }

    if (!activeProfile) {
      appendLog('[UI WARN] No server profile selected. Switching to servers tab.');
      alert('Please select or import a server node profile first.');
      setActiveTab('servers');
      return;
    }

    await startWithSettings(activeProfile, settings);
  };

  // Ping Server Helper
  const handlePingProfile = async (profile: any) => {
    try {
      const latency = await invoke<number>('ping_server', {
        address: profile.server,
        port: profile.port,
      });
      updateProfileLatency(profile.id, latency);
      return latency;
    } catch (e) {
      updateProfileLatency(profile.id, 999);
      return 999;
    }
  };

  const handlePingAll = async () => {
    appendLog('[System] Initiating latency diagnostic for all configured gateways...');
    for (const p of profiles) {
      await handlePingProfile(p);
    }
    appendLog('[System] Ping diagnostics completed across all nodes.');
  };

  handleConnectToggleRef.current = handleConnectToggle;

  // Import from clipboard
  const handleImportClipboard = async () => {
    if (isConfigLocked) {
      appendLog('[UI LOCKED] Disconnect VPN to modify settings or servers.');
      return;
    }
    try {
      const text = await navigator.clipboard.readText();
      const parsed = parseShareLink(text);
      if (parsed) {
        addProfile(parsed);
        handlePingProfile(parsed);
        setActiveTab('servers');
        appendLog(`[UI] Successfully imported profile: "${parsed.name}" (${parsed.protocol.toUpperCase()})`);
      } else {
        alert('Invalid share link format. Supported: vless://, vmess://, trojan://, ss://, sing-box JSON');
      }
    } catch (e: any) {
      appendLog(`[UI ERROR] Failed to read clipboard: ${String(e)}`);
      alert('Failed to read clipboard: ' + e);
    }
  };

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-[#07090E] text-slate-100 font-sans select-none relative">
      {/* Frameless Cyberpunk Custom TitleBar */}
      <TitleBar
        status={status}
        mode={
          settings?.preset === 'warp_mode' || settings?.enableWarp
            ? 'WARP AI MODE'
            : 'NORMAL MODE'
        }
      />

      {/* Main Layout: Collapsible Sidebar + Dynamic View Area */}
      <div className="flex flex-1 mt-11 h-[calc(100vh-2.75rem)] overflow-hidden">
        {/* Modern Collapsible Left Sidebar */}
        <Sidebar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          collapsed={isSidebarCollapsed}
          onToggleCollapse={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
          status={status}
          serverCount={profiles.length}
        />

        {/* Dynamic Content Panel */}
        <main className="flex-1 h-full overflow-hidden flex flex-col bg-[#07090E] relative">
          <ErrorBoundary fallbackTab={() => setActiveTab('dashboard')} onErrorLog={appendLog}>
            {activeTab === 'dashboard' && (
              <div className="flex-1 p-3.5 sm:p-4 overflow-y-auto flex flex-col justify-between max-w-3xl mx-auto w-full space-y-2.5">
                {/* Active Node Quick Banner */}
                <div className="flex items-center justify-between px-3.5 py-2 rounded-2xl bg-black/40 border border-cyan-500/10 shadow-[0_0_15px_rgba(0,240,255,0.03)]">
                  <div className="flex items-center space-x-2.5 min-w-0">
                    <div className="p-2 rounded-xl bg-cyan-950/40 border border-cyan-500/20 text-cyan-400 shrink-0">
                      <Wifi className="w-4 h-4" />
                    </div>
                    <div className="truncate">
                      <div className="text-[10px] font-mono text-slate-400 uppercase tracking-wider">
                        SELECTED SERVER
                      </div>
                      <div className="text-xs font-bold text-slate-200 truncate">
                        {activeProfile ? activeProfile.name : 'No Server Selected'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center space-x-2 shrink-0">
                    <button
                      onClick={() => setActiveTab('config')}
                      title={
                        isConfigLocked
                          ? 'Disconnect VPN to modify settings or servers'
                          : 'Switch Connection Mode'
                      }
                      className={`flex items-center space-x-1.5 text-[11px] font-mono px-2.5 py-1.5 rounded-xl bg-purple-500/10 border border-purple-500/30 text-purple-300 transition-all ${
                        isConfigLocked ? 'opacity-60' : 'hover:bg-purple-500/20'
                      }`}
                    >
                      {isConfigLocked && <Lock className="w-3 h-3 text-amber-400" />}
                      <span>
                        {settings?.preset === 'warp_mode' || settings?.enableWarp
                          ? 'AI & WORK (WARP)'
                          : 'NORMAL MODE'}
                      </span>
                    </button>
                    <button
                      onClick={() => setActiveTab('servers')}
                      title={
                        isConfigLocked
                          ? 'Disconnect VPN to modify settings or servers'
                          : 'Select Server'
                      }
                      className={`flex items-center space-x-1.5 text-[11px] font-mono px-2.5 py-1.5 rounded-xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 transition-all ${
                        isConfigLocked ? 'opacity-60' : 'hover:bg-cyan-500/20'
                      }`}
                    >
                      {isConfigLocked && <Lock className="w-3 h-3 text-amber-400" />}
                      <span>SERVERS</span>
                    </button>
                  </div>
                </div>

                {/* Central Hero Connection Hub */}
                <HeroConnectionHub
                  status={status}
                  activeProfile={activeProfile}
                  onConnectToggle={handleConnectToggle}
                  publicIp={publicIp}
                  isIpMasked={isIpMasked}
                  onToggleIpMask={() => setIsIpMasked(!isIpMasked)}
                  onOpenLogs={() => setActiveTab('logs')}
                />

                {/* Live Telemetry Data Gauges & Sparkline */}
                <LiveTelemetry
                  uploadSpeed={uploadSpeed}
                  downloadSpeed={downloadSpeed}
                  history={trafficHistory}
                />

                {/* Bottom Status Bar */}
                <footer className="flex items-center justify-between text-[10px] font-mono text-slate-400 px-2 pt-1 border-t border-white/5">
                  <div className="flex items-center space-x-3">
                    <span className="flex items-center space-x-1">
                      <Cpu className="w-3 h-3 text-cyan-400" />
                      <span>Status: {status.state === 'Connected' ? 'Protected' : 'Standby'}</span>
                    </span>
                    <span className="flex items-center space-x-1">
                      <ShieldCheck className="w-3 h-3 text-purple-400" />
                      <span>DNS: {(settings?.dnsProvider || 'Cloudflare').toUpperCase()}</span>
                    </span>
                  </div>
                  <div>MANJA VPN // SECURE CLIENT</div>
                </footer>
              </div>
            )}

            {activeTab === 'servers' && (
              <ServerDrawer
                embedded
                profiles={profiles}
                activeProfileId={activeProfileId}
                isLocked={isConfigLocked}
                onSelectProfile={(id) => {
                  if (isConfigLocked) {
                    appendLog('[UI LOCKED] Disconnect VPN to modify settings or servers.');
                    return;
                  }
                  setActiveProfileId(id);
                  appendLog(`[UI] Active profile changed to: "${profiles.find((p) => p.id === id)?.name}"`);
                }}
                onImportClipboard={handleImportClipboard}
                onDeleteProfile={(id) => {
                  if (isConfigLocked) {
                    appendLog('[UI LOCKED] Disconnect VPN to modify settings or servers.');
                    return;
                  }
                  removeProfile(id);
                }}
                onPingAll={handlePingAll}
              />
            )}

            {activeTab === 'config' && (
              <SettingsDrawer
                embedded
                settings={settings}
                onUpdateSettings={handleSmartSettingsChange}
                isConnected={isConfigLocked}
              />
            )}

            {activeTab === 'history' && (
              <DataHistoryScreen
                history={history}
                onClearHistory={clearHistory}
              />
            )}

            {activeTab === 'logs' && (
              <LogDrawer
                embedded
                logs={logs}
                onClearLogs={() => setLogs([])}
              />
            )}

            {activeTab === 'settings' && (
              <SettingsScreen
                settings={settings}
                onUpdateSettings={(partial) => handleSmartSettingsChange(partial, false)}
                onResetSettings={resetSettings}
                onClearHistory={clearHistory}
                isLocked={isConfigLocked}
              />
            )}
          </ErrorBoundary>
        </main>
      </div>
    </div>
  );
};

export default App;
