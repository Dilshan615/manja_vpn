import React, { useState, useEffect, useCallback, useRef } from 'react';
import { invoke } from '@tauri-apps/api/tauri';
import { listen } from '@tauri-apps/api/event';
import { TitleBar } from './components/TitleBar';
import { HeroConnectionHub } from './components/HeroConnectionHub';
import { LiveTelemetry } from './components/LiveTelemetry';
import { ServerDrawer } from './components/ServerDrawer';
import { SettingsDrawer } from './components/SettingsDrawer';
import { LogDrawer } from './components/LogDrawer';
import { useVpnStorage } from './hooks/useVpnStorage';
import { parseShareLink } from './utils/linkParser';
import { generateSingBoxConfig } from './utils/configGenerator';
import { VpnStatus, TrafficDataPoint } from './types/vpn';
import { Wifi, Cpu, ShieldCheck } from 'lucide-react';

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
  } = useVpnStorage();

  const [activeDrawer, setActiveDrawer] = useState<'servers' | 'settings' | 'logs' | null>(null);
  const [logs, setLogs] = useState<string[]>([
    `[System] Manja VPN Client initialized at ${new Date().toLocaleTimeString()}`,
    `[System] Ready. Click INITIALIZE / CONNECT to start proxy gateway.`,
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

  const activeProfile = profiles.find((p) => p.id === activeProfileId) || null;
  const statusRef = useRef(status);
  statusRef.current = status;

  // Append log helper that works synchronously
  const appendLog = useCallback((msg: string) => {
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

  // Top-level unconditioned event listeners mounted on app startup
  useEffect(() => {
    fetchPublicIp();

    let unlistenState: (() => void) | null = null;
    let unlistenError: (() => void) | null = null;
    let unlistenLog: (() => void) | null = null;

    listen<VpnStatus>('vpn-state-changed', (event) => {
      if (event.payload) {
        setStatus(event.payload);
        if (event.payload.state === 'Connected') {
          setTimeout(fetchPublicIp, 1200);
        }
      }
    }).then((unsub) => {
      unlistenState = unsub;
    }).catch((err) => {
      appendLog(`[IPC Listener Error] vpn-state-changed: ${String(err)}`);
    });

    listen<string>('vpn-error', (event) => {
      if (event.payload) {
        setStatus((prev) => ({
          ...prev,
          state: 'Error',
          error_message: event.payload,
        }));
        appendLog(`[CRITICAL_ERROR] ${event.payload}`);
      }
    }).then((unsub) => {
      unlistenError = unsub;
    }).catch((err) => {
      appendLog(`[IPC Listener Error] vpn-error: ${String(err)}`);
    });

    listen<string>('vpn-log', (event) => {
      if (event.payload) {
        appendLog(event.payload);
      }
    }).then((unsub) => {
      unlistenLog = unsub;
    }).catch((err) => {
      appendLog(`[IPC Listener Error] vpn-log: ${String(err)}`);
    });

    listen<string>('vpn-verified-ip', (event) => {
      if (event.payload) {
        setPublicIp(event.payload);
        appendLog(`[Telemetry] Exit IP confirmed: ${event.payload}`);
      }
    }).catch((err) => {
      appendLog(`[IPC Listener Error] vpn-verified-ip: ${String(err)}`);
    });

    const ipInterval = setInterval(() => {
      if (statusRef.current.state === 'Connected') {
        fetchPublicIp();
      }
    }, 15000);

    return () => {
      clearInterval(ipInterval);
      if (unlistenState) unlistenState();
      if (unlistenError) unlistenError();
      if (unlistenLog) unlistenLog();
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
            const up = Math.round(data.up / 1024);
            const down = Math.round(data.down / 1024);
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
                const up = Math.round((data.up || 0) / 1024);
                const down = Math.round((data.down || 0) / 1024);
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

  // Connect / Disconnect Handler with Synchronous Immediate Log Feedback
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
      appendLog('[UI WARN] No server profile selected. Opening server drawer.');
      alert('Please select or import a server node profile first.');
      setActiveDrawer('servers');
      return;
    }

    // Set connecting state immediately in frontend
    setStatus((prev) => ({ ...prev, state: 'Connecting', error_message: null }));
    appendLog(`[UI] Active profile: "${activeProfile.name}" [${activeProfile.protocol.toUpperCase()}] -> ${activeProfile.server}:${activeProfile.port}`);
    appendLog(`[UI] Operating Mode: ${settings.mode.toUpperCase()} (Bypass LAN: ${settings.bypassLan}, DNS: ${settings.dnsProvider.toUpperCase()})`);

    try {
      appendLog('[UI] Generating sing-box v1.14 configuration structure...');
      const generatedConfig = generateSingBoxConfig(activeProfile, settings);
      const configJson = JSON.stringify(generatedConfig, null, 2);

      const serverInfo = {
        id: activeProfile.id,
        name: activeProfile.name,
        server: activeProfile.server,
        port: activeProfile.port,
        protocol: activeProfile.protocol,
        mode: settings.mode,
      };

      appendLog('[UI] Invoking Tauri Rust command `start_vpn`...');
      await invoke('start_vpn', { configJson, serverInfo });
      appendLog('[UI] `start_vpn` IPC invocation dispatched successfully.');
      setTimeout(fetchPublicIp, 3500);
    } catch (err: any) {
      const errStr = String(err);
      appendLog(`[UI ERROR] invoke('start_vpn') rejected: ${errStr}`);
      setStatus((prev) => ({
        ...prev,
        state: 'Error',
        error_message: errStr,
      }));
    }
  };

  // Ping Profile
  const handlePingProfile = async (profile: typeof profiles[0]) => {
    try {
      const latency = await invoke<number>('ping_server', {
        address: profile.server,
        port: profile.port,
      });
      updateProfileLatency(profile.id, latency);
    } catch {
      updateProfileLatency(profile.id, 999);
    }
  };

  const handlePingAll = () => {
    appendLog('[UI] Measuring latency for all profiles...');
    profiles.forEach((p) => handlePingProfile(p));
  };

  // Import from clipboard
  const handleImportClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      const parsed = parseShareLink(text);
      if (parsed) {
        addProfile(parsed);
        handlePingProfile(parsed);
        setActiveDrawer('servers');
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
      {/* Frameless Cyberpunk Custom Window Bar */}
      <TitleBar
        onToggleDrawer={(tab) => setActiveDrawer(activeDrawer === tab ? null : tab)}
        activeDrawer={activeDrawer}
        mode={settings.mode}
      />

      {/* Main Dashboard Container */}
      <main className="flex-1 mt-11 p-5 overflow-y-auto flex flex-col justify-between max-w-4xl mx-auto w-full space-y-4">
        {/* Active Node Quick Banner */}
        <div className="flex items-center justify-between px-4 py-2.5 rounded-xl glass-panel border border-cyan-500/10">
          <div className="flex items-center space-x-3">
            <div className="p-2 rounded-lg bg-cyan-950/40 border border-cyan-500/20 text-cyan-400">
              <Wifi className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[10px] font-mono text-slate-400 uppercase tracking-widest">
                ACTIVE GATEWAY
              </div>
              <div className="text-xs font-bold font-mono text-slate-200">
                {activeProfile ? activeProfile.name : 'NO SERVER SELECTED'}
              </div>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={() => setActiveDrawer('servers')}
              className="text-xs font-mono px-3 py-1.5 rounded-lg bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/30 text-cyan-300 transition-all"
            >
              CHANGE NODE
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
          onOpenLogs={() => setActiveDrawer('logs')}
        />

        {/* Live Telemetry Data Gauges & Sparkline */}
        <LiveTelemetry
          uploadSpeed={uploadSpeed}
          downloadSpeed={downloadSpeed}
          history={trafficHistory}
        />

        {/* Bottom Status Bar */}
        <footer className="flex items-center justify-between text-[11px] font-mono text-slate-400 px-2 pt-1 border-t border-white/5">
          <div className="flex items-center space-x-4">
            <span className="flex items-center space-x-1">
              <Cpu className="w-3.5 h-3.5 text-cyan-400" />
              <span>CORE: SING-BOX v1.14</span>
            </span>
            <span className="flex items-center space-x-1">
              <ShieldCheck className="w-3.5 h-3.5 text-purple-400" />
              <span>DNS: {settings.dnsProvider.toUpperCase()}</span>
            </span>
          </div>
          <div>MANJA NEURAL ENGINE 2030 // HIGH PERFORMANCE</div>
        </footer>
      </main>

      {/* Drawers / Side Panels */}
      <ServerDrawer
        profiles={profiles}
        activeProfileId={activeProfileId}
        onSelectProfile={(id) => {
          setActiveProfileId(id);
          setActiveDrawer(null);
          appendLog(`[UI] Active profile changed to: "${profiles.find((p) => p.id === id)?.name}"`);
        }}
        onImportClipboard={handleImportClipboard}
        onDeleteProfile={removeProfile}
        onPingAll={handlePingAll}
        isOpen={activeDrawer === 'servers'}
        onClose={() => setActiveDrawer(null)}
      />

      <SettingsDrawer
        settings={settings}
        onUpdateSettings={updateSettings}
        isOpen={activeDrawer === 'settings'}
        onClose={() => setActiveDrawer(null)}
      />

      <LogDrawer
        logs={logs}
        onClearLogs={() => setLogs([])}
        isOpen={activeDrawer === 'logs'}
        onClose={() => setActiveDrawer(null)}
      />
    </div>
  );
};

export default App;
